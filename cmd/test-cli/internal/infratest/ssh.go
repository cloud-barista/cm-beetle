package infratest

import (
	"fmt"
	"net"
	"strings"
	"time"

	"github.com/rs/zerolog/log"
	"golang.org/x/crypto/ssh"

	tbmodel "github.com/cloud-barista/cb-tumblebug/src/core/model"
	tbclient "github.com/cloud-barista/cm-beetle/pkg/client/tumblebug"
)

// RunRemoteCommandTest verifies SSH connectivity across all VMs in the migrated infrastructure.
func RunRemoteCommandTest(cfg TestConfig, infraID, displayName string, authConfig AuthConfig, testLabel string) (result TestResults) {
	log.Info().Msgf("\n--- %s: Remote Command Accessibility Check ---", testLabel)
	AnimatedSleep(5*time.Second, "Waiting before VM accessibility test")

	result = TestResults{
		TestName:   fmt.Sprintf("%s: Remote Command Accessibility Check (%s)", testLabel, displayName),
		StartTime:  time.Now(),
		RequestURL: "N/A (SSH command)",
	}
	defer func() {
		result.EndTime = time.Now()
		result.Duration = result.EndTime.Sub(result.StartTime)
	}()

	log.Info().Msg("Step 1: Getting MCI access information...")
	tbEndpoint := authConfig.TumblebugEndpoint
	if tbEndpoint == "" {
		tbEndpoint = cfg.Beetle.Endpoint
	}
	tbCli := tbclient.NewClient(tbclient.ApiConfig{
		RestUrl:  tbEndpoint + "/tumblebug",
		Username: authConfig.TumblebugApiUsername,
		Password: authConfig.TumblebugApiPassword,
	})
	accessInfo, err := tbCli.NewSession().ReadInfraAccessInfo(cfg.Beetle.NamespaceID, infraID, "accessinfo", "showSshKey")
	if err != nil {
		PopulateErrorInfo(&result, err, 0, "ReadMciAccessInfo", nil)
		log.Error().Err(err).Msg("Failed to get MCI access info")
		return result
	}

	if len(accessInfo.InfraNodeGroupAccessInfo) == 0 {
		noNgErr := fmt.Errorf("no nodegroups found in infra access info")
		PopulateErrorInfo(&result, noNgErr, 0, "Extract VM Info", nil)
		log.Error().Err(noNgErr).Msg("No VM nodegroups found")
		return result
	}

	type vmEntry struct {
		nodeGroupID string
		info        tbmodel.InfraNodeAccessInfo
	}
	var allVMs []vmEntry
	for _, nodeGroup := range accessInfo.InfraNodeGroupAccessInfo {
		for _, vmInfo := range nodeGroup.NodeAccessInfo {
			allVMs = append(allVMs, vmEntry{nodeGroupID: nodeGroup.NodeGroupId, info: vmInfo})
		}
	}

	totalVMs := len(allVMs)
	if totalVMs == 0 {
		noVMErr := fmt.Errorf("no VMs found in any nodegroup")
		PopulateErrorInfo(&result, noVMErr, 0, "Extract VM Info", nil)
		log.Error().Err(noVMErr).Msg("No VMs found in any nodegroup")
		return result
	}

	log.Info().Msgf("Step 2: Found %d VMs across %d nodegroups for testing", totalVMs, len(accessInfo.InfraNodeGroupAccessInfo))
	log.Info().Msg("Step 3: Testing SSH connectivity for all VMs...")

	vmTestResults := make([]map[string]any, 0, totalVMs)
	successfulTests := 0
	failedTests := 0

	for i, vm := range allVMs {
		publicIP := vm.info.PublicIP
		privateKey := vm.info.PrivateKey
		nodeID := vm.info.NodeId
		userName := vm.info.NodeUserName
		if userName == "" {
			log.Warn().Str("nodeId", nodeID).Msg("No username provided in access info, defaulting to 'cb-user'")
			userName = "cb-user"
		}

		log.Info().Msgf("Testing VM %d/%d: %s (IP: %s, NodeGroup: %s)", i+1, totalVMs, nodeID, publicIP, vm.nodeGroupID)
		vmResult := map[string]any{
			"nodeId":    nodeID,
			"publicIP":  publicIP,
			"nodeGroup": vm.nodeGroupID,
			"userName":  userName,
			"testOrder": i + 1,
		}

		if publicIP == "" {
			vmResult["status"] = "failed"
			vmResult["error"] = "no public IP available"
			vmResult["sshTest"] = "skipped"
			failedTests++
			log.Warn().Str("nodeId", nodeID).Msg("⚠️ Skipping SSH test - no public IP available")
			vmTestResults = append(vmTestResults, vmResult)
			continue
		}
		if privateKey == "" {
			vmResult["status"] = "failed"
			vmResult["error"] = "no private key available"
			vmResult["sshTest"] = "skipped"
			failedTests++
			log.Warn().Str("nodeId", nodeID).Msg("⚠️ Skipping SSH test - no private key available")
			vmTestResults = append(vmTestResults, vmResult)
			continue
		}

		const maxWaitTime = 5 * time.Minute
		const retryDelay = 10 * time.Second
		const logProgressEvery = 6
		var sshResult string
		var lastErr error

		startTime := time.Now()
		deadline := startTime.Add(maxWaitTime)
		attempt := 0

		for {
			attempt++
			if attempt > 1 {
				time.Sleep(retryDelay)
			}

			sshResult, lastErr = TestSSHConnectivity(publicIP, privateKey, userName)
			if lastErr == nil {
				vmResult["status"] = "success"
				vmResult["sshTest"] = "successful"
				vmResult["command"] = "uname -a"
				vmResult["output"] = sshResult
				vmResult["attempts"] = attempt
				successfulTests++
				if attempt > 1 {
					log.Info().Str("nodeId", nodeID).Str("ip", publicIP).Int("attempt", attempt).Msg("✅ SSH connectivity test passed after retry")
				} else {
					log.Info().Str("nodeId", nodeID).Str("ip", publicIP).Msg("✅ SSH connectivity test passed")
				}
				break
			}

			errMsg := lastErr.Error()
			if strings.Contains(errMsg, "unable to authenticate") ||
				strings.Contains(errMsg, "no supported methods remain") ||
				strings.Contains(errMsg, "permission denied") {
				log.Warn().Err(lastErr).Str("nodeId", nodeID).Str("ip", publicIP).Int("attempt", attempt).
					Msg("SSH authentication failed (key mismatch or user not set up), skipping retries")
				break
			}
			if !time.Now().Add(retryDelay).Before(deadline) {
				break
			}

			elapsed := time.Since(startTime).Round(time.Second)
			if (attempt-1)%logProgressEvery == 0 {
				log.Info().Err(lastErr).Str("nodeId", nodeID).Str("ip", publicIP).
					Str("elapsed", elapsed.String()).Str("maxWaitTime", maxWaitTime.String()).Int("attempt", attempt).
					Msg("🔄 SSH not ready, retrying...")
			} else {
				log.Debug().Err(lastErr).Str("nodeId", nodeID).Str("ip", publicIP).
					Str("elapsed", elapsed.String()).Int("attempt", attempt).
					Msg("SSH attempt failed")
			}
		}

		if lastErr != nil {
			elapsed := time.Since(startTime).Round(time.Second)
			vmResult["status"] = "failed"
			vmResult["error"] = lastErr.Error()
			vmResult["sshTest"] = "failed"
			vmResult["attempts"] = attempt
			failedTests++
			log.Error().Err(lastErr).Str("nodeId", nodeID).Str("ip", publicIP).Int("attempts", attempt).Str("elapsed", elapsed.String()).Msg("❌ SSH connectivity test failed after timeout")
		}
		vmTestResults = append(vmTestResults, vmResult)
	}

	overallSuccess := failedTests == 0
	result.Success = overallSuccess
	result.StatusCode = 200
	result.Response = map[string]any{
		"totalVMs":        totalVMs,
		"successfulTests": successfulTests,
		"failedTests":     failedTests,
		"overallStatus": map[string]any{
			"success": overallSuccess,
			"message": fmt.Sprintf("%d/%d VMs accessible via SSH", successfulTests, totalVMs),
		},
		"vmResults": vmTestResults,
	}

	if overallSuccess {
		log.Info().Int("successful", successfulTests).Int("total", totalVMs).Msg("✅ All VMs passed SSH connectivity test")
		fmt.Printf("✅ %s passed\n", testLabel)
	} else {
		log.Warn().Int("successful", successfulTests).Int("failed", failedTests).Int("total", totalVMs).Msg("⚠️ Some VMs failed SSH connectivity test")
		fmt.Printf("❌ %s failed: %d/%d VMs failed SSH connectivity\n", testLabel, failedTests, totalVMs)
	}
	return result
}

// TestSSHConnectivity connects over SSH to host:22 and runs "uname -a".
func TestSSHConnectivity(host, privateKey, username string) (string, error) {
	cleanedKey := strings.ReplaceAll(privateKey, "\\n", "\n")
	if !strings.HasPrefix(cleanedKey, "-----BEGIN") {
		return "", fmt.Errorf("invalid private key format: missing PEM header")
	}
	signer, err := ssh.ParsePrivateKey([]byte(cleanedKey))
	if err != nil {
		return "", fmt.Errorf("failed to parse private key: %v", err)
	}

	sshConfig := &ssh.ClientConfig{
		User:            username,
		Auth:            []ssh.AuthMethod{ssh.PublicKeys(signer)},
		HostKeyCallback: ssh.InsecureIgnoreHostKey(),
		Timeout:         45 * time.Second,
	}

	conn, err := ssh.Dial("tcp", net.JoinHostPort(host, "22"), sshConfig)
	if err != nil {
		return "", fmt.Errorf("failed to connect via SSH: %v", err)
	}
	defer conn.Close()

	session, err := conn.NewSession()
	if err != nil {
		return "", fmt.Errorf("failed to create SSH session: %v", err)
	}
	defer session.Close()

	output, err := session.CombinedOutput("uname -a")
	if err != nil {
		return "", fmt.Errorf("failed to run command: %v", err)
	}
	return strings.TrimSpace(string(output)), nil
}
