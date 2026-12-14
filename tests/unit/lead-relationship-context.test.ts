import { describe, expect, it } from 'vitest';
import { buildLeadRelationshipContext } from '../../src/services/ai/leadRelationshipContext';

describe('buildLeadRelationshipContext', () => {
  it('links lifecycle, outreach, work, revenue and project records by canonical lead ID', () => {
    const result = buildLeadRelationshipContext({
      leads: [
        { id: 'lead-a', businessName: 'North HVAC', city: 'Winnipeg', niche: 'HVAC', status: 'qualified' },
        { id: 'lead-b', businessName: 'South HVAC', city: 'Winnipeg', niche: 'HVAC', status: 'new' }
      ],
      leadEvents: [
        { leadId: 'lead-a', eventType: 'LeadCreated', newStage: 'new' },
        { leadId: 'lead-a', eventType: 'LeadQualified', previousStage: 'new', newStage: 'qualified' },
        { leadId: 'lead-b', eventType: 'LeadCreated', newStage: 'new' }
      ],
      outboundMessages: [
        { id: 'message-a', leadId: 'lead-a', channel: 'email', provider: 'resend', status: 'delivered' }
      ],
      revenue: [
        { id: 'revenue-a', leadId: 'lead-a', amountUsd: 1250, source: 'invoice' }
      ],
      projects: [
        { id: 'project-a', leadId: 'lead-a', businessName: 'North HVAC', status: 'active_delivery', monthlyRetainerUsd: 1250 }
      ],
      workTasks: [
        { id: 'task-a', taskType: 'lead_follow_up', title: 'Review North HVAC', status: 'queued', assignedWorker: 'human', priority: 'normal', entityType: 'lead', entityId: 'lead-a' },
        { id: 'task-b', taskType: 'lead_follow_up', title: 'Review South HVAC', status: 'queued', assignedWorker: 'human', priority: 'normal', entityType: 'lead', entityId: 'lead-b' },
        { id: 'task-c', taskType: 'project_review', title: 'Review a different project', status: 'queued', assignedWorker: 'human', priority: 'normal', entityType: 'client_project', entityId: 'project-a' }
      ],
      winLoss: [
        { id: 'outcome-a', leadId: 'lead-a', businessName: 'North HVAC', outcome: 'won', closedValueUsd: 1250, primaryReason: 'timing', keyLesson: 'Fast response' }
      ],
      proposals: [
        { id: 'proposal-a', leadId: 'lead-a', status: 'signed', signedAt: '2026-12-01T10:00:00Z' }
      ],
      invoices: [
        { id: 'invoice-a', leadId: 'lead-a', projectId: 'project-a', invoiceNumber: 'INV-001', currency: 'USD', amountDueMinor: 125000, status: 'partially_paid' }
      ],
      invoicePayments: [
        { id: 'payment-a', invoiceId: 'invoice-a', amountMinor: 50000 }
      ],
      attribution: [
        { id: 'attribution-a', leadId: 'lead-a', utmSource: 'google', utmMedium: 'cpc', utmCampaign: 'winter-hvac', utmTerm: null, utmContent: null, landingPage: '/hvac', touchType: 'first' }
      ]
    });

    expect(result).toHaveLength(2);
    expect(result[0]).toMatchObject({
      leadId: 'lead-a',
      currentStatus: 'qualified',
      relationshipCounts: {
        leadEvents: 2,
        outboundMessages: 1,
        revenueRecords: 1,
        clientProjects: 1,
        workTasks: 1,
        winLossOutcomes: 1
      }
    });
    expect(result[0].relationshipCounts).toMatchObject({
      proposals: 1,
      invoices: 1,
      invoicePayments: 1,
      attributionRecords: 1
    });
    expect(result[0].relationships.proposals[0].id).toBe('proposal-a');
    expect(result[0].relationships.invoices[0].paymentRecords[0]).toMatchObject({
      id: 'payment-a',
      recordType: 'manually_recorded_receipt',
      settlementVerified: false
    });
    expect(result[0].relationships.attribution[0]).toMatchObject({
      id: 'attribution-a',
      utmCampaign: 'winter-hvac'
    });
    expect(result[0].relationships.outboundMessages[0].id).toBe('message-a');
    expect(result[0].relationships.revenue[0].id).toBe('revenue-a');
    expect(result[0].relationships.clientProjects[0].id).toBe('project-a');
    expect(result[0].relationships.workTasks[0].id).toBe('task-a');
    expect(result[1].relationshipCounts).toMatchObject({
      leadEvents: 1,
      outboundMessages: 0,
      revenueRecords: 0,
      clientProjects: 0,
      workTasks: 1,
      winLossOutcomes: 0,
      proposals: 0,
      invoices: 0,
      invoicePayments: 0,
      attributionRecords: 0
    });
  });

  it('does not infer links from matching business names or include tasks for unrelated entity types', () => {
    const result = buildLeadRelationshipContext({
      leads: [{ id: 'lead-1', businessName: 'Same Name Ltd', city: 'Winnipeg', niche: 'HVAC', status: 'new' }],
      leadEvents: [],
      outboundMessages: [],
      revenue: [],
      projects: [{ id: 'project-2', leadId: null, businessName: 'Same Name Ltd', status: 'active_delivery', monthlyRetainerUsd: 0 }],
      proposals: [],
      invoices: [],
      invoicePayments: [],
      attribution: [],
      workTasks: [
        { id: 'task-other', taskType: 'review', title: 'Review', status: 'queued', assignedWorker: 'human', priority: 'normal', entityType: 'client_project', entityId: 'project-2' }
      ],
      winLoss: []
    });

    expect(result[0].relationships.clientProjects).toEqual([]);
    expect(result[0].relationships.workTasks).toEqual([]);
    expect(result[0].relationshipCounts).toEqual({
      leadEvents: 0,
      outboundMessages: 0,
      revenueRecords: 0,
      clientProjects: 0,
      workTasks: 0,
      winLossOutcomes: 0,
      proposals: 0,
      invoices: 0,
      invoicePayments: 0,
      attributionRecords: 0
    });
  });
});
