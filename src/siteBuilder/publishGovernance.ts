import { createHash } from 'node:crypto';
import { z } from 'zod';

export const WEBSITE_PUBLISH_CAPABILITY = {
  id: 'website.publish',
  version: 1,
  requiresApproval: true,
  approvalBinding: 'site_version.content_hash',
  enabledByDefault: false,
  routeMounted: false,
} as const;

const qualityReportSchema = z.object({
  allPassed: z.literal(true),
  contentHash: z.string().regex(/^[a-f0-9]{64}$/),
  gates: z.array(z.object({
    id: z.enum(['performance','accessibility','seo','readability','legal','truth']),
    passed: z.literal(true),
    issues: z.array(z.string()),
    evidence: z.record(z.string(), z.unknown()),
  }).strict()).length(6),
  generatedAt: z.string().datetime(),
}).strict();

export const publishApprovalSchema = z.object({
  workspaceId: z.string().min(1),
  siteId: z.string().min(1),
  siteVersionId: z.string().min(1),
  contentHash: z.string().regex(/^[a-f0-9]{64}$/),
  approvedBy: z.string().min(1),
  approvedAt: z.string().datetime(),
}).strict();

export interface ImmutableSiteVersion {
  workspaceId: string;
  siteId: string;
  id: string;
  number: number;
  snapshot: unknown;
  contentHash: string;
  approvedBy: string | null;
  approvedContentHash: string | null;
  approvedAt: string | null;
  publishedAt: string | null;
  qualityReport: unknown;
}

export interface SiteDeploymentRecord {
  id: string;
  workspaceId: string;
  siteId: string;
  siteVersionId: string;
  provider: string;
  environment: 'production';
  status: 'queued' | 'deploying' | 'needs_reconciliation' | 'live' | 'superseded' | 'failed';
  url: string | null;
  deployReference: string | null;
  verification: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface PublishTransaction {
  loadVersionForUpdate(input: {
    workspaceId: string; siteId: string; siteVersionId: string;
  }): Promise<ImmutableSiteVersion | null>;
  createDeployment(record: SiteDeploymentRecord): Promise<void>;
  loadDeploymentForUpdate(input: {
    workspaceId: string; deploymentId: string;
  }): Promise<SiteDeploymentRecord | null>;
  markDeploymentDeploying(input: {
    workspaceId: string; deploymentId: string; deployReference: string;
  }): Promise<void>;
  markDeploymentLive(input: {
    workspaceId: string; deploymentId: string; url: string; verification: Record<string, unknown>;
  }): Promise<void>;
  markDeploymentNeedsReconciliation(input: {
    workspaceId: string; deploymentId: string; reason: string;
  }): Promise<void>;
  markVersionPublished(input: {
    workspaceId: string; siteId: string; siteVersionId: string; approvedContentHash: string;
    publishedAt: string;
  }): Promise<void>;
  setSitePublishedVersion(input: {
    workspaceId: string; siteId: string; siteVersionId: string;
  }): Promise<void>;
  markPriorLiveDeploymentsSuperseded(input: {
    workspaceId: string; siteId: string; exceptDeploymentId: string;
  }): Promise<void>;
  appendAudit(input: {
    workspaceId: string; actorId: string; action: string; entityId: string;
    contentHash: string; details: Record<string, unknown>; occurredAt: string;
  }): Promise<void>;
}

export interface PublishRepository {
  withTransaction<T>(work: (tx: PublishTransaction) => Promise<T>): Promise<T>;
}

export interface StaticSiteDeployer {
  deploy(input: {
    workspaceId: string; siteId: string; siteVersionId: string; snapshot: unknown;
    contentHash: string; idempotencyKey: string;
  }): Promise<{ deployReference: string; url: string }>;
}

export interface LiveSiteVerifier {
  verify(input: {
    url: string; expectedContentHash: string;
  }): Promise<{
    httpStatus: number;
    structuredDataValid: boolean;
    observedContentHash: string | null;
    checkedAt: string;
  }>;
}

export interface PublishDependencies {
  repository: PublishRepository;
  deployer: StaticSiteDeployer;
  verifier: LiveSiteVerifier;
  now?: () => Date;
  createId?: (seed: string) => string;
}

export interface PublishResult {
  deploymentId: string;
  siteVersionId: string;
  contentHash: string;
  url: string;
  status: 'live';
  verifiedAt: string;
}

export class WebsitePublishError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = 'WebsitePublishError';
    this.code = code;
  }
}

function stableSerialize(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableSerialize).join(',')}]`;
  if (value && typeof value === 'object') {
    const item = value as Record<string, unknown>;
    return `{${Object.keys(item).sort().map((key) =>
      `${JSON.stringify(key)}:${stableSerialize(item[key])}`
    ).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

export function hashSiteSnapshot(snapshot: unknown): string {
  return createHash('sha256').update(stableSerialize(snapshot)).digest('hex');
}

function createStableId(seed: string): string {
  return createHash('sha256').update(seed).digest('hex').slice(0, 28);
}

function validateApproval(
  version: ImmutableSiteVersion,
  approval: z.output<typeof publishApprovalSchema>,
): void {
  if (approval.workspaceId !== version.workspaceId ||
      approval.siteId !== version.siteId ||
      approval.siteVersionId !== version.id) {
    throw new WebsitePublishError('APPROVAL_SCOPE_MISMATCH', 'Approval is not bound to this workspace, site and version.');
  }
  if (approval.contentHash !== version.contentHash ||
      version.approvedContentHash !== version.contentHash) {
    throw new WebsitePublishError('APPROVAL_HASH_MISMATCH', 'The approved content hash does not match the immutable version.');
  }
  if (!version.approvedBy || version.approvedBy !== approval.approvedBy ||
      !version.approvedAt || new Date(version.approvedAt).toISOString() !== approval.approvedAt) {
    throw new WebsitePublishError('APPROVAL_NOT_PERSISTED', 'The exact approval must already be recorded on the immutable site version.');
  }
}

function validateQuality(version: ImmutableSiteVersion): z.output<typeof qualityReportSchema> {
  const result = qualityReportSchema.safeParse(version.qualityReport);
  if (!result.success || result.data.contentHash !== version.contentHash ||
      !result.data.gates.every((gate) => gate.passed && gate.issues.length === 0)) {
    throw new WebsitePublishError('QUALITY_GATES_NOT_PASSED', 'The immutable version has no passing, content-bound six-gate quality report.');
  }
  if (hashSiteSnapshot(version.snapshot) !== version.contentHash) {
    throw new WebsitePublishError('SNAPSHOT_HASH_MISMATCH', 'The stored site snapshot no longer matches its immutable content hash.');
  }
  return result.data;
}

function assertHttpsUrl(value: string): void {
  let url: URL;
  try { url = new URL(value); } catch {
    throw new WebsitePublishError('DEPLOY_URL_INVALID', 'The deploy provider returned an invalid URL.');
  }
  if (url.protocol !== 'https:' || url.username || url.password) {
    throw new WebsitePublishError('DEPLOY_URL_INVALID', 'Only credential-free HTTPS deploy URLs are accepted.');
  }
}

async function markNeedsReconciliation(
  dependencies: PublishDependencies,
  input: { workspaceId: string; actorId: string; deploymentId: string; contentHash: string; reason: string },
): Promise<void> {
  const now = (dependencies.now?.() ?? new Date()).toISOString();
  await dependencies.repository.withTransaction(async (tx) => {
    await tx.markDeploymentNeedsReconciliation({
      workspaceId: input.workspaceId,
      deploymentId: input.deploymentId,
      reason: input.reason.slice(0, 500),
    });
    await tx.appendAudit({
      workspaceId: input.workspaceId,
      actorId: input.actorId,
      action: 'WEBSITE_PUBLISH_NEEDS_RECONCILIATION',
      entityId: input.deploymentId,
      contentHash: input.contentHash,
      details: { reason: input.reason.slice(0, 500) },
      occurredAt: now,
    });
  });
}

/**
 * Consequential publication orchestration. It has no route or default provider;
 * a caller must supply an approved version, transactional repository, deployer
 * and independent live verifier. A failed/uncertain deploy is never replayed.
 */
export async function publishApprovedWebsiteVersion(
  rawApproval: unknown,
  dependencies: PublishDependencies,
  idempotencyKey: string,
): Promise<PublishResult> {
  const approval = publishApprovalSchema.parse(rawApproval);
  if (!idempotencyKey.trim() || idempotencyKey.length > 200) {
    throw new WebsitePublishError('IDEMPOTENCY_KEY_REQUIRED', 'A bounded idempotency key is required.');
  }
  const now = dependencies.now?.() ?? new Date();
  const deploymentId = `deployment_${(dependencies.createId ?? createStableId)([
    approval.workspaceId, approval.siteId, approval.siteVersionId, approval.contentHash, idempotencyKey,
  ].join(':'))}`;

  const prepared = await dependencies.repository.withTransaction(async (tx) => {
    const version = await tx.loadVersionForUpdate({
      workspaceId: approval.workspaceId, siteId: approval.siteId, siteVersionId: approval.siteVersionId,
    });
    if (!version) throw new WebsitePublishError('VERSION_NOT_FOUND', 'The requested site version does not exist in this workspace.');
    validateApproval(version, approval);
    validateQuality(version);
    if (version.publishedAt) {
      throw new WebsitePublishError('VERSION_ALREADY_PUBLISHED', 'This immutable version is already published.');
    }
    await tx.createDeployment({
      id: deploymentId,
      workspaceId: approval.workspaceId,
      siteId: approval.siteId,
      siteVersionId: approval.siteVersionId,
      provider: 'injected_static_site_deployer',
      environment: 'production',
      status: 'queued',
      url: null,
      deployReference: null,
      verification: {},
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    });
    await tx.appendAudit({
      workspaceId: approval.workspaceId,
      actorId: approval.approvedBy,
      action: 'WEBSITE_PUBLISH_REQUESTED',
      entityId: deploymentId,
      contentHash: approval.contentHash,
      details: { siteId: approval.siteId, siteVersionId: approval.siteVersionId },
      occurredAt: now.toISOString(),
    });
    return version;
  });

  let deployment: { deployReference: string; url: string };
  try {
    deployment = await dependencies.deployer.deploy({
      workspaceId: approval.workspaceId,
      siteId: approval.siteId,
      siteVersionId: approval.siteVersionId,
      snapshot: prepared.snapshot,
      contentHash: prepared.contentHash,
      idempotencyKey,
    });
    assertHttpsUrl(deployment.url);
    if (!deployment.deployReference.trim()) throw new WebsitePublishError('DEPLOY_REFERENCE_MISSING', 'Deploy provider returned no deploy reference.');
    await dependencies.repository.withTransaction((tx) => tx.markDeploymentDeploying({
      workspaceId: approval.workspaceId,
      deploymentId,
      deployReference: deployment.deployReference,
    }));
  } catch (error) {
    await markNeedsReconciliation(dependencies, {
      workspaceId: approval.workspaceId,
      actorId: approval.approvedBy,
      deploymentId,
      contentHash: approval.contentHash,
      reason: error instanceof Error ? error.message : 'Unknown deploy provider failure.',
    });
    throw new WebsitePublishError('DEPLOY_NEEDS_RECONCILIATION', 'Deploy was uncertain or failed; it was recorded for manual reconciliation and will not be replayed.');
  }

  let verification: Awaited<ReturnType<LiveSiteVerifier['verify']>>;
  try {
    verification = await dependencies.verifier.verify({
      url: deployment.url,
      expectedContentHash: prepared.contentHash,
    });
    if (verification.httpStatus !== 200 ||
        !verification.structuredDataValid ||
        verification.observedContentHash !== prepared.contentHash) {
      throw new WebsitePublishError('LIVE_VERIFICATION_FAILED', 'Live URL did not return 200 with valid structured data and the approved content hash.');
    }
    assertHttpsUrl(deployment.url);
  } catch (error) {
    await markNeedsReconciliation(dependencies, {
      workspaceId: approval.workspaceId,
      actorId: approval.approvedBy,
      deploymentId,
      contentHash: approval.contentHash,
      reason: error instanceof Error ? error.message : 'Unknown live verification failure.',
    });
    throw new WebsitePublishError('LIVE_VERIFICATION_NEEDS_RECONCILIATION', 'The deploy is not marked live because URL/content verification did not pass.');
  }

  const publishedAt = (dependencies.now?.() ?? new Date()).toISOString();
  await dependencies.repository.withTransaction(async (tx) => {
    const current = await tx.loadVersionForUpdate({
      workspaceId: approval.workspaceId, siteId: approval.siteId, siteVersionId: approval.siteVersionId,
    });
    if (!current) throw new WebsitePublishError('VERSION_DISAPPEARED', 'Site version disappeared before publish finalization.');
    validateApproval(current, approval);
    validateQuality(current);
    await tx.markVersionPublished({
      workspaceId: approval.workspaceId,
      siteId: approval.siteId,
      siteVersionId: approval.siteVersionId,
      approvedContentHash: approval.contentHash,
      publishedAt,
    });
    await tx.markDeploymentLive({
      workspaceId: approval.workspaceId,
      deploymentId,
      url: deployment.url,
      verification: {
        httpStatus: verification.httpStatus,
        structuredDataValid: verification.structuredDataValid,
        observedContentHash: verification.observedContentHash,
        checkedAt: verification.checkedAt,
      },
    });
    await tx.markPriorLiveDeploymentsSuperseded({
      workspaceId: approval.workspaceId,
      siteId: approval.siteId,
      exceptDeploymentId: deploymentId,
    });
    await tx.setSitePublishedVersion({
      workspaceId: approval.workspaceId,
      siteId: approval.siteId,
      siteVersionId: approval.siteVersionId,
    });
    await tx.appendAudit({
      workspaceId: approval.workspaceId,
      actorId: approval.approvedBy,
      action: 'WEBSITE_PUBLISHED',
      entityId: deploymentId,
      contentHash: approval.contentHash,
      details: { siteId: approval.siteId, siteVersionId: approval.siteVersionId, url: deployment.url },
      occurredAt: publishedAt,
    });
  });

  return {
    deploymentId,
    siteVersionId: approval.siteVersionId,
    contentHash: approval.contentHash,
    url: deployment.url,
    status: 'live',
    verifiedAt: verification.checkedAt,
  };
}

export interface RollbackDependencies extends PublishDependencies {}

export async function rollbackToApprovedWebsiteVersion(
  rawApproval: unknown,
  dependencies: RollbackDependencies,
  idempotencyKey: string,
): Promise<PublishResult> {
  const approval = publishApprovalSchema.parse(rawApproval);
  if (!idempotencyKey.trim() || idempotencyKey.length > 200) {
    throw new WebsitePublishError('IDEMPOTENCY_KEY_REQUIRED', 'A bounded idempotency key is required.');
  }
  const now = dependencies.now?.() ?? new Date();
  const deploymentId = `rollback_${(dependencies.createId ?? createStableId)([
    approval.workspaceId, approval.siteId, approval.siteVersionId, approval.contentHash, idempotencyKey,
  ].join(':'))}`;

  const version = await dependencies.repository.withTransaction(async (tx) => {
    const previous = await tx.loadVersionForUpdate({
      workspaceId: approval.workspaceId, siteId: approval.siteId, siteVersionId: approval.siteVersionId,
    });
    if (!previous || !previous.publishedAt) {
      throw new WebsitePublishError('ROLLBACK_VERSION_NOT_PUBLISHED', 'Rollback target must be a previously published immutable version.');
    }
    validateApproval(previous, approval);
    validateQuality(previous);
    await tx.createDeployment({
      id: deploymentId,
      workspaceId: approval.workspaceId,
      siteId: approval.siteId,
      siteVersionId: approval.siteVersionId,
      provider: 'injected_static_site_deployer',
      environment: 'production',
      status: 'queued',
      url: null,
      deployReference: null,
      verification: {},
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    });
    await tx.appendAudit({
      workspaceId: approval.workspaceId,
      actorId: approval.approvedBy,
      action: 'WEBSITE_ROLLBACK_REQUESTED',
      entityId: deploymentId,
      contentHash: approval.contentHash,
      details: { siteId: approval.siteId, priorVersionId: approval.siteVersionId },
      occurredAt: now.toISOString(),
    });
    return previous;
  });

  let deployment: { deployReference: string; url: string };
  let verification: Awaited<ReturnType<LiveSiteVerifier['verify']>>;
  try {
    deployment = await dependencies.deployer.deploy({
      workspaceId: approval.workspaceId,
      siteId: approval.siteId,
      siteVersionId: approval.siteVersionId,
      snapshot: version.snapshot,
      contentHash: version.contentHash,
      idempotencyKey,
    });
    assertHttpsUrl(deployment.url);
    verification = await dependencies.verifier.verify({
      url: deployment.url,
      expectedContentHash: version.contentHash,
    });
    if (!deployment.deployReference.trim() || verification.httpStatus !== 200 ||
        !verification.structuredDataValid || verification.observedContentHash !== version.contentHash) {
      throw new WebsitePublishError('ROLLBACK_LIVE_VERIFICATION_FAILED', 'Rollback target failed live URL or structured-data verification.');
    }
  } catch (error) {
    await markNeedsReconciliation(dependencies, {
      workspaceId: approval.workspaceId,
      actorId: approval.approvedBy,
      deploymentId,
      contentHash: approval.contentHash,
      reason: error instanceof Error ? error.message : 'Unknown rollback failure.',
    });
    throw new WebsitePublishError('ROLLBACK_NEEDS_RECONCILIATION', 'Rollback was not marked live; reconcile the provider state before retrying.');
  }

  await dependencies.repository.withTransaction(async (tx) => {
    await tx.markDeploymentLive({
      workspaceId: approval.workspaceId,
      deploymentId,
      url: deployment.url,
      verification: {
        httpStatus: verification.httpStatus,
        structuredDataValid: verification.structuredDataValid,
        observedContentHash: verification.observedContentHash,
        checkedAt: verification.checkedAt,
      },
    });
    await tx.markPriorLiveDeploymentsSuperseded({
      workspaceId: approval.workspaceId,
      siteId: approval.siteId,
      exceptDeploymentId: deploymentId,
    });
    await tx.setSitePublishedVersion({
      workspaceId: approval.workspaceId,
      siteId: approval.siteId,
      siteVersionId: approval.siteVersionId,
    });
    await tx.appendAudit({
      workspaceId: approval.workspaceId,
      actorId: approval.approvedBy,
      action: 'WEBSITE_ROLLED_BACK',
      entityId: deploymentId,
      contentHash: approval.contentHash,
      details: { siteId: approval.siteId, restoredVersionId: approval.siteVersionId, url: deployment.url },
      occurredAt: (dependencies.now?.() ?? new Date()).toISOString(),
    });
  });

  return {
    deploymentId,
    siteVersionId: approval.siteVersionId,
    contentHash: approval.contentHash,
    url: deployment.url,
    status: 'live',
    verifiedAt: verification.checkedAt,
  };
}
