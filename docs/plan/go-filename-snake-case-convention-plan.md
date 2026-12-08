# CM-Beetle Go 소스 파일명 `snake_case` 표준화 계획

## 1. 목적 및 배경

1. **Go 공식 컨벤션 통일**: Go 표준 라이브러리, Effective Go, Google Go Style Guide는 패키지 내부 `.go` 소스 파일명을 전부 소문자 `snake_case` (`word_word.go`)로 작성하도록 권장한다.
2. **현재 리포지토리 상태**:
   - 기존 `pkg/` 파일 대다수가 `kebab-case` (`word-word.go`)로 되어 있는 반면, 최근 추가된 일부 파일 및 테스트 파일은 `snake_case` (`zone_resolver.go`, `infra_zone_test.go` 등)로 작성되어 두 스타일이 혼재하고 있다.
   - 이번 Disk Plan / `#609` / `#610` 기능 작업에서 신설한 `pkg/disk/` 및 13개 신규 `.go` 파일은 선제적으로 `snake_case`로 통일했으며, [.github/instructions/go.instructions.md](../../.github/instructions/go.instructions.md)에도 `snake_case` 파일명 규칙을 명시했다.
3. **별도 순수 `git mv` 커밋 분리 이유**:
   - 기존 파일명을 기능 변경과 같은 커밋에서 변경하면 Git이 rename을 추적하지 못해 `git log --follow` 이력이 끊기고 코드 리뷰 가독성이 떨어진다.
   - 따라서 현재 기능 커밋을 먼저 완료한 뒤, 파일 내용 수정 없이 오직 `git mv`만 수행하는 **단일 순수 rename 커밋**으로 분리하여 진행한다.

---

## 2. 영향 범위 및 안전성 분석

| 구분 | 영향 여부 | 상세 설명 |
| :--- | :--- | :--- |
| **Go import 및 외부 소비자** | 영향 없음 | Go는 파일명이 아니라 패키지 경로(디렉터리)와 Export 심볼명으로 참조한다. |
| **REST API / Swagger** | 영향 없음 | 엔드포인트, 요청/응답 스키마, `swag` 파싱 결과(`api/docs.go`)는 불변이다. |
| **Makefile / Dockerfile / CI** | 영향 없음 | `Makefile`과 `Dockerfile`, `make-swagger.yaml`은 `cmd/*/main.go` 및 디렉터리 단위로 빌드하므로 개별 파일명 변경에 영향을 받지 않는다. |
| **디렉터리 경로** | 변경 제외 | `cmd/test-cli/infra-with-nlb/` 등 디렉터리명은 `Makefile` 타깃과 `cd` 경로에서 직접 참조하므로 유지한다. |
| **서브모듈 (`imdl/`, `transx/`)** | 별도 관리 | 독립 릴리즈 단위이므로 이번 `pkg/` 리네임 커밋 범위에서는 제외한다. |
| **Go 예약 접미사 검증** | 안전 | 전환 후 파일명 끝이 `*_linux.go`, `*_arm64.go`, `*_windows.go` 등 `GOOS`/`GOARCH` 접미사와 겹치지 않는다. |

---

## 3. 전환 대상 파일 목록 (`pkg/` 하위 tracked `.go` 파일 108개)

### 3.1 `pkg/api/rest/controller` (16개)

| Before | After |
| :--- | :--- |
| `api-request.go` | `api_request.go` |
| `api-request_test.go` | `api_request_test.go` |
| `migration-data.go` | `migration_data.go` |
| `migration-k8s-infra.go` | `migration_k8s_infra.go` |
| `migration-nlb.go` | `migration_nlb.go` |
| `migration-object-storage.go` | `migration_object_storage.go` |
| `migration-rdbms.go` | `migration_rdbms.go` |
| `migration-rdbms_test.go` | `migration_rdbms_test.go` |
| `migration-resource.go` | `migration_resource.go` |
| `object-storage_test.go` | `object_storage_test.go` |
| `recommendation-k8s-infra.go` | `recommendation_k8s_infra.go` |
| `recommendation-multi-infra.go` | `recommendation_multi_infra.go` |
| `recommendation-object-storage.go` | `recommendation_object_storage.go` |
| `recommendation-rdbms.go` | `recommendation_rdbms.go` |
| `recommendation-resource.go` | `recommendation_resource.go` |
| `test-client-helper.go` | `test_client_helper.go` |

### 3.2 `pkg/api/rest/middlewares` (6개)

| Before | After |
| :--- | :--- |
| `request-id.go` | `request_id.go` |
| `request-skip.go` | `request_skip.go` |
| `request-skip_test.go` | `request_skip_test.go` |
| `response-dump.go` | `response_dump.go` |
| `ssh-check-cooldown.go` | `ssh_check_cooldown.go` |
| `tumblebug-init-checker.go` | `tumblebug_init_checker.go` |

### 3.3 `pkg/client/tumblebug` (16개)

| Before | After |
| :--- | :--- |
| `call-pacer.go` | `call_pacer.go` |
| `client-subrequest.go` | `client_subrequest.go` |
| `client-transport.go` | `client_transport.go` |
| `common-utility.go` | `common_utility.go` |
| `infra-provisioning.go` | `infra_provisioning.go` |
| `k8s-infra-provisioning.go` | `k8s_infra_provisioning.go` |
| `multi-cloud-info.go` | `multi_cloud_info.go` |
| `object-storage.go` | `object_storage.go` |
| `object-storage_test.go` | `object_storage_test.go` |
| `remote-command.go` | `remote_command.go` |
| `request-cache.go` | `request_cache.go` |
| `security-group.go` | `security_group.go` |
| `ssh-key.go` | `ssh_key.go` |
| `system-management.go` | `system_management.go` |
| `vm-os-image.go` | `vm_os_image.go` |
| `vm-spec.go` | `vm_spec.go` |

### 3.4 `pkg/compat` (16개)

| Before | After |
| :--- | :--- |
| `compat-alibaba.go` | `compat_alibaba.go` |
| `compat-alibaba_test.go` | `compat_alibaba_test.go` |
| `compat-aws.go` | `compat_aws.go` |
| `compat-aws_test.go` | `compat_aws_test.go` |
| `compat-azure.go` | `compat_azure.go` |
| `compat-azure_test.go` | `compat_azure_test.go` |
| `compat-gcp.go` | `compat_gcp.go` |
| `compat-gcp_test.go` | `compat_gcp_test.go` |
| `compat-ibm.go` | `compat_ibm.go` |
| `compat-ibm_test.go` | `compat_ibm_test.go` |
| `compat-kt.go` | `compat_kt.go` |
| `compat-ncp.go` | `compat_ncp.go` |
| `compat-ncp_test.go` | `compat_ncp_test.go` |
| `compat-nhn.go` | `compat_nhn.go` |
| `compat-openstack.go` | `compat_openstack.go` |
| `compat-tencent.go` | `compat_tencent.go` |

### 3.5 `pkg/core/common` (1개)

| Before | After |
| :--- | :--- |
| `request-manager.go` | `request_manager.go` |

### 3.6 `pkg/core/migration` (3개)

| Before | After |
| :--- | :--- |
| `k8s-infra.go` | `k8s_infra.go` |
| `object-storage.go` | `object_storage.go` |
| `object-storage_test.go` | `object_storage_test.go` |

### 3.7 `pkg/core/recommendation` (24개)

| Before | After |
| :--- | :--- |
| `compat-spec-image.go` | `compat_spec_image.go` |
| `compat-spec-image_test.go` | `compat_spec_image_test.go` |
| `infra-gpu-nlb.go` | `infra_gpu_nlb.go` |
| `infra-gpu-nlb_test.go` | `infra_gpu_nlb_test.go` |
| `infra-gpu.go` | `infra_gpu.go` |
| `infra-gpu_test.go` | `infra_gpu_test.go` |
| `infra-multi-target.go` | `infra_multi_target.go` |
| `infra-with-nlb.go` | `infra_with_nlb.go` |
| `infra-with-nlb_test.go` | `infra_with_nlb_test.go` |
| `k8s-infra.go` | `k8s_infra.go` |
| `match-rate-gpu_test.go` | `match_rate_gpu_test.go` |
| `match-rate.go` | `match_rate.go` |
| `match-rate_test.go` | `match_rate_test.go` |
| `resource-k8s-node-image.go` | `resource_k8s_node_image.go` |
| `resource-k8s-node-spec.go` | `resource_k8s_node_spec.go` |
| `resource-node-image.go` | `resource_node_image.go` |
| `resource-node-spec-gpu.go` | `resource_node_spec_gpu.go` |
| `resource-node-spec-gpu_test.go` | `resource_node_spec_gpu_test.go` |
| `resource-node-spec.go` | `resource_node_spec.go` |
| `resource-node-spec_test.go` | `resource_node_spec_test.go` |
| `resource-sg.go` | `resource_sg.go` |
| `resource-vnet.go` | `resource_vnet.go` |

### 3.8 `pkg/core/report` (9개)

| Before | After |
| :--- | :--- |
| `markdown-k8s.go` | `markdown_k8s.go` |
| `markdown-nlb.go` | `markdown_nlb.go` |
| `migration-report-k8s.go` | `migration_report_k8s.go` |
| `migration-report-k8s_test.go` | `migration_report_k8s_test.go` |
| `migration-report-nlb.go` | `migration_report_nlb.go` |
| `migration-report-nlb_test.go` | `migration_report_nlb_test.go` |
| `migration-report.go` | `migration_report.go` |
| `migration-report_test.go` | `migration_report_test.go` |
| `model-k8s.go` | `model_k8s.go` |

### 3.9 `pkg/core/summary` (14개)

| Before | After |
| :--- | :--- |
| `html-converter.go` | `html_converter.go` |
| `markdown-source.go` | `markdown_source.go` |
| `markdown-target-k8s.go` | `markdown_target_k8s.go` |
| `markdown-target.go` | `markdown_target.go` |
| `model-source.go` | `model_source.go` |
| `model-target-k8s.go` | `model_target_k8s.go` |
| `model-target.go` | `model_target.go` |
| `summary-source-nlb.go` | `summary_source_nlb.go` |
| `summary-source.go` | `summary_source.go` |
| `summary-source_test.go` | `summary_source_test.go` |
| `summary-target-k8s.go` | `summary_target_k8s.go` |
| `summary-target-k8s_test.go` | `summary_target_k8s_test.go` |
| `summary-target-nlb.go` | `summary_target_nlb.go` |
| `summary-target.go` | `summary_target.go` |

### 3.10 `pkg/core/validation` (1개)

| Before | After |
| :--- | :--- |
| `k8s-infra.go` | `k8s_infra.go` |

---

## 4. 실행 및 검증 절차

1. **사전 조건**: 현재 진행 중인 기능 작업 커밋이 완료되어 `git status`가 깨끗한 상태에서 시작한다.
2. **순수 `git mv` 일괄 실행** (파일 내용 수정 없음):
   ```bash
   git ls-files 'pkg/**/*.go' | while IFS= read -r src; do
     dir=$(dirname "$src")
     base=$(basename "$src")
     if [[ "$base" == *-* ]]; then
       dst="${dir}/${base//-/_}"
       git mv "$src" "$dst"
     fi
   done
   ```
3. **Git rename 추적 검증**:
   - `git status --short` 출력에서 모든 변경이 `R  <old> -> <new>` (100% similarity)인지 확인한다.
4. **빌드 및 테스트 검증**:
   ```bash
   go build ./cmd/... ./pkg/... ./imdl/...
   go test -race ./imdl/... ./pkg/...
   ```
5. **커밋 및 후속 문서 정리**:
   - 순수 rename 커밋 생성 (`refactor: standardize Go source filenames to snake_case`).
   - 이후 `docs/`, `.agents/` 등에 구 파일명 문자열이 참조된 경우 별도 `docs:` 커밋으로 경로 문자열만 갱신한다.
