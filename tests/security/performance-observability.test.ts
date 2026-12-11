import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

describe('HAL performance telemetry', () => {
  const server = readFileSync('server.ts', 'utf8');
  const app = readFileSync('src/App.tsx', 'utf8');

  it('exposes chat phase timings without logging message contents or tenant identifiers', () => {
    const routeStart = server.indexOf("app.post('/api/intelligence/chat'");
    const routeEnd = server.indexOf('// ─── MISSION ENGINE ENDPOINTS', routeStart);
    expect(routeStart).toBeGreaterThanOrEqual(0);
    expect(routeEnd).toBeGreaterThan(routeStart);
    const route = server.slice(routeStart, routeEnd);

    expect(route).toContain("res.setHeader('Server-Timing'");
    for (const phase of ['preparation', 'provider', 'persistence', 'total']) {
      expect(route).toContain(`${phase};dur=`);
    }
    expect(route).toContain('historyMessages: historyMessageCount');
    expect(route).toContain('contextCharacters: contextCharacterCount');
    expect(route).toContain('toolCalls: toolCallCount');
    expect(route).toContain("console.info('[HAL performance] chat_request'");

    const telemetryStart = route.indexOf("console.info('[HAL performance] chat_request'");
    const telemetryEnd = route.indexOf('));', telemetryStart);
    const telemetry = route.slice(telemetryStart, telemetryEnd);
    for (const forbidden of ['message,', 'prompt:', 'response:', 'contractorId', 'tenantId', 'token:', 'recipient:']) {
      expect(telemetry).not.toContain(forbidden);
    }
  });

  it('measures dashboard sync endpoints using labels, durations and outcomes only', () => {
    expect(app).toContain("console.info('[HAL performance] dashboard_sync'");
    expect(app).toContain('durationMs: Math.round(performance.now() - endpointStartedAt)');
    expect(app).toContain("status: 'fulfilled' | 'failed'");
    expect(app).toContain("label: endpoint.label");
    const start = app.indexOf("console.info('[HAL performance] dashboard_sync'");
    const end = app.indexOf('}));', start);
    const telemetry = app.slice(start, end);
    for (const forbidden of ['token', 'payload', 'response.body', 'Authorization', 'contractorId']) {
      expect(telemetry).not.toContain(forbidden);
    }
  });
});
