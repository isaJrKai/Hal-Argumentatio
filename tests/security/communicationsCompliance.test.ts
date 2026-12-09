import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

describe('communications compliance integration wiring', () => {
  const server = readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');

  it('uses the same consent gate for manual SMS and email sends', () => {
    const routeStart = server.indexOf("app.post('/api/outreach/dispatch', authenticate");
    const routeEnd = server.indexOf("app.post('/api/outreach/communications/consent'", routeStart);
    expect(routeStart).toBeGreaterThanOrEqual(0);
    expect(routeEnd).toBeGreaterThan(routeStart);
    const route = server.slice(routeStart, routeEnd);
    expect(route).toContain('assertCanSend(communicationsPool');
    expect(route).toContain("channel: 'sms'");
    expect(route).toContain("channel: 'email'");
  });

  it('requires both Twilio inbound STOP and delivery-status callbacks before worker SMS dispatch', () => {
    const workerStart = server.indexOf("app.post('/api/internal/communications/outbox/run'");
    const workerEnd = server.indexOf("app.post('/api/outreach/dispatch', authenticate", workerStart);
    expect(workerStart).toBeGreaterThanOrEqual(0);
    expect(workerEnd).toBeGreaterThan(workerStart);
    const worker = server.slice(workerStart, workerEnd);
    expect(worker).toContain('TWILIO_STATUS_CALLBACK_URL');
    expect(worker).toContain('TWILIO_INBOUND_WEBHOOK_URL');
    expect(worker).toContain('!statusCallbackUrl.startsWith(\'https://\')');
    expect(worker).toContain('!inboundWebhookUrl.startsWith(\'https://\')');
  });

  it('applies the configured quiet-hours gate to manual email and SMS before provider dispatch', () => {
    const routeStart = server.indexOf("app.post('/api/outreach/dispatch', authenticate");
    const routeEnd = server.indexOf("app.post('/api/outreach/communications/consent'", routeStart);
    const route = server.slice(routeStart, routeEnd);
    expect(route).toContain("getContractorQuietHoursDecision(communicationsPool, contractorId, 'sms'");
    expect(route).toContain("getContractorQuietHoursDecision(communicationsPool, contractorId, 'email'");
    expect(route.match(/COMMUNICATIONS_QUIET_HOURS/g)?.length).toBe(2);
  });

  it('records consent and recipient opt-outs through one authenticated route', () => {
    const start = server.indexOf("app.post('/api/outreach/communications/consent', authenticate");
    const end = server.indexOf('// Twilio inbound webhook', start);
    expect(start).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(start);
    const route = server.slice(start, end);
    expect(route).toContain('communicationsConsents');
    expect(route).toContain('communicationsOptOuts');
    expect(route).toContain('recipientHash');
    expect(route).toContain('encrypt(normalizedValue)');
  });

  it('does not advertise WhatsApp outbound as available', () => {
    const start = server.indexOf("app.post('/api/outreach/dispatch', authenticate");
    const end = server.indexOf("app.post('/api/outreach/communications/consent'", start);
    const route = server.slice(start, end);
    expect(route).toContain('CHANNEL_NOT_IMPLEMENTED');
    expect(route).toContain('No provider was contacted');
    expect(server).toContain('WHATSAPP_OUTBOUND_UNAVAILABLE');
  });

  it('requires the admin role for automation health and does not return secrets', () => {
    const start = server.indexOf("app.get('/api/admin/automation/health', authenticate");
    const end = server.indexOf('// Twilio inbound webhook', start);
    expect(start).toBeGreaterThanOrEqual(0);
    const route = server.slice(start, end);
    expect(route).toContain("actor.role !== 'admin'");
    expect(route).toContain('platformConfigured');
    expect(route).not.toContain('authToken');
    expect(route).not.toContain('apiKey:');
  });
});
