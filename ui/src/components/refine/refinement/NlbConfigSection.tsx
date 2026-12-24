'use client';

import React from 'react';
import { Cpu, Sliders } from 'lucide-react';
import { OnpremNlb, OnpremNode } from '../../../types/migration';
import { collectNodeIps } from './refinementUtils';

interface NlbConfigSectionProps {
  tunedNlbs: OnpremNlb[];
  tunedNodes: OnpremNode[];
  isEditingNlbConfig: boolean;
  newNlbPort: string;
  newNlbProtocol: string;
  newNlbBackendName: string;
  newNlbServerIp: string;
  newNlbServerPort: string;
  onToggleEditNlb: () => void;
  onUpdateNlbListenerPort: (nlbIdx: number, port: number) => void;
  onDeleteNlbInstance: (nlbIdx: number) => void;
  onAddNlbInstance: () => void;
  onAddNlbServer: (nlbIdx: number) => void;
  onDeleteNlbServer: (nlbIdx: number, srvIdx: number) => void;
  onNewNlbPortChange: (value: string) => void;
  onNewNlbProtocolChange: (value: string) => void;
  onNewNlbBackendNameChange: (value: string) => void;
  onNewNlbServerIpChange: (value: string) => void;
  onNewNlbServerPortChange: (value: string) => void;
}

export const NlbConfigSection: React.FC<NlbConfigSectionProps> = ({
  tunedNlbs,
  tunedNodes,
  isEditingNlbConfig,
  newNlbPort,
  newNlbProtocol,
  newNlbBackendName,
  newNlbServerIp,
  newNlbServerPort,
  onToggleEditNlb,
  onUpdateNlbListenerPort,
  onDeleteNlbInstance,
  onAddNlbInstance,
  onAddNlbServer,
  onDeleteNlbServer,
  onNewNlbPortChange,
  onNewNlbProtocolChange,
  onNewNlbBackendNameChange,
  onNewNlbServerIpChange,
  onNewNlbServerPortChange,
}) => {
  const nodeIps = collectNodeIps(tunedNodes);

  return (
    <div className="space-y-3 p-5 bg-bg-input/40 border border-border-main/50 rounded-xl">
      <div className="flex flex-col md:flex-row md:items-center justify-between border-b border-border-main/20 pb-2.5 gap-2">
        <h4 className="text-sm font-bold text-emerald-600 dark:text-emerald-400 flex items-center">
          <Cpu className="w-4 h-4 mr-1.5 text-emerald-500" />
          4. Network Load Balancer (NLB) Configuration
        </h4>
        <button
          type="button"
          onClick={onToggleEditNlb}
          className={`px-3 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 shadow-md shadow-emerald-500/20 ${
            isEditingNlbConfig
              ? 'bg-emerald-700 hover:bg-emerald-800 text-white border border-emerald-500/40'
              : 'bg-emerald-600 hover:bg-emerald-700 text-white border border-emerald-500/40'
          }`}
        >
          <Sliders className="w-3.5 h-3.5 text-white" />
          <span>{isEditingNlbConfig ? 'Done Editing NLB' : 'Edit NLB Config'}</span>
        </button>
      </div>

      {tunedNlbs.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {tunedNlbs.map((nlb, idx) => (
            <div
              key={idx}
              className="bg-bg-panel border border-border-main/40 rounded-xl p-4.5 space-y-3.5 leading-relaxed text-sm relative"
            >
              <div className="flex justify-between items-center border-b border-border-main/40 pb-2">
                <span className="font-extrabold text-text-main text-base flex items-center">
                  <span className="w-2 h-2 bg-teal-500 rounded-full mr-2 animate-pulse" />
                  {nlb.software || 'Haproxy'} NLB
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-extrabold px-2.5 py-0.5 bg-teal-500/10 text-teal-600 dark:text-teal-400 rounded-full border border-teal-500/30 uppercase">
                    {nlb.listener?.protocol || 'tcp'} Mode
                  </span>
                  {isEditingNlbConfig && (
                    <button
                      type="button"
                      onClick={() => onDeleteNlbInstance(idx)}
                      className="text-red-400 hover:text-red-300 font-bold text-xs cursor-pointer ml-1"
                      title="Delete NLB instance"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-3 font-mono text-sm text-text-muted font-normal">
                <div className="flex justify-between items-center text-text-muted">
                  <span className="font-sans font-normal shrink-0">Traffic Ingress {'->'}</span>
                  {isEditingNlbConfig ? (
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-xs">Port:</span>
                      <input
                        type="number"
                        min="1"
                        max="65535"
                        value={nlb.listener?.port || 80}
                        onChange={(e) => onUpdateNlbListenerPort(idx, Number(e.target.value))}
                        className="w-20 bg-bg-input border border-border-main/60 rounded px-2 py-0.5 text-xs text-text-main font-bold"
                      />
                    </div>
                  ) : (
                    <span className="text-text-main font-bold">
                      {(nlb.listener?.protocol || 'tcp').toUpperCase()}{' '}
                      {nlb.listener?.bindAddress || '*'}:{nlb.listener?.port || 80}
                    </span>
                  )}
                </div>

                <div className="pl-4 border-l-2 border-teal-500/30 py-0.5 space-y-2">
                  <div className="text-xs text-teal-600 dark:text-teal-400 font-bold font-sans">
                    Load Balancing: {nlb.backend?.balance || 'roundrobin'}
                  </div>
                  <div className="text-xs text-text-muted">
                    Backend Group:{' '}
                    <span className="text-text-main font-bold">
                      {nlb.backend?.name || 'backend'}
                    </span>
                  </div>

                  <div className="space-y-1.5 pl-2 mt-1 border-l border-border-main/50">
                    {(nlb.backend?.servers || []).map((srv, sIdx) => (
                      <div key={sIdx} className="flex justify-between items-center text-xs">
                        <span>|-- {srv.name}</span>
                        <div className="flex items-center gap-1.5">
                          <span className="text-text-main font-bold">
                            {srv.ip}:{srv.port}
                          </span>
                          {isEditingNlbConfig && (
                            <button
                              type="button"
                              onClick={() => onDeleteNlbServer(idx, sIdx)}
                              className="text-red-400 hover:text-red-300 font-bold text-xs cursor-pointer"
                            >
                              ✕
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {isEditingNlbConfig && (
                    <div className="pt-2 border-t border-border-main/20 flex gap-1.5 items-center">
                      <datalist id={`nlb-node-ips-${idx}`}>
                        {nodeIps.map((opt) => (
                          <option key={`${opt.machineId}-${opt.ip}`} value={opt.ip}>
                            {`${opt.hostname} (${opt.ip})`}
                          </option>
                        ))}
                      </datalist>
                      <input
                        type="text"
                        list={`nlb-node-ips-${idx}`}
                        placeholder="Select Node or Enter IP"
                        value={newNlbServerIp}
                        onChange={(e) => onNewNlbServerIpChange(e.target.value)}
                        className="flex-1 min-w-0 bg-bg-input border border-border-main/60 rounded px-2 py-0.5 text-xs text-text-main"
                      />
                      <input
                        type="number"
                        placeholder="Port (80)"
                        value={newNlbServerPort}
                        onChange={(e) => onNewNlbServerPortChange(e.target.value)}
                        className="w-16 bg-bg-input border border-border-main/60 rounded px-2 py-0.5 text-xs text-text-main"
                      />
                      <button
                        type="button"
                        onClick={() => onAddNlbServer(idx)}
                        className="px-2 py-0.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-xs font-bold whitespace-nowrap cursor-pointer"
                      >
                        + Target
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="text-xs text-text-muted italic p-3 bg-bg-panel/20 rounded-lg border border-dashed border-border-main/50 text-center">
          No Network Load Balancer configured.
        </div>
      )}

      {isEditingNlbConfig && (
        <div className="pt-3 border-t border-border-main/20 flex flex-wrap gap-2 items-center bg-bg-panel/40 p-3 rounded-xl border border-border-main/20">
          <span className="text-xs font-extrabold text-text-main">Add Custom NLB Instance:</span>
          <input
            type="text"
            placeholder="Backend Name (backend_web)"
            value={newNlbBackendName}
            onChange={(e) => onNewNlbBackendNameChange(e.target.value)}
            className="bg-bg-panel border border-border-main/60 rounded px-2.5 py-1 text-xs text-text-main"
          />
          <input
            type="number"
            placeholder="Listener Port (80)"
            value={newNlbPort}
            onChange={(e) => onNewNlbPortChange(e.target.value)}
            className="w-28 bg-bg-panel border border-border-main/60 rounded px-2.5 py-1 text-xs text-text-main"
          />
          <select
            value={newNlbProtocol}
            onChange={(e) => onNewNlbProtocolChange(e.target.value)}
            className="bg-bg-panel border border-border-main/60 rounded px-2 py-1 text-xs text-text-main cursor-pointer"
          >
            <option value="tcp">TCP</option>
            <option value="http">HTTP</option>
          </select>
          <button
            type="button"
            onClick={onAddNlbInstance}
            className="px-3.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-extrabold cursor-pointer ml-auto transition"
          >
            + Add NLB
          </button>
        </div>
      )}
    </div>
  );
};
