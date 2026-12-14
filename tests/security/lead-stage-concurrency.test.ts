import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const server = readFileSync(new URL('../../server.ts', import.meta.url), 'utf8');
const dispatcher = readFileSync(new URL('../../src/services/mcp/dispatcher.ts', import.meta.url), 'utf8');

const routeStart = server.indexOf("app.put('/api/leads/:id'");
const routeEnd = server.indexOf("app.get('/api/leads-events/all'", routeStart);
const leadUpdateRoute = server.slice(routeStart, routeEnd);

const toolStart = dispatcher.indexOf("case 'hal_update_lead_stage':");
const toolEnd = dispatcher.indexOf("\n    case '", toolStart + 1);
const leadStageTool = dispatcher.slice(toolStart, toolEnd);

describe('CRM stage writes are concurrency-safe', () => {
  it('uses compare-and-set against the stage snapshot in the HTTP update route', () => {
    expect(routeStart).toBeGreaterThanOrEqual(0);
    expect(routeEnd).toBeGreaterThan(routeStart);
    expect(leadUpdateRoute).toContain('eq(leads.status, oldStatus)');
    expect(leadUpdateRoute).toContain("transactionResult.kind === 'conflict'");
    expect(leadUpdateRoute).toContain("res.status(409)");
    expect(leadUpdateRoute).toContain('recordLeadStageTransition(tx');
  });

  it('uses compare-and-set against both stage and version in HAL tool transitions', () => {
    expect(toolStart).toBeGreaterThanOrEqual(0);
    expect(toolEnd).toBeGreaterThan(toolStart);
    expect(leadStageTool).toContain('eq(leads.status, lead.status)');
    expect(leadStageTool).toContain('eq(leads.updatedAt, lead.updatedAt)');
    expect(leadStageTool).toContain('recordLeadStageTransition(tx');
  });
});
