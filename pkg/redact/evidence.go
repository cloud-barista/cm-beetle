package redact

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/netip"
	"regexp"
	"strings"
)

var sensitiveEvidenceKeyTokens = map[string]struct{}{
	"password":           {},
	"passwd":             {},
	"passphrase":         {},
	"adminuserpassword":  {},
	"masteruserpassword": {},
	"nodeuserpassword":   {},
	"vmuserpasswd":       {},
	"secret":             {},
	"secretaccesskey":    {},
	"accesskeyid":        {},
	"token":              {},
	"accesstoken":        {},
	"refreshtoken":       {},
	"apikey":             {},
	"clientsecret":       {},
	"privatekey":         {},
	"privatekeypath":     {},
	"publickey":          {},
	"hostkey":            {},
	"sshfingerprint":     {},
	"keyfingerprint":     {},
	"hostkeyfingerprint": {},
	"certfingerprint":    {},
	"cacertificate":      {},
	"certificate":        {},
	"pem":                {},
	"encryptionkeyid":    {},
	"credential":         {},
	"connectionstring":   {},
	"dsn":                {},
	"adminusername":      {},
	"masterusername":     {},
	"nodeusername":       {},
	"verifiedusername":   {},
	"username":           {},
}

var (
	inlineKVEvidenceRegex = regexp.MustCompile(`(?i)\b(password|passwd|passphrase|secret|token|private_?key|api_?key|access_?key|credential)[=:]\s*([^\s,;&"'}\]]+)`)
	urlCredsRegex         = regexp.MustCompile(`([a-zA-Z][a-zA-Z0-9+.\-]*://)([^/\s:@]+:[^/\s@]+)(@)`)
	awsKeyRegex           = regexp.MustCompile(`\bAKIA[0-9A-Z]{16}\b`)
	emailRegex            = regexp.MustCompile(`[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}`)
	ipv4CidrRegex         = regexp.MustCompile(`\b(?:\d{1,3}\.){3}\d{1,3}(?:/\d{1,2})?\b`)
)

// MaskJSONBytes recursively sanitizes JSON keys and string values, failing closed on invalid JSON.
func MaskJSONBytes(raw []byte) ([]byte, error) {
	trimmed := bytes.TrimSpace(raw)
	if len(trimmed) == 0 {
		return nil, fmt.Errorf("empty JSON payload cannot be masked")
	}

	dec := json.NewDecoder(bytes.NewReader(trimmed))
	dec.UseNumber()

	var decoded any
	if err := dec.Decode(&decoded); err != nil {
		return nil, fmt.Errorf("masking failed (invalid JSON): %w", err)
	}

	masked := maskValueRecursive(decoded)
	encoded, err := json.Marshal(masked)
	if err != nil {
		return nil, fmt.Errorf("masking failed (marshal error): %w", err)
	}
	return encoded, nil
}

// MaskEvidenceString sanitizes credentials, tokens, PEM blocks, emails, and public IPv4 addresses in evidence text.
func MaskEvidenceString(s string) string {
	if s == "" {
		return ""
	}
	res := pemBlockPattern.ReplaceAllString(s, "[MASKED PEM]")
	res = bearerTokenPattern.ReplaceAllString(res, "${1}********")
	res = urlCredsRegex.ReplaceAllString(res, "${1}[MASKED]${3}")
	res = awsKeyRegex.ReplaceAllString(res, "[MASKED_KEY]")
	res = inlineKVEvidenceRegex.ReplaceAllString(res, "${1}=********")
	res = emailRegex.ReplaceAllString(res, "[MASKED_EMAIL]")
	res = ipv4CidrRegex.ReplaceAllStringFunc(res, maskPublicIPv4Token)
	return res
}

// IsSensitiveFieldKey reports whether a structured JSON/config field key holds secrets or user identifiers.
func IsSensitiveFieldKey(key string) bool {
	norm := normalizeKeyName(key)
	if norm == "" {
		return false
	}
	if _, exact := sensitiveEvidenceKeyTokens[norm]; exact {
		return true
	}
	for _, sub := range []string{"password", "passwd", "passphrase", "secret", "privatekey", "accesskey", "apikey", "token"} {
		if strings.Contains(norm, sub) {
			return true
		}
	}
	return false
}

func maskValueRecursive(v any) any {
	switch val := v.(type) {
	case map[string]any:
		out := make(map[string]any, len(val))
		kvName := extractKVKeyName(val)
		for k, item := range val {
			if IsSensitiveFieldKey(k) {
				out[k] = "[MASKED]"
				continue
			}
			if kvName != "" && strings.EqualFold(k, "value") && IsSensitiveFieldKey(kvName) {
				out[k] = "[MASKED]"
				continue
			}
			out[k] = maskValueRecursive(item)
		}
		return out
	case []any:
		out := make([]any, len(val))
		for i, item := range val {
			out[i] = maskValueRecursive(item)
		}
		return out
	case string:
		return MaskEvidenceString(val)
	default:
		return val
	}
}

func extractKVKeyName(m map[string]any) string {
	rawKey, ok := m["key"]
	if !ok {
		return ""
	}
	s, ok := rawKey.(string)
	if !ok {
		return ""
	}
	return s
}

func normalizeKeyName(key string) string {
	var b strings.Builder
	for _, r := range strings.ToLower(strings.TrimSpace(key)) {
		if r == '_' || r == '-' || r == ' ' {
			continue
		}
		b.WriteRune(r)
	}
	return b.String()
}

func maskPublicIPv4Token(token string) string {
	ipPart := token
	suffix := ""
	if idx := strings.IndexByte(token, '/'); idx != -1 {
		ipPart = token[:idx]
		suffix = token[idx:]
	}
	addr, err := netip.ParseAddr(ipPart)
	if err != nil || !addr.Is4() {
		return token
	}
	if addr.IsPrivate() || addr.IsLoopback() || addr.IsLinkLocalUnicast() || addr.IsUnspecified() {
		return token
	}
	return "[MASKED_PUBLIC_IP]" + suffix
}
