package artifact

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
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
	require.NoError(t, err)
	masked := string(maskedBytes)

	// Sensitive values must never remain in plaintext.
	assert.NotContains(t, masked, "SuperSecretPassword!")
	assert.NotContains(t, masked, "AKIA1234567890ABCDEF")
	assert.NotContains(t, masked, "pgpass99")
	assert.NotContains(t, masked, "203.0.113.42")
	assert.NotContains(t, masked, "admin@example.com")
	assert.NotContains(t, masked, "user:pw123")
	assert.NotContains(t, masked, "mytoken123")
	assert.NotContains(t, masked, "abc123")

	// Non-sensitive topology and private CIDRs must be preserved.
	assert.Contains(t, masked, "ap-northeast-2")
	assert.Contains(t, masked, "10.0.1.0/24")
	assert.Contains(t, masked, "127.0.0.1")
	assert.Contains(t, masked, "[MASKED_PUBLIC_IP]")
	assert.Contains(t, masked, "[MASKED_EMAIL]")
	assert.Contains(t, masked, "[MASKED PEM]")
}

func TestMaskJSONBytes_FailClose(t *testing.T) {
	_, err := MaskJSONBytes([]byte(`{invalid-json`))
	require.Error(t, err)

	_, err = MaskJSONBytes(nil)
	require.Error(t, err)
}

func TestMaskJSONBytes_PreservesIssueFingerprintMasksSSHFingerprint(t *testing.T) {
	input := []byte(`{
		"fingerprint": "sha256:9f8a1234abcd5678",
		"sshFingerprint": "SHA256:secretsshfp",
		"keyFingerprint": "aa:bb:cc"
	}`)

	maskedBytes, err := MaskJSONBytes(input)
	require.NoError(t, err)
	masked := string(maskedBytes)

	assert.Contains(t, masked, `"fingerprint":"sha256:9f8a1234abcd5678"`)
	assert.Contains(t, masked, `"sshFingerprint":"[MASKED]"`)
	assert.Contains(t, masked, `"keyFingerprint":"[MASKED]"`)
}
