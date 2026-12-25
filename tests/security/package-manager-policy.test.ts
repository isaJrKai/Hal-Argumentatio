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
  it('pins the patched transitive dependencies reported by the security audit', () => {
    const lock = readFileSync(path.join(root, 'bun.lock'), 'utf8');
    expect(packageJson.overrides['cross-spawn']).toBe('7.1.2');
    expect(packageJson.overrides.ws).toBe('8.23.1');
    expect(lock).toContain('cross-spawn@7.1.2');
    expect(lock).toContain('ws@8.23.1');
    expect(lock).not.toContain('cross-spawn@7.0.6');
    expect(lock).not.toContain('ws@8.22.1');
  });

  it('pins patched Vite and Hono releases from the December 2026 advisories', () => {
    const lock = readFileSync(path.join(root, 'bun.lock'), 'utf8');
    expect(packageJson.devDependencies.vite).toBe('^6.4.6');
    expect(packageJson.overrides.hono).toBe('4.13.26');
    expect(lock).toContain('vite@6.4.6');
    expect(lock).toContain('hono@4.13.26');
    expect(lock).not.toContain('vite@6.4.5');
    expect(lock).not.toContain('hono@4.13.16');
  });

});
