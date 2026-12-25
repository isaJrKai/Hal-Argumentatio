import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const server = readFileSync(path.resolve(process.cwd(), 'server.ts'), 'utf8');
const hub = readFileSync(path.resolve(process.cwd(), 'src/components/UnifiedCommunicationsHub.tsx'), 'utf8');
const leads = readFileSync(path.resolve(process.cwd(), 'src/components/LeadsPanel.tsx'), 'utf8');

describe('HAL communications UI and capability honesty', () => {
  it('does not advertise WhatsApp outbound as live', () => {
    expect(hub).toContain('WhatsApp outbound is not implemented');
    expect(hub).toContain('drafts and simulations only');
    expect(hub).toContain('Outbound unavailable');
    expect(hub).toContain("activeChannel === 'whatsapp'");
  });

  it('only offers live dispatch when the selected provider capability is verified', () => {
    expect(hub).toContain('Boolean(bridges?.email.liveDispatchSupported)');
    expect(hub).toContain('Boolean(bridges?.sms.liveDispatchSupported)');
    expect(hub).toContain('disabled={!liveDispatchAvailable}');
    expect(hub).toContain('verified Twilio sender');
    expect(hub).toContain('Send real SMS');
  });

  it('reports SMS live readiness from workspace policy, sender ownership and HTTPS callbacks', () => {
    const start = server.indexOf("app.get('/api/outreach/bridges/status', authenticate");
    const end = server.indexOf("app.post('/api/outreach/bridges/configure', authenticate", start);
    expect(start).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(start);
    const route = server.slice(start, end);
    expect(route).toContain('workspaceSmsSettings?.smsEnabled === true');
    expect(route).toContain('twilioPhoneNumberMappings');
    expect(route).toContain('TWILIO_STATUS_CALLBACK_URL');
    expect(route).toContain('TWILIO_INBOUND_WEBHOOK_URL');
    expect(route).toContain('liveDispatchSupported: smsLiveDispatchSupported');
    expect(route).not.toContain('liveDispatchSupported: false');
  });

  it('makes AI drafting failures visible instead of silently ignoring non-2xx responses', () => {
    expect(hub).toContain('if (!res.ok) throw new Error');
    expect(hub).toContain('The drafting service returned no draft.');
  });

  it('has no inert controlled checkbox handler in harvested-lead selection', () => {
    expect(leads).not.toContain('onChange={() => {}}');
    expect(leads).toContain('if (event.target.checked) next.add(index)');
    expect(leads).toContain('else next.delete(index)');
  });

  it('does not make unsupported booking dispatch selectable', () => {
    expect(hub).toContain('disabled');
    expect(hub).toContain('Calendar booking is handled separately');
    expect(hub).toContain('aria-label="Calendar"');
  });
});
