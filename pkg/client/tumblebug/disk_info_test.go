package tbclient

import (
	"encoding/json"
	"errors"
	"net/http"
	"testing"

	tbmodel "github.com/cloud-barista/cb-tumblebug/src/core/model"
	"github.com/cloud-barista/cm-beetle/pkg/ratelimit"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestReadDiskSupport(t *testing.T) {
	t.Run("200 OK decodes supports and forwards non-empty query params", func(t *testing.T) {
		cli := newLoopbackTestClient(t, func(w http.ResponseWriter, r *http.Request) {
			assert.Equal(t, http.MethodGet, r.Method)
			assert.Equal(t, "/disk/support", r.URL.Path)
			assert.Equal(t, "aws", r.URL.Query().Get("providerName"))
			assert.Equal(t, "ap-northeast-2", r.URL.Query().Get("regionName"))
			assert.Equal(t, "available", r.URL.Query().Get("view"))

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
		require.NoError(t, err)
		assert.True(t, resp.Supports["aws"].Supported)
		assert.Equal(t, "gp3", resp.Supports["aws"].DefaultRootDiskType)
	})

	t.Run("omits empty query parameters", func(t *testing.T) {
		cli := newLoopbackTestClient(t, func(w http.ResponseWriter, r *http.Request) {
			assert.Empty(t, r.URL.RawQuery)
			w.Header().Set("Content-Type", "application/json")
			_ = json.NewEncoder(w).Encode(tbmodel.DiskSupportResponse{Supports: map[string]tbmodel.DiskCSPSupportInfo{}})
		})

		_, err := cli.NewSession().ReadDiskSupport("", " ", "")
		require.NoError(t, err)
	})

	t.Run("404 returns version guidance error", func(t *testing.T) {
		cli := newLoopbackTestClient(t, func(w http.ResponseWriter, r *http.Request) {
			w.WriteHeader(http.StatusNotFound)
			_, _ = w.Write([]byte(`{"message":"not found"}`))
		})

		_, err := cli.NewSession().ReadDiskSupport("aws", "", "")
		require.Error(t, err)
		assert.Contains(t, err.Error(), "CB-Tumblebug >= v0.14.0")
	})

	t.Run("429 returns ratelimit.ErrLimited", func(t *testing.T) {
		cli := newLoopbackTestClient(t, func(w http.ResponseWriter, r *http.Request) {
			w.WriteHeader(http.StatusTooManyRequests)
		})

		_, err := cli.NewSession().ReadDiskSupport("aws", "", "")
		require.Error(t, err)
		var limitedErr *ratelimit.ErrLimited
		assert.True(t, errors.As(err, &limitedErr))
	})
}

func TestReadSpecDiskOptions(t *testing.T) {
	t.Run("validates empty nsId or specId before request", func(t *testing.T) {
		cli := newLoopbackTestClient(t, func(w http.ResponseWriter, r *http.Request) {
			t.Fatal("should not send HTTP request on empty arguments")
		})

		_, err := cli.NewSession().ReadSpecDiskOptions("", "aws+t3.medium", "", "", "")
		require.Error(t, err)
		assert.Contains(t, err.Error(), "nsId")

		_, err = cli.NewSession().ReadSpecDiskOptions("system", " ", "", "", "")
		require.Error(t, err)
		assert.Contains(t, err.Error(), "specId")
	})

	t.Run("200 OK decodes spec disk options and forwards query params", func(t *testing.T) {
		cli := newLoopbackTestClient(t, func(w http.ResponseWriter, r *http.Request) {
			assert.Equal(t, http.MethodGet, r.Method)
			assert.Equal(t, "/ns/system/resources/spec/aws+ap-northeast-2+t3.medium/diskOptions", r.URL.Path)
			assert.Equal(t, "aws+ap-northeast-2+ubuntu-22.04", r.URL.Query().Get("imageId"))
			assert.Equal(t, "ubuntu 22.04", r.URL.Query().Get("osType"))
			assert.Equal(t, "all", r.URL.Query().Get("view"))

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
		require.NoError(t, err)
		assert.Equal(t, "aws", resp.ProviderName)
		assert.Equal(t, 8, resp.ImageMinRootDiskSizeGB)
		assert.True(t, resp.RootDiskSelectable)
	})

	t.Run("404 and 429 error handling", func(t *testing.T) {
		cli := newLoopbackTestClient(t, func(w http.ResponseWriter, r *http.Request) {
			w.WriteHeader(http.StatusNotFound)
			_, _ = w.Write([]byte(`{"message":"spec not found"}`))
		})
		_, err := cli.NewSession().ReadSpecDiskOptions("system", "missing", "", "", "")
		require.Error(t, err)
		assert.Contains(t, err.Error(), "CB-Tumblebug >= v0.14.0")

		cli429 := newLoopbackTestClient(t, func(w http.ResponseWriter, r *http.Request) {
			w.WriteHeader(http.StatusTooManyRequests)
		})
		_, err = cli429.NewSession().ReadSpecDiskOptions("system", "aws+t3.medium", "", "", "")
		require.Error(t, err)
		var limitedErr *ratelimit.ErrLimited
		assert.True(t, errors.As(err, &limitedErr))
	})
}
