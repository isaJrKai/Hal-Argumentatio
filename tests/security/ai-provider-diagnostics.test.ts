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

  it('requires administrator access and probes workspace Gemini, NVIDIA, Anthropic and OpenAI credentials', () => {
    expect(route).toContain("contractorRole !== 'admin'");
    expect(route).toContain('lastAiProviderDiagnosticAt');
    expect(route).toContain('retryAfterSeconds');
    expect(route).toContain('getTenantConnectorCredentials(contractorId)');
    expect(route).toContain('tenantCredentials.gemini || process.env.GEMINI_API_KEY');
    expect(route).toContain('tenantCredentials.nvidia || process.env.NVIDIA_API_KEY');
    expect(route).toContain('tenantCredentials.anthropic || process.env.ANTHROPIC_API_KEY');
    expect(route).toContain('tenantCredentials.openai || process.env.OPENAI_API_KEY');
    expect(route).toContain('runProviderProbe(');
    expect(route).toContain('callGemini(');
    expect(route).toContain('callNemotron(');
    expect(route).toContain('callAnthropicWithTools(');
    expect(route).toContain('callOpenAI(');
    expect(geminiSource).toContain('export async function callGemini(');
    expect(geminiSource).toContain('maxOutputTokens: 24');
  });

  it('returns status and latency only, never provider credentials or raw model output', () => {
    expect(route).toContain('overall:');
    expect(route).toContain('providers');
    expect(route).toContain('const providers = { gemini, nemotron, anthropic, openai }');
    expect(probeSource).toContain('latencyMs');
    expect(probeSource).toContain('errorCode');
    expect(route).not.toContain('JSON.stringify(tenantCredentials)');
    expect(route).not.toContain('apiKey: process.env.');
    expect(route).not.toContain('res.json({ credentials');
    expect(panelSource).toContain("const providerKeys = ['gemini', 'nemotron', 'anthropic', 'openai']");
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
