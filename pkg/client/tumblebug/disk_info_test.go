package tbclient

import (
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"testing"

	tbmodel "github.com/cloud-barista/cb-tumblebug/src/core/model"
	"github.com/cloud-barista/cm-beetle/pkg/ratelimit"
)

func TestReadDiskSupport(t *testing.T) {
	t.Run("200 OK decodes supports and forwards non-empty query params", func(t *testing.T) {
		cli := newLoopbackTestClient(t, func(w http.ResponseWriter, r *http.Request) {
			if r.Method != http.MethodGet {
				t.Errorf("got method %q, want %q", r.Method, http.MethodGet)
			}
			if r.URL.Path != "/disk/support" {
				t.Errorf("got path %q, want %q", r.URL.Path, "/disk/support")
			}
			if got := r.URL.Query().Get("providerName"); got != "aws" {
				t.Errorf("got providerName %q, want %q", got, "aws")
			}
			if got := r.URL.Query().Get("regionName"); got != "ap-northeast-2" {
				t.Errorf("got regionName %q, want %q", got, "ap-northeast-2")
			}
			if got := r.URL.Query().Get("view"); got != "available" {
				t.Errorf("got view %q, want %q", got, "available")
			}

			w.Header().Set("Content-Type", "application/json")
			_ = json.NewEncoder(w).Encode(tbmodel.DiskSupportResponse{
				ResourceType: "dataDisk",
				View:         "available",
				RegionName:   "ap-northeast-2",
				Supports: map[string]tbmodel.DiskCSPSupportInfo{
					"aws": {
						Supported:           true,
						RootDiskSelectable:  true,
						DataDiskSelectable:  true,
						DefaultRootDiskType: "gp3",
						DefaultDataDiskType: "gp3",
					},
				},
			})
		})

		resp, err := cli.NewSession().ReadDiskSupport("aws", "ap-northeast-2", "available")
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if !resp.Supports["aws"].Supported {
			t.Errorf("expected Supports[aws].Supported to be true")
		}
		if resp.Supports["aws"].DefaultRootDiskType != "gp3" {
			t.Errorf("got DefaultRootDiskType %q, want %q", resp.Supports["aws"].DefaultRootDiskType, "gp3")
		}
	})

	t.Run("omits empty query parameters", func(t *testing.T) {
		cli := newLoopbackTestClient(t, func(w http.ResponseWriter, r *http.Request) {
			if r.URL.RawQuery != "" {
				t.Errorf("expected empty RawQuery, got %q", r.URL.RawQuery)
			}
			w.Header().Set("Content-Type", "application/json")
			_ = json.NewEncoder(w).Encode(tbmodel.DiskSupportResponse{Supports: map[string]tbmodel.DiskCSPSupportInfo{}})
		})

		_, err := cli.NewSession().ReadDiskSupport("", " ", "")
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
	})

	t.Run("404 returns version guidance error", func(t *testing.T) {
		cli := newLoopbackTestClient(t, func(w http.ResponseWriter, r *http.Request) {
			w.WriteHeader(http.StatusNotFound)
			_, _ = w.Write([]byte(`{"message":"not found"}`))
		})

		_, err := cli.NewSession().ReadDiskSupport("aws", "", "")
		if err == nil {
			t.Fatalf("expected error, got nil")
		}
		if !strings.Contains(err.Error(), "CB-Tumblebug >= v0.14.0") {
			t.Errorf("expected error to contain %q, got %q", "CB-Tumblebug >= v0.14.0", err.Error())
		}
	})

	t.Run("429 returns ratelimit.ErrLimited", func(t *testing.T) {
		cli := newLoopbackTestClient(t, func(w http.ResponseWriter, r *http.Request) {
			w.WriteHeader(http.StatusTooManyRequests)
		})

		_, err := cli.NewSession().ReadDiskSupport("aws", "", "")
		if err == nil {
			t.Fatalf("expected error, got nil")
		}
		var limitedErr *ratelimit.ErrLimited
		if !errors.As(err, &limitedErr) {
			t.Errorf("expected *ratelimit.ErrLimited, got %v", err)
		}
	})
}

func TestReadSpecDiskOptions(t *testing.T) {
	t.Run("validates empty nsId or specId before request", func(t *testing.T) {
		cli := newLoopbackTestClient(t, func(w http.ResponseWriter, r *http.Request) {
			t.Fatal("should not send HTTP request on empty arguments")
		})

		_, err := cli.NewSession().ReadSpecDiskOptions("", "aws+t3.medium", "", "", "")
		if err == nil {
			t.Fatalf("expected error, got nil")
		}
		if !strings.Contains(err.Error(), "nsId") {
			t.Errorf("expected error to contain %q, got %q", "nsId", err.Error())
		}

		_, err = cli.NewSession().ReadSpecDiskOptions("system", " ", "", "", "")
		if err == nil {
			t.Fatalf("expected error, got nil")
		}
		if !strings.Contains(err.Error(), "specId") {
			t.Errorf("expected error to contain %q, got %q", "specId", err.Error())
		}
	})

	t.Run("200 OK decodes spec disk options and forwards query params", func(t *testing.T) {
		cli := newLoopbackTestClient(t, func(w http.ResponseWriter, r *http.Request) {
			if r.Method != http.MethodGet {
				t.Errorf("got method %q, want %q", r.Method, http.MethodGet)
			}
			if r.URL.Path != "/ns/system/resources/spec/aws+ap-northeast-2+t3.medium/diskOptions" {
				t.Errorf("got path %q, want %q", r.URL.Path, "/ns/system/resources/spec/aws+ap-northeast-2+t3.medium/diskOptions")
			}
			if got := r.URL.Query().Get("imageId"); got != "aws+ap-northeast-2+ubuntu-22.04" {
				t.Errorf("got imageId %q, want %q", got, "aws+ap-northeast-2+ubuntu-22.04")
			}
			if got := r.URL.Query().Get("osType"); got != "ubuntu 22.04" {
				t.Errorf("got osType %q, want %q", got, "ubuntu 22.04")
			}
			if got := r.URL.Query().Get("view"); got != "all" {
				t.Errorf("got view %q, want %q", got, "all")
			}

			w.Header().Set("Content-Type", "application/json")
			_ = json.NewEncoder(w).Encode(tbmodel.SpecDiskOptionsResponse{
				SpecId:                 "aws+ap-northeast-2+t3.medium",
				ProviderName:           "aws",
				RegionName:             "ap-northeast-2",
				CspSpecName:            "t3.medium",
				ImageMinRootDiskSizeGB: 8,
				DiskCSPSupportInfo: tbmodel.DiskCSPSupportInfo{
					Supported:           true,
					RootDiskSelectable:  true,
					DataDiskSelectable:  true,
					DefaultRootDiskType: "gp3",
					DefaultDataDiskType: "gp3",
				},
			})
		})

		resp, err := cli.NewSession().ReadSpecDiskOptions("system", "aws+ap-northeast-2+t3.medium", "aws+ap-northeast-2+ubuntu-22.04", "ubuntu 22.04", "all")
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if resp.ProviderName != "aws" {
			t.Errorf("got ProviderName %q, want %q", resp.ProviderName, "aws")
		}
		if resp.ImageMinRootDiskSizeGB != 8 {
			t.Errorf("got ImageMinRootDiskSizeGB %d, want 8", resp.ImageMinRootDiskSizeGB)
		}
		if !resp.RootDiskSelectable {
			t.Errorf("expected RootDiskSelectable to be true")
		}
	})

	t.Run("404 and 429 error handling", func(t *testing.T) {
		cli := newLoopbackTestClient(t, func(w http.ResponseWriter, r *http.Request) {
			w.WriteHeader(http.StatusNotFound)
			_, _ = w.Write([]byte(`{"message":"spec not found"}`))
		})
		_, err := cli.NewSession().ReadSpecDiskOptions("system", "missing", "", "", "")
		if err == nil {
			t.Fatalf("expected error, got nil")
		}
		if !strings.Contains(err.Error(), "CB-Tumblebug >= v0.14.0") {
			t.Errorf("expected error to contain %q, got %q", "CB-Tumblebug >= v0.14.0", err.Error())
		}

		cli429 := newLoopbackTestClient(t, func(w http.ResponseWriter, r *http.Request) {
			w.WriteHeader(http.StatusTooManyRequests)
		})
		_, err = cli429.NewSession().ReadSpecDiskOptions("system", "aws+t3.medium", "", "", "")
		if err == nil {
			t.Fatalf("expected error, got nil")
		}
		var limitedErr *ratelimit.ErrLimited
		if !errors.As(err, &limitedErr) {
			t.Errorf("expected *ratelimit.ErrLimited, got %v", err)
		}
	})
}
