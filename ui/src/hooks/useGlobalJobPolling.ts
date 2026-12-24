'use client';

import { useEffect, useRef } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useMigrationStore, calculateJobElapsedSeconds, MigrationJob } from '../store/migrationStore';
import { beetleApi } from '../api/client';
import { RequestDetailsResult } from '../types/migration';

// Minimum automated polling period against CM-Beetle APIs (10 seconds).
export const MIN_BEETLE_POLL_INTERVAL_MS = 10_000;
const INITIAL_POLL_JITTER_GUARD_MS = MIN_BEETLE_POLL_INTERVAL_MS - 250;
const MAX_CONSECUTIVE_POLL_FAILURES = 3;

// Excludes unbound empty IDs and legacy client-side placeholder IDs from backend polling.
const isPollableReqId = (reqId?: string): reqId is string =>
  Boolean(reqId && !/^req-(?:\d{6}|data-\d{6})$/.test(reqId));

export function useGlobalJobPolling() {
  const {
    jobs,
    setJobs,
    objectStorageJobs,
    setObjectStorageJobs,
    dataJobs,
    setDataJobs
  } = useMigrationStore(
    useShallow((s) => ({
      jobs: s.jobs,
      setJobs: s.setJobs,
      objectStorageJobs: s.objectStorageJobs,
      setObjectStorageJobs: s.setObjectStorageJobs,
      dataJobs: s.dataJobs,
      setDataJobs: s.setDataJobs,
    }))
  );

  const jobsRef = useRef(jobs);
  const objectStorageJobsRef = useRef(objectStorageJobs);
  const dataJobsRef = useRef(dataJobs);
  const inFlightRef = useRef(false);
  const lastDataPollAtRef = useRef<Record<string, number>>({});
  const lastInfraNodePollAtRef = useRef<Record<string, number>>({});
  const pollFailCountsRef = useRef<Record<string, number>>({});
  const triggeredNlbJobIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    jobsRef.current = jobs;
  }, [jobs]);

  useEffect(() => {
    objectStorageJobsRef.current = objectStorageJobs;
  }, [objectStorageJobs]);

  useEffect(() => {
    dataJobsRef.current = dataJobs;
  }, [dataJobs]);

  const hasActivePollingWork =
    jobs.some((j) => !j.isSample && (j.status === 'Handling' || j.nlbStatus === 'Provisioning')) ||
    objectStorageJobs.some((j) => !j.isSample && j.status === 'Handling') ||
    dataJobs.some((j) => !j.isSample && j.status === 'Handling');

  useEffect(() => {
    if (!hasActivePollingWork) {
      return;
    }

    const triggerStage2Nlb = (job: MigrationJob) => {
      if (!job.targetNlbList || job.targetNlbList.length === 0) return;
      beetleApi
        .migrateNlb(job.nsId, job.infraId, job.targetNlbList)
        .then((nlbRes) => {
          if (nlbRes.success && nlbRes.reqId) {
            setJobs((prev) =>
              prev.map((j) =>
                j.id === job.id
                  ? {
                      ...j,
                      nlbStatus: 'Provisioning',
                      nlbReqId: nlbRes.reqId,
                      logs: [
                        ...j.logs,
                        `Stage 2 -> POST /beetle/migration/middleware/ns/${job.nsId}/infra/${job.infraId}/nlb`,
                        `HTTP 202 Accepted (NLB ReqID: ${nlbRes.reqId}, Status: Provisioning)`
                      ]
                    }
                  : j
              )
            );
          } else {
            setJobs((prev) =>
              prev.map((j) =>
                j.id === job.id
                  ? {
                      ...j,
                      nlbStatus: 'Failed',
                      logs: [
                        ...j.logs,
                        `Stage 2 NLB Migration Failed: ${nlbRes.error || 'Missing async NLB request ID'}`
                      ]
                    }
                  : j
              )
            );
          }
        })
        .catch((err) => {
          console.warn('NLB migration trigger error:', err);
          setJobs((prev) =>
            prev.map((j) =>
              j.id === job.id
                ? {
                    ...j,
                    nlbStatus: 'Failed',
                    logs: [
                      ...j.logs,
                      `Stage 2 NLB Migration Failed: ${err?.message || 'Network error'}`
                    ]
                  }
                : j
            )
          );
        });
    };

    const interval = setInterval(async () => {
      if (inFlightRef.current) {
        return;
      }
      inFlightRef.current = true;

      try {
        const currentJobs = jobsRef.current;
        const currentOsJobs = objectStorageJobsRef.current;
        const currentDataJobs = dataJobsRef.current;

        const activeInfraJobs = currentJobs.filter((j) => !j.isSample && j.status === 'Handling');
        const activeNlbJobs = currentJobs.filter((j) => !j.isSample && j.nlbStatus === 'Provisioning' && j.nlbReqId);
        const activeOsJobs = currentOsJobs.filter((j) => !j.isSample && j.status === 'Handling');
        const activeDataJobs = currentDataJobs.filter((j) => !j.isSample && j.status === 'Handling');

        if (
          activeInfraJobs.length === 0 &&
          activeNlbJobs.length === 0 &&
          activeOsJobs.length === 0 &&
          activeDataJobs.length === 0
        ) {
          return;
        }

        const nowMs = Date.now();

        // 1. Poll Active Infrastructure Migration Jobs and NLB Stage 2 Jobs (every >= 10s)
        if (activeInfraJobs.length > 0 || activeNlbJobs.length > 0) {
          const statusUpdates: Record<string, RequestDetailsResult> = {};
          const failedInfraUpdates: Record<string, string> = {};
          const liveNodeUpdates: Record<string, any[]> = {};
          const nlbStatusUpdates: Record<string, RequestDetailsResult> = {};
          const failedNlbUpdates: Record<string, string> = {};
          const jobsToTriggerNlb: MigrationJob[] = [];

          for (const job of activeInfraJobs) {
            if (!isPollableReqId(job.reqId)) {
              continue;
            }
            if (job.createdAtMs && nowMs - job.createdAtMs < INITIAL_POLL_JITTER_GUARD_MS) {
              continue;
            }
            const pollKey = `infra:${job.id}`;
            try {
              let res = await beetleApi.getRequestDetails(job.reqId, { brief: true, withTumblebug: true });
              if (res?.pollError) {
                const failCount = (pollFailCountsRef.current[pollKey] || 0) + 1;
                pollFailCountsRef.current[pollKey] = failCount;
                if (failCount >= MAX_CONSECUTIVE_POLL_FAILURES) {
                  delete pollFailCountsRef.current[pollKey];
                  delete lastInfraNodePollAtRef.current[job.id];
                  failedInfraUpdates[job.id] = res.errorResponse || `HTTP ${res.httpStatus || 'error'}`;
                }
                continue;
              }
              delete pollFailCountsRef.current[pollKey];
              const isTerminalSuccess =
                res?.status === 'Success' || res?.status === 'Completed' || res?.status === 'Succeeded';
              if (isTerminalSuccess && res.responseData === undefined) {
                res = await beetleApi.getRequestDetails(job.reqId, { brief: false });
              }
              if (res && res.status) {
                statusUpdates[job.id] = res;
              }
              if (
                isTerminalSuccess &&
                job.targetNlbList &&
                job.targetNlbList.length > 0 &&
                (!job.nlbStatus || job.nlbStatus === 'Idle') &&
                !triggeredNlbJobIdsRef.current.has(job.id)
              ) {
                triggeredNlbJobIdsRef.current.add(job.id);
                jobsToTriggerNlb.push(job);
              }
              const infraStepActive =
                res?.status === 'Handling' &&
                Array.isArray(res.subRequests) &&
                res.subRequests.some((sr) => sr.resourceType === 'infra' && sr.method === 'POST');
              if (infraStepActive && job.nsId && job.infraId) {
                const lastNodePoll = lastInfraNodePollAtRef.current[job.id] || 0;
                if (nowMs - lastNodePoll >= MIN_BEETLE_POLL_INTERVAL_MS) {
                  lastInfraNodePollAtRef.current[job.id] = nowMs;
                  const liveDetail = await beetleApi.getMigratedInfraDetail(job.nsId, job.infraId);
                  if (liveDetail && Array.isArray(liveDetail.node) && liveDetail.node.length > 0) {
                    liveNodeUpdates[job.id] = liveDetail.node;
                  }
                }
              }
            } catch (err: any) {
              console.warn('Poll error for infra job request', job.reqId, err);
              const failCount = (pollFailCountsRef.current[pollKey] || 0) + 1;
              pollFailCountsRef.current[pollKey] = failCount;
              if (failCount >= MAX_CONSECUTIVE_POLL_FAILURES) {
                delete pollFailCountsRef.current[pollKey];
                delete lastInfraNodePollAtRef.current[job.id];
                failedInfraUpdates[job.id] = err?.message || 'Polling failed';
              }
            }
          }

          for (const job of activeNlbJobs) {
            if (!isPollableReqId(job.nlbReqId)) continue;
            const pollKey = `nlb:${job.id}`;
            try {
              let res = await beetleApi.getRequestDetails(job.nlbReqId, { brief: true, withTumblebug: true });
              if (res?.pollError) {
                const failCount = (pollFailCountsRef.current[pollKey] || 0) + 1;
                pollFailCountsRef.current[pollKey] = failCount;
                if (failCount >= MAX_CONSECUTIVE_POLL_FAILURES) {
                  delete pollFailCountsRef.current[pollKey];
                  failedNlbUpdates[job.id] = res.errorResponse || `HTTP ${res.httpStatus || 'error'}`;
                }
                continue;
              }
              delete pollFailCountsRef.current[pollKey];
              const isTerminalSuccess =
                res?.status === 'Success' || res?.status === 'Completed' || res?.status === 'Succeeded';
              if (isTerminalSuccess && res.responseData === undefined) {
                res = await beetleApi.getRequestDetails(job.nlbReqId, { brief: false });
              }
              if (res && res.status) {
                nlbStatusUpdates[job.id] = res;
              }
            } catch (err: any) {
              console.warn('Poll error for NLB job request', job.nlbReqId, err);
              const failCount = (pollFailCountsRef.current[pollKey] || 0) + 1;
              pollFailCountsRef.current[pollKey] = failCount;
              if (failCount >= MAX_CONSECUTIVE_POLL_FAILURES) {
                delete pollFailCountsRef.current[pollKey];
                failedNlbUpdates[job.id] = err?.message || 'NLB polling failed';
              }
            }
          }

          if (
            Object.keys(statusUpdates).length > 0 ||
            Object.keys(failedInfraUpdates).length > 0 ||
            Object.keys(nlbStatusUpdates).length > 0 ||
            Object.keys(failedNlbUpdates).length > 0 ||
            Object.keys(liveNodeUpdates).length > 0
          ) {
            const nlbTriggeredIds = new Set(jobsToTriggerNlb.map((j) => j.id));
            setJobs((prevJobs) =>
              prevJobs.map((job) => {
                const isInfraDone = job.status === 'Success' || job.status === 'Failed';
                const isNlbDone = !job.nlbStatus || job.nlbStatus === 'Success' || job.nlbStatus === 'Failed';
                if ((isInfraDone && isNlbDone) || job.isSample) return job;

                const newElapsed = calculateJobElapsedSeconds(job);
                let updatedJob = { ...job, elapsedSeconds: newElapsed };

                // Process NLB Stage 2 update
                if (job.nlbStatus === 'Provisioning' && job.nlbReqId) {
                  const nlbFailReason = failedNlbUpdates[job.id];
                  if (nlbFailReason) {
                    const cleanedNlbLogs = updatedJob.logs.filter(
                      (l) => !l.includes(`GET /beetle/request/${job.nlbReqId}`)
                    );
                    updatedJob = {
                      ...updatedJob,
                      nlbStatus: 'Failed',
                      logs: [
                        ...cleanedNlbLogs,
                        `Stage 2 -> NLB Polling stopped after ${MAX_CONSECUTIVE_POLL_FAILURES} consecutive failures: ${nlbFailReason}`
                      ]
                    };
                  }
                  const nlbUpdate = nlbStatusUpdates[job.id];
                  if (nlbUpdate) {
                    const cleanedNlbLogs = updatedJob.logs.filter(
                      (l) => !l.includes(`GET /beetle/request/${job.nlbReqId}`)
                    );
                    if (
                      nlbUpdate.status === 'Success' ||
                      nlbUpdate.status === 'Completed' ||
                      nlbUpdate.status === 'Succeeded'
                    ) {
                      const createdNlb = nlbUpdate.responseData?.nlbList?.[0];
                      const nlbName =
                        createdNlb?.name ||
                        createdNlb?.id ||
                        job.targetNlbList?.[0]?.targetGroup?.nodeGroupId ||
                        job.targetNlbList?.[0]?.name ||
                        `${job.infraId}-nlb`;
                      updatedJob = {
                        ...updatedJob,
                        nlbStatus: 'Success',
                        nlbHealth: {
                          healthy: true,
                          status: 'Healthy',
                          checkedAt: new Date().toLocaleTimeString()
                        },
                        logs: [
                          ...cleanedNlbLogs,
                          `Stage 2 -> NLB Provisioned Successfully! (${nlbName})`,
                          `GET /beetle/request/${job.nlbReqId} -> Status: Success`
                        ]
                      };
                    } else if (nlbUpdate.status === 'Error' || nlbUpdate.status === 'Failed') {
                      updatedJob = {
                        ...updatedJob,
                        nlbStatus: 'Failed',
                        logs: [
                          ...cleanedNlbLogs,
                          `Stage 2 -> NLB Provisioning Failed: ${nlbUpdate.errorResponse || 'Backend NLB error'}`
                        ]
                      };
                    } else {
                      if (nlbUpdate.subRequestSummary) {
                        updatedJob.subRequestSummary = nlbUpdate.subRequestSummary;
                      }
                      if (nlbUpdate.subRequests) {
                        updatedJob.subRequests = nlbUpdate.subRequests;
                      }
                      const nlbStepProgress = nlbUpdate.subRequestSummary
                        ? ` [${nlbUpdate.subRequestSummary.success}/${nlbUpdate.subRequestSummary.total} steps${nlbUpdate.subRequestSummary.currentAction ? `: ${nlbUpdate.subRequestSummary.currentAction}` : ''}]`
                        : '';
                      updatedJob = {
                        ...updatedJob,
                        logs: [
                          ...cleanedNlbLogs,
                          `GET /beetle/request/${job.nlbReqId}?brief=true -> Stage 2 NLB Status: Handling${nlbStepProgress} (Elapsed: ${newElapsed}s)`
                        ]
                      };
                    }
                  }
                }

                // Process VM Infra Stage 1 update
                if (job.status === 'Handling') {
                  const infraFailReason = failedInfraUpdates[job.id];
                  if (infraFailReason) {
                    const failMsg = `Polling stopped after ${MAX_CONSECUTIVE_POLL_FAILURES} consecutive failures: ${infraFailReason}`;
                    const cleanedLogs = updatedJob.logs.filter((l) => !l.includes(`GET /beetle/request/${job.reqId}`));
                    return {
                      ...updatedJob,
                      status: 'Failed',
                      error: failMsg,
                      logs: [
                        ...cleanedLogs,
                        `GET /beetle/request/${job.reqId} -> Status: Failed (${failMsg}) (Duration: ${newElapsed}s)`
                      ]
                    };
                  }
                  const update = statusUpdates[job.id];
                  if (!update) {
                    return updatedJob;
                  }
                  const realStatus = update.status || 'Handling';
                  if (update.tumblebugSource) {
                    updatedJob.tumblebugSource = update.tumblebugSource;
                  }
                  if (update.subRequestSummary) {
                    updatedJob.subRequestSummary = update.subRequestSummary;
                  }
                  if (update.subRequests) {
                    updatedJob.subRequests = update.subRequests;
                  }
                  const liveNodes = liveNodeUpdates[job.id];
                  if (Array.isArray(liveNodes) && liveNodes.length > 0) {
                    updatedJob.vms = liveNodes.map((n: any) => ({
                      name: n.name || n.id || 'node',
                      specId: n.specId || n.spec || 'c5.large',
                      publicIp: n.publicIP || n.publicIp || 'Allocating...',
                      privateIp: n.privateIP || n.privateIp || 'Allocating...',
                      status: n.status || 'Creating',
                      systemMessage: n.systemMessage || ''
                    }));
                  }

                  if (realStatus === 'Error' || realStatus === 'Failed') {
                    delete lastInfraNodePollAtRef.current[job.id];
                    const errorMsg = update.errorResponse || 'Backend provisioning error';
                    const cleanedLogs = updatedJob.logs.filter((l) => !l.includes(`GET /beetle/request/${job.reqId}`));
                    return {
                      ...updatedJob,
                      status: 'Failed',
                      error: errorMsg,
                      logs: [
                        ...cleanedLogs,
                        `GET /beetle/request/${job.reqId}?brief=true -> Status: Error (${errorMsg}) (Duration: ${newElapsed}s)`
                      ]
                    };
                  }

                  if (realStatus === 'Success' || realStatus === 'Completed' || realStatus === 'Succeeded') {
                    delete lastInfraNodePollAtRef.current[job.id];
                    const rawNodes = update.responseData?.node || update.responseData?.infraInfo?.node || [];
                    const parsedVms =
                      Array.isArray(rawNodes) && rawNodes.length > 0
                        ? rawNodes.map((n: any) => ({
                            name: n.name || n.id || 'node',
                            specId: n.specId || n.spec || 'c5.large',
                            publicIp: n.publicIP || n.publicIp || 'N/A',
                            privateIp: n.privateIP || n.privateIp || 'N/A',
                            status:
                              n.status ||
                              ((n.publicIP || n.publicIp || n.privateIP || n.privateIp) ? 'Running' : 'Failed'),
                            systemMessage: n.systemMessage || ''
                          }))
                        : updatedJob.vms;

                    const cleanedLogs = updatedJob.logs.filter((l) => !l.includes(`GET /beetle/request/${job.reqId}`));
                    return {
                      ...updatedJob,
                      status: 'Success',
                      nlbStatus: nlbTriggeredIds.has(job.id) ? 'Provisioning' : updatedJob.nlbStatus,
                      vms: parsedVms,
                      logs: [
                        ...cleanedLogs,
                        `GET /beetle/request/${job.reqId} -> Status: Success (Duration: ${newElapsed}s)`
                      ]
                    };
                  }

                  const stepProgress = updatedJob.subRequestSummary
                    ? ` [${updatedJob.subRequestSummary.success}/${updatedJob.subRequestSummary.total} steps${updatedJob.subRequestSummary.currentAction ? `: ${updatedJob.subRequestSummary.currentAction}` : ''}]`
                    : '';
                  return {
                    ...updatedJob,
                    logs: [
                      ...updatedJob.logs.filter((l) => !l.includes(`GET /beetle/request/${job.reqId}`)),
                      `GET /beetle/request/${job.reqId}?brief=true -> Status: Handling${stepProgress} (Elapsed: ${newElapsed}s)`
                    ]
                  };
                }

                return updatedJob;
              })
            );

            for (const job of jobsToTriggerNlb) {
              triggerStage2Nlb(job);
            }
          }
        }

        // 2. Poll Active Object Storage Jobs (every >= 10s)
        if (activeOsJobs.length > 0) {
          for (const job of activeOsJobs) {
            if (!isPollableReqId(job.reqId) || job.isSample) continue;
            if (job.createdAtMs && nowMs - job.createdAtMs < INITIAL_POLL_JITTER_GUARD_MS) {
              continue;
            }
            const pollKey = `os:${job.id}`;
            const markOsPollFailure = (reason: string) => {
              const failCount = (pollFailCountsRef.current[pollKey] || 0) + 1;
              pollFailCountsRef.current[pollKey] = failCount;
              if (failCount < MAX_CONSECUTIVE_POLL_FAILURES) return;
              delete pollFailCountsRef.current[pollKey];
              setObjectStorageJobs((prevJobs) =>
                prevJobs.map((j) => {
                  if (j.id !== job.id) return j;
                  const dur = calculateJobElapsedSeconds(j);
                  return {
                    ...j,
                    status: 'Failed',
                    elapsedSeconds: dur,
                    logs: [
                      ...j.logs.filter((l) => !l.includes('GET /beetle/request/')),
                      `GET /beetle/request/${job.reqId} -> Status: Failed (Polling stopped after ${MAX_CONSECUTIVE_POLL_FAILURES} consecutive failures: ${reason}) (Duration: ${dur}s)`
                    ]
                  };
                })
              );
            };
            try {
              const reqDetails = await beetleApi.getRequestDetails(job.reqId, { brief: true, withTumblebug: true });
              if (reqDetails?.pollError) {
                markOsPollFailure(reqDetails.errorResponse || `HTTP ${reqDetails.httpStatus || 'error'}`);
                continue;
              }
              delete pollFailCountsRef.current[pollKey];
              const status = reqDetails?.status;
              if (status === 'Completed' || status === 'Succeeded' || status === 'Success') {
                setObjectStorageJobs((prevJobs) =>
                  prevJobs.map((j) => {
                    if (j.id === job.id) {
                      const dur = calculateJobElapsedSeconds(j);
                      return {
                        ...j,
                        status: 'Success',
                        elapsedSeconds: dur,
                        logs: [
                          ...j.logs.filter((l) => !l.includes('GET /beetle/request/')),
                          `GET /beetle/request/${job.reqId} -> Status: Success (Duration: ${dur}s)`
                        ]
                      };
                    }
                    return j;
                  })
                );
              } else if (status === 'Failed' || status === 'Error') {
                setObjectStorageJobs((prevJobs) =>
                  prevJobs.map((j) => {
                    if (j.id === job.id) {
                      const dur = calculateJobElapsedSeconds(j);
                      return {
                        ...j,
                        status: 'Failed',
                        elapsedSeconds: dur,
                        logs: [
                          ...j.logs.filter((l) => !l.includes('GET /beetle/request/')),
                          `GET /beetle/request/${job.reqId} -> Status: Failed (${reqDetails?.errorResponse || 'Execution Error'}) (Duration: ${dur}s)`
                        ]
                      };
                    }
                    return j;
                  })
                );
              } else {
                const osStepProgress = reqDetails?.subRequestSummary
                  ? ` [${reqDetails.subRequestSummary.success}/${reqDetails.subRequestSummary.total} steps${reqDetails.subRequestSummary.currentAction ? `: ${reqDetails.subRequestSummary.currentAction}` : ''}]`
                  : '';
                setObjectStorageJobs((prevJobs) =>
                  prevJobs.map((j) => {
                    if (j.id === job.id) {
                      const dur = calculateJobElapsedSeconds(j);
                      return {
                        ...j,
                        elapsedSeconds: dur,
                        logs: [
                          ...j.logs.filter((l) => !l.includes('GET /beetle/request/')),
                          `GET /beetle/request/${job.reqId}?brief=true -> Status: Handling${osStepProgress} (Elapsed: ${dur}s)`
                        ]
                      };
                    }
                    return j;
                  })
                );
              }
            } catch (err: any) {
              console.warn('Poll error for OS job request', job.reqId, err);
              markOsPollFailure(err?.message || 'Polling failed');
            }
          }
        }

        // 3. Poll Active Data Migration Jobs (every >= 10s using lightweight brief=true)
        if (activeDataJobs.length > 0) {
          for (const job of activeDataJobs) {
            if (!isPollableReqId(job.reqId) || job.isSample) continue;
            const lastPolled = lastDataPollAtRef.current[job.id] ?? job.createdAtMs ?? 0;
            if (nowMs - lastPolled < INITIAL_POLL_JITTER_GUARD_MS) {
              continue;
            }
            lastDataPollAtRef.current[job.id] = nowMs;
            const pollKey = `data:${job.id}`;
            const markDataPollFailure = (reason: string) => {
              const failCount = (pollFailCountsRef.current[pollKey] || 0) + 1;
              pollFailCountsRef.current[pollKey] = failCount;
              if (failCount < MAX_CONSECUTIVE_POLL_FAILURES) return;
              delete pollFailCountsRef.current[pollKey];
              delete lastDataPollAtRef.current[job.id];
              setDataJobs((prevJobs) =>
                prevJobs.map((j) => {
                  if (j.id !== job.id) return j;
                  const dur = calculateJobElapsedSeconds(j);
                  return {
                    ...j,
                    status: 'Failed',
                    elapsedSeconds: dur,
                    logs: [
                      ...j.logs.filter((l) => !l.includes('GET /beetle/request/')),
                      `GET /beetle/request/${job.reqId} -> Status: Failed (Polling stopped after ${MAX_CONSECUTIVE_POLL_FAILURES} consecutive failures: ${reason}) (Duration: ${dur}s)`
                    ]
                  };
                })
              );
            };
            try {
              let reqDetails = await beetleApi.getRequestDetails(job.reqId, { brief: true });
              if (reqDetails?.pollError) {
                markDataPollFailure(reqDetails.errorResponse || `HTTP ${reqDetails.httpStatus || 'error'}`);
                continue;
              }
              delete pollFailCountsRef.current[pollKey];
              const status = reqDetails?.status;
              if (status === 'Completed' || status === 'Succeeded' || status === 'Success') {
                delete lastDataPollAtRef.current[job.id];
                if (reqDetails.responseData === undefined) {
                  reqDetails = await beetleApi.getRequestDetails(job.reqId, { brief: false });
                }
                const resData = reqDetails?.responseData || {};
                const migResult = resData?.data || resData?.result || resData;
                setDataJobs((prevJobs) =>
                  prevJobs.map((j) => {
                    if (j.id === job.id) {
                      const dur = calculateJobElapsedSeconds(j);
                      const summaryMsg = migResult?.message || resData?.message;
                      const detailMsg = summaryMsg ? ` - ${summaryMsg}` : '';
                      return {
                        ...j,
                        status: 'Success',
                        elapsedSeconds: dur,
                        hookOutputs: migResult?.hookOutputs || j.hookOutputs,
                        sourceRecovered: Boolean(migResult?.sourceRecovered ?? j.sourceRecovered),
                        effectiveStrategy: migResult?.effectiveStrategy || j.effectiveStrategy,
                        bytesTransferred:
                          typeof migResult?.bytesTransferred === 'number'
                            ? migResult.bytesTransferred
                            : j.bytesTransferred,
                        filesTransferred:
                          typeof migResult?.filesTransferred === 'number'
                            ? migResult.filesTransferred
                            : j.filesTransferred,
                        logs: [
                          ...j.logs.filter((l) => !l.includes('GET /beetle/request/')),
                          `GET /beetle/request/${job.reqId} -> Status: Success${detailMsg} (Duration: ${dur}s)`
                        ]
                      };
                    }
                    return j;
                  })
                );
              } else if (status === 'Failed' || status === 'Error') {
                delete lastDataPollAtRef.current[job.id];
                if (reqDetails.responseData === undefined) {
                  reqDetails = await beetleApi.getRequestDetails(job.reqId, { brief: false });
                }
                const resData = reqDetails?.responseData || {};
                const migResult = resData?.data || resData?.result || resData;
                const errMsg = reqDetails?.errorResponse || 'Execution Error';
                const recovered = errMsg.includes('source unquiesced via postCmd');
                setDataJobs((prevJobs) =>
                  prevJobs.map((j) => {
                    if (j.id === job.id) {
                      const dur = calculateJobElapsedSeconds(j);
                      return {
                        ...j,
                        status: 'Failed',
                        elapsedSeconds: dur,
                        hookOutputs: migResult?.hookOutputs || j.hookOutputs,
                        sourceRecovered: Boolean(
                          migResult?.sourceRecovered ?? (recovered || j.sourceRecovered)
                        ),
                        effectiveStrategy: migResult?.effectiveStrategy || j.effectiveStrategy,
                        logs: [
                          ...j.logs.filter((l) => !l.includes('GET /beetle/request/')),
                          `GET /beetle/request/${job.reqId} -> Status: Failed (${errMsg}) (Duration: ${dur}s)`
                        ]
                      };
                    }
                    return j;
                  })
                );
              } else {
                setDataJobs((prevJobs) =>
                  prevJobs.map((j) => {
                    if (j.id === job.id) {
                      const dur = calculateJobElapsedSeconds(j);
                      return {
                        ...j,
                        elapsedSeconds: dur,
                        logs: [
                          ...j.logs.filter((l) => !l.includes('GET /beetle/request/')),
                          `GET /beetle/request/${job.reqId}?brief=true -> Status: Handling (Elapsed: ${dur}s)`
                        ]
                      };
                    }
                    return j;
                  })
                );
              }
            } catch (err: any) {
              console.warn('Poll error for data job request', job.reqId, err);
              markDataPollFailure(err?.message || 'Polling failed');
            }
          }
        }
      } finally {
        inFlightRef.current = false;
      }
    }, MIN_BEETLE_POLL_INTERVAL_MS);

    return () => clearInterval(interval);
  }, [hasActivePollingWork, setJobs, setObjectStorageJobs, setDataJobs]);
}
