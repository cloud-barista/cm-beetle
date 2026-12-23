import { describe, expect, it } from 'vitest';
import { estimateCandidateMonthlyCost, HOURS_PER_MONTH, sumSourceMonthlyEgressGB } from './costEstimate';
import type { OnpremInfra, RecommendedInfra } from '../types/migration';

describe('costEstimate utilities', () => {
  it('returns zero breakdown for null or empty candidate', () => {
    expect(estimateCandidateMonthlyCost(null)).toEqual({
      compute: 0,
      disk: 0,
      nlb: 0,
      egress: 0,
      total: 0,
    });
  });

  it('calculates compute (730h/mo), SSD/HDD root and data disks, NLB, and egress consistently', () => {
    const candidate = {
      targetCloud: { csp: 'aws', region: 'ap-northeast-2' },
      targetInfra: {
        name: 'test-infra',
        nodeGroups: [
          {
            name: 'ng-web',
            specId: 'spec-web',
            nodeGroupSize: 2,
            rootDiskType: 'gp3',
            rootDiskSize: 50,
            dataDiskIds: ['dd-logs'],
          },
        ],
      },
      targetSpecList: [
        { id: 'spec-web', costPerHour: 0.1, vCPU: 4, memoryGiB: 16 },
      ],
      targetDataDiskList: [
        { name: 'dd-logs', diskType: 'standard', diskSize: 100 },
      ],
      targetNlbList: [{ name: 'nlb-1' }],
    } as unknown as RecommendedInfra;

    const sourceInfra = {
      network: { ipv4Networks: {}, ipv6Networks: {} },
      nodes: [
        { utilization: { netEgressGBPerMonth: 100 } },
        { utilization: { netEgressGBPerMonth: 50 } },
      ],
    } as unknown as OnpremInfra;

    expect(sumSourceMonthlyEgressGB(sourceInfra)).toBe(150);

    const breakdown = estimateCandidateMonthlyCost(candidate, sourceInfra);
    // Compute: 0.1 * 2 * 730 = 146.00
    expect(breakdown.compute).toBe(Math.round(0.2 * HOURS_PER_MONTH * 100) / 100);
    // Disk: root (50 * 2 * 0.08 = 8) + data HDD (100 * 2 * 0.045 = 9) = 17.00
    expect(breakdown.disk).toBe(17);
    // NLB: 1 * 22 = 22.00
    expect(breakdown.nlb).toBe(22);
    // Egress AWS: 150 * 0.09 = 13.50
    expect(breakdown.egress).toBe(13.5);
    expect(breakdown.total).toBe(198.5);
  });

  it('uses vCPU and memory fallback formula when costPerHour is absent', () => {
    const candidate = {
      targetCloud: { csp: 'gcp', region: 'asia-northeast3' },
      targetInfra: {
        name: 'fallback-infra',
        nodeGroups: [
          {
            name: 'ng-1',
            specId: 'custom-spec',
            nodeGroupSize: 1,
            rootDiskType: 'pd-standard',
            rootDiskSize: 40,
          },
        ],
      },
      targetSpecList: [
        { id: 'other-id', cspSpecName: 'custom-spec', vCPU: 4, memoryGiB: 16 },
      ],
    } as unknown as RecommendedInfra;

    const breakdown = estimateCandidateMonthlyCost(candidate);
    // Fallback hourly: 4 * 0.035 + 16 * 0.004 = 0.14 + 0.064 = 0.204
    expect(breakdown.compute).toBe(Math.round(0.204 * 730 * 100) / 100);
    // HDD root disk: 40 * 0.045 = 1.80
    expect(breakdown.disk).toBe(1.8);
    expect(breakdown.nlb).toBe(0);
    expect(breakdown.egress).toBe(0);
    expect(breakdown.total).toBe(Math.round((breakdown.compute + 1.8) * 100) / 100);
  });
});
