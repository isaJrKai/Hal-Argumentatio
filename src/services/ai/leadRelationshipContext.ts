export interface LeadRelationshipContextInput {
  leads: Array<{ id: string; businessName: string; city: string; niche: string; status: string }>;
  leadEvents: Array<{ leadId: string; eventType: string; previousStage?: string | null; newStage?: string | null; dealValue?: number | null; occurredAt?: Date | string | null; createdAt?: Date | string | null }>;
  outboundMessages: Array<{ id: string; leadId: string | null; channel: string; provider: string; status: string; submittedAt?: Date | string | null; deliveredAt?: Date | string | null }>;
  revenue: Array<{ id: string; leadId: string | null; amountUsd: number; source: string; createdAt?: Date | string | null }>;
  projects: Array<{ id: string; leadId: string | null; businessName: string; status: string; monthlyRetainerUsd: number | null }>;
  workTasks: Array<{ id: string; taskType: string; title: string; status: string; assignedWorker: string; priority: string; entityType: string | null; entityId: string | null }>;
  winLoss: Array<{ id: string; leadId: string; businessName: string; outcome: string; closedValueUsd: number | null; primaryReason: string | null; keyLesson: string | null; closedAt?: Date | string | null }>;
  proposals: Array<{ id: string; leadId: string; status: string; createdAt?: Date | string | null; approvedAt?: Date | string | null; signedAt?: Date | string | null }>;
  invoices: Array<{ id: string; leadId: string | null; projectId: string | null; invoiceNumber: string; currency: string; amountDueMinor: number; status: string; issuedAt?: Date | string | null; dueAt?: Date | string | null }>;
  invoicePayments: Array<{ id: string; invoiceId: string; amountMinor: number; createdAt?: Date | string | null }>;
  attribution: Array<{ id: string; leadId: string; utmSource: string | null; utmMedium: string | null; utmCampaign: string | null; utmTerm: string | null; utmContent: string | null; landingPage: string | null; touchType: string; createdAt?: Date | string | null }>;
}

function groupByLead<T extends { leadId: string | null }>(records: T[]): Map<string, T[]> {
  const grouped = new Map<string, T[]>();
  for (const record of records) {
    if (!record.leadId) continue;
    const current = grouped.get(record.leadId) || [];
    current.push(record);
    grouped.set(record.leadId, current);
  }
  return grouped;
}

/**
 * Builds a bounded, read-only relationship view from authenticated tenant
 * snapshots. It links canonical IDs; it does not infer relationships from names
 * or create another persistence layer.
 */
export function buildLeadRelationshipContext(input: LeadRelationshipContextInput) {
  const eventsByLead = groupByLead(input.leadEvents);
  const messagesByLead = groupByLead(input.outboundMessages);
  const revenueByLead = groupByLead(input.revenue);
  const projectsByLead = groupByLead(input.projects);
  const outcomesByLead = groupByLead(input.winLoss);
  const proposalsByLead = groupByLead(input.proposals);
  const invoicesByLead = groupByLead(input.invoices);
  const attributionByLead = groupByLead(input.attribution);
  const paymentsByInvoice = new Map<string, LeadRelationshipContextInput['invoicePayments']>();
  for (const payment of input.invoicePayments) {
    const current = paymentsByInvoice.get(payment.invoiceId) || [];
    current.push(payment);
    paymentsByInvoice.set(payment.invoiceId, current);
  }
  const tasksByLead = new Map<string, LeadRelationshipContextInput['workTasks']>();

  for (const task of input.workTasks) {
    if (task.entityType !== 'lead' || !task.entityId) continue;
    const current = tasksByLead.get(task.entityId) || [];
    current.push(task);
    tasksByLead.set(task.entityId, current);
  }

  return input.leads.map(lead => {
    const leadEvents = eventsByLead.get(lead.id) || [];
    const outboundMessages = messagesByLead.get(lead.id) || [];
    const revenue = revenueByLead.get(lead.id) || [];
    const projects = projectsByLead.get(lead.id) || [];
    const workTasks = tasksByLead.get(lead.id) || [];
    const winLoss = outcomesByLead.get(lead.id) || [];
    const proposals = proposalsByLead.get(lead.id) || [];
    const invoices = (invoicesByLead.get(lead.id) || []).map(invoice => ({
      ...invoice,
      paymentRecords: (paymentsByInvoice.get(invoice.id) || []).map(payment => ({
        ...payment,
        recordType: 'manually_recorded_receipt',
        settlementVerified: false
      }))
    }));
    const invoicePaymentCount = invoices.reduce((total, invoice) => total + invoice.paymentRecords.length, 0);
    const attribution = attributionByLead.get(lead.id) || [];

    return {
      leadId: lead.id,
      businessName: lead.businessName,
      city: lead.city,
      niche: lead.niche,
      currentStatus: lead.status,
      relationships: {
        leadEvents,
        outboundMessages,
        revenue,
        clientProjects: projects,
        workTasks,
        proposals,
        invoices,
        attribution,
        winLossOutcomes: winLoss
      },
      relationshipCounts: {
        leadEvents: leadEvents.length,
        outboundMessages: outboundMessages.length,
        revenueRecords: revenue.length,
        clientProjects: projects.length,
        workTasks: workTasks.length,
        proposals: proposals.length,
        invoices: invoices.length,
        invoicePayments: invoicePaymentCount,
        attributionRecords: attribution.length,
        winLossOutcomes: winLoss.length
      }
    };
  });
}
