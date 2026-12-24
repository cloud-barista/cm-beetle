package artifact

import (
	"encoding/json"
	"fmt"

	"github.com/cloud-barista/cm-beetle/pkg/redact"
)

// CurrentMaskingVersion tracks the rule version applied during archive and testing evidence sanitization.
const CurrentMaskingVersion = "v1"

// MaskJSONBytes recursively sanitizes JSON keys and string values, failing closed on invalid JSON.
func MaskJSONBytes(raw []byte) ([]byte, error) {
	return redact.MaskJSONBytes(raw)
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
	return redact.MaskEvidenceString(s)
}
