import { describe, expect, it } from 'vitest';
import type { OnpremNode } from '../../../types/migration';
import {
  extractConnectionList,
  extractNodeGpus,
  extractUnknownErrorMessage,
  getPemByteSize,
  hasAuth,
  looksLikeSecret,
  mapConnectionToServerRow,
  normalizePemKey,
  parseCsvToObjects,
  parseImportedServerFile,
  parseYamlToObjects,
  tryDecodeBase64Username,
} from './extractionUtils';
import type { ServerRow } from './extractionTypes';

const makeRow = (overrides: Partial<ServerRow> = {}): ServerRow => ({
  localId: 'r-1',
  connId: '',
  name: 'web-01',
  description: '',
  ip: '10.0.1.10',
  port: '22',
  user: 'ubuntu',
  privateKey: '',
  password: '',
  authMode: 'key',
  connectionStatus: '',
  agentStatus: '',
  connectionFailedMsg: '',
  agentFailedMsg: '',
  ...overrides,
});

describe('extractionUtils', () => {
  it('normalizes escaped PEM newlines and computes byte size', () => {
    const normalized = normalizePemKey('  LINE1\\nLINE2  ');
    expect(normalized).toBe('LINE1\nLINE2');
    expect(getPemByteSize('')).toBe('0');
    expect(getPemByteSize('abc')).toBe('3');
  });

  it('detects secret-like usernames and decodes short base64 usernames', () => {
    expect(looksLikeSecret('ubuntu')).toBe(false);
    expect(looksLikeSecret('A'.repeat(40))).toBe(true);
    expect(tryDecodeBase64Username(btoa('cb-user'))).toBe('cb-user');
    expect(tryDecodeBase64Username('!!!not-base64!!!')).toBeNull();
  });

  it('checks authentication from row or shared credentials', () => {
    expect(hasAuth(makeRow(), false, '', '')).toBe(false);
    expect(hasAuth(makeRow({ password: 'secret' }), false, '', '')).toBe(true);
    expect(hasAuth(makeRow(), true, 'pem-content', '')).toBe(true);
    expect(hasAuth(makeRow(), true, '', 'shared-pw')).toBe(true);
  });

  it('parses RFC-4180 CSV with BOM, quoted commas, and multiline key', () => {
    const csv =
      '\uFEFFname,description,ip_address,private_key\n' +
      'ai-1,"Primary, GPU",10.0.1.11,"KEYLINE1\nKEYLINE2"\n';
    const rows = parseCsvToObjects(csv);
    expect(rows).toHaveLength(1);
    expect(rows[0].name).toBe('ai-1');
    expect(rows[0].description).toBe('Primary, GPU');
    expect(rows[0].private_key).toBe('KEYLINE1\nKEYLINE2');
  });

  it('parses YAML connection lists including block scalars', () => {
    const yaml = [
      '- name: gpu-01',
      '  ip_address: "10.0.1.20"',
      '  private_key: |',
      '    KEY-A',
      '    KEY-B',
      '- name: db-01',
      '  ip_address: 10.0.1.30',
      '  password: pw',
    ].join('\n');
    const items = parseYamlToObjects(yaml);
    expect(items).toHaveLength(2);
    expect(items[0].private_key).toBe('KEY-A\nKEY-B');
    expect(items[1].name).toBe('db-01');
  });

  it('imports JSON, CSV, and YAML files into ServerRow entries', () => {
    const jsonRows = parseImportedServerFile(
      'hosts.json',
      JSON.stringify([{ name: 'h1', ip: '10.0.0.1', port: 2222, password: 'pw' }])
    );
    expect(jsonRows).toHaveLength(1);
    expect(jsonRows[0].authMode).toBe('password');
    expect(jsonRows[0].port).toBe('2222');

    const empty = parseImportedServerFile('empty.csv', 'name,ip\n');
    expect(empty).toEqual([]);
  });

  it('extracts connection lists and maps records to ServerRow', () => {
    const list = extractConnectionList({
      connection_info: [
        { id: 'c-1', name: 'vm1', ip_address: '10.0.1.11', ssh_port: 22, connection_status: 'success' },
      ],
    });
    expect(list).toHaveLength(1);
    const row = mapConnectionToServerRow(list[0], 0);
    expect(row.connId).toBe('c-1');
    expect(row.ip).toBe('10.0.1.11');
    expect(row.port).toBe('22');
    expect(extractConnectionList(null)).toEqual([]);
  });

  it('extracts GPU cards and unknown error messages safely', () => {
    const node = {
      machineId: 'm-1',
      hostname: 'gpu-1',
      gpuCards: [{ vendor: 'NVIDIA', model: 'T4', memoryTotalGB: 16 }],
    } as unknown as OnpremNode;
    expect(extractNodeGpus(node)).toHaveLength(1);
    expect(
      extractUnknownErrorMessage({ response: { data: { message: 'Invalid key' } } }, 'fallback')
    ).toBe('Invalid key');
    expect(extractUnknownErrorMessage(new Error('Timeout'), 'fallback')).toBe('Timeout');
    expect(extractUnknownErrorMessage(42, 'fallback')).toBe('fallback');
  });
});
