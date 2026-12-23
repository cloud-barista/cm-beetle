import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  const storageMap = new Map<string, string>();
  const memoryStorage = {
    getItem: (key: string) => storageMap.get(key) ?? null,
    setItem: (key: string, value: string) => {
      storageMap.set(key, value);
    },
    removeItem: (key: string) => {
      storageMap.delete(key);
    },
    clear: () => {
      storageMap.clear();
    },
    key: (index: number) => Array.from(storageMap.keys())[index] ?? null,
    get length() {
      return storageMap.size;
    },
  };
  Object.defineProperty(globalThis, 'localStorage', {
    value: memoryStorage,
    configurable: true,
    writable: true,
  });
});

import { extractErrorMessage } from '../types/beetleApi';
import { calculateJobElapsedSeconds, useMigrationStore, type MigrationJob } from './migrationStore';

describe('beetleApi error extraction', () => {
  it('prefers Axios response data message, then response error, then Error message, then fallback', () => {
    expect(
      extractErrorMessage({ response: { data: { message: 'Provider required', error: 'bad' } }, message: 'req failed' }, 'fallback')
    ).toBe('Provider required');
    expect(
      extractErrorMessage({ response: { data: { error: 'Timeout reached' } }, message: 'req failed' }, 'fallback')
    ).toBe('Timeout reached');
    expect(extractErrorMessage(new Error('Network down'), 'fallback')).toBe('Network down');
    expect(extractErrorMessage(null, 'fallback')).toBe('fallback');
  });
});

describe('calculateJobElapsedSeconds', () => {
  it('computes elapsed seconds from createdAtMs or falls back to incrementing elapsedSeconds', () => {
    const fiveSecAgo = Date.now() - 5_200;
    expect(calculateJobElapsedSeconds({ createdAtMs: fiveSecAgo, elapsedSeconds: 0 })).toBeGreaterThanOrEqual(5);
    expect(calculateJobElapsedSeconds({ startTime: 'not-a-time', elapsedSeconds: 7 })).toBe(8);
  });
});

describe('useMigrationStore core state transitions', () => {
  beforeEach(() => {
    useMigrationStore.setState({
      activeTab: 'source',
      namespaceId: 'mig01',
      nameSeed: '',
      recommendationMode: 'multi',
      recommendationLimit: 5,
      minMatchRate: 85,
      targetPairs: [
        { csp: 'aws', region: 'ap-northeast-2' },
        { csp: 'gcp', region: 'asia-northeast3' },
      ],
      jobs: [],
      activeJobId: '',
      deletingInfrasMap: {},
    });
  });

  it('updates navigation, namespace, seed, and bounded recommendation settings', () => {
    const store = useMigrationStore.getState();
    store.setActiveTab('testing');
    store.setNamespaceId('mig-prod');
    store.setNameSeed('wave1');
    store.setRecommendationLimit(99);
    store.setMinMatchRate(-10);

    const next = useMigrationStore.getState();
    expect(next.activeTab).toBe('testing');
    expect(next.namespaceId).toBe('mig-prod');
    expect(next.nameSeed).toBe('wave1');
    expect(next.recommendationLimit).toBe(10);
    expect(next.minMatchRate).toBe(0);
  });

  it('enforces multi-cloud target pair minimum count and supports add/update/remove', () => {
    const store = useMigrationStore.getState();
    // In multi mode, removing below 2 pairs is ignored
    store.removeTargetPair(0);
    expect(useMigrationStore.getState().targetPairs).toHaveLength(2);

    store.addTargetPair('azure', 'koreacentral');
    expect(useMigrationStore.getState().targetPairs).toHaveLength(3);

    store.updateTargetPair(2, 'ncp', 'KR');
    expect(useMigrationStore.getState().targetPairs[2]).toEqual({ csp: 'ncp', region: 'KR' });

    store.removeTargetPair(2);
    expect(useMigrationStore.getState().targetPairs).toHaveLength(2);
  });

  it('tracks migration jobs and infrastructure teardown entries', () => {
    const jobA: MigrationJob = {
      id: 'job-a',
      reqId: 'req-a',
      infraId: 'infra-a',
      nsId: 'mig01',
      nameSeed: 'seed-a',
      csp: 'aws',
      region: 'ap-northeast-2',
      status: 'Handling',
      startTime: new Date().toISOString(),
      elapsedSeconds: 0,
      nodeGroupsCount: 1,
      totalVms: 2,
      logs: [],
    };
    const jobB: MigrationJob = { ...jobA, id: 'job-b', reqId: 'req-b', infraId: 'infra-b' };

    const store = useMigrationStore.getState();
    store.addJob(jobA);
    store.addJob(jobB);
    expect(useMigrationStore.getState().activeJobId).toBe('job-b');
    expect(useMigrationStore.getState().jobs).toHaveLength(2);

    store.removeJob('job-b');
    expect(useMigrationStore.getState().activeJobId).toBe('job-a');
    expect(useMigrationStore.getState().jobs).toHaveLength(1);

    store.startInfraTeardown('infra-a', 'req-del-1');
    expect(useMigrationStore.getState().deletingInfrasMap['infra-a']).toEqual({
      reqId: 'req-del-1',
      status: 'Terminating',
    });
    store.removeInfraTeardown('infra-a');
    expect(useMigrationStore.getState().deletingInfrasMap['infra-a']).toBeUndefined();
  });
});
