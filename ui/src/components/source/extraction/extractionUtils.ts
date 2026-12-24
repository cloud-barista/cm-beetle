import type { JsonRecord } from '../../../types/beetleApi';
import type { GpuCardProperty, OnpremNode } from '../../../types/migration';
import type {
  ServerRow,
  SourceGroupRecord,
  SourceGroupStatusCount,
} from './extractionTypes';

export const SAMPLE_MIG_ID = 'sg-sample-mig-testbed';
export const SAMPLE_AI_ID = 'sg-sample';

export const SAMPLE_MIG_GROUP: SourceGroupRecord = {
  id: SAMPLE_MIG_ID,
  name: '[Sample] migration-testbed',
  description:
    '5-Node AWS Migration Testbed (vm1 Nginx, vm2 NFS, vm3 MariaDB, vm4 Tomcat, vm5 HAProxy NLB)',
  connection_info_status_count: {
    connection_info_total: 5,
    count_connection_success: 5,
    count_connection_failed: 0,
    count_agent_success: 5,
    count_agent_failed: 0,
  },
};

export const SAMPLE_AI_GROUP: SourceGroupRecord = {
  id: SAMPLE_AI_ID,
  name: '[Sample] ai-stack-testbed',
  description:
    '9-Node AWS AI Stack Testbed (3 AI Inference, 3 Analytics Compute, 3 Backend & DB on 10.0.1.x)',
  connection_info_status_count: {
    connection_info_total: 9,
    count_connection_success: 9,
    count_connection_failed: 0,
    count_agent_success: 9,
    count_agent_failed: 0,
  },
};

export const SAMPLE_MIG_TESTBED_CONNECTIONS: JsonRecord[] = [
  { id: 'mig-c1', name: 'vm1', description: 'Web Server - Nginx HTTP/HTTPS (:80, :443, :8080)', ip_address: '10.0.1.11', ssh_port: '22', user: 'ubuntu', connection_status: 'success', agent_status: 'success', connection_failed_message: '', agent_failed_message: '' },
  { id: 'mig-c2', name: 'vm2', description: 'File Server - NFS Storage (:2049, :111)', ip_address: '10.0.1.12', ssh_port: '22', user: 'ubuntu', connection_status: 'success', agent_status: 'success', connection_failed_message: '', agent_failed_message: '' },
  { id: 'mig-c3', name: 'vm3', description: 'Database Server - MariaDB Primary (:3306)', ip_address: '10.0.1.13', ssh_port: '22', user: 'ubuntu', connection_status: 'success', agent_status: 'success', connection_failed_message: '', agent_failed_message: '' },
  { id: 'mig-c4', name: 'vm4', description: 'Application Server - Apache Tomcat (:8080, :8443)', ip_address: '10.0.1.14', ssh_port: '22', user: 'ubuntu', connection_status: 'success', agent_status: 'success', connection_failed_message: '', agent_failed_message: '' },
  { id: 'mig-c5', name: 'vm5', description: 'Load Balancer - HAProxy (:80, :443, :9999, :8404)', ip_address: '10.0.1.15', ssh_port: '22', user: 'ubuntu', connection_status: 'success', agent_status: 'success', connection_failed_message: '', agent_failed_message: '' },
];

export const SAMPLE_AI_STACK_CONNECTIONS: JsonRecord[] = [
  { id: 'sample-c1', name: 'ai-gpu-01', description: 'AI Inference Primary - Ollama (:11434) + gemma4:e2b + bge-m3 + Kotaemon (:7860)', ip_address: '10.0.1.11', ssh_port: '22', user: 'ubuntu', connection_status: 'success', agent_status: 'success', connection_failed_message: '', agent_failed_message: '' },
  { id: 'sample-c2', name: 'ai-gpu-02', description: 'AI Inference Worker 1 - Ollama Runtime (:11434)', ip_address: '10.0.1.12', ssh_port: '22', user: 'ubuntu', connection_status: 'success', agent_status: 'success', connection_failed_message: '', agent_failed_message: '' },
  { id: 'sample-c3', name: 'ai-gpu-03', description: 'AI Inference Worker 2 - vLLM / Vector Worker (:8000, :11434)', ip_address: '10.0.1.13', ssh_port: '22', user: 'ubuntu', connection_status: 'success', agent_status: 'success', connection_failed_message: '', agent_failed_message: '' },
  { id: 'sample-c4', name: 'data-master-01', description: 'Analytics Compute Master - Spark / Airflow Coordinator (:8080, :7077)', ip_address: '10.0.1.21', ssh_port: '22', user: 'ubuntu', connection_status: 'success', agent_status: 'success', connection_failed_message: '', agent_failed_message: '' },
  { id: 'sample-c5', name: 'data-worker-01', description: 'Analytics Compute Worker - PySpark Worker (:8081, :7077)', ip_address: '10.0.1.22', ssh_port: '22', user: 'ubuntu', connection_status: 'success', agent_status: 'success', connection_failed_message: '', agent_failed_message: '' },
  { id: 'sample-c6', name: 'data-etl-01', description: 'Analytics Compute ETL - Kafka / Batch ETL Preprocessing (:9092, :5044)', ip_address: '10.0.1.23', ssh_port: '22', user: 'ubuntu', connection_status: 'success', agent_status: 'success', connection_failed_message: '', agent_failed_message: '' },
  { id: 'sample-c7', name: 'db-primary-01', description: 'Backend & DB - PostgreSQL Primary Database (:5432)', ip_address: '10.0.1.31', ssh_port: '22', user: 'ubuntu', connection_status: 'success', agent_status: 'success', connection_failed_message: '', agent_failed_message: '' },
  { id: 'sample-c8', name: 'backend-api-01', description: 'Backend & DB - FastAPI / Nginx Application Server (:80, :443, :8000)', ip_address: '10.0.1.32', ssh_port: '22', user: 'ubuntu', connection_status: 'success', agent_status: 'success', connection_failed_message: '', agent_failed_message: '' },
  { id: 'sample-c9', name: 'storage-gateway-01', description: 'Backend & DB - MinIO / NFS Storage Gateway (:9000, :9001, :2049)', ip_address: '10.0.1.33', ssh_port: '22', user: 'ubuntu', connection_status: 'success', agent_status: 'success', connection_failed_message: '', agent_failed_message: '' },
];

// Normalize PEM private key (handles both multiline .pem and _oneline.pem with literal \n)
export function normalizePemKey(raw: string): string {
  return String(raw || '').trim().replace(/\\n/g, '\n');
}

// Calculate UTF-8 byte length of a PEM key string for badge display
export function getPemByteSize(pem: string): string {
  if (!pem) return '0';
  return new Blob([pem]).size.toLocaleString();
}

// Treat long base64-like strings as leaked secret material rather than a plain username
export function looksLikeSecret(value: string): boolean {
  return value.length > 32 && /^[A-Za-z0-9+/=]+$/.test(value);
}

// Decode short printable base64 usernames when backends encode them instead of encrypting
export function tryDecodeBase64Username(value: string): string | null {
  try {
    const decoded = atob(value);
    if (decoded && decoded.length <= 64 && /^[\x20-\x7E]+$/.test(decoded)) {
      return decoded;
    }
  } catch {
    return null;
  }
  return null;
}

export function hasAuth(
  row: ServerRow,
  useCommonCred: boolean,
  commonKey: string,
  commonPassword: string
): boolean {
  return Boolean(row.privateKey || row.password || (useCommonCred && (commonKey || commonPassword)));
}

let rowSeqCounter = 0;

export function createEmptyServerRow(): ServerRow {
  rowSeqCounter += 1;
  return {
    localId: `r-${Date.now()}-${rowSeqCounter}`,
    connId: '',
    name: '',
    description: '',
    ip: '',
    port: '',
    user: '',
    privateKey: '',
    password: '',
    authMode: 'key',
    connectionStatus: '',
    agentStatus: '',
    connectionFailedMsg: '',
    agentFailedMsg: '',
  };
}

export function nextGeneratedGroupId(): string {
  return `sg-${Date.now()}`;
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : value === undefined || value === null ? '' : String(value);
}

export function extractConnectionList(data: unknown): JsonRecord[] {
  if (Array.isArray(data)) {
    return data.filter((item): item is JsonRecord => Boolean(item) && typeof item === 'object');
  }
  if (data && typeof data === 'object') {
    const obj = data as { connection_info?: unknown };
    if (Array.isArray(obj.connection_info)) {
      return obj.connection_info.filter(
        (item): item is JsonRecord => Boolean(item) && typeof item === 'object'
      );
    }
  }
  return [];
}

export function mapConnectionToServerRow(conn: JsonRecord, index: number): ServerRow {
  const connId = asString(conn.id);
  const sshPort = conn.ssh_port ?? conn.port;
  return {
    localId: `api-${connId || index}`,
    connId,
    name: asString(conn.name),
    description: asString(conn.description),
    ip: asString(conn.ip_address || conn.ip),
    port: sshPort ? String(sshPort) : '',
    user: asString(conn.user),
    privateKey: '',
    password: '',
    authMode: 'key',
    connectionStatus: asString(conn.connection_status),
    agentStatus: asString(conn.agent_status),
    connectionFailedMsg: asString(conn.connection_failed_message),
    agentFailedMsg: asString(conn.agent_failed_message),
  };
}

// Parse RFC-4180 CSV text (supports UTF-8 BOM, quoted commas, and multiline private_key fields)
export function parseCsvToObjects(rawText: string): Record<string, string>[] {
  const text = rawText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentField += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentField += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentField);
      currentField = '';
    } else if (ch === '\r' && next === '\n') {
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }
  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    rows.push(currentRow);
  }

  const nonEmptyRows = rows.filter((r) => r.some((cell) => cell.trim() !== ''));
  if (nonEmptyRows.length < 2) return [];
  const headers = nonEmptyRows[0].map((h) => h.trim().toLowerCase());
  return nonEmptyRows.slice(1).map((cells) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = (cells[idx] ?? '').trim();
    });
    return obj;
  });
}

// Parse YAML list of connection objects (supports OpenTofu yamlencode block scalars and quoted strings)
export function parseYamlToObjects(rawText: string): Record<string, string>[] {
  const lines = rawText.replace(/^\uFEFF/, '').split(/\r?\n/);
  const items: Record<string, string>[] = [];
  let currentItem: Record<string, string> | null = null;
  let blockKey: string | null = null;
  let blockIndent = 0;
  let blockContentIndent = -1;
  let blockLines: string[] = [];

  const flushBlock = () => {
    if (currentItem && blockKey) {
      currentItem[blockKey] = blockLines.join('\n');
    }
    blockKey = null;
    blockIndent = 0;
    blockContentIndent = -1;
    blockLines = [];
  };

  const unquoteYamlValue = (val: string): string => {
    const trimmed = val.trim();
    if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
      return trimmed
        .slice(1, -1)
        .replace(/\\n/g, '\n')
        .replace(/\\"/g, '"')
        .replace(/\\\\/g, '\\');
    }
    if (trimmed.length >= 2 && trimmed.startsWith("'") && trimmed.endsWith("'")) {
      return trimmed.slice(1, -1).replace(/''/g, "'");
    }
    return trimmed;
  };

  const parseKeyValue = (
    lineContent: string,
    target: Record<string, string>,
    lineIndent: number
  ) => {
    const colonIdx = lineContent.indexOf(':');
    if (colonIdx === -1) return;
    const key = unquoteYamlValue(lineContent.slice(0, colonIdx)).toLowerCase();
    const rawVal = lineContent.slice(colonIdx + 1).trim();
    if (/^[|>][-+]?$/.test(rawVal)) {
      blockKey = key;
      blockIndent = lineIndent;
      blockContentIndent = -1;
      blockLines = [];
    } else {
      target[key] = unquoteYamlValue(rawVal);
    }
  };

  for (const line of lines) {
    const trimmed = line.trim();
    const indent = line.search(/\S/);

    if (blockKey) {
      if (trimmed === '') {
        blockLines.push('');
        continue;
      }
      if (indent > blockIndent) {
        if (blockContentIndent === -1) blockContentIndent = indent;
        blockLines.push(line.slice(Math.min(blockContentIndent, indent)));
        continue;
      }
      flushBlock();
    }

    if (!trimmed || trimmed.startsWith('#') || trimmed === '---' || trimmed === '...') continue;

    if (trimmed.startsWith('- ') || trimmed === '-') {
      if (currentItem && Object.keys(currentItem).length > 0) {
        items.push(currentItem);
      }
      currentItem = {};
      const afterDash = trimmed.slice(1).trim();
      if (afterDash) {
        parseKeyValue(afterDash, currentItem, indent);
      }
    } else if (currentItem) {
      parseKeyValue(trimmed, currentItem, indent);
    }
  }

  flushBlock();
  if (currentItem && Object.keys(currentItem).length > 0) {
    items.push(currentItem);
  }
  return items;
}

export function parseImportedServerFile(fileName: string, content: string): ServerRow[] {
  const lowerName = fileName.toLowerCase();
  const trimmed = content.trim();
  const isJson = lowerName.endsWith('.json') || trimmed.startsWith('[');
  const isYaml =
    lowerName.endsWith('.yaml') ||
    lowerName.endsWith('.yml') ||
    (!lowerName.endsWith('.csv') && !isJson && (trimmed.startsWith('-') || trimmed.startsWith('---')));

  const parsed: unknown = isJson
    ? JSON.parse(content)
    : isYaml
      ? parseYamlToObjects(content)
      : parseCsvToObjects(content);

  if (!Array.isArray(parsed) || parsed.length === 0) return [];

  return parsed
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
    .map((item, idx) => {
      const rawKey = normalizePemKey(
        asString(item.private_key || item.saved_private_key || item.privateKey)
      );
      const rawPort = item.ssh_port ?? item.port;
      const password = asString(item.password);
      return {
        localId: `import-${idx}-${Date.now()}`,
        connId: '',
        name: asString(item.name) || `Host ${idx + 1}`,
        description: asString(item.description),
        ip: asString(item.ip_address || item.ip),
        port: rawPort ? String(rawPort) : '22',
        user: asString(item.user) || 'ubuntu',
        privateKey: rawKey,
        password,
        authMode: password && !rawKey ? 'password' : 'key',
        connectionStatus: '',
        agentStatus: '',
        connectionFailedMsg: '',
        agentFailedMsg: '',
      };
    });
}

// Matches cm-butterfly & mc-terrarium source_connections_*.csv specification
export function buildTemplateCsv(): string {
  const headers = ['name', 'description', 'ip_address', 'ssh_port', 'user', 'password', 'private_key'];
  const sampleRows = [
    'ai-gpu-01,"AI Inference Primary - Ollama (:11434) + gemma4:e2b + bge-m3 + Kotaemon (:7860)",10.0.1.11,22,ubuntu,,',
    'data-master-01,"Analytics Compute Master - Spark / Airflow (:8080, :7077)",10.0.1.21,22,ubuntu,,',
    'db-primary-01,"Backend & DB - PostgreSQL Primary (:5432)",10.0.1.31,22,ubuntu,,',
  ];
  return '\uFEFF' + [headers.join(','), ...sampleRows].join('\n') + '\n';
}

export function extractNodeGpus(node: OnpremNode): GpuCardProperty[] {
  if (Array.isArray(node.gpuCards) && node.gpuCards.length > 0) {
    return node.gpuCards;
  }
  const legacyGpus = (node as { gpus?: unknown }).gpus;
  if (Array.isArray(legacyGpus)) {
    return legacyGpus.filter(
      (g): g is GpuCardProperty => Boolean(g) && typeof g === 'object'
    );
  }
  return [];
}

export function getGroupStatusCount(group: SourceGroupRecord): SourceGroupStatusCount | undefined {
  const sc = group.connection_info_status_count;
  if (!sc || typeof sc !== 'object') return undefined;
  return sc;
}

export function extractUnknownErrorMessage(err: unknown, fallback: string): string {
  if (err && typeof err === 'object') {
    const obj = err as {
      response?: { data?: { message?: unknown; error?: unknown } };
      message?: unknown;
    };
    if (typeof obj.response?.data?.message === 'string' && obj.response.data.message) {
      return obj.response.data.message;
    }
    if (typeof obj.response?.data?.error === 'string' && obj.response.data.error) {
      return obj.response.data.error;
    }
    if (typeof obj.message === 'string' && obj.message) {
      return obj.message;
    }
  }
  return fallback;
}
