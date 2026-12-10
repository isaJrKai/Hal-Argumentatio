import { describe, expect, it } from 'vitest';
import { isPrivateIpv4, isPrivateIpv6 } from '../../src/tools/guardedFetch';
import { siteAuditTool } from '../../src/tools/siteAudit';
import { getToolDefinition, listToolDefinitions } from '../../src/tools/registry';

describe('evidence-governed tool estate', () => {
  it('blocks private, loopback, link-local and metadata IPv4 ranges', () => {
    for (const address of ['127.0.0.1','10.1.2.3','172.16.0.1','192.168.1.1','169.254.169.254','100.100.100.200','0.0.0.0','224.0.0.1']) {
      expect(isPrivateIpv4(address), address).toBe(true);
    }
    expect(isPrivateIpv4('8.8.8.8')).toBe(false);
  });

  it('blocks IPv6 loopback, unique local, link local and mapped destinations', () => {
    for (const address of ['::','::1','fc00::1','fd12:3456::1','fe80::1','::ffff:127.0.0.1','ff02::1','2001:db8::1']) {
      expect(isPrivateIpv6(address), address).toBe(true);
    }
    expect(isPrivateIpv6('2606:4700:4700::1111')).toBe(false);
  });

  it('rejects unsafe URL schemes and embedded credentials before network access', async () => {
    const fetcher = (await import('../../src/tools/guardedFetch')).createGuardedFetch({
      workspaceId: 'workspace-a',
      toolRunId: 'run-a',
      signal: new AbortController().signal,
      maxEvidenceRecords: 3,
      recordEvidence: async () => undefined,
    });
    await expect(fetcher.request('file:///etc/passwd')).rejects.toThrow(/HTTP and HTTPS/);
    await expect(fetcher.request('http://user:password@example.com')).rejects.toThrow(/credentials/);
    await expect(fetcher.request('http://127.0.0.1')).rejects.toThrow(/non-public IPv4/);
    await expect(fetcher.request('http://169.254.169.254/latest/meta-data')).rejects.toThrow(/non-public IPv4/);
    await expect(fetcher.request('http://service.local')).rejects.toThrow(/local or non-public hostname/);
  });

  it('registers the real site audit as measured with bounded controls', () => {
    expect(getToolDefinition('site_audit')).toBe(siteAuditTool);
    expect(siteAuditTool.truthMode).toBe('measured');
    expect(siteAuditTool.limits.timeoutMs).toBeLessThanOrEqual(30_000);
    expect(siteAuditTool.cache.ttlSeconds).toBe(86_400);
    expect(listToolDefinitions().map((tool) => tool.id)).toContain('site_audit');
  });
});
