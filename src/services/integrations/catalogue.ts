export type IntegrationRuntime = 'active' | 'partial' | 'credential_only';
export type IntegrationCredentialOwner = 'tenant' | 'deployment' | 'tenant_or_deployment';

export interface IntegrationDefinition {
  id: string;
  name: string;
  category: string;
  credentialOwner: IntegrationCredentialOwner;
  runtime: IntegrationRuntime;
  consumers: string[];
  probe: string;
  requirements?: string[];
}

export interface IntegrationHealthInput {
  tenantCredentials?: Record<string, string>;
  deploymentCredentials?: Record<string, boolean>;
  tenantConfiguration?: Record<string, boolean>;
  modelConfiguration?: Record<string, boolean>;
  runtimeConfiguration?: Record<string, boolean>;
}

export const HAL_INTEGRATION_CATALOGUE: readonly IntegrationDefinition[] = [
  {
    id: 'gemini',
    name: 'Google Gemini',
    category: 'ai_provider',
    credentialOwner: 'tenant_or_deployment',
    runtime: 'active',
    consumers: ['HAL chat and registered tools', 'Territory discovery'],
    probe: 'Live AI provider diagnostics'
  },
  {
    id: 'anthropic',
    name: 'Anthropic Claude',
    category: 'ai_provider',
    credentialOwner: 'tenant',
    runtime: 'active',
    consumers: ['HAL chat and registered tools'],
    probe: 'Live AI provider diagnostics'
  },
  {
    id: 'openai',
    name: 'OpenAI',
    category: 'ai_provider',
    credentialOwner: 'tenant',
    runtime: 'active',
    consumers: ['HAL chat and registered tools'],
    probe: 'Live AI provider diagnostics',
    requirements: ['Tenant API key', 'HAL_OPENAI_MODEL deployment setting']
  },
  {
    id: 'nemotron',
    name: 'NVIDIA Nemotron',
    category: 'ai_provider',
    credentialOwner: 'deployment',
    runtime: 'active',
    consumers: ['HAL fallback reasoning and registered tools'],
    probe: 'Live AI provider diagnostics'
  },
  {
    id: 'googleMaps',
    name: 'Google Maps Platform',
    category: 'local_business',
    credentialOwner: 'tenant_or_deployment',
    runtime: 'active',
    consumers: ['Territory discovery enrichment'],
    probe: 'Successful territory search request'
  },
  {
    id: 'googleAds',
    name: 'Google Ads API',
    category: 'marketing',
    credentialOwner: 'tenant',
    runtime: 'active',
    consumers: ['City-level daily campaign performance sync'],
    probe: 'Authenticated Google Ads history sync'
  },
  {
    id: 'resend',
    name: 'Resend Email API',
    category: 'communication',
    credentialOwner: 'tenant_or_deployment',
    runtime: 'active',
    consumers: ['Email outbox dispatch and delivery events'],
    probe: 'Accepted send plus provider delivery evidence'
  },
  {
    id: 'twilio',
    name: 'Twilio SMS Gateway',
    category: 'communication',
    credentialOwner: 'tenant_or_deployment',
    runtime: 'active',
    consumers: ['Consent-gated live SMS dispatch', 'Verified sender registration', 'Signed inbound STOP and delivery callbacks'],
    probe: 'Verified sender, current lead consent, successful provider submission and signed status callback'
  },
  {
    id: 'whatsapp',
    name: 'WhatsApp Business Cloud API',
    category: 'communication',
    credentialOwner: 'tenant_or_deployment',
    runtime: 'partial',
    consumers: ['Signature-verified inbound webhook with verified phone-number-to-tenant mapping'],
    probe: 'Valid Meta signature resolves to exactly one workspace; outbound dispatch is not implemented',
    requirements: ['Tenant phone-number mapping', 'Meta app secret', 'Webhook verify token']
  },
  {
    id: 'geoapify',
    name: 'Geoapify Geocoding',
    category: 'local_business',
    credentialOwner: 'deployment',
    runtime: 'active',
    consumers: ['Territory discovery geocoding fallback'],
    probe: 'Successful geocoding request'
  },
  {
    id: 'crmWebhook',
    name: 'Inbound CRM Webhook',
    category: 'webhook',
    credentialOwner: 'deployment',
    runtime: 'active',
    consumers: ['Tenant-resolved CRM event ingestion'],
    probe: 'Valid HMAC secret, explicit tenant attribution and persisted idempotent event',
    requirements: ['HAL_CRM_WEBHOOK_SECRET (16+ characters)']
  },
  {
    id: 'stripe',
    name: 'Stripe Billing API',
    category: 'billing',
    credentialOwner: 'tenant',
    runtime: 'credential_only',
    consumers: [],
    probe: 'No active HAL Stripe consumer registered'
  },
  {
    id: 'sendgrid',
    name: 'SendGrid Mail API',
    category: 'communication',
    credentialOwner: 'tenant',
    runtime: 'credential_only',
    consumers: [],
    probe: 'No active HAL SendGrid consumer registered'
  },
  {
    id: 'googleDrive',
    name: 'Google Drive Asset Cloud',
    category: 'storage',
    credentialOwner: 'tenant',
    runtime: 'credential_only',
    consumers: [],
    probe: 'Google Workspace OAuth is a separate connection flow'
  },
  {
    id: 'linkedin',
    name: 'LinkedIn Sales Integrator',
    category: 'marketing',
    credentialOwner: 'tenant',
    runtime: 'credential_only',
    consumers: [],
    probe: 'No active HAL LinkedIn consumer registered'
  },
  {
    id: 'salesforce',
    name: 'Salesforce CRM Bridge',
    category: 'crm',
    credentialOwner: 'tenant',
    runtime: 'credential_only',
    consumers: [],
    probe: 'No active HAL Salesforce sync registered'
  },
  {
    id: 'hubspot',
    name: 'HubSpot Marketing Sync',
    category: 'marketing',
    credentialOwner: 'tenant',
    runtime: 'credential_only',
    consumers: [],
    probe: 'No active HAL HubSpot sync registered'
  },
  {
    id: 'mailchimp',
    name: 'Mailchimp Newsletter API',
    category: 'communication',
    credentialOwner: 'tenant',
    runtime: 'credential_only',
    consumers: [],
    probe: 'No active HAL Mailchimp consumer registered'
  },
  {
    id: 'notion',
    name: 'Notion Workspace Sync',
    category: 'documents',
    credentialOwner: 'tenant',
    runtime: 'credential_only',
    consumers: [],
    probe: 'No active HAL Notion sync registered'
  },
  {
    id: 'metaAds',
    name: 'Meta Marketing API',
    category: 'marketing',
    credentialOwner: 'tenant',
    runtime: 'credential_only',
    consumers: [],
    probe: 'No verified live Meta Ads consumer registered'
  },
  {
    id: 'ga4',
    name: 'GA4 & Search Console',
    category: 'analytics',
    credentialOwner: 'tenant',
    runtime: 'credential_only',
    consumers: [],
    probe: 'No active HAL GA4 sync registered'
  },
  {
    id: 'quickbooks',
    name: 'QuickBooks Accounting API',
    category: 'finance',
    credentialOwner: 'tenant',
    runtime: 'credential_only',
    consumers: [],
    probe: 'No active HAL QuickBooks consumer registered'
  },
  {
    id: 'slack',
    name: 'Slack Operations Webhook',
    category: 'communication',
    credentialOwner: 'tenant',
    runtime: 'credential_only',
    consumers: [],
    probe: 'No active HAL Slack consumer registered'
  }
] as const;

export function buildIntegrationHealth(
  input: IntegrationHealthInput
): Array<IntegrationDefinition & {
  status: 'configured' | 'not_configured';
  health: 'unverified' | 'none';
  configured: boolean;
  tenantCredentialSaved: boolean;
  deploymentCredentialConfigured: boolean;
  runtimeReadiness: 'ready_to_probe' | 'model_configuration_required' | 'runtime_configuration_required' | 'credential_only' | 'credentials_missing' | 'partial_runtime';
}> {
  return HAL_INTEGRATION_CATALOGUE.map(definition => {
    const tenantCredentialSaved = Boolean(
      input.tenantCredentials?.[definition.id]?.trim() || input.tenantConfiguration?.[definition.id]
    );
    const deploymentCredentialConfigured = Boolean(input.deploymentCredentials?.[definition.id]);
    const hasCredential = definition.credentialOwner === 'tenant'
      ? tenantCredentialSaved
      : definition.credentialOwner === 'deployment'
        ? deploymentCredentialConfigured
        : tenantCredentialSaved || deploymentCredentialConfigured;

    const modelReady = definition.id !== 'openai' || Boolean(input.modelConfiguration?.openai);
    const runtimeReady = input.runtimeConfiguration?.[definition.id] !== false;
    const configured = hasCredential;
    let runtimeReadiness: 'ready_to_probe' | 'model_configuration_required' | 'runtime_configuration_required' | 'credential_only' | 'credentials_missing' | 'partial_runtime';

    if (!configured) runtimeReadiness = 'credentials_missing';
    else if (!modelReady) runtimeReadiness = 'model_configuration_required';
    else if (!runtimeReady) runtimeReadiness = 'runtime_configuration_required';
    else if (definition.runtime === 'credential_only') runtimeReadiness = 'credential_only';
    else if (definition.runtime === 'partial') runtimeReadiness = 'partial_runtime';
    else runtimeReadiness = 'ready_to_probe';

    return {
      ...definition,
      status: configured ? 'configured' : 'not_configured',
      health: configured ? 'unverified' : 'none',
      configured,
      tenantCredentialSaved,
      deploymentCredentialConfigured,
      runtimeReadiness
    };
  });
}
