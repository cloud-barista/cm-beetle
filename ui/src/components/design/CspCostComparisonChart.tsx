'use client';

import React, { useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { DollarSign } from 'lucide-react';
import { OnpremInfra, RecommendedInfra } from '../../types/migration';
import { estimateCandidateMonthlyCost, sumSourceMonthlyEgressGB } from '../../utils/costEstimate';

interface CspCostComparisonChartProps {
  candidates: RecommendedInfra[];
  selectedIndex?: number;
  onSelectCandidate?: (index: number) => void;
  sourceInfra?: OnpremInfra | null;
}

interface CostRow {
  index: number;
  label: string;
  cspRegion: string;
  compute: number;
  disk: number;
  nlb: number;
  egress: number;
  total: number;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    dataKey?: string;
    name?: string;
    value?: number;
    color?: string;
    payload?: CostRow;
  }>;
  label?: string;
}

const CostTooltip: React.FC<CustomTooltipProps> = ({ active, payload, label }) => {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  const total = row?.total ?? payload.reduce((sum, entry) => sum + Number(entry.value || 0), 0);

  return (
    <div className="rounded-xl border border-border-main bg-bg-panel p-3.5 text-sm shadow-lg space-y-1.5">
      <div className="font-extrabold text-text-main">
        {row ? `${label} (${row.cspRegion})` : label}
      </div>
      <div className="space-y-1">
        {payload.map((entry) => (
          <div key={String(entry.dataKey)} className="flex items-center justify-between gap-6">
            <span className="font-normal text-text-muted">{entry.name}</span>
            <span className="font-extrabold text-text-main tabular-nums">
              ${Number(entry.value || 0).toFixed(2)}/mo
            </span>
          </div>
        ))}
      </div>
      <div className="pt-1.5 border-t border-border-main flex items-center justify-between gap-6">
        <span className="font-normal text-text-muted">Total Est.</span>
        <span className="font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
          ${Number(total).toFixed(2)}/mo
        </span>
      </div>
    </div>
  );
};

export const CspCostComparisonChart: React.FC<CspCostComparisonChartProps> = ({
  candidates,
  selectedIndex,
  onSelectCandidate,
  sourceInfra,
}) => {
  const totalSourceEgressGB = useMemo(() => sumSourceMonthlyEgressGB(sourceInfra), [sourceInfra]);

  const { rows, lowestRow } = useMemo(() => {
    const computed: CostRow[] = candidates.slice(0, 8).map((candidate, index) => {
      const { compute, disk, nlb, egress, total } = estimateCandidateMonthlyCost(candidate, sourceInfra);
      const csp = (candidate.targetCloud?.csp || 'cloud').toUpperCase();
      const region = candidate.targetCloud?.region || '-';

      return {
        index,
        label: `c ${index + 1} (${csp})`,
        cspRegion: `${csp} / ${region}`,
        compute,
        disk,
        nlb,
        egress,
        total,
      };
    });

    const lowest = computed.reduce<CostRow | null>(
      (best, row) => (!best || row.total < best.total ? row : best),
      null
    );

    return { rows: computed, lowestRow: lowest };
  }, [candidates, sourceInfra]);

  if (rows.length === 0) return null;

  return (
    <div className="bg-bg-panel/40 border border-border-main/50 rounded-xl p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <DollarSign className="w-4 h-4 text-emerald-500" />
          <span className="text-sm font-extrabold text-text-main">
            Monthly Cost Breakdown (Compute, Disk, NLB{totalSourceEgressGB > 0 ? `, Egress ${totalSourceEgressGB} GB/mo` : ''})
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {typeof selectedIndex === 'number' && rows[selectedIndex] && (
            <span className="text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-teal-500/10 border border-teal-500/30 text-teal-600 dark:text-teal-400">
              Selected: {rows[selectedIndex].label} (${rows[selectedIndex].total.toFixed(2)}/mo)
            </span>
          )}
          {lowestRow && (
            <span className="text-xs font-extrabold px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400">
              Lowest Est. Cost: {lowestRow.label} (${lowestRow.total.toFixed(2)}/mo)
            </span>
          )}
        </div>
      </div>

      <div className="w-full h-[280px]">
        <ResponsiveContainer width="100%" height={280}>
          <BarChart
            data={rows}
            margin={{ top: 10, right: 16, left: 4, bottom: 8 }}
            onClick={(state: any) => {
              if (
                onSelectCandidate &&
                state &&
                typeof state.activeTooltipIndex === 'number' &&
                rows[state.activeTooltipIndex]
              ) {
                onSelectCandidate(rows[state.activeTooltipIndex].index);
              }
            }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.2)" />
            <XAxis
              dataKey="label"
              tick={{ fill: 'var(--text-muted)', fontSize: 12 }}
              axisLine={{ stroke: 'rgba(148, 163, 184, 0.3)' }}
            />
            <YAxis
              tick={{ fill: 'var(--text-muted)', fontSize: 12 }}
              axisLine={{ stroke: 'rgba(148, 163, 184, 0.3)' }}
              tickFormatter={(v) => `$${v}`}
            />
            <Tooltip content={<CostTooltip />} />
            <Legend wrapperStyle={{ fontSize: 13 }} />
            <Bar
              dataKey="compute"
              name="Compute"
              stackId="tco"
              fill="#10b981"
              className={onSelectCandidate ? 'cursor-pointer' : undefined}
            />
            <Bar
              dataKey="disk"
              name="Disk"
              stackId="tco"
              fill="#14b8a6"
              className={onSelectCandidate ? 'cursor-pointer' : undefined}
            />
            <Bar
              dataKey="nlb"
              name="NLB"
              stackId="tco"
              fill="#0f766e"
              radius={totalSourceEgressGB > 0 ? [0, 0, 0, 0] : [4, 4, 0, 0]}
              className={onSelectCandidate ? 'cursor-pointer' : undefined}
            />
            {totalSourceEgressGB > 0 && (
              <Bar
                dataKey="egress"
                name="Est. Egress"
                stackId="tco"
                fill="#f59e0b"
                radius={[4, 4, 0, 0]}
                className={onSelectCandidate ? 'cursor-pointer' : undefined}
              />
            )}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};
