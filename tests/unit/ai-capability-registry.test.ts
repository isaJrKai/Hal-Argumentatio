import { getProviderCapabilityTools, HAL_CAPABILITY_REGISTRY } from '../../src/services/ai/capabilityRegistry';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const registry = readFileSync('src/services/ai/capabilityRegistry.ts', 'utf8');
const server = readFileSync('server.ts', 'utf8');
const dispatcher = readFileSync('src/services/mcp/dispatcher.ts', 'utf8');

describe('HAL provider-agnostic capability registry', () => {
  it('routes provider tool exposure through one central registry', () => {
    expect(server).toContain('getProviderCapabilityTools');
    expect(server).toContain('tools: getProviderCapabilityTools()');
    expect(registry).toContain('HAL_CAPABILITY_REGISTRY');
    expect(registry).toContain('ACTIVE_TOOL_NAMES');
  });

  it('backs every active capability tool with a dispatcher implementation', () => {
    const names = ['hal_audit_website_connectivity', 'hal_get_operational_context', 'hal_create_work_task', 'hal_list_work_tasks', 'hal_execute_hermes_work_task', 'hal_get_financial_health', 'hal_inspect_campaign_anomalies', 'hal_get_loop_context', 'hal_attach_loop_intelligence', 'hermes_synthesize_lab_asset', 'hal_search_territory', 'hal_discover_and_import_territory', 'hal_update_lead_stage', 'hal_create_proposal_draft'];
    for (const name of names) {
      expect(registry).toContain("'" + name + "'");
      expect(dispatcher).toContain("name: '" + name + "'");
    }
  });

  it('registers the narrow evidence-gated CRM stage action as a draft write', () => {
    const capability = HAL_CAPABILITY_REGISTRY.find(item => item.id === 'crm.leads.transition');
    expect(capability).toMatchObject({
      status: 'active',
      risk: 'draft_write',
      toolNames: ['hal_update_lead_stage']
    });
    const activeTools = getProviderCapabilityTools().map(tool => tool.name);
    expect(activeTools).toContain('hal_update_lead_stage');
    expect(dispatcher).toContain("enum: ['qualified', 'sal', 'reactivated']");
  });

  it('registers proposal creation as a draft-only capability', () => {
    const capability = HAL_CAPABILITY_REGISTRY.find(item => item.id === 'crm.proposals.create_draft');
    expect(capability).toMatchObject({
      status: 'active',
      risk: 'draft_write',
      toolNames: ['hal_create_proposal_draft'],
      approvalRequired: false
    });
    expect(dispatcher).toContain("name: 'hal_create_proposal_draft'");
    expect(dispatcher).toContain("packageTier: { type: 'string', enum: ['Growth', 'Dominance', 'Enterprise'] }");
  });

  it('does not expose unavailable simulations as active reasoning capabilities', () => {
    const simulation = HAL_CAPABILITY_REGISTRY.find(capability => capability.id === 'finance.scenario.simulate');
    const activeNames = getProviderCapabilityTools().map(tool => tool.name);
    expect(simulation?.status).toBe('planned');
    expect(simulation?.toolNames).toEqual([]);
    expect(activeNames).not.toContain('hal_run_what_if_simulation');
  });

  it('distinguishes the limited connectivity audit from full audit, redesign and publishing', () => {
    expect(registry).toContain("id: 'websites.audit.connectivity'");
    expect(registry).toContain("id: 'websites.audit.full'");
    expect(dispatcher).toContain('validateDomainAndDns');
    expect(registry).toContain("id: 'websites.redesign'");
    expect(registry).toContain("id: 'websites.publish'");
    expect(registry).toContain("risk: 'approval_gated'");
    expect(registry).toContain("status: 'planned'");
  });
});
