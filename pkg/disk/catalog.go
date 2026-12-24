/*
Copyright 2024 The Cloud-Barista Authors.
Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at
    http://www.apache.org/licenses/LICENSE-2.0
Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
*/

// Package disk centralizes CSP disk catalog queries, root/data disk sizing, and validation.
package disk

import (
	"context"
	"fmt"
	"strings"
	"sync"
	"time"

	tbmodel "github.com/cloud-barista/cb-tumblebug/src/core/model"
	tbclient "github.com/cloud-barista/cm-beetle/pkg/client/tumblebug"
	"github.com/cloud-barista/cm-beetle/pkg/csp"
)

const defaultCatalogTTL = 10 * time.Minute

// DiskCatalogProvider queries CSP-level disk support and spec-scoped disk options.
type DiskCatalogProvider interface {
	GetDiskSupport(ctx context.Context, providerName, regionName, view string) (tbmodel.DiskSupportResponse, error)
	GetSpecDiskOptions(ctx context.Context, nsId, specId, imageId, osType string) (tbmodel.SpecDiskOptionsResponse, error)
}

type supportCacheEntry struct {
	val       tbmodel.DiskSupportResponse
	expiresAt time.Time
}

type specOptionsCacheEntry struct {
	val       tbmodel.SpecDiskOptionsResponse
	expiresAt time.Time
}

type supportInflight struct {
	done chan struct{}
	val  tbmodel.DiskSupportResponse
	err  error
}

type specOptionsInflight struct {
	done chan struct{}
	val  tbmodel.SpecDiskOptionsResponse
	err  error
}

// TumblebugDiskCatalog fetches disk metadata from CB-Tumblebug with TTL caching and inflight coalescing.
type TumblebugDiskCatalog struct {
	ttl time.Duration
	now func() time.Time

	mu                 sync.Mutex
	supportCache       map[string]supportCacheEntry
	specOptionsCache   map[string]specOptionsCacheEntry
	supportInflight    map[string]*supportInflight
	specOptionInflight map[string]*specOptionsInflight
}

// NewTumblebugDiskCatalog constructs a TumblebugDiskCatalog with the given cache TTL.
func NewTumblebugDiskCatalog(ttl time.Duration) *TumblebugDiskCatalog {
	if ttl <= 0 {
		ttl = defaultCatalogTTL
	}
	return &TumblebugDiskCatalog{
		ttl:                ttl,
		now:                time.Now,
		supportCache:       make(map[string]supportCacheEntry),
		specOptionsCache:   make(map[string]specOptionsCacheEntry),
		supportInflight:    make(map[string]*supportInflight),
		specOptionInflight: make(map[string]*specOptionsInflight),
	}
}

var (
	defaultCatalogMu sync.RWMutex
	defaultCatalog   DiskCatalogProvider = NewTumblebugDiskCatalog(defaultCatalogTTL)
)

// DefaultCatalog returns the process-wide DiskCatalogProvider.
func DefaultCatalog() DiskCatalogProvider {
	defaultCatalogMu.RLock()
	defer defaultCatalogMu.RUnlock()
	return defaultCatalog
}

// SetDefaultCatalog replaces the default DiskCatalogProvider and returns a restore callback.
func SetDefaultCatalog(provider DiskCatalogProvider) func() {
	defaultCatalogMu.Lock()
	prev := defaultCatalog
	if provider != nil {
		defaultCatalog = provider
	}
	defaultCatalogMu.Unlock()
	return func() {
		defaultCatalogMu.Lock()
		defaultCatalog = prev
		defaultCatalogMu.Unlock()
	}
}

// ClearDefaultCatalogCache clears cached entries if the default catalog is a TumblebugDiskCatalog.
func ClearDefaultCatalogCache() {
	defaultCatalogMu.RLock()
	cat, ok := defaultCatalog.(*TumblebugDiskCatalog)
	defaultCatalogMu.RUnlock()
	if ok && cat != nil {
		cat.ClearCache()
	}
}

// ClearCache removes all cached disk support and spec disk option entries.
func (c *TumblebugDiskCatalog) ClearCache() {
	c.mu.Lock()
	c.supportCache = make(map[string]supportCacheEntry)
	c.specOptionsCache = make(map[string]specOptionsCacheEntry)
	c.mu.Unlock()
}

// GetDiskSupport returns cached or freshly fetched GET /disk/support data without silent fallbacks.
func (c *TumblebugDiskCatalog) GetDiskSupport(ctx context.Context, providerName, regionName, view string) (tbmodel.DiskSupportResponse, error) {
	if view == "" {
		view = "available"
	}
	key := fmt.Sprintf("%s|%s|%s", strings.ToLower(strings.TrimSpace(providerName)), strings.ToLower(strings.TrimSpace(regionName)), strings.ToLower(strings.TrimSpace(view)))

	c.mu.Lock()
	if entry, ok := c.supportCache[key]; ok && c.now().Before(entry.expiresAt) {
		c.mu.Unlock()
		return entry.val, nil
	}
	if flight, ok := c.supportInflight[key]; ok {
		c.mu.Unlock()
		select {
		case <-flight.done:
			return flight.val, flight.err
		case <-ctx.Done():
			return tbmodel.DiskSupportResponse{}, ctx.Err()
		}
	}
	flight := &supportInflight{done: make(chan struct{})}
	c.supportInflight[key] = flight
	c.mu.Unlock()

	val, err := tbclient.NewSession().SetContext(ctx).ReadDiskSupport(providerName, regionName, view)

	c.mu.Lock()
	delete(c.supportInflight, key)
	if err == nil {
		c.supportCache[key] = supportCacheEntry{val: val, expiresAt: c.now().Add(c.ttl)}
	}
	flight.val = val
	flight.err = err
	close(flight.done)
	c.mu.Unlock()

	return val, err
}

// GetSpecDiskOptions returns cached or freshly fetched GET /ns/{nsId}/resources/spec/{specId}/diskOptions (view=all).
func (c *TumblebugDiskCatalog) GetSpecDiskOptions(ctx context.Context, nsId, specId, imageId, osType string) (tbmodel.SpecDiskOptionsResponse, error) {
	trimmedNs := strings.TrimSpace(nsId)
	trimmedSpec := strings.TrimSpace(specId)
	if trimmedNs == "" || trimmedSpec == "" {
		return tbmodel.SpecDiskOptionsResponse{}, fmt.Errorf("nsId and specId are required for spec disk options")
	}
	key := fmt.Sprintf("%s|%s|%s|%s", trimmedNs, trimmedSpec, strings.TrimSpace(imageId), strings.ToLower(strings.TrimSpace(osType)))

	c.mu.Lock()
	if entry, ok := c.specOptionsCache[key]; ok && c.now().Before(entry.expiresAt) {
		c.mu.Unlock()
		return entry.val, nil
	}
	if flight, ok := c.specOptionInflight[key]; ok {
		c.mu.Unlock()
		select {
		case <-flight.done:
			return flight.val, flight.err
		case <-ctx.Done():
			return tbmodel.SpecDiskOptionsResponse{}, ctx.Err()
		}
	}
	flight := &specOptionsInflight{done: make(chan struct{})}
	c.specOptionInflight[key] = flight
	c.mu.Unlock()

	// Request view=all so validators can surface UnavailableReason when an out-of-scope type is passed.
	val, err := tbclient.NewSession().SetContext(ctx).ReadSpecDiskOptions(trimmedNs, trimmedSpec, imageId, osType, "all")

	c.mu.Lock()
	delete(c.specOptionInflight, key)
	if err == nil {
		c.specOptionsCache[key] = specOptionsCacheEntry{val: val, expiresAt: c.now().Add(c.ttl)}
	}
	flight.val = val
	flight.err = err
	close(flight.done)
	c.mu.Unlock()

	return val, err
}

// SupportsZoneBasedDiskControl reports whether the CSP driver tracks disks per availability zone.
func SupportsZoneBasedDiskControl(provider string) bool {
	switch normalizeProvider(provider) {
	case csp.KT, "ktvpc", "ktclassic":
		return false
	default:
		return true
	}
}

// SupportsDataDiskUpsize reports whether the CSP driver supports online/offline volume expansion.
func SupportsDataDiskUpsize(provider string) bool {
	switch normalizeProvider(provider) {
	case csp.KT, "ktvpc", "ktclassic":
		return false
	// CB-Spider v0.14.0 NCP driver calls legacy changeBlockStorageVolumeSize, which rejects KVM g3.
	case csp.NCP, "ncpvpc":
		return false
	default:
		return true
	}
}

// RequiresDetachBeforeTerminateVM reports whether attached DataDisks must be detached before terminating VMs.
func RequiresDetachBeforeTerminateVM(provider string) bool {
	switch normalizeProvider(provider) {
	case csp.NCP, "ncpvpc":
		return true
	default:
		return false
	}
}

// SupportsDataDiskAtStartVM reports whether the CSP driver attaches DataDiskIIDs during VM creation.
func SupportsDataDiskAtStartVM(provider string) bool {
	switch normalizeProvider(provider) {
	case csp.NCP, "ncpvpc", csp.KT, "ktvpc", "ktclassic", "oracle", "oci":
		return false
	default:
		return true
	}
}

func normalizeProvider(provider string) string {
	return strings.ToLower(strings.TrimSpace(provider))
}
