package artifact

import (
	"strings"
	"testing"
)

func TestMaskJSONBytes_SecretsAndPublicIPs(t *testing.T) {
	input := []byte(`{
		"adminUserName": "ubuntu",
		"adminUserPassword": "SuperSecretPassword!",
		"nested": {
			"secretAccessKey": "AKIA1234567890ABCDEF",
			"keyValueList": [
				{"key": "db_password", "value": "pgpass99"},
				{"key": "region", "value": "ap-northeast-2"}
			]
		},
		"privateCidr": "10.0.1.0/24",
		"loopbackIp": "127.0.0.1",
		"publicIp": "203.0.113.42",
		"description": "ssh admin@example.com with https://user:pw123@git.example.com/repo and Bearer mytoken123",
		"pem": "raw-pem-value",
		"notes": "-----BEGIN PRIVATE KEY-----\nabc123\n-----END PRIVATE KEY-----"
	}`)

	maskedBytes, err := MaskJSONBytes(input)
	if err != nil {
		t.Fatalf("MaskJSONBytes failed: %v", err)
	}
	masked := string(maskedBytes)

	// Sensitive values must never remain in plaintext.
	for _, secret := range []string{
		"SuperSecretPassword!",
		"AKIA1234567890ABCDEF",
		"pgpass99",
		"203.0.113.42",
		"admin@example.com",
		"user:pw123",
		"mytoken123",
		"abc123",
	} {
		if strings.Contains(masked, secret) {
			t.Errorf("masked output should not contain %q", secret)
		}
	}

	// Non-sensitive topology and private CIDRs must be preserved.
	for _, expected := range []string{
		"ap-northeast-2",
		"10.0.1.0/24",
		"127.0.0.1",
		"[MASKED_PUBLIC_IP]",
		"[MASKED_EMAIL]",
		"[MASKED PEM]",
	} {
		if !strings.Contains(masked, expected) {
			t.Errorf("masked output should contain %q", expected)
		}
	}
}

func TestMaskJSONBytes_FailClose(t *testing.T) {
	if _, err := MaskJSONBytes([]byte(`{invalid-json`)); err == nil {
		t.Fatalf("expected error for invalid JSON, got nil")
	}

	if _, err := MaskJSONBytes(nil); err == nil {
		t.Fatalf("expected error for nil input, got nil")
	}
}

func TestMaskJSONBytes_PreservesIssueFingerprintMasksSSHFingerprint(t *testing.T) {
	input := []byte(`{
		"fingerprint": "sha256:9f8a1234abcd5678",
		"sshFingerprint": "SHA256:secretsshfp",
		"keyFingerprint": "aa:bb:cc"
	}`)

	maskedBytes, err := MaskJSONBytes(input)
	if err != nil {
		t.Fatalf("MaskJSONBytes failed: %v", err)
	}
	masked := string(maskedBytes)

	for _, expected := range []string{
		`"fingerprint":"sha256:9f8a1234abcd5678"`,
		`"sshFingerprint":"[MASKED]"`,
		`"keyFingerprint":"[MASKED]"`,
	} {
		if !strings.Contains(masked, expected) {
			t.Errorf("masked output should contain %q", expected)
		}
	}
}
