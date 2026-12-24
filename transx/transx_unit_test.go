package transx

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

// mockPresignedS3Provider serves fixed presigned URL results with RequiredHeaders for unit tests.
type mockPresignedS3Provider struct {
	downloadURL     string
	requiredHeaders map[string]string
}

// GeneratePresignedURL returns the configured test server URL and headers.
func (m *mockPresignedS3Provider) GeneratePresignedURL(action, key string) (PresignedURLResult, error) {
	return PresignedURLResult{
		URL:             m.downloadURL,
		RequiredHeaders: m.requiredHeaders,
	}, nil
}

// ListObjects is unused in downloadObject header tests.
func (m *mockPresignedS3Provider) ListObjects(prefix string) ([]ObjectInfo, error) {
	return nil, nil
}

// GetBucket returns the mock bucket name.
func (m *mockPresignedS3Provider) GetBucket() string {
	return "mock-bucket"
}

func TestRsyncQuotingAndEndOfOptions(t *testing.T) {
	if got := shellQuote("it's $(id) & spaces"); got != "'it'\\''s $(id) & spaces'" {
		t.Errorf("Unexpected shellQuote output: %s", got)
	}

	srcLoc := DataLocation{
		StorageType: StorageTypeFilesystem,
		Path:        "-weird/dir with 'quotes'/$(id)",
		Filter: &FilterOption{
			Include: []string{"*.txt", "sub'dir/*"},
			Exclude: []string{"$(rm -rf)"},
		},
		Filesystem: &FilesystemAccess{
			AccessType: AccessTypeSSH,
			SSH: &SSHConfig{
				Host:     "10.0.0.1",
				Username: "user1",
			},
		},
	}
	dstLoc := DataLocation{
		StorageType: StorageTypeFilesystem,
		Path:        "/dst/path with space",
		Filesystem: &FilesystemAccess{
			AccessType: AccessTypeSSH,
			SSH: &SSHConfig{
				Host:     "10.0.0.2",
				Username: "user2",
			},
		},
	}

	execPush, err := NewRsyncExecutorWithMode(srcLoc, dstLoc, TransferModeSSHAgentFwdPush)
	if err != nil {
		t.Fatalf("NewRsyncExecutorWithMode(Push) failed: %v", err)
	}
	pushCmd := execPush.buildRemoteRsyncCommand(srcLoc, dstLoc, dstLoc.Filesystem.SSH)
	if !strings.Contains(pushCmd, "--include='sub'\\''dir/*'") {
		t.Errorf("Expected quoted include pattern in pushCmd: %s", pushCmd)
	}
	if !strings.Contains(pushCmd, "--exclude='$(rm -rf)'") {
		t.Errorf("Expected quoted exclude pattern in pushCmd: %s", pushCmd)
	}
	if !strings.Contains(pushCmd, "-- '-weird/dir with '\\''quotes'\\''/$(id)/' 'user2@10.0.0.2:/dst/path with space'") {
		t.Errorf("Expected -- and single-quoted src/dst in pushCmd: %s", pushCmd)
	}

	execPull, err := NewRsyncExecutorWithMode(srcLoc, dstLoc, TransferModeSSHAgentFwdPull)
	if err != nil {
		t.Fatalf("NewRsyncExecutorWithMode(Pull) failed: %v", err)
	}
	pullCmd := execPull.buildRemoteRsyncPullCommand(srcLoc, dstLoc, srcLoc.Filesystem.SSH)
	if !strings.Contains(pullCmd, "-- 'user1@10.0.0.1:-weird/dir with '\\''quotes'\\''/$(id)/' '/dst/path with space'") {
		t.Errorf("Expected -- and single-quoted src/dst in pullCmd: %s", pullCmd)
	}

	localSrc := DataLocation{
		StorageType: StorageTypeFilesystem,
		Path:        "-dash-src",
		Filesystem:  &FilesystemAccess{AccessType: AccessTypeLocal},
	}
	localDst := DataLocation{
		StorageType: StorageTypeFilesystem,
		Path:        "-dash-dst",
		Filesystem:  &FilesystemAccess{AccessType: AccessTypeLocal},
	}
	execLocal, err := NewRsyncExecutor(localSrc, localDst)
	if err != nil {
		t.Fatalf("NewRsyncExecutor(local) failed: %v", err)
	}
	localArgs, err := execLocal.buildLocalRsyncArgs(localSrc, localDst)
	if err != nil {
		t.Fatalf("buildLocalRsyncArgs(local) failed: %v", err)
	}
	if len(localArgs) < 3 || localArgs[len(localArgs)-3] != "--" || localArgs[len(localArgs)-2] != "-dash-src/" || localArgs[len(localArgs)-1] != "-dash-dst/" {
		t.Errorf("Expected '--' right before source/dest in localArgs, got %v", localArgs)
	}
}

func TestS3ExecutorDownloadObjectRequiredHeaders(t *testing.T) {
	transport, ok := s3TransferHTTPClient.Transport.(*http.Transport)
	if !ok || transport.ResponseHeaderTimeout != 60*time.Second {
		t.Fatalf("Expected s3TransferHTTPClient ResponseHeaderTimeout=60s, got %#v", s3TransferHTTPClient.Transport)
	}

	var receivedHeader string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet {
			t.Errorf("Expected GET request, got %s", r.Method)
		}
		receivedHeader = r.Header.Get("X-Ms-Version")
		_, _ = w.Write([]byte("downloaded-object-bytes"))
	}))
	defer srv.Close()

	tmpDir := t.TempDir()
	dstFile := filepath.Join(tmpDir, "object.bin")
	exec := NewS3Executor(&mockPresignedS3Provider{
		downloadURL:     srv.URL + "/object.bin",
		requiredHeaders: map[string]string{"x-ms-version": "2023-11-03"},
	}, TransferModePull)

	if err := exec.downloadObject("object.bin", dstFile); err != nil {
		t.Fatalf("downloadObject failed: %v", err)
	}
	if receivedHeader != "2023-11-03" {
		t.Errorf("Expected RequiredHeaders to be sent on GET, got %q", receivedHeader)
	}
	gotBytes, err := os.ReadFile(dstFile)
	if err != nil {
		t.Fatalf("Failed to read downloaded file: %v", err)
	}
	if string(gotBytes) != "downloaded-object-bytes" {
		t.Errorf("Downloaded file content mismatch: got %q", string(gotBytes))
	}
}

func TestSpiderProviderListObjectsPagination(t *testing.T) {
	t.Run("paginates with NextMarker", func(t *testing.T) {
		srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			marker := r.URL.Query().Get("marker")
			w.Header().Set("Content-Type", "application/xml")
			if marker == "" {
				_, _ = w.Write([]byte(`<ListBucketResult><Name>b</Name><IsTruncated>true</IsTruncated><NextMarker>page-2</NextMarker><Contents><Key>a.txt</Key><Size>1</Size></Contents></ListBucketResult>`))
				return
			}
			if marker == "page-2" {
				_, _ = w.Write([]byte(`<ListBucketResult><Name>b</Name><IsTruncated>false</IsTruncated><Contents><Key>b.txt</Key><Size>2</Size></Contents></ListBucketResult>`))
				return
			}
			t.Errorf("Unexpected marker %q", marker)
		}))
		defer srv.Close()

		p, err := NewSpiderProvider(&SpiderConfig{Endpoint: srv.URL, ConnectionName: "aws-conn"}, "b")
		if err != nil {
			t.Fatalf("NewSpiderProvider failed: %v", err)
		}
		objs, err := p.ListObjects("")
		if err != nil {
			t.Fatalf("ListObjects failed: %v", err)
		}
		if len(objs) != 2 || objs[0].Key != "a.txt" || objs[1].Key != "b.txt" {
			t.Errorf("Unexpected paginated objects: %+v", objs)
		}
	})

	t.Run("paginates using last object key when NextMarker omitted", func(t *testing.T) {
		srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			marker := r.URL.Query().Get("marker")
			w.Header().Set("Content-Type", "application/xml")
			if marker == "" {
				_, _ = w.Write([]byte(`<ListBucketResult><Name>b</Name><IsTruncated>true</IsTruncated><Contents><Key>k1</Key><Size>10</Size></Contents></ListBucketResult>`))
				return
			}
			if marker == "k1" {
				_, _ = w.Write([]byte(`<ListBucketResult><Name>b</Name><IsTruncated>false</IsTruncated><Contents><Key>k2</Key><Size>20</Size></Contents></ListBucketResult>`))
				return
			}
			t.Errorf("Unexpected fallback marker %q", marker)
		}))
		defer srv.Close()

		p, err := NewSpiderProvider(&SpiderConfig{Endpoint: srv.URL, ConnectionName: "aws-conn"}, "b")
		if err != nil {
			t.Fatalf("NewSpiderProvider failed: %v", err)
		}
		objs, err := p.ListObjects("k")
		if err != nil {
			t.Fatalf("ListObjects failed: %v", err)
		}
		if len(objs) != 2 || objs[0].Key != "k1" || objs[1].Key != "k2" {
			t.Errorf("Unexpected fallback-paginated objects: %+v", objs)
		}
	})

	t.Run("fails fast on truncated empty marker stall", func(t *testing.T) {
		srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			_, _ = w.Write([]byte(`<ListBucketResult><Name>b</Name><IsTruncated>true</IsTruncated></ListBucketResult>`))
		}))
		defer srv.Close()

		p, err := NewSpiderProvider(&SpiderConfig{Endpoint: srv.URL, ConnectionName: "aws-conn"}, "b")
		if err != nil {
			t.Fatalf("NewSpiderProvider failed: %v", err)
		}
		if _, err := p.ListObjects(""); err == nil || !strings.Contains(err.Error(), "marker did not advance") {
			t.Errorf("Expected marker stall error, got: %v", err)
		}
	})
}

func TestTumblebugProviderListObjectsTruncated(t *testing.T) {
	truncated := false
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = fmt.Fprintf(w, `{"isTruncated":%t,"contents":[{"key":"dir/a.txt","size":10},{"key":"other/b.txt","size":20}]}`, truncated)
	}))
	defer srv.Close()

	p, err := NewTumblebugProvider(&TumblebugConfig{Endpoint: srv.URL, NsId: "ns1", OsId: "os1"})
	if err != nil {
		t.Fatalf("NewTumblebugProvider failed: %v", err)
	}

	objs, err := p.ListObjects("dir/")
	if err != nil {
		t.Fatalf("ListObjects failed: %v", err)
	}
	if len(objs) != 1 || objs[0].Key != "dir/a.txt" {
		t.Errorf("Expected filtered key dir/a.txt, got %+v", objs)
	}

	truncated = true
	if _, err := p.ListObjects(""); err == nil || !strings.Contains(err.Error(), "truncated") {
		t.Errorf("Expected truncated error, got: %v", err)
	}
}

func TestSSHValidationRejectsUnsafeInputs(t *testing.T) {
	badInputs := []struct {
		name  string
		value string
	}{
		{"leading dash", "-oProxyCommand='id'"},
		{"space", "host name"},
		{"single quote", "host'name"},
		{"double quote", `host"name`},
		{"newline", "host\nname"},
		{"carriage return", "host\rname"},
		{"null byte", "host\x00name"},
		{"semicolon", "host;id"},
		{"pipe", "host|id"},
		{"ampersand", "host&id"},
		{"dollar", "$(id)"},
		{"backtick", "`id`"},
		{"parens", "host(a)"},
		{"redirect", "host>out"},
	}

	for _, tc := range badInputs {
		if err := validateSSHHost(tc.value); err == nil {
			t.Errorf("validateSSHHost(%s) expected error for %q", tc.name, tc.value)
		}
		if err := validateSSHUsername(tc.value); err == nil {
			t.Errorf("validateSSHUsername(%s) expected error for %q", tc.name, tc.value)
		}
		if err := validatePrivateKeyPath(tc.value); err == nil {
			t.Errorf("validatePrivateKeyPath(%s) expected error for %q", tc.name, tc.value)
		}
	}

	if err := validateSSHHost(""); err == nil {
		t.Errorf("validateSSHHost expected error for empty string")
	}
	if err := validateSSHUsername(""); err == nil {
		t.Errorf("validateSSHUsername expected error for empty string")
	}
	for _, traversal := range []string{"../id_rsa", "/home/user/../secret", "keys/../../id_rsa"} {
		if err := validatePrivateKeyPath(traversal); err == nil {
			t.Errorf("validatePrivateKeyPath expected error for traversal %q", traversal)
		}
	}

	if err := validateSSHHost("10.0.0.1:2222"); err != nil {
		t.Errorf("validateSSHHost rejected valid host: %v", err)
	}
	if err := validateSSHUsername("ec2-user"); err != nil {
		t.Errorf("validateSSHUsername rejected valid username: %v", err)
	}
	if err := validatePrivateKeyPath("/home/user/.ssh/id_rsa"); err != nil {
		t.Errorf("validatePrivateKeyPath rejected valid path: %v", err)
	}

	model := DataMigrationModel{
		Source: DataLocation{
			StorageType: StorageTypeFilesystem,
			Path:        "/data",
			Filesystem: &FilesystemAccess{
				AccessType: AccessTypeSSH,
				SSH: &SSHConfig{
					Host:           "10.0.0.1",
					Username:       "ubuntu",
					PrivateKeyPath: "/dev/null -oProxyCommand='touch /tmp/pwned'",
				},
			},
		},
		Destination: DataLocation{
			StorageType: StorageTypeFilesystem,
			Path:        "/dst",
			Filesystem:  &FilesystemAccess{AccessType: AccessTypeLocal},
		},
	}
	if err := Validate(model); err == nil {
		t.Errorf("Validate expected error for injected privateKeyPath")
	}
}

func TestBuildLocalRsyncArgsPrivateKeyPathIsolation(t *testing.T) {
	dstLoc := DataLocation{
		StorageType: StorageTypeFilesystem,
		Path:        "/dst",
		Filesystem:  &FilesystemAccess{AccessType: AccessTypeLocal},
	}

	maliciousSrc := DataLocation{
		StorageType: StorageTypeFilesystem,
		Path:        "/src",
		Filesystem: &FilesystemAccess{
			AccessType: AccessTypeSSH,
			SSH: &SSHConfig{
				Host:           "10.0.0.1",
				Username:       "ubuntu",
				PrivateKeyPath: "/dev/null -oProxyCommand='id'",
			},
		},
	}
	execBad, err := NewRsyncExecutor(maliciousSrc, dstLoc)
	if err != nil {
		t.Fatalf("NewRsyncExecutor failed: %v", err)
	}
	defer execBad.cleanupTempKeyFile()
	if _, err := execBad.buildLocalRsyncArgs(maliciousSrc, dstLoc); err == nil {
		t.Fatalf("Expected buildLocalRsyncArgs to reject malicious PrivateKeyPath")
	}

	tmpDir := t.TempDir()
	keyFile := filepath.Join(tmpDir, "test_key.pem")
	keyContent := "-----BEGIN TEST KEY-----\nfake-key-body\n-----END TEST KEY-----\n"
	if err := os.WriteFile(keyFile, []byte(keyContent), 0600); err != nil {
		t.Fatalf("Failed to write temp key file: %v", err)
	}

	validSrc := DataLocation{
		StorageType: StorageTypeFilesystem,
		Path:        "/src",
		Filesystem: &FilesystemAccess{
			AccessType: AccessTypeSSH,
			SSH: &SSHConfig{
				Host:           "10.0.0.1",
				Username:       "ubuntu",
				PrivateKeyPath: keyFile,
			},
		},
	}
	execGood, err := NewRsyncExecutor(validSrc, dstLoc)
	if err != nil {
		t.Fatalf("NewRsyncExecutor failed: %v", err)
	}
	defer execGood.cleanupTempKeyFile()

	args, err := execGood.buildLocalRsyncArgs(validSrc, dstLoc)
	if err != nil {
		t.Fatalf("buildLocalRsyncArgs failed for valid key file: %v", err)
	}

	var sshCmd string
	for i := 0; i < len(args)-1; i++ {
		if args[i] == "-e" {
			sshCmd = args[i+1]
			break
		}
	}
	if sshCmd == "" {
		t.Fatalf("Expected -e ssh command in args: %v", args)
	}
	if strings.Contains(sshCmd, keyFile) {
		t.Errorf("Expected raw PrivateKeyPath not to appear in sshCmd: %s", sshCmd)
	}
	if execGood.tempKeyFile == "" || !strings.Contains(sshCmd, "-i "+execGood.tempKeyFile) {
		t.Errorf("Expected sshCmd to use tempKeyFile %q, got %q", execGood.tempKeyFile, sshCmd)
	}
	loaded, err := os.ReadFile(execGood.tempKeyFile)
	if err != nil {
		t.Fatalf("Failed to read generated tempKeyFile: %v", err)
	}
	if string(loaded) != keyContent {
		t.Errorf("Temp key content mismatch: got %q", string(loaded))
	}
}
