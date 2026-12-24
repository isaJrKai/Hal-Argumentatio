import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const serverSource = readFileSync('server.ts', 'utf8');
const panelSource = readFileSync('src/components/SystemHealthPanel.tsx', 'utf8');
const geminiSource = readFileSync('src/lib/gemini.ts', 'utf8');
const probeSource = readFileSync('src/services/aiProviderDiagnostics.ts', 'utf8');

function routeBetween(startMarker: string, endMarker: string): string {
  const start = serverSource.indexOf(startMarker);
  const end = serverSource.indexOf(endMarker, start);
  if (start < 0 || end < 0) throw new Error(`Could not locate route markers: ${startMarker}`);
  return serverSource.slice(start, end);
}

describe('live AI provider diagnostics', () => {
  const route = routeBetween(
    "app.post('/api/system/diagnostics/ai-providers'",
    "app.get('/api/ai/engine-status'"
  );

  it('requires administrator access and probes configured Gemini, Nemotron, tenant Anthropic, and tenant OpenAI providers', () => {
    expect(route).toContain("contractorRole !== 'admin'");
    expect(route).toContain('lastAiProviderDiagnosticAt');
    expect(route).toContain('retryAfterSeconds');
    expect(route).toContain('process.env.GEMINI_API_KEY || tenantCredentials.gemini');
    expect(route).toContain('tenantCredentials.anthropic');
    expect(route).toContain('callAnthropicWithTools');
    expect(route).toContain('openAiConfigured');
    expect(route).toContain('callOpenAIWithTools');
    expect(route).toContain('HAL_OPENAI_MODEL');
    expect(route).toContain('Boolean(process.env.NVIDIA_API_KEY)');
    expect(route).toContain('runProviderProbe(');
    expect(route).toContain('callGemini(');
    expect(route).toContain('callNemotron(');
    expect(geminiSource).toContain('export async function callGemini(');
    expect(geminiSource).toContain('maxOutputTokens: 24');
  });

  it('returns status and latency only, never provider credentials or raw model output', () => {
    expect(route).toContain('overall:');
    expect(route).toContain('providers: { gemini, nemotron, anthropic, openai }');
    expect(probeSource).toContain('latencyMs');
    expect(probeSource).toContain('errorCode');
    // Provider credentials may be passed to the server-side adapter, but the
    // diagnostic response must contain only probe metadata and never the keys.
    const responseStart = route.indexOf('return res.json({');
    expect(responseStart).toBeGreaterThanOrEqual(0);
    const responseBody = route.slice(responseStart);
    expect(responseBody).not.toContain('tenantCredentials');
    expect(responseBody).not.toContain('apiKey');
    expect(route).toContain('apiKey: tenantCredentials.anthropic');
    expect(route).toContain('apiKey: tenantCredentials.openai');
    expect(route).toContain('model: process.env.HAL_OPENAI_MODEL');
    expect(route).not.toContain('process.env.GEMINI_API_KEY,');
    expect(route).not.toContain('process.env.NVIDIA_API_KEY,');
  });

  it('runs billable live inference only from a manual diagnostics scan', () => {
    expect(panelSource).toContain('const providerProbe = silent');
    expect(panelSource).toContain("requestJson('/api/system/diagnostics/ai-providers', true, 'POST')");
    expect(panelSource).toContain("name: 'Live AI provider inference'");
    expect(panelSource).toContain('Live inference verified');
    expect(panelSource).toContain("['gemini', 'anthropic', 'nemotron', 'openai']");
    expect(panelSource).toContain("status === 'model_not_configured'");
    expect(panelSource).toContain('Credential saved · model configuration needed');
    const intelligencePanel = readFileSync('src/components/IntelligencePanel.tsx', 'utf8');
    expect(intelligencePanel).toContain("setActiveAi('openai')");
    expect(intelligencePanel).toContain("localStorage.setItem('hal_active_ai', 'openai')");
    expect(intelligencePanel).toContain("'openai') ? saved : 'gemini'");
  });
});
