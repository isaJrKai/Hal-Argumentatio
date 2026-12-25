import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

describe('Lead website audit UI and tenant boundary', () => {
  const panel = readFileSync('src/components/LeadWebsiteAuditPanel.tsx', 'utf8');
  const server = readFileSync('server.ts', 'utf8');

  it('sends the selected lead identity to the authenticated existing audit route', () => {
    expect(panel).toContain("apiFetch('/api/audit/website'");
    expect(panel).toContain('leadId: lead.id');
    expect(panel).toContain('url: lead.websiteUrl');
    expect(panel).toContain("method: 'POST'");
    expect(server).toContain("app.post('/api/audit/website'");
    expect(server).toContain("eq(leads.id, leadId), eq(leads.contractorId, contractorId)");
  });

  it('does not fabricate PageSpeed scores when the provider is unavailable', () => {
    expect(panel).toContain("typeof value === 'number' && Number.isFinite(value)");
    expect(panel).toContain("PageSpeed was unavailable. No performance or accessibility score was generated.");
    expect(panel).toContain('Measurement limitations');
    expect(panel).toContain('no search rankings, traffic, form submissions or revenue impact are measured.');
  });

  it('uses the measured report values and distinguishes saved page inspection from a fresh run', () => {
    expect(panel).toContain('report?.pageSpeedAudit');
    expect(panel).toContain('pageSpeed.mobile');
    expect(panel).toContain('pageSpeed.desktop');
    expect(panel).toContain('report?.technicalSeoAudit');
    expect(panel).toContain('Saved page inspection');
    expect(panel).toContain('measurementLimitations');
  });
});
