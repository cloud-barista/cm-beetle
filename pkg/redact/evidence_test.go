package redact

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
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
	require.NoError(t, err)
	masked := string(maskedBytes)

	assert.Contains(t, masked, `"fingerprint":"sha256:9f8a1234abcd5678"`)
	assert.Contains(t, masked, `"sshFingerprint":"[MASKED]"`)
	assert.Contains(t, masked, `"adminUserPassword":"[MASKED]"`)
	assert.Contains(t, masked, "[MASKED_PUBLIC_IP]")
	assert.Contains(t, masked, "10.0.1.0/24")
	assert.Contains(t, masked, "[MASKED_EMAIL]")
	assert.NotContains(t, masked, "SuperSecretPassword!")
	assert.NotContains(t, masked, "mytoken123")
}

func TestIsSensitiveFieldKey(t *testing.T) {
	assert.True(t, IsSensitiveFieldKey("adminUserPassword"))
	assert.True(t, IsSensitiveFieldKey("ssh_fingerprint"))
	assert.False(t, IsSensitiveFieldKey("fingerprint"))
	assert.False(t, IsSensitiveFieldKey("region"))
}
