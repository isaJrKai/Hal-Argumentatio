import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const server = readFileSync(new URL('../../server.ts', import.meta.url), 'utf8');
const routeStart = server.indexOf("app.post('/api/audit/website'");
const routeEnd = server.indexOf("app.get('/api/learning/winloss'", routeStart);
const auditRoute = server.slice(routeStart, routeEnd);

describe('website audit evidence persistence', () => {
  it('commits linked lead measurements, lifecycle evidence and Work History in one transaction', () => {
    expect(routeStart).toBeGreaterThanOrEqual(0);
    expect(routeEnd).toBeGreaterThan(routeStart);
    expect(auditRoute).toContain('await pgDb.transaction(async tx =>');
    expect(auditRoute).toContain('eq(leads.contractorId, contractorId)');
    expect(auditRoute).toContain('eq(leads.status, linkedLead.status)');
    expect(auditRoute).toContain('eq(leads.updatedAt, linkedLead.updatedAt)');
    expect(auditRoute).toContain('await tx.insert(leadEvents).values({');
    expect(auditRoute).toContain('await recordWorkEvent(tx, workEvent)');
    expect(auditRoute).not.toContain('await pgDb.update(leads)');
  });

  it('does not fabricate performance, SEO or revenue metrics', () => {
    expect(auditRoute).toContain('mobileSpeedScore: technicalAudit?.pageSpeed.mobile?.performanceScore ?? null');
    expect(auditRoute).toContain('desktopSpeedScore: technicalAudit?.pageSpeed.desktop?.performanceScore ?? null');
    expect(auditRoute).toContain('seoHealthScore: technicalAudit?.pageSpeed.mobile?.seoScore ?? technicalAudit?.technicalSeoScore ?? null');
    expect(auditRoute).toContain('estimatedLostLeadsMonthly: null');
    expect(auditRoute).toContain('estimatedLostRevenueMonthlyUsd: null');
    expect(auditRoute).toContain("pageSpeedStatus: technicalAudit?.pageSpeed.status ?? 'unavailable'");
  });
});
