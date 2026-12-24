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

package main

import (
	"encoding/json"
	"fmt"
	"os"
	"strings"

	cloudmodel "github.com/cloud-barista/cm-beetle/imdl/cloud-model"
	onpremmodel "github.com/cloud-barista/cm-beetle/imdl/on-premise-model"
	"gopkg.in/yaml.v2"
)

// TestCase defines a single CSP and region test target.
type TestCase struct {
	Csp     string `yaml:"csp"`
	Region  string `yaml:"region"`
	Name    string `yaml:"name"`
	Execute bool   `yaml:"execute"`
}

// TestConfig holds the YAML test suite settings and Beetle target configuration.
type TestConfig struct {
	Test struct {
		Set struct {
			Mode              string `yaml:"mode"`
			StartDelaySeconds int    `yaml:"startDelaySeconds"`
		} `yaml:"set"`
		Cases []TestCase `yaml:"cases"`
	} `yaml:"test"`
	Beetle struct {
		Endpoint        string `yaml:"endpoint"`
		NamespaceID     string `yaml:"namespaceId"`
		AuthConfigFile  string `yaml:"authConfigFile"`
		RequestBodyFile string `yaml:"requestBodyFile"`
	} `yaml:"beetle"`
}

// AuthConfig holds optional Basic Auth credentials for Beetle and Tumblebug.
type AuthConfig struct {
	BeetleApiUsername    string `json:"beetleApiUsername"`
	BeetleApiPassword    string `json:"beetleApiPassword"`
	TumblebugApiUsername string `json:"tumblebugApiUsername"`
	TumblebugApiPassword string `json:"tumblebugApiPassword"`
	TumblebugEndpoint    string `json:"tumblebugEndpoint"`
}

// RecommendationRequestFile matches the source fixture JSON layout.
type RecommendationRequestFile struct {
	DesiredCspAndRegionPair cloudmodel.CloudProperty `json:"desiredCspAndRegionPair"`
	NameSeed                string                   `json:"nameSeed"`
	OnpremiseInfraModel     onpremmodel.OnpremInfra  `json:"onpremiseInfraModel"`
}

func loadConfig(path string) (TestConfig, error) {
	var cfg TestConfig
	data, err := os.ReadFile(path)
	if err != nil {
		return cfg, fmt.Errorf("failed to read config file '%s': %w", path, err)
	}
	if err := yaml.Unmarshal(data, &cfg); err != nil {
		return cfg, fmt.Errorf("failed to parse config file '%s': %w", path, err)
	}
	if strings.TrimSpace(cfg.Beetle.Endpoint) == "" {
		cfg.Beetle.Endpoint = "http://localhost:8056"
	}
	if strings.TrimSpace(cfg.Beetle.NamespaceID) == "" {
		cfg.Beetle.NamespaceID = "mig01"
	}
	return cfg, nil
}

func loadAuthConfig(path string) (AuthConfig, bool, error) {
	var auth AuthConfig
	if strings.TrimSpace(path) == "" {
		return auth, false, nil
	}
	data, err := os.ReadFile(path)
	if err != nil {
		if os.IsNotExist(err) {
			return auth, false, nil
		}
		return auth, false, fmt.Errorf("failed to read auth config '%s': %w", path, err)
	}
	if err := json.Unmarshal(data, &auth); err != nil {
		return auth, false, fmt.Errorf("failed to parse auth config '%s': %w", path, err)
	}
	if auth.BeetleApiUsername == "" || auth.BeetleApiPassword == "" ||
		strings.HasPrefix(auth.BeetleApiUsername, "your-") {
		return auth, false, nil
	}
	return auth, true, nil
}

func loadRecommendationRequest(path string) (onpremmodel.OnpremInfra, string, error) {
	var empty onpremmodel.OnpremInfra
	data, err := os.ReadFile(path)
	if err != nil {
		return empty, "", fmt.Errorf("failed to read request file '%s': %w", path, err)
	}
	var req RecommendationRequestFile
	if err := json.Unmarshal(data, &req); err != nil {
		return empty, "", fmt.Errorf("failed to parse request file '%s': %w", path, err)
	}
	if len(req.OnpremiseInfraModel.Nodes) == 0 {
		return empty, "", fmt.Errorf("request file '%s' contains zero source nodes", path)
	}
	seed := strings.TrimSpace(req.NameSeed)
	if seed == "" {
		seed = "dd"
	}
	return req.OnpremiseInfraModel, seed, nil
}

func filterCases(cases []TestCase, cspFilter string, runAll bool) []TestCase {
	if strings.TrimSpace(cspFilter) != "" {
		want := make(map[string]bool)
		for _, part := range strings.Split(cspFilter, ",") {
			if p := strings.ToLower(strings.TrimSpace(part)); p != "" {
				want[p] = true
			}
		}
		var selected []TestCase
		for _, tc := range cases {
			if want[strings.ToLower(strings.TrimSpace(tc.Csp))] {
				selected = append(selected, tc)
			}
		}
		return selected
	}
	if runAll {
		out := make([]TestCase, len(cases))
		copy(out, cases)
		return out
	}
	var selected []TestCase
	for _, tc := range cases {
		if tc.Execute {
			selected = append(selected, tc)
		}
	}
	return selected
}
