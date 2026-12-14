import crypto from 'crypto';
import { eq, sql } from 'drizzle-orm';
import { encrypt } from '../db/encryption';
import { auditLogs, leads, leadEvents, workEvents, workTasks } from '../db/schema.ts';

export interface TerritoryLeadCandidate {
  businessName?: unknown;
  city?: unknown;
  serviceType?: unknown;
  ownerName?: unknown;
  email?: unknown;
  phone?: unknown;
  address?: unknown;
  websiteUrl?: unknown;
  notes?: unknown;
  sourceType?: unknown;
  isSynthetic?: unknown;
  groundingEvidence?: unknown;
}

export interface TerritoryIngestionDatabase {
  select: (...args: any[]) => any;
  transaction: <T>(callback: (tx: any) => Promise<T>) => Promise<T>;
}

type NormalizedTerritoryLeadCandidate = Omit<TerritoryLeadCandidate, 'businessName' | 'city' | 'serviceType'> & {
  businessName: string;
  city: string;
  serviceType: string;
};

export interface TerritoryIngestionResult {
  success: true;
  count: number;
  queuedTasks: number;
  skippedCount: number;
  leads: any[];
  message?: string;
}

const cleanText = (value: unknown, maxLength = 2000): string | null => {
  if (typeof value !== 'string') return null;
  const clean = value.trim();
  return clean ? clean.slice(0, maxLength) : null;
};

export const normalizeTerritoryValue = (value: unknown): string =>
  String(value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');

/**
 * One application-owned ingestion path shared by the map UI and HAL tools.
 *
 * Discovery output is only a candidate. Import never upgrades a candidate to
 * VERIFIED or marks DNS as verified; those facts must come from a separate,
 * measured verification operation. Contact details are encrypted before write.
 */
export async function ingestTerritoryCandidates(
  database: TerritoryIngestionDatabase,
  contractorId: string,
  candidates: unknown,
  options: {
    sourceModule?: string;
    actorType?: 'human' | 'agent' | 'system' | 'integration';
    actorId?: string;
  } = {}
): Promise<TerritoryIngestionResult> {
  if (!contractorId || typeof contractorId !== 'string') {
    throw new Error('An authenticated workspace is required to import territory candidates.');
  }
  if (!Array.isArray(candidates) || candidates.length > 100) {
    throw new Error('Provide no more than 100 territory candidates per import.');
  }
  if (candidates.length === 0) {
    return { success: true, count: 0, queuedTasks: 0, skippedCount: 0, leads: [], message: 'No candidates were returned.' };
  }

  const sourceModule = cleanText(options.sourceModule, 80) || 'territory_harvest';
  const actorType = options.actorType || 'system';
  const actorId = cleanText(options.actorId, 160) || sourceModule;
  const existingRows = await database.select({
    businessName: leads.businessName,
    city: leads.city,
    niche: leads.niche
  }).from(leads).where(eq(leads.contractorId, contractorId));

  const seen = new Set(
    existingRows.map((row: any) => [
      normalizeTerritoryValue(row.businessName),
      normalizeTerritoryValue(row.city),
      normalizeTerritoryValue(row.niche)
    ].join('|'))
  );

  const accepted: NormalizedTerritoryLeadCandidate[] = [];
  let skippedCount = 0;

  for (const candidate of candidates as TerritoryLeadCandidate[]) {
    const businessName = cleanText(candidate?.businessName, 180);
    const city = cleanText(candidate?.city, 160);
    const serviceType = cleanText(candidate?.serviceType, 120);
    if (!businessName || !city || !serviceType) {
      skippedCount += 1;
      continue;
    }

    const key = [
      normalizeTerritoryValue(businessName),
      normalizeTerritoryValue(city),
      normalizeTerritoryValue(serviceType)
    ].join('|');
    if (seen.has(key)) {
      skippedCount += 1;
      continue;
    }
    seen.add(key);
    accepted.push({ ...candidate, businessName, city, serviceType });
  }

  if (accepted.length === 0) {
    return {
      success: true,
      count: 0,
      queuedTasks: 0,
      skippedCount,
      leads: [],
      message: 'No new unique prospects were found; existing leads were left unchanged.'
    };
  }

  const now = new Date();
  const committed = await database.transaction(async tx => {
    // Serialize imports per tenant, then repeat deduplication under the lock.
    // This closes the race where two requests read the same pre-import snapshot.
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${contractorId}), 4740428)`);
    const committedRows = await tx.select({
      businessName: leads.businessName,
      city: leads.city,
      niche: leads.niche
    }).from(leads).where(eq(leads.contractorId, contractorId));
    const committedSeen = new Set(
      committedRows.map((row: any) => [
        normalizeTerritoryValue(row.businessName),
        normalizeTerritoryValue(row.city),
        normalizeTerritoryValue(row.niche)
      ].join('|'))
    );
    const transactionAccepted = accepted.filter(item => {
      const key = [
        normalizeTerritoryValue(item.businessName),
        normalizeTerritoryValue(item.city),
        normalizeTerritoryValue(item.serviceType)
      ].join('|');
      if (committedSeen.has(key)) return false;
      committedSeen.add(key);
      return true;
    });
    const transactionSkippedCount = skippedCount + accepted.length - transactionAccepted.length;
    const addedItems: any[] = [];

    for (const item of transactionAccepted) {
      const id = crypto.randomUUID();
      const rawEmail = cleanText(item.email, 320);
      const rawPhone = cleanText(item.phone, 80);
      const address = cleanText(item.address, 500);
      const websiteUrl = cleanText(item.websiteUrl, 2048);
      const ownerName = cleanText(item.ownerName, 180) || 'Unknown Owner';
      const notes = cleanText(item.notes, 2000) || `Discovered business profile. Niche: ${item.serviceType}.`;
      const sourceType = ['live_harvest', 'ai_discovery_unverified', 'synthetic_fallback'].includes(String(item.sourceType))
        ? String(item.sourceType)
        : 'unknown';
      const groundingEvidence = item.groundingEvidence && typeof item.groundingEvidence === 'object' && !Array.isArray(item.groundingEvidence)
        ? item.groundingEvidence as Record<string, unknown>
        : {};

      // Import is not verification. A separate server-side check must establish
      // DNS, contact ownership, or other verification facts.
      const verificationStatus = 'UNVERIFIED_STAGING';
      const [addedLead] = await tx.insert(leads).values({
        id,
        contractorId,
        businessName: item.businessName,
        ownerName,
        email: rawEmail ? '[ENCRYPTED]' : '',
        phone: rawPhone ? '[ENCRYPTED]' : '',
        emailEncrypted: rawEmail ? encrypt(rawEmail) : null,
        phoneEncrypted: rawPhone ? encrypt(rawPhone) : null,
        isSynthetic: sourceType === 'synthetic_fallback' || Boolean(item.isSynthetic),
        sourceType,
        city: item.city,
        niche: item.serviceType,
        source: 'harvested_intelligence',
        status: 'new',
        urgencyScore: null,
        predictedLtv: null,
        notes,
        websiteUrl,
        performanceScore: null,
        sslStatus: null,
        reviewCount: null,
        googleRating: null,
        seoScore: null,
        sentimentScore: null,
        verificationStatus,
        dnsVerified: false,
        groundingEvidence: {
          ...groundingEvidence,
          ...(address ? { businessAddress: address } : {})
        } as Record<string, any>,
        createdAt: now,
        updatedAt: now
      }).returning();

      await tx.insert(leadEvents).values({
        id: crypto.randomUUID(),
        leadId: addedLead.id,
        eventType: 'LeadCreated',
        newStage: 'new',
        notes: 'Imported from territory discovery. Verification remains a separate step.'
      });

      const taskId = 'task_' + crypto.randomUUID();
      const correlationId = taskId;
      await tx.insert(workTasks).values({
        id: taskId,
        contractorId,
        taskType: 'lead_follow_up',
        title: `Review and qualify: ${addedLead.businessName}`,
        description: 'Review this territory prospect, confirm its business details and verification evidence, then record the next step. Do not contact the prospect until the outreach verification gate passes.',
        status: 'queued',
        priority: 'normal',
        assignedWorker: 'human',
        entityType: 'lead',
        entityId: addedLead.id,
        correlationId,
        input: { source: sourceModule, verificationStatus },
        requiresApproval: false,
        createdAt: now,
        updatedAt: now
      });

      await tx.insert(workEvents).values({
        id: 'evt_' + crypto.randomUUID(),
        contractorId,
        eventType: 'task.created',
        entityType: 'work_task',
        entityId: taskId,
        actorType,
        actorId,
        sourceModule: 'lead_ingestion',
        correlationId,
        summary: `Created human qualification task for ${addedLead.businessName}.`,
        payload: { taskType: 'lead_follow_up', assignedWorker: 'human', priority: 'normal', status: 'queued', leadId: addedLead.id }
      });
      await tx.insert(workEvents).values({
        id: 'evt_' + crypto.randomUUID(),
        contractorId,
        eventType: 'lead.queued_for_review',
        entityType: 'lead',
        entityId: addedLead.id,
        actorType,
        actorId,
        sourceModule: 'lead_ingestion',
        correlationId,
        summary: `${addedLead.businessName} was added to the human review queue.`,
        payload: { taskId, verificationStatus }
      });

      addedItems.push(addedLead);
    }

    if (addedItems.length > 0) {
      await tx.insert(auditLogs).values({
        id: crypto.randomUUID(),
        contractorId,
        action: 'LEADS_INGESTED',
        details: `Imported ${addedItems.length} unique territory prospects and created ${addedItems.length} human qualification tasks. Verification remains required before outreach.`
      });
    }
    return { addedItems, skippedCount: transactionSkippedCount };
  });

  return {
    success: true,
    count: committed.addedItems.length,
    queuedTasks: committed.addedItems.length,
    skippedCount: committed.skippedCount,
    leads: committed.addedItems,
    ...(committed.addedItems.length === 0
      ? { message: 'No new unique prospects were found; existing leads were left unchanged.' }
      : {})
  };
}
