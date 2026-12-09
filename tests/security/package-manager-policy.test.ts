import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const packageJson = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
const ci = readFileSync(path.join(root, '.github/workflows/ci.yml'), 'utf8');

describe('single package-manager release contract', () => {
  it('declares the pinned Bun package manager', () => {
    expect(packageJson.packageManager).toBe('bun@1.4.4');
  });

  it('retains bun.lock and rejects competing lockfiles', () => {
    expect(existsSync(path.join(root, 'bun.lock'))).toBe(true);
    for (const file of ['package-lock.json', 'yarn.lock', 'pnpm-lock.yaml']) {
      expect(existsSync(path.join(root, file)), `${file} must not be committed beside bun.lock`).toBe(false);
    }
  });

  it('installs and runs CI through the frozen Bun dependency graph', () => {
    expect(ci).toContain('bun install --frozen-lockfile');
    expect(ci).toContain('bun run test:ci');
    expect(ci).toContain('bun run build');
    expect(ci).not.toMatch(/\bnpm\s+(?:ci|install|run|audit)\b/);
    expect(ci).not.toMatch(/\bnpx\s+/);
  });
});
