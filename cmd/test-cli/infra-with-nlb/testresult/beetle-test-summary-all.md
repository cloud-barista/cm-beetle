# CM-Beetle integration test summary (with NLB)

> [!IMPORTANT]
> This document provides an overall summary of automated integration test results for all provider-region pairs.

## Execution details

- **Test Date**: December 23, 2026
- **Start Time**: 19:27:11 KST
- **End Time**: 19:33:26 KST
- **Total Execution Duration**: 6m53s
- **CM-Beetle Version**: v0.6.8+ (747cf07)
- **imdl Version**: v0.1.22+ (747cf07)
- **CB-Tumblebug Version**: v0.14.1
- **CB-Spider Version**: v0.14.1
- **CB-MapUI Version**: v0.14.0

## High-level test status

| Metric | Count | Description |
|--------|-------|-------------|
| **Total CSP Pairs** | **1** | Number of unique CSP-Region configurations evaluated |
| Passed CSP Pairs | 1 | Pairs where all test steps succeeded |
| Failed CSP Pairs | 0 | Pairs where at least one test step failed |
| **Total Test Steps** | **15** | Total individual endpoint tests triggered |
| Passed Steps | 15 | Individual tests that succeeded |
| Failed Steps | 0 | Individual tests that failed |

## Provider-specific summary

| Provider-Region | Status | Duration | Steps Passed | Details |
|-----------------|--------|----------|--------------|---------|
| **AWS-Seoul** | ✅ **PASS** | 6m48s | 15 / 15 | [View Report](beetle-test-results-aws.md) |

