import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { Pool } from 'pg';
import { randomUUID } from 'node:crypto';
import { app } from '../../server';
import { bootstrapPostgresTables } from '../../src/db/postgres';
import { hashPassword } from '../../src/db/db';

const databaseUrl = process.env.DATABASE_URL || process.env.NEON_DATABASE_URL;
const pool = new Pool({
  connectionString: databaseUrl || 'postgres://postgres:postgres@127.0.0.1:5432/hal_test'
});

const suffix = randomUUID().replace(/-/g, '');
const tenantA = `route_test_a_${suffix}`;
const tenantB = `route_test_b_${suffix}`;
const tenantAdmin = `route_test_admin_${suffix}`;
const emailA = `${tenantA}@example.test`;
const emailB = `${tenantB}@example.test`;
const emailAdmin = `${tenantAdmin}@example.test`;
const password = 'Route-Test-Only-Password-42!';
const leadA = `lead_${suffix}`;
const projectA = `project_${suffix}`;
const leadRevenueA = `revenue_lead_${suffix}`;
const leadB = `lead_b_${suffix}`;
const leadConcurrentA = `lead_concurrent_${suffix}`;
const leadFullFlowA = `lead_full_flow_${suffix}`;
const leadAcceptanceA = `lead_acceptance_${suffix}`;
const leadIdentityA = `lead_identity_${suffix}`;

let dbAvailable = false;
let tokenA = '';
let tokenB = '';
let tokenAdmin = '';

async function login(email: string) {
  const response = await request(app).post('/api/auth/login').send({ email, password });
  expect(response.status).toBe(200);
  expect(response.body.token).toEqual(expect.any(String));
  return response.body.token as string;
}

describe('client project HTTP route tenant isolation', () => {
  beforeAll(async () => {
    try {
      await pool.query('SELECT 1');
      await bootstrapPostgresTables(pool);
      dbAvailable = true;

      const passwordHash = hashPassword(password);
      await pool.query(
        `INSERT INTO contractors (id, company_name, email, city, service_type, role, password_hash)
         VALUES ($1, $2, $3, $4, $5, 'user', $6),
                ($7, $8, $9, $10, $11, 'user', $6),
                ($12, $13, $14, $15, $16, 'admin', $6)`,
        [tenantA, 'Route Test Tenant A', emailA, 'Kampala', 'Web Services', passwordHash,
          tenantB, 'Route Test Tenant B', emailB, 'London', 'Marketing',
          tenantAdmin, 'Route Test Admin', emailAdmin, 'Kampala', 'Web Services']
      );
      await pool.query(
        `INSERT INTO leads (id, contractor_id, business_name, city, niche, status)
         VALUES ($1, $2, $3, $4, $5, 'closed_won'),
                 ($6, $7, $8, $9, $10, 'proposal'),
                 ($11, $12, $13, $14, $15, 'qualified'),
                 ($16, $17, $18, $19, $20, 'closed_won'),
                 ($21, $22, $23, $24, $25, 'proposal'),
                 ($26, $27, $28, $29, $30, 'closed_won'),
                 ($31, $32, $33, $34, $35, 'qualified')`,
        [leadA, tenantA, 'Tenant A Roofing', 'Kampala', 'roofing',
          leadRevenueA, tenantA, 'Tenant A HVAC', 'Kampala', 'hvac',
          leadB, tenantB, 'Tenant B Electrical', 'London', 'electrical',
          leadConcurrentA, tenantA, 'Tenant A Concurrent Conversion', 'Kampala', 'roofing',
          leadFullFlowA, tenantA, 'Tenant A End-to-End Plumbing', 'Kampala', 'plumbing',
          leadAcceptanceA, tenantA, 'Tenant A Acceptance Test', 'Kampala', 'consulting',
          leadIdentityA, tenantA, 'Tenant A Identity Review', 'Kampala', 'roofing']
      );

      await pool.query(
        `UPDATE leads
         SET verification_status = 'VERIFIED', dns_verified = true
         WHERE id = ANY($1::text[]) AND contractor_id = $2`,
        [[leadA, leadFullFlowA, leadAcceptanceA], tenantA]
      );

      tokenA = await login(emailA);
      tokenB = await login(emailB);
      tokenAdmin = await login(emailAdmin);
    } catch (error) {
      if (process.env.CI) throw error;
      dbAvailable = false;
    }
  }, 30000);

  afterAll(async () => {
    if (dbAvailable) {
      await pool.query('DELETE FROM connector_credentials WHERE contractor_id = ANY($1::text[])', [[tenantA, tenantB, tenantAdmin]]);
      await pool.query('DELETE FROM work_events WHERE contractor_id = ANY($1::text[])', [[tenantA, tenantB, tenantAdmin]]);
      await pool.query('DELETE FROM invoice_payments WHERE contractor_id = ANY($1::text[])', [[tenantA, tenantB, tenantAdmin]]);
      await pool.query('DELETE FROM invoices WHERE contractor_id = ANY($1::text[])', [[tenantA, tenantB, tenantAdmin]]);
      await pool.query('DELETE FROM proposal_signing_links WHERE contractor_id = ANY($1::text[])', [[tenantA, tenantB, tenantAdmin]]);
      await pool.query('DELETE FROM proposals WHERE contractor_id = ANY($1::text[])', [[tenantA, tenantB, tenantAdmin]]);
      await pool.query('DELETE FROM revenue_records WHERE contractor_id = ANY($1::text[])', [[tenantA, tenantB, tenantAdmin]]);
      await pool.query('DELETE FROM client_projects WHERE contractor_id = ANY($1::text[])', [[tenantA, tenantB, tenantAdmin]]);
      await pool.query('DELETE FROM lead_events WHERE lead_id = ANY($1::text[])', [[leadA, leadRevenueA, leadB, leadConcurrentA, leadFullFlowA, leadAcceptanceA, leadIdentityA]]);
      await pool.query('DELETE FROM leads WHERE contractor_id = ANY($1::text[])', [[tenantA, tenantB, tenantAdmin]]);
      await pool.query('DELETE FROM audit_logs WHERE contractor_id = ANY($1::text[])', [[tenantA, tenantB, tenantAdmin]]);
      await pool.query('DELETE FROM contractors WHERE id = ANY($1::text[])', [[tenantA, tenantB, tenantAdmin]]);
    }
    await pool.end().catch(() => {});
  });

  it('keeps connector credentials tenant-isolated and admin-write-only over HTTP', async (ctx) => {
    if (!dbAvailable) return ctx.skip();
    const secret = 'tenant-admin-resend-secret-' + suffix;
    const userWrite = await request(app)
      .post('/api/connectors/credentials')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ service: 'resend', keyVal: secret });
    expect(userWrite.status).toBe(403);

    const saved = await request(app)
      .post('/api/connectors/credentials')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send({ service: 'resend', keyVal: secret });
    expect(saved.status).toBe(200);
    expect(saved.body).toMatchObject({ success: true, service: 'resend', configured: true });
    expect(JSON.stringify(saved.body)).not.toContain(secret);

    const adminStatus = await request(app).get('/api/connectors/credentials').set('Authorization', `Bearer ${tokenAdmin}`);
    expect(adminStatus.status).toBe(200);
    expect(adminStatus.body.configured.resend).toBe(true);
    expect(JSON.stringify(adminStatus.body)).not.toContain(secret);

    const aStatus = await request(app).get('/api/connectors/credentials').set('Authorization', `Bearer ${tokenA}`);
    expect(aStatus.status).toBe(200);
    expect(aStatus.body.configured.resend).not.toBe(true);
    const bStatus = await request(app).get('/api/connectors/credentials').set('Authorization', `Bearer ${tokenB}`);
    expect(bStatus.status).toBe(200);
    expect(bStatus.body.configured.resend).not.toBe(true);

    const stored = await pool.query(
      'SELECT contractor_id, encrypted_value FROM connector_credentials WHERE contractor_id = $1 AND service = $2',
      [tenantAdmin, 'resend']
    );
    expect(stored.rows).toHaveLength(1);
    expect(stored.rows[0].contractor_id).toBe(tenantAdmin);
    expect(stored.rows[0].encrypted_value).not.toBe(secret);
  });

  it('saves communication bridge credentials only for admins and never returns tenant secrets', async (ctx) => {
    if (!dbAvailable) return ctx.skip();
    const accessToken = 'tenant-whatsapp-token-' + suffix;
    const authToken = 'tenant-twilio-token-' + suffix;
    const accountSid = 'AC' + suffix.replace(/[^a-z0-9]/gi, '').slice(0, 30);
    const adminHeaders = { Authorization: `Bearer ${tokenAdmin}` };

    const userAttempt = await request(app)
      .post('/api/outreach/bridges/configure')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ channel: 'sms', settings: { provider: 'twilio', accountSid, authToken, virtualNumber: '+15551234567' } });
    expect(userAttempt.status).toBe(403);

    const smsSave = await request(app).post('/api/outreach/bridges/configure').set(adminHeaders).send({
      channel: 'sms',
      settings: { provider: 'twilio', accountSid, authToken, virtualNumber: '+15551234567', enabled: true }
    });
    expect(smsSave.status).toBe(200);

    const whatsappSave = await request(app).post('/api/outreach/bridges/configure').set(adminHeaders).send({
      channel: 'whatsapp',
      settings: { phoneNumberId: '123456789012345', accessToken, enabled: true }
    });
    expect(whatsappSave.status).toBe(200);

    const emailSave = await request(app).post('/api/outreach/bridges/configure').set(adminHeaders).send({
      channel: 'email',
      settings: { provider: 'resend', senderEmail: 'mail@example.test', senderName: 'HAL Test', enabled: true }
    });
    expect(emailSave.status).toBe(200);

    const adminStatus = await request(app).get('/api/outreach/bridges/status').set(adminHeaders);
    expect(adminStatus.status).toBe(200);
    expect(adminStatus.body.bridges.sms.accountSid).toBe('••••••••');
    expect(adminStatus.body.bridges.sms.authToken).toBe('••••••••');
    expect(adminStatus.body.bridges.whatsapp.accessToken).toBe('••••••••');
    expect(adminStatus.body.bridges.email.senderEmail).toBe('mail@example.test');
    expect(JSON.stringify(adminStatus.body)).not.toContain(accessToken);
    expect(JSON.stringify(adminStatus.body)).not.toContain(authToken);
    expect(JSON.stringify(adminStatus.body)).not.toContain(accountSid);

    const otherTenantStatus = await request(app).get('/api/outreach/bridges/status')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(otherTenantStatus.status).toBe(200);
    expect(JSON.stringify(otherTenantStatus.body)).not.toContain(accessToken);
    expect(JSON.stringify(otherTenantStatus.body)).not.toContain(authToken);
    expect(otherTenantStatus.body.bridges.whatsapp.phoneNumberId).not.toBe('123456789012345');
    expect(otherTenantStatus.body.bridges.sms.virtualNumber).not.toBe('+15551234567');

    const stored = await pool.query(
      'SELECT encrypted_value FROM connector_credentials WHERE contractor_id = $1 AND service = $2',
      [tenantAdmin, 'bridgeSettings']
    );
    expect(stored.rows).toHaveLength(1);
    expect(stored.rows[0].encrypted_value).not.toContain(accessToken);
    expect(stored.rows[0].encrypted_value).not.toContain(authToken);
  });

  it('completes the persisted proposal-to-revenue-to-delivery CRM lifecycle over HTTP', async (ctx) => {
    if (!dbAvailable) return ctx.skip();

    const proposalResponse = await request(app)
      .post('/api/proposals/generate')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ leadId: leadFullFlowA, packageTier: 'Growth', monthlyRetainerUsd: 1450, setupFeeUsd: 900 });
    expect(proposalResponse.status).toBe(201);
    expect(proposalResponse.body.persistenceStatus).toBe('persisted_draft');

    const approval = await request(app)
      .patch(`/api/proposals/${proposalResponse.body.id}/status`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ status: 'approved' });
    expect(approval.status).toBe(200);
    expect(approval.body.status).toBe('approved');

    const closeOut = await request(app)
      .post('/api/revenues')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ leadId: leadFullFlowA, amountUsd: 900, source: 'approved_proposal_setup_fee' });
    expect(closeOut.status).toBe(201);
    expect(closeOut.body.leadStatus).toBe('closed_won');

    const project = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({
        leadId: leadFullFlowA,
        businessName: 'Tenant A End-to-End Plumbing',
        city: 'Kampala',
        serviceType: 'Web and local SEO',
        packageTier: 'Growth',
        monthlyRetainerUsd: 1450
      });
    expect(project.status).toBe(201);
    expect(project.body.leadId).toBe(leadFullFlowA);

    const activation = await request(app)
      .put(`/api/projects/${project.body.id}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ status: 'active_delivery' });
    expect(activation.status).toBe(200);

    const overview = await request(app)
      .get('/api/financials/overview')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(overview.status).toBe(200);
    expect(overview.body.currentMrrUsd).toBe(1450);

    const invoice = await request(app)
      .post('/api/invoices')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ projectId: project.body.id, description: 'First month delivery retainer', amountMinor: 145000, currency: 'USD' });
    expect(invoice.status).toBe(201);
    expect(invoice.body.status).toBe('issued');
    expect(invoice.body.balanceDueMinor).toBe(145000);

    const firstReceipt = await request(app)
      .post(`/api/invoices/${invoice.body.id}/payments`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ amountMinor: 45000, method: 'bank_transfer', reference: 'TEST-RECEIPT-1' });
    expect(firstReceipt.status).toBe(201);
    expect(firstReceipt.body.invoiceStatus).toBe('partially_paid');
    expect(firstReceipt.body.balanceDueMinor).toBe(100000);

    const finalReceipt = await request(app)
      .post(`/api/invoices/${invoice.body.id}/payments`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ amountMinor: 100000, method: 'cash', reference: 'TEST-RECEIPT-2' });
    expect(finalReceipt.status).toBe(201);
    expect(finalReceipt.body.invoiceStatus).toBe('paid');
    expect(finalReceipt.body.balanceDueMinor).toBe(0);
    expect(finalReceipt.body.settlementVerified).toBe(false);

    const invoiceDetail = await request(app)
      .get(`/api/invoices/${invoice.body.id}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(invoiceDetail.status).toBe(200);
    expect(invoiceDetail.body.payments).toHaveLength(2);
    expect(invoiceDetail.body.amountPaidMinor).toBe(145000);

    const correlatedEvents = await pool.query(
      `SELECT event_type, payload->>'workflowId' AS workflow_id
       FROM work_events
       WHERE contractor_id = $1 AND payload->>'workflowId' = $2
       ORDER BY created_at ASC`,
      [tenantA, leadFullFlowA]
    );
    const correlatedTypes = correlatedEvents.rows.map(row => row.event_type);
    expect(correlatedTypes).toEqual(expect.arrayContaining([
      'proposal.generated',
      'proposal.approved',
      'lead.closed_won',
      'client_project.created',
      'invoice.issued',
      'invoice.payment_recorded'
    ]));
    expect(correlatedEvents.rows.every(row => row.workflow_id === leadFullFlowA)).toBe(true);

    const [lead] = (await pool.query(
      'SELECT status FROM leads WHERE id = $1 AND contractor_id = $2',
      [leadFullFlowA, tenantA]
    )).rows;
    const [revenue] = (await pool.query(
      'SELECT amount_usd FROM revenue_records WHERE lead_id = $1 AND contractor_id = $2',
      [leadFullFlowA, tenantA]
    )).rows;
    const [persistedProject] = (await pool.query(
      'SELECT status, monthly_retainer_usd FROM client_projects WHERE lead_id = $1 AND contractor_id = $2',
      [leadFullFlowA, tenantA]
    )).rows;
    expect(lead.status).toBe('closed_won');
    expect(revenue.amount_usd).toBe(900);
    expect(persistedProject).toMatchObject({ status: 'active_delivery', monthly_retainer_usd: 1450 });
  });

  it('records one-time client proposal acceptance with immutable content evidence', async (ctx) => {
    if (!dbAvailable) return ctx.skip();

    const generated = await request(app)
      .post('/api/proposals/generate')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ leadId: leadAcceptanceA, packageTier: 'Growth', monthlyRetainerUsd: 1200, setupFeeUsd: 500 });
    expect(generated.status).toBe(201);

    const approved = await request(app)
      .patch(`/api/proposals/${generated.body.id}/status`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ status: 'approved' });
    expect(approved.status).toBe(200);

    const link = await request(app)
      .post(`/api/proposals/${generated.body.id}/signing-link`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(link.status).toBe(201);
    expect(link.body.acceptanceMode).toBe('first_party_typed_name_and_consent');
    expect(link.body.externalESignProviderVerified).toBe(false);

    const token = String(link.body.signingUrl).split('/').pop();
    expect(token).toMatch(/^[A-Za-z0-9_-]{40,}$/);
    const page = await request(app).get(link.body.signingUrl);
    expect(page.status).toBe(200);
    expect(page.text).toContain('Accept proposal');
    expect(page.headers['cache-control']).toContain('no-store');

    const publicRead = await request(app).get(`/api/public/proposals/${token}`);
    expect(publicRead.status).toBe(200);
    expect(publicRead.body.status).toBe('approved');
    expect(publicRead.body.content.id).toBe(generated.body.id);

    const noConsent = await request(app)
      .post(`/api/public/proposals/${token}`)
      .send({ signerName: 'Client Representative', signerEmail: 'client@example.test', consent: false });
    expect(noConsent.status).toBe(400);

    const accepted = await request(app)
      .post(`/api/public/proposals/${token}`)
      .set('user-agent', 'HAL acceptance integration test')
      .send({ signerName: 'Client Representative', signerEmail: 'client@example.test', consent: true });
    expect(accepted.status).toBe(200);
    expect(accepted.body.success).toBe(true);
    expect(accepted.body.identityVerifiedByExternalProvider).toBe(false);
    expect(accepted.body.signedContentHash).toMatch(/^[a-f0-9]{64}$/);

    const replay = await request(app)
      .post(`/api/public/proposals/${token}`)
      .send({ signerName: 'Second Attempt', signerEmail: 'second@example.test', consent: true });
    expect(replay.status).toBe(404);

    const [stored] = (await pool.query(
      'SELECT status, signer_name, signer_email, signature_consent, signed_content_hash FROM proposals WHERE id = $1 AND contractor_id = $2',
      [generated.body.id, tenantA]
    )).rows;
    expect(stored).toMatchObject({
      status: 'signed',
      signer_name: 'Client Representative',
      signer_email: 'client@example.test',
      signature_consent: true
    });
    expect(stored.signed_content_hash).toBe(accepted.body.signedContentHash);

    const [linkRow] = (await pool.query(
      'SELECT token_hash, used_at FROM proposal_signing_links WHERE proposal_id = $1 AND contractor_id = $2',
      [generated.body.id, tenantA]
    )).rows;
    expect(linkRow.used_at).toBeTruthy();
    expect(linkRow.token_hash).not.toBe(token);

    const generatedEvent = await pool.query(
      `SELECT event_type, entity_id, correlation_id, payload
       FROM work_events
       WHERE contractor_id = $1 AND event_type = 'proposal.generated' AND entity_id = $2 AND correlation_id = $3`,
      [tenantA, leadAcceptanceA, generated.body.id]
    );
    expect(generatedEvent.rows).toHaveLength(1);
    expect(generatedEvent.rows[0].payload.persistenceStatus).toBe('persisted_draft');

    const events = await pool.query(
      "SELECT event_type FROM work_events WHERE contractor_id = $1 AND entity_type = 'proposal' AND entity_id = $2 ORDER BY occurred_at",
      [tenantA, generated.body.id]
    );
    expect(events.rows.map(row => row.event_type)).toEqual([
      'proposal.approved',
      'proposal.signing_link_created',
      'proposal.client_accepted'
    ]);
  });

  it('isolates invoices and serializes concurrent receipts without allowing overpayment', async (ctx) => {
    if (!dbAvailable) return ctx.skip();

    const created = await request(app)
      .post('/api/invoices')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ leadId: leadA, description: 'Concurrent payment test', amountMinor: 10000, currency: 'USD' });
    expect(created.status).toBe(201);

    const crossTenantRead = await request(app)
      .get(`/api/invoices/${created.body.id}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(crossTenantRead.status).toBe(404);

    const receipts = await Promise.all([
      request(app).post(`/api/invoices/${created.body.id}/payments`).set('Authorization', `Bearer ${tokenA}`).send({ amountMinor: 6000, method: 'bank_transfer' }),
      request(app).post(`/api/invoices/${created.body.id}/payments`).set('Authorization', `Bearer ${tokenA}`).send({ amountMinor: 6000, method: 'cash' })
    ]);
    expect(receipts.map(response => response.status).sort()).toEqual([201, 409]);

    const detail = await request(app)
      .get(`/api/invoices/${created.body.id}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(detail.status).toBe(200);
    expect(detail.body.amountPaidMinor).toBe(6000);
    expect(detail.body.balanceDueMinor).toBe(4000);
    expect(detail.body.status).toBe('partially_paid');

    const voidable = await request(app)
      .post('/api/invoices')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ leadId: leadA, description: 'Void workflow test', amountMinor: 3000, currency: 'USD' });
    expect(voidable.status).toBe(201);
    const voided = await request(app)
      .post(`/api/invoices/${voidable.body.id}/void`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(voided.status).toBe(200);
    expect(voided.body.status).toBe('void');
    const paymentAfterVoid = await request(app)
      .post(`/api/invoices/${voidable.body.id}/payments`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ amountMinor: 1000, method: 'cash' });
    expect(paymentAfterVoid.status).toBe(409);

    const tenantBList = await request(app).get('/api/invoices').set('Authorization', `Bearer ${tokenB}`);
    expect(tenantBList.status).toBe(200);
    expect(tenantBList.body).toEqual([]);
  });

  it('rejects a tenant B attempt to convert tenant A\'s won lead without creating records', async (ctx) => {
    if (!dbAvailable) return ctx.skip();

    const response = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({
        leadId: leadA,
        businessName: 'Tenant A Roofing',
        city: 'Kampala',
        serviceType: 'Website and local SEO',
        packageTier: 'Growth',
        monthlyRetainerUsd: 1200
      });

    expect(response.status).toBe(404);
    const projects = await pool.query('SELECT id FROM client_projects WHERE lead_id = $1', [leadA]);
    expect(projects.rows).toHaveLength(0);
  });

  it('creates a tenant-owned project, records its event, and rejects duplicate conversion', async (ctx) => {
    if (!dbAvailable) return ctx.skip();

    const payload = {
      leadId: leadA,
      businessName: 'Tenant A Roofing',
      city: 'Kampala',
      serviceType: 'Website and local SEO',
      packageTier: 'Growth',
      monthlyRetainerUsd: 1200
    };

    const created = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${tokenA}`)
      .send(payload);

    expect(created.status).toBe(201);
    expect(created.body.id).toEqual(expect.any(String));
    expect(created.body.contractorId).toBe(tenantA);
    expect(created.body.leadId).toBe(leadA);

    const duplicate = await request(app)
      .post('/api/projects')
      .set('Authorization', `Bearer ${tokenA}`)
      .send(payload);
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.projectId).toBe(created.body.id);

    const projects = await pool.query(
      'SELECT id, contractor_id, lead_id FROM client_projects WHERE lead_id = $1',
      [leadA]
    );
    expect(projects.rows).toHaveLength(1);
    expect(projects.rows[0]).toMatchObject({
      id: created.body.id,
      contractor_id: tenantA,
      lead_id: leadA
    });

    const events = await pool.query(
      `SELECT event_type, entity_id FROM work_events
       WHERE contractor_id = $1 AND entity_type = 'client_project' AND entity_id = $2`,
      [tenantA, created.body.id]
    );
    expect(events.rows).toHaveLength(1);
    expect(events.rows[0].event_type).toBe('client_project.created');

    const tenantBList = await request(app)
      .get('/api/projects')
      .set('Authorization', `Bearer ${tokenB}`);
    expect(tenantBList.status).toBe(200);
    expect(tenantBList.body).toEqual([]);

    const activated = await request(app)
      .put(`/api/projects/${created.body.id}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ status: 'active_delivery', monthlyRetainerUsd: 1500 });
    expect(activated.status).toBe(200);
    expect(activated.body.status).toBe('active_delivery');
    expect(activated.body.monthlyRetainerUsd).toBe(1500);

    const tenantAFinancials = await request(app)
      .get('/api/financials/overview')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(tenantAFinancials.status).toBe(200);
    expect(tenantAFinancials.body.currentMrrUsd).toBe(2950);
    expect(tenantAFinancials.body.arrUsd).toBe(35400);
    expect(tenantAFinancials.body.activeClientCount).toBe(2);

    const tenantBFinancials = await request(app)
      .get('/api/financials/overview')
      .set('Authorization', `Bearer ${tokenB}`);
    expect(tenantBFinancials.status).toBe(200);
    expect(tenantBFinancials.body.currentMrrUsd).toBe(0);
    expect(tenantBFinancials.body.arrUsd).toBe(0);
    expect(tenantBFinancials.body.activeClientCount).toBe(0);

    const cancelled = await request(app)
      .put(`/api/projects/${created.body.id}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ status: 'cancelled' });
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.status).toBe('cancelled');

    const reactivation = await request(app)
      .put(`/api/projects/${created.body.id}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ status: 'active_delivery', monthlyRetainerUsd: 1500 });
    expect(reactivation.status).toBe(409);

    const [terminalProject] = (await pool.query(
      'SELECT status, monthly_retainer_usd FROM client_projects WHERE id = $1 AND contractor_id = $2',
      [created.body.id, tenantA]
    )).rows;
    expect(terminalProject).toMatchObject({ status: 'cancelled', monthly_retainer_usd: 1500 });
  });

  it('serializes simultaneous HTTP conversions of the same won lead', async (ctx) => {
    if (!dbAvailable) return ctx.skip();

    const payload = {
      leadId: leadConcurrentA,
      businessName: 'Tenant A Concurrent Conversion',
      city: 'Kampala',
      serviceType: 'Website and local SEO',
      packageTier: 'Growth',
      monthlyRetainerUsd: 1250
    };

    const attempts = await Promise.all([
      request(app).post('/api/projects').set('Authorization', `Bearer ${tokenA}`).send(payload),
      request(app).post('/api/projects').set('Authorization', `Bearer ${tokenA}`).send(payload)
    ]);

    const created = attempts.filter(response => response.status === 201);
    const conflicts = attempts.filter(response => response.status === 409);
    expect(created).toHaveLength(1);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].body.projectId).toBe(created[0].body.id);

    const persisted = await pool.query(
      'SELECT id, contractor_id, lead_id FROM client_projects WHERE lead_id = $1 AND contractor_id = $2',
      [leadConcurrentA, tenantA]
    );
    expect(persisted.rows).toHaveLength(1);
    expect(persisted.rows[0]).toMatchObject({
      id: created[0].body.id,
      contractor_id: tenantA,
      lead_id: leadConcurrentA
    });

    const events = await pool.query(
      `SELECT id FROM work_events
       WHERE contractor_id = $1 AND event_type = 'client_project.created'
         AND entity_id = $2 AND correlation_id = $2`,
      [tenantA, created[0].body.id]
    );
    expect(events.rows).toHaveLength(1);
  });

  it('rejects stale concurrent retainer updates through the real HTTP route', async (ctx) => {
    if (!dbAvailable) return ctx.skip();

    const [project] = (await pool.query(
      'SELECT id, status, updated_at FROM client_projects WHERE lead_id = $1 AND contractor_id = $2',
      [leadConcurrentA, tenantA]
    )).rows;
    expect(project).toBeTruthy();
    expect(project.status).toBe('onboarding');

    // Hold the target row until both HTTP handlers have read the same version
    // and are waiting to perform their conditional UPDATE. This makes the race
    // deterministic instead of depending on scheduler timing in CI.
    const blocker = await pool.connect();
    let attemptsPromise: Promise<any[]> | undefined;
    let waitingUpdates = 0;
    try {
      await blocker.query('BEGIN');
      await blocker.query(
        'SELECT id FROM client_projects WHERE id = $1 AND contractor_id = $2 FOR UPDATE',
        [project.id, tenantA]
      );

      attemptsPromise = Promise.all([
        request(app).put(`/api/projects/${project.id}`)
          .set('Authorization', `Bearer ${tokenA}`)
          .send({ monthlyRetainerUsd: 1350 }),
        request(app).put(`/api/projects/${project.id}`)
          .set('Authorization', `Bearer ${tokenA}`)
          .send({ monthlyRetainerUsd: 1600 })
      ]);

      const deadline = Date.now() + 5000;
      while (Date.now() < deadline) {
        const result = await pool.query(
          `SELECT COUNT(*)::int AS waiting
           FROM pg_stat_activity
           WHERE datname = current_database()
             AND wait_event_type = 'Lock'
             AND query ~* 'update.*client_projects'`
        );
        waitingUpdates = Number(result.rows[0]?.waiting ?? 0);
        if (waitingUpdates >= 2) break;
        await new Promise(resolve => setTimeout(resolve, 25));
      }
      await blocker.query('COMMIT');
    } finally {
      await blocker.query('ROLLBACK').catch(() => {});
      blocker.release();
    }

    const attempts = await (attemptsPromise ?? Promise.resolve([]));
    expect(waitingUpdates, 'both requests should contend on the same project version').toBeGreaterThanOrEqual(2);
    expect(attempts.filter(response => response.status === 200)).toHaveLength(1);
    expect(attempts.filter(response => response.status === 409)).toHaveLength(1);

    const [persisted] = (await pool.query(
      'SELECT monthly_retainer_usd, status FROM client_projects WHERE id = $1 AND contractor_id = $2',
      [project.id, tenantA]
    )).rows;
    expect([1350, 1600]).toContain(persisted.monthly_retainer_usd);
    expect(persisted.status).toBe('onboarding');

    const events = await pool.query(
      `SELECT payload FROM work_events
       WHERE contractor_id = $1 AND event_type = 'client_project.updated'
         AND entity_id = $2`,
      [tenantA, project.id]
    );
    expect(events.rows).toHaveLength(1);
    expect(events.rows[0].payload.currentMonthlyRetainerUsd).toBe(persisted.monthly_retainer_usd);
  });

  it('prevents a stale retainer write from overwriting a concurrent cancellation', async (ctx) => {
    if (!dbAvailable) return ctx.skip();

    const [project] = (await pool.query(
      'SELECT id, status, updated_at FROM client_projects WHERE lead_id = $1 AND contractor_id = $2',
      [leadConcurrentA, tenantA]
    )).rows;
    expect(project).toBeTruthy();

    const attempts = await Promise.all([
      request(app).put(`/api/projects/${project.id}`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ expectedUpdatedAt: new Date(project.updated_at).toISOString(), status: 'cancelled' }),
      request(app).put(`/api/projects/${project.id}`)
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ expectedUpdatedAt: new Date(project.updated_at).toISOString(), monthlyRetainerUsd: 1750 })
    ]);

    expect(attempts.filter(response => response.status === 200)).toHaveLength(1);
    expect(attempts.filter(response => response.status === 409)).toHaveLength(1);

    const [persisted] = (await pool.query(
      'SELECT status, monthly_retainer_usd FROM client_projects WHERE id = $1 AND contractor_id = $2',
      [project.id, tenantA]
    )).rows;
    if (persisted.status === 'cancelled') {
      expect(persisted.monthly_retainer_usd).toBeGreaterThan(0);
    } else {
      expect(persisted.status).toBe('onboarding');
      expect(persisted.monthly_retainer_usd).toBe(1750);
    }

    const events = await pool.query(
      `SELECT payload FROM work_events
       WHERE contractor_id = $1 AND event_type = 'client_project.updated'
         AND entity_id = $2 ORDER BY created_at DESC LIMIT 2`,
      [tenantA, project.id]
    );
    expect(events.rows).toHaveLength(2);
    expect(events.rows[0].payload.currentStatus).toBe(persisted.status);
    expect(events.rows[0].payload.currentMonthlyRetainerUsd).toBe(persisted.monthly_retainer_usd);
  });

  it('prevents tenant B from updating tenant A\'s project by identifier', async (ctx) => {
    if (!dbAvailable) return ctx.skip();

    const [row] = (await pool.query(
      'SELECT id FROM client_projects WHERE lead_id = $1 AND contractor_id = $2',
      [leadA, tenantA]
    )).rows;
    expect(row).toBeTruthy();

    const [beforeAttempt] = (await pool.query(
      'SELECT status, monthly_retainer_usd FROM client_projects WHERE id = $1 AND contractor_id = $2',
      [row.id, tenantA]
    )).rows;

    const response = await request(app)
      .put(`/api/projects/${row.id}`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ status: 'cancelled', monthlyRetainerUsd: 1 });

    expect(response.status).toBe(404);
    const [current] = (await pool.query(
      'SELECT status, monthly_retainer_usd FROM client_projects WHERE id = $1 AND contractor_id = $2',
      [row.id, tenantA]
    )).rows;
    expect(current).toEqual(beforeAttempt);
  });

  it('keeps proposal generation tenant-scoped and records a non-persisted draft event', async (ctx) => {
    if (!dbAvailable) return ctx.skip();

    const payload = {
      leadId: leadA,
      packageTier: 'Growth',
      monthlyRetainerUsd: 1200,
      setupFeeUsd: 500
    };

    const foreign = await request(app)
      .post('/api/proposals/generate')
      .set('Authorization', `Bearer ${tokenB}`)
      .send(payload);
    expect(foreign.status).toBe(404);

    const generated = await request(app)
      .post('/api/proposals/generate')
      .set('Authorization', `Bearer ${tokenA}`)
      .send(payload);
    expect(generated.status).toBe(201);
    expect(generated.body.persistenceStatus).toBe('persisted_draft');
    expect(generated.body.roiEstimateAnnualUsd).toBeNull();

    const events = await pool.query(
      `SELECT event_type, entity_id, correlation_id, payload
       FROM work_events
       WHERE contractor_id = $1 AND event_type = 'proposal.generated' AND entity_id = $2`,
      [tenantA, leadA]
    );
    expect(events.rows).toHaveLength(1);
    expect(events.rows[0].correlation_id).toBe(generated.body.id);
    expect(events.rows[0].payload.persistenceStatus).toBe('persisted_draft');

    const foreignRead = await request(app)
      .get(`/api/proposals/${generated.body.id}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(foreignRead.status).toBe(404);

    const persisted = await request(app)
      .get(`/api/proposals/${generated.body.id}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(persisted.status).toBe(200);
    expect(persisted.body.status).toBe('draft');
    expect(persisted.body.content.id).toBe(generated.body.id);

    const approved = await request(app)
      .patch(`/api/proposals/${generated.body.id}/status`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ status: 'approved' });
    expect(approved.status).toBe(200);
    expect(approved.body.status).toBe('approved');
    expect(approved.body.approvedBy).toBe(tenantA);

    const duplicateTransition = await request(app)
      .patch(`/api/proposals/${generated.body.id}/status`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ status: 'void' });
    expect(duplicateTransition.status).toBe(409);

    const [proposalRow] = (await pool.query(
      'SELECT status, approved_by FROM proposals WHERE id = $1 AND contractor_id = $2',
      [generated.body.id, tenantA]
    )).rows;
    expect(proposalRow).toMatchObject({ status: 'approved', approved_by: tenantA });

    const proposalEvents = await pool.query(
      `SELECT event_type FROM work_events WHERE contractor_id = $1
       AND entity_type = 'proposal' AND entity_id = $2 ORDER BY occurred_at`,
      [tenantA, generated.body.id]
    );
    expect(proposalEvents.rows.map(row => row.event_type)).toEqual(['proposal.approved']);
  });

  it('enforces lead read, update, and delete ownership through HTTP routes', async (ctx) => {
    if (!dbAvailable) return ctx.skip();

    const ownerRead = await request(app)
      .get(`/api/leads/${leadA}`)
      .set('Authorization', `Bearer ${tokenA}`);
    expect(ownerRead.status).toBe(200);
    expect(ownerRead.body.contractorId).toBe(tenantA);

    const foreignRead = await request(app)
      .get(`/api/leads/${leadA}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(foreignRead.status).toBe(404);

    const foreignUpdate = await request(app)
      .put(`/api/leads/${leadA}`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ businessName: 'Tampered by Tenant B', status: 'closed_lost' });
    expect(foreignUpdate.status).toBe(404);

    const foreignDelete = await request(app)
      .delete(`/api/leads/${leadA}`)
      .set('Authorization', `Bearer ${tokenB}`);
    expect(foreignDelete.status).toBe(404);

    const [unchanged] = (await pool.query(
      'SELECT business_name, status FROM leads WHERE id = $1 AND contractor_id = $2',
      [leadA, tenantA]
    )).rows;
    expect(unchanged).toMatchObject({ business_name: 'Tenant A Roofing', status: 'closed_won' });
  });

  it('requires tenant-scoped human identity confirmation bound to the current lead fields', async (ctx) => {
    if (!dbAvailable) return ctx.skip();

    const networkEvidence = {
      hostname: 'tenant-a-identity.example.test',
      dnsResolved: true,
      httpReachable: true,
      httpStatus: 200,
      sslSecured: true,
      phoneValid: true,
      isDummyPhone: false,
      verifiedAt: new Date().toISOString(),
      reasons: []
    };
    await pool.query(
      `UPDATE leads
       SET website_url = $2,
           dns_verified = true,
           verification_status = 'UNVERIFIED_STAGING',
           grounding_evidence = $3::jsonb,
           updated_at = NOW() - INTERVAL '1 second'
       WHERE id = $1 AND contractor_id = $4`,
      [leadIdentityA, 'https://tenant-a-identity.example.test', JSON.stringify(networkEvidence), tenantA]
    );
    await pool.query(
      `INSERT INTO lead_events (id, lead_id, event_type, new_stage, notes)
       VALUES ($1, $2, 'GroundingVerified', 'qualified', 'Test-only live grounding evidence')`,
      [randomUUID(), leadIdentityA]
    );

    const payload = {
      confirmed: true,
      sourceUrl: 'https://directory.example.test/business/tenant-a-identity',
      notes: 'Public directory entry matches the registered business name and its listed contact information.'
    };

    const invalidSource = await request(app)
      .post(`/api/leads/${leadIdentityA}/confirm-identity`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ ...payload, sourceUrl: 'http://127.0.0.1/private' });
    expect(invalidSource.status).toBe(400);

    const foreignConfirmation = await request(app)
      .post(`/api/leads/${leadIdentityA}/confirm-identity`)
      .set('Authorization', `Bearer ${tokenB}`)
      .send(payload);
    expect(foreignConfirmation.status).toBe(404);

    const confirmed = await request(app)
      .post(`/api/leads/${leadIdentityA}/confirm-identity`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send(payload);
    expect(confirmed.status, JSON.stringify(confirmed.body)).toBe(200);
    expect(confirmed.body).toMatchObject({
      success: true,
      leadId: leadIdentityA,
      verificationStatus: 'VERIFIED',
      businessIdentityConfirmed: true,
      identityConfirmation: {
        method: 'human_review',
        confirmed: true,
        sourceUrl: payload.sourceUrl,
        confirmedBy: tenantA
      }
    });
    expect(confirmed.body.identityConfirmation.identityHash).toMatch(/^[a-f0-9]{64}$/);

    const ownerList = await request(app)
      .get('/api/leads')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(ownerList.status).toBe(200);
    expect(ownerList.body).toEqual(expect.arrayContaining([
      expect.objectContaining({
        id: leadIdentityA,
        verificationStatus: 'VERIFIED',
        businessIdentityConfirmed: true
      })
    ]));

    // Human confirmation must stop authorizing outreach after its supporting
    // network evidence has aged beyond the 30-day validity window.
    const expiredNetworkEvidenceAt = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000).toISOString();
    await pool.query(
      `UPDATE leads
       SET grounding_evidence = jsonb_set(
         grounding_evidence,
         '{network,verifiedAt}',
         to_jsonb($3::text),
         true
       )
       WHERE id = $1 AND contractor_id = $2`,
      [leadIdentityA, tenantA, expiredNetworkEvidenceAt]
    );

    const expiredOwnerList = await request(app)
      .get('/api/leads')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(expiredOwnerList.status).toBe(200);
    expect(expiredOwnerList.body).toEqual(expect.arrayContaining([
      expect.objectContaining({
        id: leadIdentityA,
        verificationStatus: 'UNVERIFIED_STAGING',
        businessIdentityConfirmed: false
      })
    ]));

    const foreignList = await request(app)
      .get('/api/leads')
      .set('Authorization', `Bearer ${tokenB}`);
    expect(foreignList.status).toBe(200);
    expect(foreignList.body).not.toEqual(expect.arrayContaining([
      expect.objectContaining({ id: leadIdentityA })
    ]));

    const events = await pool.query(
      `SELECT event_type, notes FROM lead_events
       WHERE lead_id = $1 AND event_type = 'BusinessIdentityConfirmed'`,
      [leadIdentityA]
    );
    expect(events.rows).toHaveLength(1);
    expect(events.rows[0].notes).toContain('directory.example.test');

    const changed = await request(app)
      .put(`/api/leads/${leadIdentityA}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ businessName: 'Tenant A Identity Review Updated' });
    expect(changed.status).toBe(200);

    const [afterChange] = (await pool.query(
      `SELECT business_name, verification_status, dns_verified, grounding_evidence
       FROM leads WHERE id = $1 AND contractor_id = $2`,
      [leadIdentityA, tenantA]
    )).rows;
    expect(afterChange.business_name).toBe('Tenant A Identity Review Updated');
    expect(afterChange.verification_status).toBe('UNVERIFIED_STAGING');
    expect(afterChange.dns_verified).toBe(false);
    expect(afterChange.grounding_evidence.businessIdentityConfirmed).toBe(false);
    expect(afterChange.grounding_evidence.identityConfirmation).toBeNull();
    expect(afterChange.grounding_evidence.network).toBeNull();

    const staleConfirmation = await request(app)
      .post(`/api/leads/${leadIdentityA}/confirm-identity`)
      .set('Authorization', `Bearer ${tokenA}`)
      .send(payload);
    expect(staleConfirmation.status).toBe(409);
    expect(staleConfirmation.body.code).toBe('NETWORK_GROUNDING_REQUIRED');
  });

  it('closes a qualified tenant-owned deal atomically and keeps revenue tenant-scoped', async (ctx) => {
    if (!dbAvailable) return ctx.skip();

    const foreignAttempt = await request(app)
      .post('/api/revenues')
      .set('Authorization', `Bearer ${tokenB}`)
      .send({ leadId: leadRevenueA, amountUsd: 2400, source: 'route_test' });
    expect(foreignAttempt.status).toBe(404);

    const closeOutAttempts = await Promise.all([
      request(app)
        .post('/api/revenues')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ leadId: leadRevenueA, amountUsd: 2400, source: 'route_test' }),
      request(app)
        .post('/api/revenues')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ leadId: leadRevenueA, amountUsd: 2400, source: 'route_test' })
    ]);
    const successfulCloseOuts = closeOutAttempts.filter(response => response.status === 201);
    const conflictingCloseOuts = closeOutAttempts.filter(response => response.status === 409);
    expect(successfulCloseOuts).toHaveLength(1);
    expect(conflictingCloseOuts).toHaveLength(1);

    const created = successfulCloseOuts[0].body;
    expect(created.contractorId).toBe(tenantA);
    expect(created.leadId).toBe(leadRevenueA);
    expect(created.amountUsd).toBe(2400);
    expect(created.leadStatus).toBe('closed_won');

    const tenantARevenue = await request(app)
      .get('/api/revenues')
      .set('Authorization', `Bearer ${tokenA}`);
    expect(tenantARevenue.status).toBe(200);
    expect(tenantARevenue.body).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: created.id, contractorId: tenantA, amountUsd: 2400 })
    ]));

    const tenantBRevenue = await request(app)
      .get('/api/revenues')
      .set('Authorization', `Bearer ${tokenB}`);
    expect(tenantBRevenue.status).toBe(200);
    expect(tenantBRevenue.body).toEqual([]);

    const [persistedLead] = (await pool.query(
      'SELECT status FROM leads WHERE id = $1 AND contractor_id = $2',
      [leadRevenueA, tenantA]
    )).rows;
    expect(persistedLead.status).toBe('closed_won');

    const revenueRows = await pool.query(
      'SELECT contractor_id, lead_id, amount_usd FROM revenue_records WHERE lead_id = $1',
      [leadRevenueA]
    );
    expect(revenueRows.rows).toHaveLength(1);
    expect(revenueRows.rows[0]).toMatchObject({
      contractor_id: tenantA,
      lead_id: leadRevenueA,
      amount_usd: 2400
    });

    const eventRows = await pool.query(
      `SELECT event_type FROM lead_events
       WHERE lead_id = $1 AND event_type IN ('ClosedWon', 'RevenueRecorded')`,
      [leadRevenueA]
    );
    expect(eventRows.rows.map((row: { event_type: string }) => row.event_type).sort())
      .toEqual(['ClosedWon', 'RevenueRecorded']);
  });
});
