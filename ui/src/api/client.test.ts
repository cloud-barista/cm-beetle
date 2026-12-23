import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { OnpremInfra } from '../types/migration';

const { postMock, getMock } = vi.hoisted(() => ({
  postMock: vi.fn(),
  getMock: vi.fn(),
}));

vi.mock('axios', () => ({
  default: {
    create: () => ({
      post: postMock,
      get: getMock,
    }),
  },
}));

import { beetleApi } from './client';

const SAMPLE_INFRA: OnpremInfra = {
  network: { ipv4Networks: {}, ipv6Networks: {} },
  nodes: [],
};

describe('beetleApi summary serialization', () => {
  beforeEach(() => {
    postMock.mockReset();
    getMock.mockReset();
  });

  it('returns pretty-printed JSON string for getSourceInfraSummary when format is json', async () => {
    const payload = { summaryMetadata: { version: '1.0' }, overview: { totalNodes: 5 } };
    postMock.mockResolvedValueOnce({ data: { data: payload } });

    const result = await beetleApi.getSourceInfraSummary(SAMPLE_INFRA, 'json');

    expect(typeof result).toBe('string');
    expect(JSON.parse(result)).toEqual(payload);
    expect(postMock).toHaveBeenCalledWith('/beetle/summary/source?format=json', {
      onpremiseInfraModel: SAMPLE_INFRA,
    });
  });

  it('returns pretty-printed JSON string for getTargetInfraSummary when format is json', async () => {
    const payload = { securityResources: { securityGroups: [{ name: 'sg-web' }] } };
    getMock.mockResolvedValueOnce({ data: { data: payload } });

    const result = await beetleApi.getTargetInfraSummary('mig01', 'infra-01', 'json');

    expect(typeof result).toBe('string');
    expect(JSON.parse(result)).toEqual(payload);
    expect(getMock).toHaveBeenCalledWith('/beetle/summary/target/ns/mig01/infra/infra-01?format=json');
  });

  it('preserves string payload for non-json formats', async () => {
    postMock.mockResolvedValueOnce({ data: '<html><body>ok</body></html>' });
    const html = await beetleApi.getSourceInfraSummary(SAMPLE_INFRA, 'html');
    expect(html).toBe('<html><body>ok</body></html>');
  });
});
