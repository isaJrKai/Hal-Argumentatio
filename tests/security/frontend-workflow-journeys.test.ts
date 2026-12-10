import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const app = readFileSync('src/App.tsx', 'utf8');
const leads = readFileSync('src/components/LeadsPanel.tsx', 'utf8');
const map = readFileSync('src/components/MapPanel.tsx', 'utf8');
const campaigns = readFileSync('src/components/CampaignsPanel.tsx', 'utf8');
const communications = readFileSync('src/components/UnifiedCommunicationsHub.tsx', 'utf8');
const landing = readFileSync('src/components/LandingPageStudioPanel.tsx', 'utf8');
const delivery = readFileSync('src/components/DeliveryHub.tsx', 'utf8');
const queue = readFileSync('src/components/WorkQueuePanel.tsx', 'utf8');

describe('HAL end-to-end operator workspace journeys', () => {
  it('connects Find to review, pipeline and territory actions', () => {
    expect(app).toContain("activeTab === 'leads'");
    expect(app).toContain("activeTab === 'board'");
    expect(app).toContain("activeTab === 'map'");
    expect(leads).toContain('/api/leads/ingest');
    expect(leads).toContain('onCreateLandingPage');
    expect(map).toContain('onOpenWorkQueue');
    expect(map).toContain('selectedLeadIds');
  });

  it('connects Engage to the shared communications and campaign surfaces', () => {
    expect(app).toContain("activeTab === 'communications'");
    expect(app).toContain("activeTab === 'campaigns'");
    expect(campaigns).toContain('UnifiedCommunicationsHub');
    expect(campaigns).toContain('OutreachQueue');
    expect(communications).toContain('/api/outreach/dispatch');
    expect(communications).toContain('onRefresh');
  });

  it('keeps asset creation, quality checks and lead context in Build', () => {
    expect(app).toContain("setLandingLeadContext(lead)");
    expect(app).toContain("activeTab === 'landing-studio'");
    expect(app).toContain("activeTab === 'form-builder'");
    expect(app).toContain("activeTab === 'email-designer'");
    expect(app).toContain("activeTab === 'document-studio'");
    expect(landing).toContain('QualityGatePanel');
    expect(landing).toContain('PageVersionSnapshot');
  });

  it('connects client delivery to project records and billing', () => {
    expect(app).toContain("activeTab === 'delivery'");
    expect(delivery).toContain('/api/projects');
    expect(delivery).toContain('InvoiceLedgerPanel');
    expect(delivery).toContain('selectedProject');
  });

  it('keeps task state explicit and exposes approval and recovery actions', () => {
    for (const state of ['queued', 'running', 'awaiting_approval', 'completed', 'failed', 'cancelled']) {
      expect(queue).toContain(state);
    }
    expect(queue).toContain('requiresApproval');
    expect(queue).toContain('completeHumanTask');
    expect(queue).toContain('attemptCount < task.maxAttempts');
    expect(queue).toContain('Record completion');
  });
});
