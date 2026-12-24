export interface ServerRow {
  localId: string;
  connId: string;
  name: string;
  description: string;
  ip: string;
  port: string;
  user: string;
  privateKey: string;
  password: string;
  authMode: 'key' | 'password';
  connectionStatus: string;
  agentStatus: string;
  connectionFailedMsg: string;
  agentFailedMsg: string;
}

export interface SourceGroupStatusCount {
  connection_info_total?: number;
  count_connection_success?: number;
  count_connection_failed?: number;
  count_agent_success?: number;
  count_agent_failed?: number;
}

export interface SourceGroupRecord {
  id: string;
  name: string;
  description?: string;
  connection_info_status_count?: SourceGroupStatusCount;
  [key: string]: unknown;
}

export interface SavedSourceModelSnapshot {
  id: string;
  name: string;
  description?: string;
  version: string;
  updatedTime?: string;
}

export interface PendingConnectionDelete {
  localId: string;
  connId: string;
  name: string;
}
