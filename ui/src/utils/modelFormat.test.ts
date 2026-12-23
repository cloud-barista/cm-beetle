import { describe, expect, it } from 'vitest';
import {
  buildDefaultModelName,
  cleanModelDisplayName,
  formatSourceOptionText,
  formatTargetOptionText,
  getStageBadgeMeta,
  isBuiltInSampleModel,
  isValidCloudResourceName,
  normalizeModelVersion,
  resolveModelStageKind,
  resolveValidTargetInfraName,
} from './modelFormat';

describe('modelFormat utilities', () => {
  it('identifies built-in sample models by ID and prefix', () => {
    expect(isBuiltInSampleModel('sample-source-infra-1')).toBe(true);
    expect(isBuiltInSampleModel('sample-cloud-migration-testbed-1')).toBe(true);
    expect(isBuiltInSampleModel('sample-source-storage-01')).toBe(true);
    expect(isBuiltInSampleModel({ id: 'custom-1', name: '[Sample] demo-cluster' })).toBe(true);
    expect(isBuiltInSampleModel({ id: 'custom-2', name: 'prod-web-tier' })).toBe(false);
    expect(isBuiltInSampleModel(null)).toBe(false);
  });

  it('cleans leading stage bracket prefixes and falls back on empty values', () => {
    expect(cleanModelDisplayName('[Sample] [Source] web-cluster')).toBe('web-cluster');
    expect(cleanModelDisplayName('[Planning] api-plan')).toBe('api-plan');
    expect(cleanModelDisplayName('   ')).toBe('unnamed-model');
    expect(cleanModelDisplayName(null, 'fallback-id')).toBe('fallback-id');
  });

  it('normalizes version strings by stripping leading v/V', () => {
    expect(normalizeModelVersion('v1.2.3')).toBe('1.2.3');
    expect(normalizeModelVersion('VV2.0')).toBe('2.0');
    expect(normalizeModelVersion('')).toBe('1.0.0');
    expect(normalizeModelVersion(undefined, '1.0')).toBe('1.0');
  });

  it('formats source and target model option labels cleanly', () => {
    expect(formatSourceOptionText({ name: '[Source] web-tier', version: 'v2.1' })).toBe('web-tier (v2.1)');
    expect(formatSourceOptionText({ name: 'web-tier', isDraft: true })).toBe('web-tier (Unsaved Draft)');
    expect(formatTargetOptionText({ name: '[Target] cloud-web', version: '1.4' }, 'aws')).toBe('cloud-web (AWS / v1.4)');
    expect(formatTargetOptionText({ name: 'cloud-web' }, 'gcp', true)).toBe('cloud-web (GCP / Unsaved Draft)');
  });

  it('resolves model stage kind and returns Emerald/Teal/Amber badge metadata', () => {
    expect(resolveModelStageKind(null)).toBe('draft');
    expect(resolveModelStageKind({ id: 'custom-1', isDraft: true })).toBe('draft');
    expect(resolveModelStageKind({ id: 'sample-source-infra-1', stage: 'source' })).toBe('sample');
    expect(resolveModelStageKind({ id: 'user-1', stage: 'planning' })).toBe('planning');
    expect(resolveModelStageKind({ id: 'user-2' }, 'target')).toBe('target');

    expect(getStageBadgeMeta('source').label).toBe('Source');
    expect(getStageBadgeMeta('planning').className).toContain('teal');
    expect(getStageBadgeMeta('target').className).toContain('emerald');
  });

  it('builds default model names without duplicating stage or CSP suffixes', () => {
    expect(buildDefaultModelName('source', 'my-app.json')).toBe('my-app-source');
    expect(buildDefaultModelName('planning', 'my-app-source-model')).toBe('my-app-plan');
    expect(buildDefaultModelName('target', 'my-app-plan', 'aws')).toBe('my-app-aws-target');
    expect(buildDefaultModelName('target', 'my-app-aws', 'aws')).toBe('my-app-aws-target');
    expect(buildDefaultModelName('target', '', 'gcp')).toBe('cloud-gcp-target');
  });

  it('validates cloud resource names and resolves compliant target infra slugs', () => {
    expect(isValidCloudResourceName('mig-web-01')).toBe(true);
    expect(isValidCloudResourceName('ab')).toBe(false);
    expect(isValidCloudResourceName('-invalid-start')).toBe(false);
    expect(isValidCloudResourceName('bad_underscore')).toBe(false);
    expect(isValidCloudResourceName('a'.repeat(64))).toBe(false);

    expect(resolveValidTargetInfraName('valid-name-01', 'ignored', 'aws')).toBe('valid-name-01');
    expect(resolveValidTargetInfraName('bad name!', '[Target] Prod Web_01', 'aws')).toBe('prod-web-01');
    expect(resolveValidTargetInfraName('', '!!!', 'gcp')).toBe('gcp-infra-01');
  });
});
