'use client';

import React from 'react';
import { Network, Sliders } from 'lucide-react';
import { GatewayProperty, OnpremNetwork } from '../../../types/migration';

interface NetworkConfigSectionProps {
  tunedNetwork: OnpremNetwork | null;
  isEditingNetworkConfig: boolean;
  newGwIp: string;
  newGwIface: string;
  newCidr: string;
  onToggleEditNetwork: () => void;
  onNewGwIpChange: (value: string) => void;
  onNewGwIfaceChange: (value: string) => void;
  onAddGateway: () => void;
  onDeleteGateway: (idx: number) => void;
  onNewCidrChange: (value: string) => void;
  onAddCidr: (cidr: string) => void;
  onRemoveCidr: (cidr: string) => void;
}

export const NetworkConfigSection: React.FC<NetworkConfigSectionProps> = ({
  tunedNetwork,
  isEditingNetworkConfig,
  newGwIp,
  newGwIface,
  newCidr,
  onToggleEditNetwork,
  onNewGwIpChange,
  onNewGwIfaceChange,
  onAddGateway,
  onDeleteGateway,
  onNewCidrChange,
  onAddCidr,
  onRemoveCidr,
}) => {
  const gateways: GatewayProperty[] = tunedNetwork?.ipv4Networks?.defaultGateways || [];
  const cidrBlocks: string[] = tunedNetwork?.ipv4Networks?.cidrBlocks || [];

  return (
    <div className="space-y-3 p-5 bg-bg-input/40 border border-border-main/50 rounded-xl">
      <div className="flex flex-col md:flex-row md:items-center justify-between border-b border-border-main/20 pb-2.5 gap-2">
        <h4 className="text-sm font-bold text-emerald-600 dark:text-emerald-400 flex items-center">
          <Network className="w-4 h-4 mr-1.5 text-emerald-500" />
          1. Network Configuration
        </h4>
        <button
          type="button"
          onClick={onToggleEditNetwork}
          className={`px-3 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 shadow-md shadow-emerald-500/20 ${
            isEditingNetworkConfig
              ? 'bg-emerald-700 hover:bg-emerald-800 text-white border border-emerald-500/40'
              : 'bg-emerald-600 hover:bg-emerald-700 text-white border border-emerald-500/40'
          }`}
        >
          <Sliders className="w-3.5 h-3.5 text-white" />
          <span>{isEditingNetworkConfig ? 'Done Editing Network' : 'Edit Network Config'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm mt-2">
        <div className="bg-bg-panel/20 p-3 rounded-lg border border-border-main/20 space-y-2">
          <span className="text-text-muted font-semibold block mb-1">
            Gateways for VNet/Subnet estimation:
          </span>
          <div className="space-y-1.5">
            {gateways.map((gw, idx) => (
              <div
                key={idx}
                className="flex justify-between items-center bg-bg-panel px-2.5 py-1.5 rounded-lg border border-border-main/30 font-mono text-sm"
              >
                <span className="text-text-muted font-normal">{gw.interfaceName}</span>
                <div className="flex items-center gap-2">
                  <span className="text-text-main font-bold">{gw.ip}</span>
                  {isEditingNetworkConfig && (
                    <button
                      type="button"
                      onClick={() => onDeleteGateway(idx)}
                      className="text-red-400 hover:text-red-300 font-bold cursor-pointer"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>
            ))}
            {gateways.length === 0 && (
              <div className="text-xs text-text-muted italic">No gateways configured.</div>
            )}
          </div>

          {isEditingNetworkConfig && (
            <div className="pt-2 border-t border-border-main/20 flex gap-2 items-center">
              <input
                type="text"
                placeholder="Gateway IP (10.0.0.1)"
                value={newGwIp}
                onChange={(e) => onNewGwIpChange(e.target.value)}
                className="flex-1 min-w-0 bg-bg-panel border border-border-main/60 rounded-lg px-2.5 py-1 text-xs text-text-main font-mono"
              />
              <input
                type="text"
                placeholder="Interface (eth0)"
                value={newGwIface}
                onChange={(e) => onNewGwIfaceChange(e.target.value)}
                className="w-24 bg-bg-panel border border-border-main/60 rounded-lg px-2.5 py-1 text-xs text-text-main"
              />
              <button
                type="button"
                onClick={onAddGateway}
                className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap"
              >
                Add GW
              </button>
            </div>
          )}
        </div>

        {tunedNetwork?.ipv4Networks && (
          <div className="bg-bg-panel/20 p-3 rounded-lg border border-border-main/20 space-y-2">
            <span className="text-text-muted font-semibold block">Source Network CIDR Block:</span>
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {cidrBlocks.map((cidr, idx) => (
                <span
                  key={idx}
                  className="bg-emerald-500/10 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400 font-mono text-sm px-2 py-1 rounded-md font-extrabold flex items-center space-x-1.5 animate-fade-in"
                >
                  <span>{cidr}</span>
                  <button
                    type="button"
                    onClick={() => onRemoveCidr(cidr)}
                    className="hover:text-red-400 font-extrabold text-sm ml-1 transition cursor-pointer"
                  >
                    ✕
                  </button>
                </span>
              ))}
              {cidrBlocks.length === 0 && (
                <span className="text-sm text-text-muted italic">No CIDR blocks declared.</span>
              )}
            </div>
            <div className="flex items-center space-x-2 pt-1">
              <input
                type="text"
                value={newCidr}
                onChange={(e) => onNewCidrChange(e.target.value)}
                placeholder="e.g., 10.0.0.0/16"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    onAddCidr(newCidr);
                    onNewCidrChange('');
                  }
                }}
                className="flex-1 min-w-0 bg-bg-panel border border-border-main/50 text-text-main rounded-lg px-2.5 py-1.5 text-sm font-mono focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
              <button
                type="button"
                onClick={() => {
                  onAddCidr(newCidr);
                  onNewCidrChange('');
                }}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-4 py-1.5 rounded-lg text-sm cursor-pointer transition whitespace-nowrap"
              >
                Add CIDR
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
