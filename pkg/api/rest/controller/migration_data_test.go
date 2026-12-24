package controller

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/cloud-barista/cm-beetle/pkg/api/rest/model"
	"github.com/cloud-barista/cm-beetle/transx"
	"github.com/labstack/echo/v4"
)

func TestDecryptErrorMessage(t *testing.T) {
	tests := []struct {
		name string
		err  error
		want string
	}{
		{name: "Direct ErrKeyNotFound", err: transx.ErrKeyNotFound, want: "Encryption key not found or already used"},
		{name: "Wrapped ErrKeyNotFound", err: fmt.Errorf("lookup: %w", transx.ErrKeyNotFound), want: "Encryption key not found or already used"},
		{name: "Direct ErrKeyExpired", err: transx.ErrKeyExpired, want: "Encryption key has expired"},
		{name: "Wrapped ErrKeyExpired", err: fmt.Errorf("expired: %w", transx.ErrKeyExpired), want: "Encryption key has expired"},
		{name: "Direct ErrKeyMismatch", err: transx.ErrKeyMismatch, want: "Encryption key ID mismatch"},
		{name: "Wrapped ErrKeyMismatch", err: fmt.Errorf("%w: expected a, got b", transx.ErrKeyMismatch), want: "Encryption key ID mismatch"},
		{name: "Other error", err: errors.New("bad ciphertext"), want: "Decryption failed"},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := decryptErrorMessage(tt.err); got != tt.want {
				t.Errorf("decryptErrorMessage() = %q, want %q", got, tt.want)
			}
		})
	}
}

func TestMigrateDataRejectsPrivateKeyPath(t *testing.T) {
	e := echo.New()

	cases := []struct {
		name string
		body string
	}{
		{
			name: "source privateKeyPath injection",
			body: `{
				"source": {
					"storageType": "filesystem",
					"path": "/data",
					"filesystem": {
						"accessType": "ssh",
						"ssh": {
							"host": "10.0.0.1",
							"username": "ubuntu",
							"privateKeyPath": "-oProxyCommand='id'"
						}
					}
				},
				"destination": {
					"storageType": "filesystem",
					"path": "/dst",
					"filesystem": {
						"accessType": "ssh",
						"ssh": {
							"host": "10.0.0.2",
							"username": "ubuntu",
							"privateKey": "dummy"
						}
					}
				}
			}`,
		},
		{
			name: "source privateKeyPath valid path rejected over API",
			body: `{
				"source": {
					"storageType": "filesystem",
					"path": "/data",
					"filesystem": {
						"accessType": "ssh",
						"ssh": {
							"host": "10.0.0.1",
							"username": "ubuntu",
							"privateKeyPath": "/home/ubuntu/.ssh/id_rsa"
						}
					}
				},
				"destination": {
					"storageType": "filesystem",
					"path": "/dst",
					"filesystem": {
						"accessType": "ssh",
						"ssh": {
							"host": "10.0.0.2",
							"username": "ubuntu",
							"privateKey": "dummy"
						}
					}
				}
			}`,
		},
		{
			name: "destination privateKeyPath rejected over API",
			body: `{
				"source": {
					"storageType": "filesystem",
					"path": "/data",
					"filesystem": {
						"accessType": "ssh",
						"ssh": {
							"host": "10.0.0.1",
							"username": "ubuntu",
							"privateKey": "dummy"
						}
					}
				},
				"destination": {
					"storageType": "filesystem",
					"path": "/dst",
					"filesystem": {
						"accessType": "ssh",
						"ssh": {
							"host": "10.0.0.2",
							"username": "ubuntu",
							"privateKeyPath": "/home/ubuntu/.ssh/id_rsa"
						}
					}
				}
			}`,
		},
		{
			name: "destination privateKeyPath injection",
			body: `{
				"source": {
					"storageType": "filesystem",
					"path": "/data",
					"filesystem": {
						"accessType": "ssh",
						"ssh": {
							"host": "10.0.0.1",
							"username": "ubuntu",
							"privateKey": "dummy"
						}
					}
				},
				"destination": {
					"storageType": "filesystem",
					"path": "/dst",
					"filesystem": {
						"accessType": "ssh",
						"ssh": {
							"host": "10.0.0.2",
							"username": "ubuntu",
							"privateKeyPath": "-oProxyCommand='touch /tmp/pwned'"
						}
					}
				}
			}`,
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			req := httptest.NewRequest(http.MethodPost, "/beetle/migration/data", bytes.NewBufferString(tc.body))
			req.Header.Set(echo.HeaderContentType, echo.MIMEApplicationJSON)
			rec := httptest.NewRecorder()
			c := e.NewContext(req, rec)

			if err := MigrateData(c); err != nil {
				t.Fatalf("MigrateData returned unexpected error: %v", err)
			}
			if rec.Code != http.StatusBadRequest {
				t.Fatalf("expected HTTP 400, got %d (body: %s)", rec.Code, rec.Body.String())
			}

			var resp model.ApiResponse[any]
			if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
				t.Fatalf("failed to decode response JSON: %v", err)
			}
			if resp.Success {
				t.Errorf("expected success=false, got true")
			}
			if strings.Contains(tc.name, "injection") {
				return
			}
			want := "SSH privateKeyPath is not allowed over API; provide privateKey content instead"
			if resp.Error != want {
				t.Errorf("expected error %q, got %q", want, resp.Error)
			}
		})
	}
}
