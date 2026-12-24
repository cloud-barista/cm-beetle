import { describe, expect, it } from 'vitest';
import {
  StorageSourceModelEnvelope,
  StorageTargetModelEnvelope,
} from '@/api/client';
import {
  buildActiveTargetStoragesPayload,
  buildCspList,
  buildMigrationTargetPayload,
  DEFAULT_CSP_SUPPORT_MAP,
  ensureCorsRuleExists,
  extractUnknownErrorMessage,
  formatBytes,
  formatSourceBucketsForArtifact,
  getCspSupport,
  getRegionsForCsp,
  mapEnvelopeToSourceBuckets,
  mapTargetEnvelopeToSourceBuckets,
} from './storageUtils';
import { SourceBucket } from './storageTypes';

const makeBucket = (overrides: Partial<SourceBucket> = {}): SourceBucket => ({
  bucketName: 'src-bucket-01',
  targetBucketName: 'tgt-bucket-01',
  totalSizeBytes: 2048,
  objectCount: 12,
  accessFrequency: 'frequent',
  versioningEnabled: true,
  encryptionEnabled: false,
  corsEnabled: true,
  corsRule: [
    {
      allowedOrigin: ['https://example.com'],
      allowedMethod: ['GET'],
      allowedHeader: ['Content-Type'],
      exposeHeader: ['ETag'],
      maxAgeSeconds: 1800,
    },
  ],
  isPublic: false,
  tags: { env: 'dev' },
  ...overrides,
});

describe('storageUtils', () => {
  it('formats byte sizes cleanly across units', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(-5)).toBe('0 B');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1024)).toBe('1 KB');
    expect(formatBytes(1024 * 1024 * 2.5)).toBe('2.5 MB');
    expect(formatBytes(1024 * 1024 * 1024)).toBe('1 GB');
  });

  it('preserves existing CORS rules and returns default when missing', () => {
    const withRule = makeBucket();
    expect(ensureCorsRuleExists(withRule).allowedOrigin).toEqual(['https://example.com']);

    const withoutRule = makeBucket({ corsRule: [] });
    const fallback = ensureCorsRuleExists(withoutRule);
    expect(fallback.allowedOrigin).toEqual(['*']);
    expect(fallback.allowedMethod).toEqual(['GET', 'POST', 'PUT', 'DELETE']);
    expect(fallback.maxAgeSeconds).toBe(3600);
  });

  it('resolves CSP feature support with case-insensitive fallback', () => {
    expect(getCspSupport(DEFAULT_CSP_SUPPORT_MAP, 'AWS')).toEqual({
      cors: true,
      presignedUrl: true,
      versioning: true,
    });
    expect(getCspSupport(DEFAULT_CSP_SUPPORT_MAP, 'kt')).toEqual({
      cors: false,
      presignedUrl: false,
      versioning: false,
    });
    expect(getCspSupport(DEFAULT_CSP_SUPPORT_MAP, 'custom-csp')).toEqual({
      cors: true,
      presignedUrl: true,
      versioning: true,
    });
  });

  it('merges Tumblebug providers and resolves regions with fallback', () => {
    const csps = buildCspList(['aws', 'oracle']);
    expect(csps.some((c) => c.id === 'aws')).toBe(true);
    expect(csps.some((c) => c.id === 'oracle' && c.name === 'ORACLE (oracle)')).toBe(true);

    const tbRegions = getRegionsForCsp(
      [{ id: 'ap-northeast-2', providerName: 'aws', locationName: 'Seoul' }],
      'aws'
    );
    expect(tbRegions).toEqual([{ id: 'ap-northeast-2', name: 'ap-northeast-2 (Seoul)' }]);

    const fallbackRegions = getRegionsForCsp([], 'azure');
    expect(fallbackRegions.some((r) => r.id === 'koreacentral')).toBe(true);
  });

  it('maps source and target envelopes into SourceBucket items', () => {
    const sourceEnv: StorageSourceModelEnvelope = {
      id: 'src-1',
      name: 'src',
      sourceObjectStorages: [
        {
          bucketName: 'alpha',
          totalSizeBytes: 1024,
          objectCount: 3,
          accessFrequency: 'archive',
          versioningEnabled: true,
          encryptionEnabled: true,
          corsEnabled: false,
          isPublic: false,
          tags: { team: 'core' },
        },
      ],
    };
    const mappedSrc = mapEnvelopeToSourceBuckets(sourceEnv);
    expect(mappedSrc).toHaveLength(1);
    expect(mappedSrc[0].bucketName).toBe('alpha');
    expect(mappedSrc[0].targetBucketName).toBe('alpha');
    expect(mappedSrc[0].accessFrequency).toBe('archive');

    const targetEnv: StorageTargetModelEnvelope = {
      id: 'tgt-1',
      name: 'tgt',
      csp: 'aws',
      region: 'ap-northeast-2',
      targetObjectStorages: [
        {
          bucketName: 'alpha-bucket-x8f2',
          sourceBucketName: 'alpha-src',
          storageClass: 'Standard-IA',
          versioningEnabled: true,
          corsEnabled: false,
        },
      ],
      raw: {},
    };
    const mappedTgt = mapTargetEnvelopeToSourceBuckets(targetEnv);
    expect(mappedTgt[0].bucketName).toBe('alpha-src');
    expect(mappedTgt[0].targetBucketName).toBe('alpha-bucket');
    expect(mappedTgt[0].accessFrequency).toBe('infrequent');
  });

  it('formats artifact buckets and clears corsRule when CORS is disabled', () => {
    const formatted = formatSourceBucketsForArtifact([
      makeBucket({
        bucketName: 'disabled-cors',
        corsEnabled: false,
        objectCount: -4,
        totalSizeBytes: -10,
      }),
    ]);
    expect(formatted[0].corsRule).toEqual([]);
    expect(formatted[0].objectCount).toBe(0);
    expect(formatted[0].totalSizeBytes).toBe(0);
  });

  it('builds active target and migration payloads excluding removed buckets', () => {
    const buckets = [
      makeBucket({ bucketName: 'keep-me', targetBucketName: 'keep-target', accessFrequency: 'infrequent' }),
      makeBucket({ bucketName: 'skip-me', targetBucketName: 'skip-target' }),
    ];
    const active = buildActiveTargetStoragesPayload(buckets, ['skip-me']);
    expect(active).toHaveLength(1);
    expect(active[0].bucketName).toBe('keep-target');
    expect(active[0].storageClass).toBe('Standard-IA');

    const migrationPayload = buildMigrationTargetPayload(active);
    expect(migrationPayload).toHaveLength(1);
    expect(migrationPayload[0].sourceBucketName).toBe('keep-me');
    expect(migrationPayload[0].bucketName).toBe('keep-target');
  });

  it('extracts error messages from unknown thrown values', () => {
    expect(
      extractUnknownErrorMessage({ response: { data: { error: 'Bad credentials' } } }, 'fallback')
    ).toBe('Bad credentials');
    expect(extractUnknownErrorMessage(new Error('Network down'), 'fallback')).toBe('Network down');
    expect(extractUnknownErrorMessage('unexpected', 'fallback')).toBe('fallback');
  });
});
