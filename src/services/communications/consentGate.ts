import type { Pool } from 'pg';
import type { CommunicationChannel } from './channels';

export type ConsentBlockReason =
  | 'contractor_missing'
  | 'channel_disabled'
  | 'lead_required'
  | 'recipient_hash_required'
  | 'recipient_opted_out'
  | 'lead_opted_out'
  | 'missing_consent';

export type ConsentDecision =
  | { allowed: true }
  | { allowed: false; reason: ConsentBlockReason };

type Queryable = Pick<Pool, 'query'>;

export async function assertCanSend(
  db: Queryable,
  input: {
    contractorId: string;
    leadId: string | null | undefined;
    channel: CommunicationChannel;
    recipientHash: string | null | undefined;
    legacyRecipientHash?: string | null;
  }
): Promise<ConsentDecision> {
  if (!input.leadId) return { allowed: false, reason: 'lead_required' };
  if (!input.recipientHash) return { allowed: false, reason: 'recipient_hash_required' };

  const contractorResult = await db.query(
    `SELECT email_enabled, sms_enabled, whatsapp_enabled
     FROM contractors WHERE id = $1 LIMIT 1`,
    [input.contractorId]
  );
  const contractor = contractorResult.rows[0];
  if (!contractor) return { allowed: false, reason: 'contractor_missing' };

  const channelEnabled =
    input.channel === 'email' ? contractor.email_enabled === true :
    input.channel === 'sms' ? contractor.sms_enabled === true :
    contractor.whatsapp_enabled === true;
  if (!channelEnabled) return { allowed: false, reason: 'channel_disabled' };

  const optOut = await db.query(
    `SELECT 1
     FROM communications_opt_outs
     WHERE contractor_id = $1
       AND channel = $2
       AND (
         recipient_hash = $3
         OR ($4::text IS NOT NULL AND phone_hash = $4)
       )
     LIMIT 1`,
    [input.contractorId, input.channel, input.recipientHash, input.legacyRecipientHash || null]
  );
  if (Number(optOut.rowCount || 0) > 0) {
    return { allowed: false, reason: 'recipient_opted_out' };
  }

  const consent = await db.query(
    `SELECT status, opted_out_at
     FROM communications_consents
     WHERE contractor_id = $1 AND lead_id = $2 AND channel = $3
     ORDER BY updated_at DESC
     LIMIT 1`,
    [input.contractorId, input.leadId, input.channel]
  );
  const current = consent.rows[0];
  if (current?.status === 'opted_out' || current?.opted_out_at) {
    return { allowed: false, reason: 'lead_opted_out' };
  }
  if (current?.status !== 'opted_in') {
    return { allowed: false, reason: 'missing_consent' };
  }

  return { allowed: true };
}
