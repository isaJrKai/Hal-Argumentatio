import { describe, expect, it } from 'vitest';
import { buildIntegrationHealth, HAL_INTEGRATION_CATALOGUE } from '../../src/services/integrations/catalogue';

describe('HAL integration catalogue', () => {
  it('separates a tenant OpenAI key from the required deployment model setting', () => {
    const rows = buildIntegrationHealth({
      tenantCredentials: { openai: 'tenant-secret' },
      deploymentCredentials: {},
      modelConfiguration: { openai: false }
    });
    const openai = rows.find(row => row.id === 'openai');

    expect(openai).toMatchObject({
      configured: true,
      tenantCredentialSaved: true,
      deploymentCredentialConfigured: false,
      status: 'configured',
      health: 'unverified',
      runtime: 'active',
      runtimeReadiness: 'model_configuration_required'
    });
  });

  it('does not treat a complete provider configuration as verified before a live probe', () => {
    const rows = buildIntegrationHealth({
      tenantCredentials: { openai: 'tenant-secret' },
      modelConfiguration: { openai: true }
    });
    const openai = rows.find(row => row.id === 'openai');

    expect(openai?.runtimeReadiness).toBe('ready_to_probe');
    expect(openai?.health).toBe('unverified');
  });

  it('uses only the authenticated tenant credential snapshot for tenant-owned services', () => {
    const tenantA = buildIntegrationHealth({ tenantCredentials: { anthropic: 'tenant-a-key' } });
    const tenantB = buildIntegrationHealth({ tenantCredentials: {} });

    expect(tenantA.find(row => row.id === 'anthropic')?.configured).toBe(true);
    expect(tenantB.find(row => row.id === 'anthropic')?.configured).toBe(false);
  });

  it('labels saved connectors without a registered runtime consumer as credential-only', () => {
    const rows = buildIntegrationHealth({
      tenantCredentials: { salesforce: 'saved-token', quickbooks: 'saved-token' }
    });

    expect(rows.find(row => row.id === 'salesforce')).toMatchObject({
      configured: true,
      runtime: 'credential_only',
      runtimeReadiness: 'credential_only',
      health: 'unverified'
    });
    expect(rows.find(row => row.id === 'quickbooks')?.runtimeReadiness).toBe('credential_only');
  });

  it('recognizes structured tenant-owned Twilio settings without treating the integration as verified', () => {
    const rows = buildIntegrationHealth({
      tenantCredentials: {},
      tenantConfiguration: { twilio: true }
    });
    expect(rows.find(row => row.id === 'twilio')).toMatchObject({
      configured: true,
      runtime: 'active',
      runtimeReadiness: 'ready_to_probe',
      tenantCredentialSaved: true,
      health: 'unverified'
    });
  });

  it('keeps WhatsApp inbound capability partial while making its configured state visible', () => {
    const rows = buildIntegrationHealth({
      tenantConfiguration: { whatsapp: true }
    });
    expect(rows.find(row => row.id === 'whatsapp')).toMatchObject({
      configured: true,
      runtime: 'partial',
      runtimeReadiness: 'partial_runtime',
      health: 'unverified'
    });
  });

  it('recognizes deployment-owned Geoapify configuration separately from tenant keys', () => {
    const rows = buildIntegrationHealth({
      tenantCredentials: {},
      deploymentCredentials: { geoapify: true }
    });
    expect(rows.find(row => row.id === 'geoapify')).toMatchObject({
      configured: true,
      runtime: 'active',
      deploymentCredentialConfigured: true,
      runtimeReadiness: 'ready_to_probe'
    });
  });

  it('does not let the connector catalogue label any provider healthy without evidence', () => {
    const rows = buildIntegrationHealth({
      tenantCredentials: { gemini: 'tenant-gemini', anthropic: 'tenant-anthropic', openai: 'tenant-openai' },
      deploymentCredentials: { nemotron: true },
      modelConfiguration: { openai: true }
    });

    expect(rows.filter(row => row.configured).every(row => row.health === 'unverified')).toBe(true);
    expect(rows.some(row => String(row.health) === 'verified')).toBe(false);
    expect(HAL_INTEGRATION_CATALOGUE.map(item => item.id)).toContain('googleAds');
  });
});
