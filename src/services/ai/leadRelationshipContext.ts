export interface LeadRelationshipContextInput {
  leads: Array<{ id: string; businessName: string; city: string; niche: string; status: string }>;
  leadEvents: Array<{ leadId: string; eventType: string; previousStage?: string | null; newStage?: string | null; dealValue?: number | null; occurredAt?: Date | string | null; createdAt?: Date | string | null }>;
  outboundMessages: Array<{ id: string; leadId: string | null; channel: string; provider: string; status: string; submittedAt?: Date | string | null; deliveredAt?: Date | string | null }>;
  revenue: Array<{ id: string; leadId: string | null; amountUsd: number; source: string; createdAt?: Date | string | null }>;
  projects: Array<{ id: string; leadId: string | null; businessName: string; status: string; monthlyRetainerUsd: number | null }>;
  workTasks: Array<{ id: string; taskType: string; title: string; status: string; assignedWorker: string; priority: string; entityType: string | null; entityId: string | null }>;
  winLoss: Array<{ id: string; leadId: string; businessName: string; outcome: string; closedValueUsd: number | null; primaryReason: string | null; keyLesson: string | null; closedAt?: Date | string | null }>;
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
        winLossOutcomes: winLoss
      },
      relationshipCounts: {
        leadEvents: leadEvents.length,
        outboundMessages: outboundMessages.length,
        revenueRecords: revenue.length,
        clientProjects: projects.length,
        workTasks: workTasks.length,
        winLossOutcomes: winLoss.length
      }
    };
  });
}
