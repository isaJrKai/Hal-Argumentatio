import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

describe('Public data exposure security', () => {
  const source = readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');

  it('does not expose internal lead notes, sales strategy, urgency or predicted LTV in public audit reports', () => {
    const start = source.indexOf("app.get('/api/public/audit/:id'");
    const end = source.indexOf("app.post('/api/public/audit/:id/book'", start);
    expect(start).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(start);
    const route = source.slice(start, end);
    expect(route).not.toContain('lead.notes');
    expect(route).not.toContain('lead.predictedLtv');
    expect(route).not.toContain('lead.urgencyScore');
    expect(route).not.toContain('outreachStrategy');
  });

  it('only serves published landing-page artifacts through public endpoints', () => {
    const jsonStart = source.indexOf("app.get('/api/public/landing/:id'");
    const htmlStart = source.indexOf("app.get('/landing/:id'");
    const htmlEnd = source.indexOf('// ─── CONTRACTOR LANDING PAGE STUDIO ENGINE', htmlStart);
    expect(jsonStart).toBeGreaterThanOrEqual(0);
    expect(htmlStart).toBeGreaterThan(jsonStart);
    const jsonRoute = source.slice(jsonStart, htmlStart);
    const htmlRoute = source.slice(htmlStart, htmlEnd);
    for (const route of [jsonRoute, htmlRoute]) {
      expect(route).toContain("inArray(hermesLabArtifacts.status, ['ready', 'deployed'])");
      expect(route).toContain("eq(hermesLabArtifacts.toolId, 'landing_page')");
    }
    expect(jsonRoute).toContain('hasOwnedLandingPageConfig(artifact)');
    expect(jsonRoute).toContain('id: hermesLabArtifacts.id');
    const publicProjection = jsonRoute.slice(jsonRoute.indexOf('return res.json({'));
    expect(publicProjection).not.toContain('contractorId');
    expect(htmlRoute).toContain('hasOwnedLandingPageConfig(artifact)');
  });


  it('requires audited human identity confirmation before outreach or lead-grounded publishing', () => {
    const confirmStart = source.indexOf("app.post('/api/leads/:id/confirm-identity'");
    const confirmEnd = source.indexOf("app.post('/api/leads/verify-all'", confirmStart);
    expect(confirmStart).toBeGreaterThanOrEqual(0);
    expect(confirmEnd).toBeGreaterThan(confirmStart);
    const confirmRoute = source.slice(confirmStart, confirmEnd);

    expect(confirmRoute).toContain('eq(leads.contractorId, contractorId)');
    expect(confirmRoute).toContain('networkEvidence.httpReachable !== true');
    expect(confirmRoute).toContain('networkEvidence.phoneValid !== true');
    expect(confirmRoute).toContain('identityHash');
    expect(confirmRoute).toContain('eventType: \'BusinessIdentityConfirmed\'');
    expect(confirmRoute).toContain('recordWorkEvent(tx');

    const saveStart = source.indexOf("app.post('/api/landing-pages/save'");
    const publishStart = source.indexOf("app.post('/api/landing-pages/:id/publish'");
    const publishEnd = source.indexOf("app.get('/api/public/form/dispatch'", publishStart);
    expect(saveStart).toBeGreaterThanOrEqual(0);
    expect(publishStart).toBeGreaterThan(saveStart);
    expect(publishEnd).toBeGreaterThan(publishStart);
    const saveRoute = source.slice(saveStart, publishStart);
    const publishRoute = source.slice(publishStart, publishEnd);
    expect(saveRoute).toContain('hasHumanConfirmedLeadIdentity(sourceLead)');
    expect(publishRoute).toContain('hasHumanConfirmedLeadIdentity(sourceLead)');

    const batchStart = source.indexOf('enforceFailClosedOutreachGate({');
    const batchEnd = source.indexOf('});', batchStart);
    const batchGate = source.slice(batchStart, batchEnd);
    expect(batchGate).toContain('hasHumanConfirmedLeadIdentity(lead)');
    expect(source).toContain('hasHumanConfirmedLeadIdentity(storedLead)');
  });

  it('invalidates identity proof when business identity or contact fields change', () => {
    expect(source).toContain('identityFieldsChanged');
    expect(source).toContain("safeUpdates.verificationStatus = 'UNVERIFIED_STAGING'");
    expect(source).toContain('safeUpdates.dnsVerified = false');
    expect(source).toContain('identityConfirmation: null');
    expect(source).toContain('identityVerificationReset: identityFieldsChanged');
  });

  it('never publishes arbitrary client-supplied HTML or unowned page configuration', () => {
    const saveStart = source.indexOf("app.post('/api/landing-pages/save'");
    const saveEnd = source.indexOf("app.get('/api/public/form/dispatch'", saveStart);
    expect(saveStart).toBeGreaterThanOrEqual(0);
    expect(saveEnd).toBeGreaterThan(saveStart);
    const saveRoute = source.slice(saveStart, saveEnd);
    expect(saveRoute).toContain('!pageConfig');
    expect(saveRoute).toContain('const ownedPageConfig = {');
    expect(saveRoute).toContain('id: artifactId');
    expect(saveRoute).toContain('contractorId');
    expect(saveRoute).toContain('sourceLeadEvidence');
    expect(saveRoute).toContain('generateLandingPageHtml(ownedPageConfig)');
    expect(saveRoute).not.toContain('const ownedRenderedHtml = ownedPageConfig ? generateLandingPageHtml(ownedPageConfig) : renderedHtml');
  });
});
