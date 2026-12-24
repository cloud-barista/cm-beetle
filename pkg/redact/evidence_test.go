package redact

import (
	"strings"
	"testing"
)

func TestMaskJSONBytes_EvidenceSanitization(t *testing.T) {
	input := []byte(`{
		"fingerprint": "sha256:9f8a1234abcd5678",
		"sshFingerprint": "SHA256:secretsshfp",
		"adminUserPassword": "SuperSecretPassword!",
		"publicIp": "203.0.113.42",
		"privateCidr": "10.0.1.0/24",
		"notes": "ssh admin@example.com with Bearer mytoken123"
	}`)

	maskedBytes, err := MaskJSONBytes(input)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	masked := string(maskedBytes)

	for _, want := range []string{
		`"fingerprint":"sha256:9f8a1234abcd5678"`,
		`"sshFingerprint":"[MASKED]"`,
		`"adminUserPassword":"[MASKED]"`,
		"[MASKED_PUBLIC_IP]",
		"10.0.1.0/24",
		"[MASKED_EMAIL]",
	} {
		if !strings.Contains(masked, want) {
			t.Errorf("expected masked output to contain %q, got %s", want, masked)
		}
	}
	for _, forbid := range []string{"SuperSecretPassword!", "mytoken123"} {
		if strings.Contains(masked, forbid) {
			t.Errorf("expected masked output not to contain %q, got %s", forbid, masked)
		}
	}
}

func TestIsSensitiveFieldKey(t *testing.T) {
	if !IsSensitiveFieldKey("adminUserPassword") {
		t.Errorf("expected adminUserPassword to be sensitive")
	}
	if !IsSensitiveFieldKey("ssh_fingerprint") {
		t.Errorf("expected ssh_fingerprint to be sensitive")
	}
	if IsSensitiveFieldKey("fingerprint") {
		t.Errorf("expected fingerprint not to be sensitive")
	}
	if IsSensitiveFieldKey("region") {
		t.Errorf("expected region not to be sensitive")
	}
}
