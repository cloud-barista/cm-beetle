import { describe, expect, it } from 'vitest';
import { buildObjectTree, formatBytes } from './objectTree';

describe('objectTree utilities', () => {
  it('builds a hierarchical tree with folder rollups and folders-first alphabetical sorting', () => {
    const tree = buildObjectTree([
      { key: 'readme.txt', sizeBytes: 120 },
      { key: 'logs/2026/app.log', sizeBytes: 500 },
      { key: 'logs/2026/error.log', sizeBytes: 300 },
      { key: 'assets/logo.png', sizeBytes: 1024 },
    ]);

    expect(tree.map((n) => n.name)).toEqual(['assets', 'logs', 'readme.txt']);
    expect(tree[0].isFolder).toBe(true);
    expect(tree[0].sizeBytes).toBe(1024);
    expect(tree[0].objectCount).toBe(1);

    const logsFolder = tree[1];
    expect(logsFolder.isFolder).toBe(true);
    expect(logsFolder.sizeBytes).toBe(800);
    expect(logsFolder.objectCount).toBe(2);
    expect(logsFolder.children[0].name).toBe('2026');
    expect(logsFolder.children[0].children.map((c) => c.name)).toEqual(['app.log', 'error.log']);

    expect(tree[2].isFolder).toBe(false);
    expect(tree[2].sizeBytes).toBe(120);
  });

  it('formats byte values into readable binary units', () => {
    expect(formatBytes(0)).toBe('0 Bytes');
    expect(formatBytes(512)).toBe('512 Bytes');
    expect(formatBytes(1024)).toBe('1 KB');
    expect(formatBytes(1536, 1)).toBe('1.5 KB');
    expect(formatBytes(1024 * 1024 * 2)).toBe('2 MB');
  });
});
