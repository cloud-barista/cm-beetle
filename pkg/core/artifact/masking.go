package artifact

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/netip"
	"regexp"
	"strings"
)

// CurrentMaskingVersion tracks the rule version applied during archive and testing evidence sanitization.
const CurrentMaskingVersion = "v1"

var sensitiveKeyTokens = map[string]struct{}{
	"password":         {},
	"passwd":           {},
	"passphrase":       {},
	"adminuserpassword": {},
	"masteruserpassword": {},
	"nodeuserpassword": {},
	"vmuserpasswd":     {},
	"secret":           {},
	"secretaccesskey":  {},
	"accesskeyid":      {},
	"token":            {},
	"accesstoken":      {},
	"refreshtoken":     {},
	"apikey":           {},
	"clientsecret":     {},
	"privatekey":       {},
	"privatekeypath":   {},
	"publickey":        {},
	"hostkey":            {},
	"sshfingerprint":     {},
	"keyfingerprint":     {},
	"hostkeyfingerprint": {},
	"certfingerprint":    {},
	"cacertificate":      {},
	"certificate":      {},
	"pem":              {},
	"encryptionkeyid":  {},
	"credential":       {},
	"connectionstring": {},
	"dsn":              {},
	"adminusername":    {},
	"masterusername":   {},
	"nodeusername":     {},
	"verifiedusername": {},
	"username":         {},
}

var (
	pemRegex       = regexp.MustCompile(`(?s)-----BEGIN [A-Z0-9_\- ]+-----.*?-----END [A-Z0-9_\- ]+-----`)
	bearerRegex    = regexp.MustCompile(`(?i)(bearer\s+)[A-Za-z0-9\-\._~\+\/]+=*`)
	inlineKVRegex  = regexp.MustCompile(`(?i)\b(password|passwd|passphrase|secret|token|private_?key|api_?key|access_?key|credential)[=:]\s*([^\s,;&"'}\]]+)`)
	urlCredsRegex  = regexp.MustCompile(`([a-zA-Z][a-zA-Z0-9+.\-]*://)([^/\s:@]+:[^/\s@]+)(@)`)
	awsKeyRegex    = regexp.MustCompile(`\bAKIA[0-9A-Z]{16}\b`)
	emailRegex     = regexp.MustCompile(`[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}`)
	ipv4CidrRegex  = regexp.MustCompile(`\b(?:\d{1,3}\.){3}\d{1,3}(?:/\d{1,2})?\b`)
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

// MaskArtifactForArchive sanitizes a RawArtifact into a JSON envelope ready for archive persistence.
func MaskArtifactForArchive(art RawArtifact) ([]byte, error) {
	raw, err := json.Marshal(art)
	if err != nil {
		return nil, fmt.Errorf("failed to marshal artifact for masking: %w", err)
	}
	return MaskJSONBytes(raw)
}

// MaskString sanitizes credentials, tokens, PEM blocks, emails, and public IPv4 addresses in plain text.
func MaskString(s string) string {
	if s == "" {
		return ""
	}
	res := pemRegex.ReplaceAllString(s, "[MASKED PEM]")
	res = bearerRegex.ReplaceAllString(res, "${1}********")
	res = urlCredsRegex.ReplaceAllString(res, "${1}[MASKED]${3}")
	res = awsKeyRegex.ReplaceAllString(res, "[MASKED_KEY]")
	res = inlineKVRegex.ReplaceAllString(res, "${1}=********")
	res = emailRegex.ReplaceAllString(res, "[MASKED_EMAIL]")
	res = ipv4CidrRegex.ReplaceAllStringFunc(res, maskPublicIPv4Token)
	return res
}

func maskValueRecursive(v any) any {
	switch val := v.(type) {
	case map[string]any:
		out := make(map[string]any, len(val))
		kvName := extractKVKeyName(val)
		for k, item := range val {
			if isSensitiveFieldKey(k) {
				out[k] = "[MASKED]"
				continue
			}
			if kvName != "" && strings.EqualFold(k, "value") && isSensitiveFieldKey(kvName) {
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
		return MaskString(val)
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

func isSensitiveFieldKey(key string) bool {
	norm := normalizeKeyName(key)
	if norm == "" {
		return false
	}
	if _, exact := sensitiveKeyTokens[norm]; exact {
		return true
	}
	for _, sub := range []string{"password", "passwd", "passphrase", "secret", "privatekey", "accesskey", "apikey", "token"} {
		if strings.Contains(norm, sub) {
			return true
		}
	}
	return false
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
