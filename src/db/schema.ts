import { pgTable, text, timestamp, integer, doublePrecision, boolean, jsonb, bigint, uniqueIndex } from 'drizzle-orm/pg-core';

export const contractors = pgTable('contractors', {
  id: text('id').primaryKey(),
  companyName: text('company_name').notNull(),
  email: text('email').notNull().unique(),
  phone: text('phone'),
  city: text('city').notNull(),
  provinceState: text('province_state'),
  serviceType: text('service_type').notNull(),
  currentMonthlyRevenueUsd: integer('current_monthly_revenue_usd').default(0),
  targetMonthlyRevenueUsd: integer('target_monthly_revenue_usd').default(0),
  activeTerritories: text('active_territories').array(),
  role: text('role').default('user').notNull(),
  accountStatus: text('account_status').default('active').notNull(),
  passwordHash: text('password_hash').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  lastLoginAt: timestamp('last_login_at'),
  timezone: text('timezone').default('UTC').notNull(),
  quietHoursStart: text('quiet_hours_start').default('20:00').notNull(),
  quietHoursEnd: text('quiet_hours_end').default('08:00').notNull(),
  allowSundaySends: boolean('allow_sunday_sends').default(false).notNull(),
  emailEnabled: boolean('email_enabled').default(true).notNull(),
  smsEnabled: boolean('sms_enabled').default(false).notNull(),
  whatsappEnabled: boolean('whatsapp_enabled').default(false).notNull(),
});

/** Hashed JWT revocations. Raw bearer tokens are never persisted. */
export const revokedTokens = pgTable('revoked_tokens', {
  tokenHash: text('token_hash').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

/** Single-use, hashed password-reset tokens persisted in PostgreSQL. */
export const passwordResetTokens = pgTable('password_reset_tokens', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  tokenHash: text('token_hash').notNull().unique(),
  expiresAt: timestamp('expires_at').notNull(),
  usedAt: timestamp('used_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const leads = pgTable('leads', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  businessName: text('business_name').notNull(),
  city: text('city').notNull(),
  niche: text('niche').notNull(),
  ownerName: text('owner_name'),
  phone: text('phone'), // DEPRECATED: Plaintext storage disallowed. All active writes must use phoneEncrypted.
  email: text('email'), // DEPRECATED: Plaintext storage disallowed. All active writes must use emailEncrypted.
  phoneEncrypted: text('phone_encrypted'),
  emailEncrypted: text('email_encrypted'),
  isSynthetic: boolean('is_synthetic').default(false).notNull(), // Data transparency: false = live harvested; true = synthetic fallback
  sourceType: text('source_type'), // 'live_harvest' | 'synthetic_fallback' | 'manual' | 'google_ads'
  verificationStatus: text('verification_status').default('UNVERIFIED_STAGING').notNull(), // 'VERIFIED' | 'UNVERIFIED_STAGING' | 'FABRICATED_REJECTED'
  dnsVerified: boolean('dns_verified').default(false).notNull(),
  groundingEvidence: jsonb('grounding_evidence'),
  externalCrmId: text('external_crm_id'),
  externalSource: text('external_source'),
  websiteUrl: text('website_url'),
  gmbListingUrl: text('gmb_listing_url'),
  reviewCount: integer('review_count'),
  reviewScore: doublePrecision('review_score'),
  predictedMonthlyLostRevenueUsd: integer('predicted_monthly_lost_revenue_usd'),
  status: text('status').default('new').notNull(),
  source: text('source').default('territory_harvest').notNull(),
  assignedContractorId: text('assigned_contractor_id'),
  performanceScore: integer('performance_score'),
  sslStatus: text('ssl_status'),
  mobileFriendly: boolean('mobile_friendly'),
  urgencyScore: doublePrecision('urgency_score'),
  predictedLtv: integer('predicted_ltv'),
  seoScore: integer('seo_score'),
  googleRating: doublePrecision('google_rating'),
  sentimentScore: doublePrecision('sentiment_score'),
  outreachStrategy: text('outreach_strategy'),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const missions = pgTable('missions', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  title: text('title').notNull(),
  description: text('description').notNull(),
  status: text('status').notNull(), // 'pending' | 'running' | 'completed' | 'failed'
  city: text('city').notNull(),
  niche: text('niche').notNull(),
  steps: jsonb('steps').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const forecasts = pgTable('forecasts', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  metric: text('metric').notNull(), // lead_volume | cpl | conversions | revenue
  predicted: doublePrecision('predicted').notNull(),
  confidenceScore: doublePrecision('confidence_score').notNull(),
  targetDate: timestamp('target_date').notNull(),
  modelVersion: text('model_version').notNull(),
  evaluated: boolean('evaluated').default(false).notNull(),
  assumptions: text('assumptions'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const recommendations = pgTable('recommendations', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  category: text('category').notNull(),
  action: text('action').notNull(),
  rationale: text('rationale').notNull(),
  confidence: doublePrecision('confidence').notNull(),
  evidence: text('evidence'),
  status: text('status').notNull(), // 'pending' | 'approved' | 'rejected' | 'executed' | 'evaluated'
  outcome: text('outcome'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const predictionOutcomes = pgTable('prediction_outcomes', {
  id: text('id').primaryKey(),
  forecastId: text('forecast_id').notNull(),
  predicted: doublePrecision('predicted').notNull(),
  actual: doublePrecision('actual').notNull(),
  deviation: doublePrecision('deviation').notNull(),
  evaluatedAt: timestamp('evaluated_at').defaultNow().notNull(),
});

export const learningInsights = pgTable('learning_insights', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  metric: text('metric').notNull(),
  lesson: text('lesson').notNull(),
  confidenceShift: doublePrecision('confidence_shift').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const chatProjects = pgTable('chat_projects', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  name: text('name').notNull(),
  description: text('description'),
  color: text('color').default('cyan').notNull(),
  archivedAt: timestamp('archived_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const chatConversations = pgTable('chat_conversations', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  projectId: text('project_id'),
  title: text('title').notNull(),
  archivedAt: timestamp('archived_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const chatMessages = pgTable('chat_messages', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  conversationId: text('conversation_id'),
  projectId: text('project_id'),
  role: text('role').notNull(), // 'user' | 'model'
  text: text('text').notNull(),
  enableGrounding: boolean('enable_grounding').default(false).notNull(),
  sources: jsonb('sources'),
  timestamp: timestamp('timestamp').defaultNow().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const winLossRecords = pgTable('win_loss_records', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  leadId: text('lead_id'),
  businessName: text('business_name').notNull(),
  city: text('city').notNull(),
  niche: text('niche').notNull(),
  outcome: text('outcome').notNull(), // 'won' | 'lost'
  closedValueUsd: integer('closed_value_usd').default(0),
  primaryReason: text('primary_reason'),
  keyLesson: text('key_lesson'),
  outreachChannelUsed: text('outreach_channel_used'),
  closedAt: timestamp('closed_at').defaultNow().notNull(),
});

export const clientProjects = pgTable('client_projects', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  leadId: text('lead_id').notNull(),
  clientName: text('client_name').notNull(),
  businessName: text('business_name').notNull(),
  city: text('city').notNull(),
  serviceType: text('service_type').notNull(),
  packageTier: text('package_tier').notNull(),
  monthlyRetainerUsd: integer('monthly_retainer_usd').notNull(),
  startDate: timestamp('start_date').notNull(),
  status: text('status').notNull(),
  initialAuditScore: integer('initial_audit_score').default(0),
  currentScore: integer('current_score').default(0),
  targetScore: integer('target_score').default(0),
  milestones: jsonb('milestones').notNull(),
  assets: jsonb('assets').notNull(),
  notes: text('notes'),
  portalAccessToken: text('portal_access_token').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

/** Tenant-owned proposal drafts. Approval is an internal workflow state, not a client signature. */
export const proposals = pgTable('proposals', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  leadId: text('lead_id').notNull(),
  status: text('status').default('draft').notNull(), // draft | approved | void
  content: jsonb('content').notNull(),
  approvedAt: timestamp('approved_at'),
  approvedBy: text('approved_by'),
  voidedAt: timestamp('voided_at'),
  voidedBy: text('voided_by'),
  signedAt: timestamp('signed_at'),
  signerName: text('signer_name'),
  signerEmail: text('signer_email'),
  signerIp: text('signer_ip'),
  signerUserAgent: text('signer_user_agent'),
  signedContentHash: text('signed_content_hash'),
  signatureConsent: boolean('signature_consent').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

/** Tenant-owned invoices and manual payment ledger. Amounts are stored in minor currency units. */
/** One-time bearer links for client proposal acceptance; only token hashes are stored. */
export const proposalSigningLinks = pgTable('proposal_signing_links', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  proposalId: text('proposal_id').notNull(),
  tokenHash: text('token_hash').notNull().unique(),
  expiresAt: timestamp('expires_at').notNull(),
  usedAt: timestamp('used_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const invoices = pgTable('invoices', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  invoiceNumber: text('invoice_number').notNull(),
  leadId: text('lead_id'),
  projectId: text('project_id'),
  description: text('description').notNull(),
  currency: text('currency').default('USD').notNull(),
  amountDueMinor: integer('amount_due_minor').notNull(),
  status: text('status').default('issued').notNull(), // issued | partially_paid | paid | void
  issuedAt: timestamp('issued_at').defaultNow().notNull(),
  dueAt: timestamp('due_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

/** Manually recorded receipts; a ledger entry is not proof of a card/bank provider settlement. */
export const invoicePayments = pgTable('invoice_payments', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  invoiceId: text('invoice_id').notNull(),
  amountMinor: integer('amount_minor').notNull(),
  currency: text('currency').notNull(),
  method: text('method').notNull(), // cash | bank_transfer | card_terminal | cheque | other
  reference: text('reference'),
  notes: text('notes'),
  receivedAt: timestamp('received_at').defaultNow().notNull(),
  recordedBy: text('recorded_by').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const outreachSequences = pgTable('outreach_sequences', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  name: text('name').notNull(),
  niche: text('niche'),
  steps: jsonb('steps').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const apiKeys = pgTable('api_keys', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  // Nullable during the legacy-to-hashed-key transition; enforce only after a versioned backfill.
  keyHash: text('key_hash'), // One-way cryptographic SHA-256 or bcrypt hash
  prefix: text('prefix'), // Safe display prefix (e.g. hlbz_1a2b...)
  key: text('key'), // DEPRECATED: Plaintext key column; optional for legacy backward compatibility
  label: text('label').notNull(),
  lastUsedAt: timestamp('last_used_at'),
  expiresAt: timestamp('expires_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const connectorCredentials = pgTable('connector_credentials', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  service: text('service').notNull(),
  encryptedValue: text('encrypted_value').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const notifications = pgTable('notifications', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  type: text('type').notNull(),
  title: text('title').notNull(),
  message: text('message').notNull(),
  read: boolean('read').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const schedulerJobs = pgTable('scheduler_jobs', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id'),
  job: text('job').notNull(),
  status: text('status').notNull(), // 'pending' | 'running' | 'completed' | 'failed'
  startedAt: timestamp('started_at'),
  completedAt: timestamp('completed_at'),
  error: text('error'),
  result: text('result'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const leadEvents = pgTable('lead_events', {
  id: text('id').primaryKey(),
  leadId: text('lead_id').notNull(),
  type: text('type'),
  externalEventId: text('external_event_id'),
  eventType: text('event_type').notNull(), // LeadCreated, Qualified, SalesAccepted, AppointmentBooked, OpportunityCreated, EstimateSent, ClosedWon, ClosedLost, RevenueUpdated, Reopened
  previousStage: text('previous_stage'),
  newStage: text('new_stage').notNull(),
  dealValue: doublePrecision('deal_value'),
  currency: text('currency').default('USD').notNull(),
  metadata: jsonb('metadata'),
  notes: text('notes'),
  createdBy: text('created_by').default('system'),
  occurredAt: timestamp('occurred_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const auditLogs = pgTable('audit_logs', {
  id: text('id').primaryKey(),
  // Existing bootstrap schema permits system-level audit rows without a tenant.
  contractorId: text('contractor_id'),
  action: text('action').notNull(),
  details: text('details').notNull(),
  timestamp: timestamp('timestamp').defaultNow().notNull(),
});

export const revenueRecords = pgTable('revenue_records', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  leadId: text('lead_id'),
  amountUsd: integer('amount_usd').notNull(),
  source: text('source').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const performanceSnapshots = pgTable('performance_snapshots', {
  id: text('id').primaryKey(),
  campaignId: text('campaign_id').notNull(),
  date: timestamp('date').notNull(),
  leads: integer('leads').default(0),
  spend: doublePrecision('spend').default(0),
  cpl: doublePrecision('cpl').default(0),
  clicks: integer('clicks').default(0),
  impressions: integer('impressions').default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const campaigns = pgTable('campaigns', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  name: text('name').notNull(),
  status: text('status').default('draft').notNull(),
  leadsCount: integer('leads_count').default(0),
  budgetUsd: integer('budget_usd').default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const neuralState = pgTable('neural_state', {
  // "singleton" is reserved for system defaults; authenticated tenants use "tenant:<contractorId>".
  id: text('id').primaryKey(),
  version: text('version').notNull(),
  calibrationEpoch: integer('calibration_epoch').default(0).notNull(),
  totalOutcomesDigested: integer('total_outcomes_digested').default(0).notNull(),
  autonomyReadinessScore: integer('autonomy_readiness_score').default(0).notNull(),
  isOfflineModeActive: boolean('is_offline_mode_active').default(false).notNull(),
  technicalWeights: jsonb('technical_weights').notNull(),
  nicheMap: jsonb('niche_map').notNull(),
  objections: jsonb('objections').notNull(),
  activeNodes: jsonb('active_nodes').notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const leadAttribution = pgTable('lead_attribution', {
  id: text('id').primaryKey(),
  leadId: text('lead_id').notNull(),
  gclid: text('gclid'),
  gbraid: text('gbraid'),
  wbraid: text('wbraid'),
  utmSource: text('utm_source'),
  utmMedium: text('utm_medium'),
  utmCampaign: text('utm_campaign'),
  utmTerm: text('utm_term'),
  utmContent: text('utm_content'),
  landingPage: text('landing_page'),
  touchType: text('touch_type').default('first').notNull(), // 'first' | 'last'
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const conversionOutbox = pgTable('conversion_outbox', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  leadId: text('lead_id').notNull(),
  leadEventId: text('lead_event_id').notNull(),
  conversionAction: text('conversion_action').notNull(), // e.g. 'Qualified Lead', 'Closed Won'
  gclid: text('gclid'),
  gbraid: text('gbraid'),
  wbraid: text('wbraid'),
  conversionTime: timestamp('conversion_time').notNull(),
  conversionValue: doublePrecision('conversion_value').notNull(),
  currency: text('currency').default('USD').notNull(),
  hashedEmail: text('hashed_email'),
  hashedPhone: text('hashed_phone'),
  status: text('status').default('pending').notNull(), // 'pending', 'processing', 'succeeded', 'retrying', 'failed', 'dead_letter'
  attempts: integer('attempts').default(0).notNull(),
  nextAttemptAt: timestamp('next_attempt_at'),
  lastAttemptAt: timestamp('last_attempt_at'),
  uploadedAt: timestamp('uploaded_at'),
  idempotencyKey: text('idempotency_key').notNull(),
  googleResponse: jsonb('google_response'),
  errorCode: text('error_code'),
  errorMessage: text('error_message'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const communicationsOutbox = pgTable('communications_outbox', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  leadId: text('lead_id'),
  channel: text('channel').notNull(),
  provider: text('provider').notNull(),
  recipientEncrypted: text('recipient_encrypted').notNull(),
  subjectEncrypted: text('subject_encrypted'),
  bodyEncrypted: text('body_encrypted').notNull(),
  recipientHash: text('recipient_hash'),
  status: text('status').default('queued').notNull(),
  providerMessageId: text('provider_message_id').unique(),
  idempotencyKey: text('idempotency_key').notNull(),
  attempts: integer('attempts').default(0).notNull(),
  nextAttemptAt: timestamp('next_attempt_at'),
  lastAttemptAt: timestamp('last_attempt_at'),
  processingStartedAt: timestamp('processing_started_at'),
  submittedAt: timestamp('submitted_at'),
  deliveredAt: timestamp('delivered_at'),
  bouncedAt: timestamp('bounced_at'),
  errorCode: text('error_code'),
  errorMessage: text('error_message'),
  suppressedAt: timestamp('suppressed_at'),
  suppressionReason: text('suppression_reason'),
  requiresReconciliationAt: timestamp('requires_reconciliation_at'),
  lockedBy: text('locked_by'),
  lastErrorCode: text('last_error_code'),
  lastErrorClass: text('last_error_class'),
  lastErrorMessageSafe: text('last_error_message_safe'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (table) => ({
  tenantIdempotency: uniqueIndex('communications_outbox_tenant_idempotency_idx')
    .on(table.contractorId, table.idempotencyKey),
}));

export const communicationsOptOuts = pgTable('communications_opt_outs', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  channel: text('channel').notNull(),
  phoneHash: text('phone_hash'),
  recipientHash: text('recipient_hash'),
  phoneEncrypted: text('phone_encrypted'),
  recipientEncrypted: text('recipient_encrypted'),
  source: text('source').notNull(),
  optedOutAt: timestamp('opted_out_at').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const communicationsConsents = pgTable('communications_consents', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  leadId: text('lead_id').notNull(),
  channel: text('channel').notNull(),
  status: text('status').notNull(), // opted_in | opted_out
  source: text('source').notNull(),
  evidenceEncrypted: text('evidence_encrypted'),
  consentedAt: timestamp('consented_at'),
  optedOutAt: timestamp('opted_out_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const twilioPhoneNumberMappings = pgTable('twilio_phone_number_mappings', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  phoneNumber: text('phone_number').notNull().unique(),
  accountSid: text('account_sid').notNull(),
  verifiedAt: timestamp('verified_at').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const twilioInboundEvents = pgTable('twilio_inbound_events', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  providerMessageId: text('provider_message_id').notNull().unique(),
  fromEncrypted: text('from_encrypted').notNull(),
  bodyEncrypted: text('body_encrypted').notNull(),
  receivedAt: timestamp('received_at').defaultNow().notNull(),
});

export const whatsappPhoneNumberMappings = pgTable('whatsapp_phone_number_mappings', { id: text('id').primaryKey(), contractorId: text('contractor_id').notNull(), phoneNumberId: text('phone_number_id').notNull().unique(), displayPhoneNumber: text('display_phone_number'), verifiedName: text('verified_name'), verifiedAt: timestamp('verified_at').notNull(), createdAt: timestamp('created_at').defaultNow().notNull(), updatedAt: timestamp('updated_at').defaultNow().notNull() });
export const whatsappInboundEvents = pgTable('whatsapp_inbound_events', { id: text('id').primaryKey(), contractorId: text('contractor_id').notNull(), phoneNumberId: text('phone_number_id').notNull(), providerMessageId: text('provider_message_id').notNull().unique(), senderEncrypted: text('sender_encrypted').notNull(), messageEncrypted: text('message_encrypted').notNull(), messageType: text('message_type').notNull(), receivedAt: timestamp('received_at').defaultNow().notNull() });

export const communicationsDeliveryEvents = pgTable('communications_delivery_events', {
  id: text('id').primaryKey(),
  outboxId: text('outbox_id'),
  provider: text('provider').notNull(),
  providerMessageId: text('provider_message_id'),
  eventType: text('event_type').notNull(),
  payload: jsonb('payload').notNull(),
  receivedAt: timestamp('received_at').defaultNow().notNull(),
});

export const googleAdsDailyPerformance = pgTable('google_ads_daily_performance', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  campaignId: text('campaign_id').notNull(),
  campaignName: text('campaign_name').notNull(),
  adGroupId: text('ad_group_id'),
  adGroupName: text('ad_group_name'),
  keyword: text('keyword'),
  searchTerm: text('search_term'),
  geo: text('geo'),
  device: text('device').default('desktop').notNull(),
  currencyCode: text('currency_code'),
  date: timestamp('date').notNull(),
  impressions: integer('impressions').default(0).notNull(),
  clicks: integer('clicks').default(0).notNull(),
  cost: doublePrecision('cost').default(0).notNull(),
  conversions: doublePrecision('conversions').default(0).notNull(),
  conversionValue: doublePrecision('conversion_value').default(0).notNull(),
  landingPage: text('landing_page'),
  assetGroup: text('asset_group'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const revenueExperiments = pgTable('revenue_experiments', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  hypothesis: text('hypothesis').notNull(),
  variable: text('variable').notNull(),
  baseline: text('baseline').notNull(),
  expectedOutcome: text('expected_outcome').notNull(),
  actualOutcome: text('actual_outcome'),
  pipelineImpact: doublePrecision('pipeline_impact').default(0),
  revenueImpact: doublePrecision('revenue_impact').default(0),
  status: text('status').default('active').notNull(), // 'active', 'completed', 'paused'
  startDate: timestamp('start_date').notNull(),
  endDate: timestamp('end_date'),
  decision: text('decision'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const revenueRecommendations = pgTable('revenue_recommendations', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  category: text('category').notNull(), // 'campaign', 'geo', 'search_term', 'budget'
  title: text('title').notNull(),
  rationale: text('rationale').notNull(),
  citationData: jsonb('citation_data').notNull(),
  impactScore: doublePrecision('impact_score').default(0).notNull(),
  status: text('status').default('proposed').notNull(), // 'proposed', 'approved', 'executed', 'rejected', 'expired'
  confidenceScore: doublePrecision('confidence_score').default(85.0),
  expectedImpact: text('expected_impact').default('Positive economic lift'),
  proposedAt: timestamp('proposed_at').defaultNow().notNull(),
  approvedAt: timestamp('approved_at'),
  approvedBy: text('approved_by'),
  rejectedAt: timestamp('rejected_at'),
  rejectedBy: text('rejected_by'),
  executedAt: timestamp('executed_at'),
  executedBy: text('executed_by'),
  executionReference: text('execution_reference'),
  expiresAt: timestamp('expires_at'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const revenueSimulations = pgTable('revenue_simulations', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  scenarioType: text('scenario_type').notNull(), // 'budget_reallocation', 'geo_allocation', 'campaign_comparison', 'budget_shift'
  baselineData: jsonb('baseline_data').notNull(),
  scenarioParameters: jsonb('scenario_parameters').notNull(),
  projectedResult: jsonb('projected_result').notNull(),
  delta: jsonb('delta').notNull(),
  confidenceScore: doublePrecision('confidence_score').default(80.0).notNull(),
  assumptions: text('assumptions').notNull(),
  createdBy: text('created_by').default('Operator').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const revenueOutcomes = pgTable('revenue_outcomes', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  recommendationId: text('recommendation_id'),
  experimentId: text('experiment_id'),
  executionReference: text('execution_reference'),
  observationStart: timestamp('observation_start').notNull(),
  observationEnd: timestamp('observation_end').notNull(),
  baselineMetrics: jsonb('baseline_metrics').notNull(),
  expectedMetrics: jsonb('expected_metrics').notNull(),
  actualMetrics: jsonb('actual_metrics').notNull(),
  variance: jsonb('variance').notNull(),
  predictionAccuracy: doublePrecision('prediction_accuracy').notNull(),
  outcomeStatus: text('outcome_status').notNull(), // 'pending_observation', 'observing', 'measured', 'evaluated', 'insufficient_data'
  confidenceScore: doublePrecision('confidence_score').default(80.0).notNull(),
  assumptions: text('assumptions').notNull(),
  outcomeClassification: text('outcome_classification'), // 'successful', 'partially_successful', 'neutral', 'failed', 'insufficient_data'
  learningSignals: jsonb('learning_signals'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const revenueRecommendationEvents = pgTable('revenue_recommendation_events', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  recommendationId: text('recommendation_id').notNull(),
  previousStatus: text('previous_status'),
  newStatus: text('new_status').notNull(),
  actor: text('actor').notNull(),
  metadata: jsonb('metadata'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const halLoops = pgTable('hal_loops', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  status: text('status').notNull(), // 'initialized', 'gathering', 'analyzing', 'planning', 'simulating', 'awaiting_approval', 'approved', 'executing', 'verifying', 'learning', 'completed', 'failed', 'paused'
  currentStage: text('current_stage').notNull(),
  trigger: text('trigger').notNull(), // 'manual_init', 'scheduled', 'webhook_event', 'anomaly_detected'
  contextData: jsonb('context_data'),
  stateSnapshot: jsonb('state_snapshot'),
  recommendationId: text('recommendation_id'),
  simulationId: text('simulation_id'),
  criticFindings: jsonb('critic_findings'),
  executionReference: text('execution_reference'),
  verificationResult: jsonb('verification_result'),
  learningSignals: jsonb('learning_signals'),
  iterationCount: integer('iteration_count').default(1).notNull(),
  startedAt: timestamp('started_at').defaultNow().notNull(),
  completedAt: timestamp('completed_at'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const halLoopEvents = pgTable('hal_loop_events', {
  id: text('id').primaryKey(),
  loopId: text('loop_id').notNull(),
  contractorId: text('contractor_id').notNull(),
  previousState: text('previous_state'),
  newState: text('new_state').notNull(),
  eventType: text('event_type').notNull(), // 'stage_transition', 'critic_evaluation', 'approval_granted', 'execution_dispatched', 'verification_completed'
  actor: text('actor').notNull(),
  metadata: jsonb('metadata'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const hermesLabArtifacts = pgTable('hermes_lab_artifacts', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  toolId: text('tool_id').notNull(), // 'landing_page', 'ad_copy', 'seo_schema', 'outreach_sequence', etc.
  title: text('title').notNull(),
  category: text('category').notNull(), // 'web', 'ads', 'seo', 'outreach', 'diagnostics'
  content: jsonb('content').notNull(), // structured payload + rendered HTML/text
  status: text('status').default('draft').notNull(), // 'draft', 'ready', 'deployed', 'archived'
  metadata: jsonb('metadata'),
  createdBy: text('created_by').default('hermes_agent').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const hermesDiagnosticIncidents = pgTable('hermes_diagnostic_incidents', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  title: text('title').notNull(),
  severity: text('severity').notNull(), // 'LOW', 'MEDIUM', 'HIGH', 'CRITICAL'
  category: text('category').notNull(), // 'WEBHOOK', 'TRACKING_TAG', 'OUTBOX', 'CAMPAIGN_DECAY', 'SSL_AUDIT'
  rootCause: text('root_cause').notNull(),
  evidence: jsonb('evidence'),
  proposedFix: text('proposed_fix').notNull(),
  fixArtifactId: text('fix_artifact_id'),
  status: text('status').default('open').notNull(), // 'open', 'resolving', 'resolved', 'dismissed'
  createdAt: timestamp('created_at').defaultNow().notNull(),
  resolvedAt: timestamp('resolved_at'),
});

export const hermesLabMessages = pgTable('hermes_lab_messages', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  artifactId: text('artifact_id'), // optional link to a specific artifact being edited
  role: text('role').notNull(), // 'user' | 'assistant' | 'system'
  content: text('content').notNull(),
  attachedArtifact: jsonb('attached_artifact'), // if assistant generated or updated an artifact during chat
  thoughtProcess: text('thought_process'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});







export const staffMembers = pgTable('staff_members', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  name: text('name').notNull(),
  email: text('email'),
  phone: text('phone'),
  role: text('role').notNull(),
  status: text('status').default('active').notNull(), // active | inactive
  availability: text('availability').default('available').notNull(), // available | unavailable; busy is derived from active assignments
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

/** Durable task queue for human and agent work assignment. */
export const workTasks = pgTable('work_tasks', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  taskType: text('task_type').notNull(),
  title: text('title').notNull(),
  description: text('description'),
  status: text('status').default('queued').notNull(), // queued | running | awaiting_approval | completed | failed | cancelled
  priority: text('priority').default('normal').notNull(), // low | normal | high | urgent
  assignedWorker: text('assigned_worker').default('human').notNull(), // human | hal_assistant | hermes | gemini | nemotron | specialist:<id>
  assignedStaffId: text('assigned_staff_id'), // tenant-scoped named owner for human work
  entityType: text('entity_type'),
  entityId: text('entity_id'),
  correlationId: text('correlation_id'),
  input: jsonb('input'),
  output: jsonb('output'),
  attemptCount: integer('attempt_count').default(0).notNull(),
  maxAttempts: integer('max_attempts').default(3).notNull(),
  errorMessage: text('error_message'),
  requiresApproval: boolean('requires_approval').default(false).notNull(),
  approvedBy: text('approved_by'),
  approvedAt: timestamp('approved_at'),
  startedAt: timestamp('started_at'),
  completedAt: timestamp('completed_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

/** Global cryptographic chain; tenant_id filters reads, never sequence allocation. */
export const structuredLedgerEntries = pgTable('structured_ledger_entries', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  sequenceNumber: bigint('sequence_number', { mode: 'number' }).notNull().unique(),
  eventType: text('event_type').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id').notNull(),
  actor: text('actor').notNull(),
  payloadJson: text('payload_json').notNull(),
  payloadHash: text('payload_hash').notNull(),
  prevHash: text('prev_hash').notNull(),
  entryHash: text('entry_hash').notNull().unique(),
  details: text('details'),
  metadata: jsonb('metadata'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
});

/** Append-only, tenant-scoped timeline shared by workflows and authorized agents. */
export const workEvents = pgTable('work_events', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  eventType: text('event_type').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id'),
  actorType: text('actor_type').notNull(),
  actorId: text('actor_id'),
  sourceModule: text('source_module').notNull(),
  correlationId: text('correlation_id'),
  summary: text('summary').notNull(),
  payload: jsonb('payload'),
  occurredAt: timestamp('occurred_at').defaultNow().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

/** Worker liveness is operational state, never a substitute for queue health. */
export const workerHeartbeats = pgTable('worker_heartbeats', {
  workerName: text('worker_name').primaryKey(),
  workerId: text('worker_id').notNull(),
  lastSeenAt: timestamp('last_seen_at').notNull(),
  details: jsonb('details').default({}).notNull(),
});


/**
 * Additive orchestration kernel. Existing work_tasks/work_events remain the
 * authoritative task ledger; these tables coordinate versioned runs and
 * produce execution receipts without creating a second task model.
 *
 * Database-level constraints and partial indexes are installed by the
 * checksummed migration in src/db/migrations/20261209_001_orchestration_core.ts.
 */
export const capabilityDefinitions = pgTable('capability_definitions', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id'),
  capabilityId: text('capability_id').notNull(),
  version: integer('version').notNull(),
  name: text('name').notNull(),
  description: text('description').notNull(),
  riskLevel: text('risk_level').notNull(),
  requiresApproval: boolean('requires_approval').default(false).notNull(),
  handlerName: text('handler_name').notNull(),
  inputSchemaJson: jsonb('input_schema_json').default({}).notNull(),
  outputSchemaJson: jsonb('output_schema_json').default({}).notNull(),
  timeoutSeconds: integer('timeout_seconds').default(60).notNull(),
  maxAttempts: integer('max_attempts').default(3).notNull(),
  enabled: boolean('enabled').default(false).notNull(),
  idempotent: boolean('idempotent').default(false).notNull(),
  frozen: boolean('frozen').default(false).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const workflowDefinitions = pgTable('workflow_definitions', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id'),
  workflowKey: text('workflow_key').notNull(),
  version: integer('version').notNull(),
  name: text('name').notNull(),
  description: text('description'),
  status: text('status').default('draft').notNull(),
  definitionJson: jsonb('definition_json').notNull(),
  definitionHash: text('definition_hash').notNull(),
  createdBy: text('created_by'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  activatedAt: timestamp('activated_at', { withTimezone: true }),
});

export const workflowRuns = pgTable('workflow_runs', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  definitionId: text('definition_id').notNull(),
  definitionVersion: integer('definition_version').notNull(),
  triggerType: text('trigger_type').notNull(),
  triggerId: text('trigger_id'),
  correlationId: text('correlation_id').notNull(),
  idempotencyKey: text('idempotency_key').notNull(),
  status: text('status').default('queued').notNull(),
  inputJson: jsonb('input_json').default({}).notNull(),
  contextJson: jsonb('context_json').default({}).notNull(),
  currentStepKey: text('current_step_key'),
  startedAt: timestamp('started_at', { withTimezone: true }),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  failedAt: timestamp('failed_at', { withTimezone: true }),
  cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
  errorCode: text('error_code'),
  safeErrorMessage: text('safe_error_message'),
  createdByType: text('created_by_type').notNull(),
  createdById: text('created_by_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const workflowSteps = pgTable('workflow_steps', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  workflowRunId: text('workflow_run_id').notNull(),
  stepKey: text('step_key').notNull(),
  capabilityId: text('capability_id').notNull(),
  status: text('status').default('queued').notNull(),
  inputJson: jsonb('input_json').default({}).notNull(),
  inputHash: text('input_hash').notNull(),
  dependsOnKeys: text('depends_on_keys').array().default([]).notNull(),
  conditionJson: jsonb('condition_json'),
  outputJson: jsonb('output_json'),
  attemptCount: integer('attempt_count').default(0).notNull(),
  maxAttempts: integer('max_attempts').default(3).notNull(),
  availableAt: timestamp('available_at', { withTimezone: true }).defaultNow().notNull(),
  leaseOwner: text('lease_owner'),
  leaseToken: text('lease_token'),
  leaseExpiresAt: timestamp('lease_expires_at', { withTimezone: true }),
  startedAt: timestamp('started_at', { withTimezone: true }),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  failedAt: timestamp('failed_at', { withTimezone: true }),
  errorClass: text('error_class'),
  errorCode: text('error_code'),
  safeErrorMessage: text('safe_error_message'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const commands = pgTable('commands', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  capabilityId: text('capability_id').notNull(),
  requestedByType: text('requested_by_type').notNull(),
  requestedById: text('requested_by_id'),
  source: text('source').notNull(),
  correlationId: text('correlation_id').notNull(),
  idempotencyKey: text('idempotency_key').notNull(),
  inputJson: jsonb('input_json').notNull(),
  inputHash: text('input_hash').notNull(),
  policyStatus: text('policy_status').notNull(),
  status: text('status').default('accepted').notNull(),
  workflowRunId: text('workflow_run_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  acceptedAt: timestamp('accepted_at', { withTimezone: true }),
  rejectedAt: timestamp('rejected_at', { withTimezone: true }),
});

export const approvals = pgTable('approvals', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  commandId: text('command_id').notNull(),
  workflowStepId: text('workflow_step_id'),
  policyId: text('policy_id').notNull(),
  policyVersion: integer('policy_version').default(1).notNull(),
  payloadHash: text('payload_hash').notNull(),
  status: text('status').default('pending').notNull(),
  requestedBy: text('requested_by').notNull(),
  decidedBy: text('decided_by'),
  decisionReason: text('decision_reason'),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  requestedAt: timestamp('requested_at', { withTimezone: true }).defaultNow().notNull(),
  decidedAt: timestamp('decided_at', { withTimezone: true }),
});

export const executionReceipts = pgTable('execution_receipts', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  workflowRunId: text('workflow_run_id').notNull(),
  workflowStepId: text('workflow_step_id').notNull(),
  attempt: integer('attempt').notNull(),
  executorType: text('executor_type').notNull(),
  executorId: text('executor_id'),
  capabilityId: text('capability_id').notNull(),
  status: text('status').notNull(),
  inputHash: text('input_hash').notNull(),
  outputHash: text('output_hash'),
  providerReference: text('provider_reference'),
  evidenceJson: jsonb('evidence_json').default({}).notNull(),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull(),
  finishedAt: timestamp('finished_at', { withTimezone: true }).notNull(),
  durationMs: integer('duration_ms'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});


/** Tenant-scoped internal collaboration. External customer messages use a separate domain. */
export const internalThreads = pgTable('internal_threads', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  threadType: text('thread_type').notNull(),
  entityType: text('entity_type'),
  entityId: text('entity_id'),
  titleEncrypted: text('title_encrypted'),
  visibility: text('visibility').default('workspace').notNull(),
  status: text('status').default('open').notNull(),
  createdByType: text('created_by_type').notNull(),
  createdById: text('created_by_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const internalThreadParticipants = pgTable('internal_thread_participants', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  threadId: text('thread_id').notNull(),
  principalType: text('principal_type').notNull(),
  principalId: text('principal_id').notNull(),
  participantRole: text('participant_role').default('participant').notNull(),
  lastReadMessageId: text('last_read_message_id'),
  lastReadAt: timestamp('last_read_at', { withTimezone: true }),
  mutedUntil: timestamp('muted_until', { withTimezone: true }),
  joinedAt: timestamp('joined_at', { withTimezone: true }).defaultNow().notNull(),
});

export const internalMessages = pgTable('internal_messages', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  threadId: text('thread_id').notNull(),
  authorType: text('author_type').notNull(),
  authorId: text('author_id'),
  messageType: text('message_type').default('comment').notNull(),
  bodyEncrypted: text('body_encrypted').notNull(),
  bodyFormat: text('body_format').default('plain').notNull(),
  replyToId: text('reply_to_id'),
  editedAt: timestamp('edited_at', { withTimezone: true }),
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const internalMessageRevisions = pgTable('internal_message_revisions', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  messageId: text('message_id').notNull(),
  editedByType: text('edited_by_type').notNull(),
  editedById: text('edited_by_id'),
  previousBodyEncrypted: text('previous_body_encrypted').notNull(),
  newBodyEncrypted: text('new_body_encrypted').notNull(),
  revisionReason: text('revision_reason'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const internalMentions = pgTable('internal_mentions', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  messageId: text('message_id').notNull(),
  mentionedPrincipalType: text('mentioned_principal_type').notNull(),
  mentionedPrincipalId: text('mentioned_principal_id').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  readAt: timestamp('read_at', { withTimezone: true }),
});

export const internalNotifications = pgTable('internal_notifications', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  recipientType: text('recipient_type').notNull(),
  recipientId: text('recipient_id').notNull(),
  notificationType: text('notification_type').notNull(),
  priority: text('priority').default('normal').notNull(),
  titleEncrypted: text('title_encrypted').notNull(),
  bodyEncrypted: text('body_encrypted').notNull(),
  entityType: text('entity_type'),
  entityId: text('entity_id'),
  threadId: text('thread_id'),
  deduplicationKey: text('deduplication_key').notNull(),
  status: text('status').default('queued').notNull(),
  availableAt: timestamp('available_at', { withTimezone: true }).defaultNow().notNull(),
  deliveredAt: timestamp('delivered_at', { withTimezone: true }),
  readAt: timestamp('read_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const internalEscalations = pgTable('internal_escalations', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  sourceType: text('source_type').notNull(),
  sourceId: text('source_id').notNull(),
  severity: text('severity').notNull(),
  reasonEncrypted: text('reason_encrypted').notNull(),
  ownerType: text('owner_type'),
  ownerId: text('owner_id'),
  status: text('status').default('open').notNull(),
  dueAt: timestamp('due_at', { withTimezone: true }),
  acknowledgedAt: timestamp('acknowledged_at', { withTimezone: true }),
  resolvedAt: timestamp('resolved_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const internalEscalationEvents = pgTable('internal_escalation_events', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  escalationId: text('escalation_id').notNull(),
  eventType: text('event_type').notNull(),
  actorType: text('actor_type').notNull(),
  actorId: text('actor_id'),
  summaryEncrypted: text('summary_encrypted').notNull(),
  payloadJson: jsonb('payload_json').default({}).notNull(),
  occurredAt: timestamp('occurred_at', { withTimezone: true }).defaultNow().notNull(),
});


/** External customer conversations and immutable message content. Never mix these with internal team messages. */
export const externalConversations = pgTable('external_conversations', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  leadId: text('lead_id'),
  channel: text('channel').notNull(),
  provider: text('provider').notNull(),
  providerConversationReference: text('provider_conversation_reference'),
  status: text('status').default('open').notNull(),
  subjectEncrypted: text('subject_encrypted'),
  lastMessageAt: timestamp('last_message_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const externalConversationParticipants = pgTable('external_conversation_participants', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  conversationId: text('conversation_id').notNull(),
  participantType: text('participant_type').notNull(),
  participantRole: text('participant_role').notNull(),
  addressHash: text('address_hash').notNull(),
  addressEncrypted: text('address_encrypted').notNull(),
  displayName: text('display_name'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const externalMessages = pgTable('external_messages', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  conversationId: text('conversation_id').notNull(),
  leadId: text('lead_id'),
  direction: text('direction').notNull(),
  channel: text('channel').notNull(),
  provider: text('provider').notNull(),
  providerMessageReference: text('provider_message_reference'),
  contentVersionId: text('content_version_id'),
  outboxId: text('outbox_id'),
  consentRecordId: text('consent_record_id'),
  policyDecisionId: text('policy_decision_id'),
  approvalId: text('approval_id'),
  status: text('status').notNull(),
  correlationId: text('correlation_id').notNull(),
  createdByType: text('created_by_type').notNull(),
  createdById: text('created_by_id'),
  submittedAt: timestamp('submitted_at', { withTimezone: true }),
  deliveredAt: timestamp('delivered_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const externalMessageContentVersions = pgTable('external_message_content_versions', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  messageId: text('message_id').notNull(),
  version: integer('version').notNull(),
  subjectEncrypted: text('subject_encrypted'),
  bodyEncrypted: text('body_encrypted').notNull(),
  contentHash: text('content_hash').notNull(),
  templateReference: text('template_reference'),
  createdByType: text('created_by_type').notNull(),
  createdById: text('created_by_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const communicationPolicyDecisions = pgTable('communication_policy_decisions', {
  id: text('id').primaryKey(),
  contractorId: text('contractor_id').notNull(),
  commandId: text('command_id'),
  capabilityId: text('capability_id').notNull(),
  resourceType: text('resource_type'),
  resourceId: text('resource_id'),
  decision: text('decision').notNull(),
  policyId: text('policy_id').notNull(),
  policyVersion: integer('policy_version').notNull(),
  payloadHash: text('payload_hash').notNull(),
  reasonCode: text('reason_code').notNull(),
  reasonEncrypted: text('reason_encrypted').notNull(),
  actorType: text('actor_type').notNull(),
  actorId: text('actor_id'),
  contextJson: jsonb('context_json').default({}).notNull(),
  decidedAt: timestamp('decided_at', { withTimezone: true }).defaultNow().notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }),
});

/**
 * HAL home-service site builder content model.
 * workspace_id maps to the authenticated contractor/workspace and is required
 * on every lookup and write; composite references in the SQL migration prevent
 * cross-workspace child relationships.
 */
export const businessProfiles = pgTable('business_profiles', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull(),
  legalName: text('legal_name').notNull(),
  displayName: text('display_name').notNull(),
  trade: text('trade').notNull(),
  primaryCity: text('primary_city').notNull(),
  serviceAreas: text('service_areas').array().default([]).notNull(),
  offeredServicesJson: jsonb('offered_services_json').default([]).notNull(),
  phoneE164: text('phone_e164'),
  whatsappE164: text('whatsapp_e164'),
  email: text('email'),
  hoursJson: jsonb('hours_json').default({}).notNull(),
  yearsInBusiness: integer('years_in_business'),
  licenceNumber: text('licence_number'),
  insured: boolean('insured'),
  googleRating: doublePrecision('google_rating'),
  googleReviewCount: integer('google_review_count'),
  guaranteeText: text('guarantee_text'),
  currency: text('currency').default('UGX').notNull(),
  tone: text('tone').default('plain_reassuring').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (table) => ({
  workspaceUnique: uniqueIndex('business_profiles_workspace_id_unique').on(table.workspaceId),
}));

export const proofAssets = pgTable('proof_assets', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull(),
  profileId: text('profile_id').notNull(),
  kind: text('kind').notNull(),
  statement: text('statement'),
  valueJson: jsonb('value_json').default({}).notNull(),
  source: text('source').notNull(),
  verified: boolean('verified').default(false).notNull(),
  evidenceUrl: text('evidence_url'),
  capturedAt: timestamp('captured_at', { withTimezone: true }).defaultNow().notNull(),
});

export const sites = pgTable('sites', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull(),
  businessProfileId: text('business_profile_id').notNull(),
  siteKey: text('site_key').default('primary').notNull(),
  primaryDomain: text('primary_domain'),
  status: text('status').default('draft').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const siteVersions = pgTable('site_versions', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull(),
  siteId: text('site_id').notNull(),
  sourceArtifactId: text('source_artifact_id'),
  sourceArtifactUpdatedAt: timestamp('source_artifact_updated_at', { withTimezone: true }),
  number: integer('number').notNull(),
  snapshotJson: jsonb('snapshot_json').notNull(),
  contentHash: text('content_hash').notNull(),
  builtByType: text('built_by_type').notNull(),
  approvedBy: text('approved_by'),
  approvedContentHash: text('approved_content_hash'),
  approvedAt: timestamp('approved_at', { withTimezone: true }),
  qualityReportJson: jsonb('quality_report_json').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  publishedAt: timestamp('published_at', { withTimezone: true }),
});

export const sitePages = pgTable('pages', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull(),
  siteVersionId: text('site_version_id').notNull(),
  pageType: text('page_type').notNull(),
  slug: text('slug').notNull(),
  title: text('title').notNull(),
  metaDescription: text('meta_description'),
  primaryKeyword: text('primary_keyword'),
  canonicalPath: text('canonical_path'),
  sortOrder: integer('sort_order').default(0).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const siteSections = pgTable('sections', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull(),
  pageId: text('page_id').notNull(),
  type: text('type').notNull(),
  orderIndex: integer('order_index').notNull(),
  contentJson: jsonb('content_json').notNull(),
  boundProfileFields: text('bound_profile_fields').array().default([]).notNull(),
  boundProofAssetIds: text('bound_proof_asset_ids').array().default([]).notNull(),
  state: text('state').default('draft').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const mediaAssets = pgTable('media_assets', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull(),
  profileId: text('profile_id'),
  storageKey: text('storage_key').notNull(),
  sourceUrl: text('source_url'),
  mimeType: text('mime_type').notNull(),
  byteSize: bigint('byte_size', { mode: 'number' }).notNull(),
  width: integer('width'),
  height: integer('height'),
  sha256: text('sha256'),
  altText: text('alt_text'),
  tradeTag: text('trade_tag'),
  variantsJson: jsonb('variants_json').default({}).notNull(),
  status: text('status').default('pending').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const siteDeployments = pgTable('site_deployments', {
  id: text('id').primaryKey(),
  workspaceId: text('workspace_id').notNull(),
  siteId: text('site_id').notNull(),
  siteVersionId: text('site_version_id').notNull(),
  provider: text('provider').notNull(),
  environment: text('environment').default('production').notNull(),
  url: text('url'),
  deployReference: text('deploy_reference'),
  status: text('status').default('queued').notNull(),
  verificationJson: jsonb('verification_json').default({}).notNull(),
  verifiedAt: timestamp('verified_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

