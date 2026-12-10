import { createHash } from 'node:crypto';
import type { PoolClient } from 'pg';

export interface LegacyLandingPageArtifact {
  id: string;
  contractorId: string;
  toolId: string;
  title: string;
  status: string;
  content: unknown;
  metadata?: unknown;
  updatedAt?: Date | string | null;
}

export interface LegacyImportOptions {
  /** Confirmed by the business owner; legacy businessName is display copy, not legal identity. */
  verifiedLegalName: string;
}

export interface LegacyImportResult {
  status: 'imported' | 'already_imported';
  workspaceId: string;
  siteId: string;
  siteVersionId: string;
  siteVersionNumber: number;
  pageId: string;
  proofAssetCount: number;
  sectionCount: number;
}

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;

const cleanText = (value: unknown, max = 500): string | null =>
  typeof value === 'string' && value.trim()
    ? value.trim().slice(0, max)
    : null;

const sha256 = (value: string): string =>
  createHash('sha256').update(value, 'utf8').digest('hex');

function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  const record = asRecord(value);
  if (record) {
    return `{${Object.keys(record).sort()
      .map((key) => `${JSON.stringify(key)}:${stableJson(record[key])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

function deterministicId(prefix: string, value: string): string {
  return `${prefix}_${sha256(value).slice(0, 28)}`;
}

function dateOrNull(value: Date | string | null | undefined): Date | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function slugify(value: string): string {
  return value.toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

interface ImportSection {
  id: string;
  type: string;
  orderIndex: number;
  content: Record<string, unknown>;
  boundProofAssetIds: string[];
  state: 'draft' | 'needs_input';
}

const LEGACY_SECTION_TYPES: Record<string, string> = {
  hero: 'hero',
  trust_bar: 'trust_bar',
  services: 'services_grid',
  reviews: 'reviews',
  service_areas: 'service_area',
  guarantee: 'guarantee',
  faq: 'faq',
  lead_form: 'booking',
  online_booking: 'booking',
  footer: 'footer',
};

function isActiveSection(section: unknown): section is Record<string, unknown> {
  const record = asRecord(section);
  return Boolean(record && record.active === true);
}

/**
 * Imports one saved hermes_lab_artifacts landing page into the versioned builder.
 * This is deliberately one-way: the source row is never edited or deleted and
 * an import is always staged for owner review, never published automatically.
 */
export async function importLegacyLandingPageArtifact(
  client: PoolClient,
  artifact: LegacyLandingPageArtifact,
  options: LegacyImportOptions
): Promise<LegacyImportResult> {
  const workspaceId = cleanText(artifact.contractorId, 128);
  const artifactId = cleanText(artifact.id, 128);
  const legalName = cleanText(options.verifiedLegalName, 200);

  if (!workspaceId || !artifactId || artifact.toolId !== 'landing_page') {
    throw new Error('Only a tenant-owned legacy landing_page artifact can be imported.');
  }
  if (!legalName) {
    throw new Error('A confirmed legal business name is required before importing the legacy page.');
  }

  const content = asRecord(artifact.content);
  const config = asRecord(content?.pageConfig);
  if (!config || config.id !== artifactId || config.contractorId !== workspaceId) {
    throw new Error('Legacy page configuration does not match its persisted artifact and tenant owner.');
  }
  if (typeof content?.renderedOutput !== 'string') {
    throw new Error('Legacy landing-page artifact is missing its server-rendered output provenance.');
  }
  if (stableJson(config).length > 200_000 || content.renderedOutput.length > 500_000) {
    throw new Error('Legacy page exceeds the supported import size.');
  }

  const displayName = cleanText(config.businessName, 200);
  const trade = cleanText(config.trade, 80);
  const primaryCity = cleanText(config.city, 120);
  if (!displayName || !trade || !primaryCity) {
    throw new Error('Legacy page must include its saved business name, trade and primary city.');
  }

  const sectionsRecord = asRecord(config.sections) || {};
  // Legacy service cards and coverage copy may have been AI-written. Preserve
  // them in the imported snapshot/sections, but do not promote them to profile facts.
  const services: Array<{ id: string; name: string; slug: string; description: string | null }> = [];
  const serviceAreas: string[] = [];

  const rawPhone = cleanText(config.phone, 40);
  const phoneE164 = rawPhone && /^\+[1-9][0-9]{7,14}$/.test(rawPhone) ? rawPhone : null;

  const workspaceProfileId = deterministicId('business_profile', workspaceId);
  const suggestedSiteId = deterministicId('site', workspaceId);
  const siteVersionId = deterministicId('site_version', `${workspaceId}:${artifactId}`);
  const pageId = deterministicId('site_page', `${workspaceId}:${artifactId}`);
  const versionUpdatedAt = dateOrNull(artifact.updatedAt);

  const metadata = asRecord(artifact.metadata);
  const legacyVersionHash = typeof metadata?.versionHash === 'string' &&
      /^[a-f0-9]{64}$/i.test(metadata.versionHash)
    ? metadata.versionHash.toLowerCase()
    : null;

  const badges = asRecord(sectionsRecord.trust_bar);
  const reviewSection = asRecord(sectionsRecord.reviews);
  const proofRecords: Array<{
    id: string;
    kind: 'certification' | 'review';
    statement: string | null;
    value: Record<string, unknown>;
  }> = [];

  if (Array.isArray(badges?.badges)) {
    badges.badges.slice(0, 50).forEach((badge, index) => {
      const value = asRecord(badge);
      if (!value) return;
      proofRecords.push({
        id: deterministicId('legacy_proof', `${workspaceId}:${artifactId}:badge:${index}`),
        kind: 'certification',
        statement: cleanText(value.title, 300),
        value: { legacyArtifactId: artifactId, originalItem: value },
      });
    });
  }
  if (Array.isArray(reviewSection?.items)) {
    reviewSection.items.slice(0, 100).forEach((review, index) => {
      const value = asRecord(review);
      if (!value) return;
      proofRecords.push({
        id: deterministicId('legacy_proof', `${workspaceId}:${artifactId}:review:${index}`),
        kind: 'review',
        statement: cleanText(value.text, 2000),
        value: { legacyArtifactId: artifactId, originalItem: value },
      });
    });
  }

  const proofIdsBySection: Record<string, string[]> = {
    trust_bar: proofRecords.filter((proof) => proof.kind === 'certification').map((proof) => proof.id),
    reviews: proofRecords.filter((proof) => proof.kind === 'review').map((proof) => proof.id),
  };
  const sectionOrder = Array.isArray(config.sectionOrder)
    ? config.sectionOrder.filter((key): key is string => typeof key === 'string')
    : Object.keys(sectionsRecord);
  const importedSections: ImportSection[] = [];
  for (const key of sectionOrder.slice(0, 40)) {
    const type = LEGACY_SECTION_TYPES[key];
    const value = sectionsRecord[key];
    if (!type || !isActiveSection(value)) continue;
    importedSections.push({
      id: deterministicId('site_section', `${workspaceId}:${artifactId}:${key}`),
      type,
      orderIndex: importedSections.length,
      content: value,
      boundProofAssetIds: proofIdsBySection[key] || [],
      // Imported copy is not trusted as fact. The owner must review it before it can be marked ready.
      state: 'needs_input',
    });
  }

  const pageTitle = cleanText(config.title, 160) || cleanText(artifact.title, 160) || displayName;
  const seo = asRecord(config.seo);
  const metaDescription = cleanText(seo?.metaDescription, 320);
  const snapshot = {
    format: 'hal.site_builder.snapshot.v1',
    importedFrom: {
      table: 'hermes_lab_artifacts',
      artifactId,
      contractorId: workspaceId,
      originalStatus: cleanText(artifact.status, 40),
      originalUpdatedAt: versionUpdatedAt?.toISOString() || null,
      originalVersionHash: legacyVersionHash,
      renderedOutputSha256: sha256(content.renderedOutput),
    },
    legacyPageConfig: config,
    page: {
      type: 'home',
      slug: '/',
      title: pageTitle,
      sections: importedSections.map((section) => ({
        id: section.id,
        type: section.type,
        orderIndex: section.orderIndex,
        content: section.content,
        boundProofAssetIds: section.boundProofAssetIds,
        state: section.state,
      })),
    },
  };
  const contentHash = sha256(stableJson(snapshot));
  const qualityReport = {
    allPassed: false,
    status: 'needs_owner_review',
    importedFromLegacyArtifact: artifactId,
    gates: [{
      id: 'legacy_import_owner_review',
      status: 'fail',
      reason: 'Legacy page content is preserved for review; legacy trust claims have not been verified.',
    }],
    ownerPrompts: [
      'Confirm the business identity, actual services, service areas and contact details before using them as profile facts.',
      'Verify every licence, insurance, rating, review, award, guarantee and pricing statement before it can appear on a published page.',
      'Confirm the legal business name used for this profile.'
    ],
  };

  await client.query('BEGIN');
  try {
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))', [workspaceId, artifactId]);

    const existingVersion = await client.query(
      'SELECT id, site_id, number FROM site_versions WHERE workspace_id = $1 AND source_artifact_id = $2 LIMIT 1',
      [workspaceId, artifactId],
    );
    if (existingVersion.rows.length > 0) {
      await client.query('COMMIT');
      const row = existingVersion.rows[0];
      const sectionCount = await client.query(
        'SELECT count(*)::int AS count FROM sections WHERE workspace_id = $1 AND page_id IN (SELECT id FROM pages WHERE workspace_id = $1 AND site_version_id = $2)',
        [workspaceId, row.id],
      );
      const proofCount = await client.query(
        "SELECT count(*)::int AS count FROM proof_assets WHERE workspace_id = $1 AND value_json->>'legacyArtifactId' = $2",
        [workspaceId, artifactId],
      );
      return {
        status: 'already_imported',
        workspaceId,
        siteId: row.site_id,
        siteVersionId: row.id,
        siteVersionNumber: row.number,
        pageId,
        sectionCount: sectionCount.rows[0]?.count || 0,
        proofAssetCount: proofCount.rows[0]?.count || 0,
      };
    }

    await client.query(
      `INSERT INTO business_profiles (
        id, workspace_id, legal_name, display_name, trade, primary_city,
        service_areas, offered_services_json, phone_e164, whatsapp_e164, email,
        hours_json, years_in_business, licence_number, insured, google_rating,
        google_review_count, guarantee_text, currency, tone
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,NULL,NULL,'{}'::jsonb,NULL,NULL,NULL,NULL,NULL,NULL,'UGX','plain_reassuring')
      ON CONFLICT (workspace_id) DO NOTHING`,
      [
        workspaceProfileId,
        workspaceId,
        legalName,
        displayName,
        trade,
        primaryCity,
        serviceAreas,
        JSON.stringify(services),
        phoneE164,
      ],
    );

    const profileRows = await client.query(
      'SELECT id, legal_name FROM business_profiles WHERE workspace_id = $1 FOR UPDATE',
      [workspaceId],
    );
    const profileId = profileRows.rows[0]?.id as string | undefined;
    if (!profileId) throw new Error('The builder business profile could not be created or loaded.');
    const existingLegalName = cleanText(profileRows.rows[0]?.legal_name, 200);
    if (existingLegalName?.toLowerCase() !== legalName.toLowerCase()) {
      throw new Error('This workspace already has a different business profile. Reconcile its legal identity before importing this legacy artifact.');
    }

    await client.query(
      `INSERT INTO sites (id, workspace_id, business_profile_id, site_key, status)
       VALUES ($1, $2, $3, 'primary', 'draft')
       ON CONFLICT (workspace_id) DO NOTHING`,
      [suggestedSiteId, workspaceId, profileId],
    );
    const siteRows = await client.query(
      'SELECT id, business_profile_id FROM sites WHERE workspace_id = $1 FOR UPDATE',
      [workspaceId],
    );
    const siteId = siteRows.rows[0]?.id as string | undefined;
    if (!siteId) throw new Error('The builder site could not be created or loaded.');
    if (siteRows.rows[0]?.business_profile_id !== profileId) {
      throw new Error('The existing site belongs to a different business profile. Reconcile the workspace site before importing.');
    }

    const nextNumber = await client.query(
      'SELECT COALESCE(MAX(number), 0)::int + 1 AS number FROM site_versions WHERE workspace_id = $1 AND site_id = $2',
      [workspaceId, siteId],
    );
    const siteVersionNumber = Number(nextNumber.rows[0]?.number || 1);

    await client.query(
      `INSERT INTO site_versions (
        id, workspace_id, site_id, source_artifact_id, source_artifact_updated_at,
        number, snapshot_json, content_hash, built_by_type, quality_report_json
      ) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,'system',$9::jsonb)`,
      [
        siteVersionId,
        workspaceId,
        siteId,
        artifactId,
        versionUpdatedAt,
        siteVersionNumber,
        JSON.stringify(snapshot),
        contentHash,
        JSON.stringify(qualityReport),
      ],
    );

    await client.query(
      `INSERT INTO pages (
        id, workspace_id, site_version_id, page_type, slug, title,
        meta_description, primary_keyword, canonical_path, sort_order
      ) VALUES ($1,$2,$3,'home','/',$4,$5,NULL,'/',0)`,
      [pageId, workspaceId, siteVersionId, pageTitle, metaDescription],
    );

    for (const proof of proofRecords) {
      await client.query(
        `INSERT INTO proof_assets (
          id, workspace_id, profile_id, kind, statement, value_json,
          source, verified, evidence_url
        ) VALUES ($1,$2,$3,$4,$5,$6::jsonb,'imported',false,NULL)`,
        [proof.id, workspaceId, profileId, proof.kind, proof.statement, JSON.stringify(proof.value)],
      );
    }

    for (const section of importedSections) {
      await client.query(
        `INSERT INTO sections (
          id, workspace_id, page_id, type, order_index, content_json,
          bound_profile_fields, bound_proof_asset_ids, state
        ) VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9)`,
        [
          section.id,
          workspaceId,
          pageId,
          section.type,
          section.orderIndex,
          JSON.stringify(section.content),
          ['businessName', 'city', 'trade', 'phone'],
          section.boundProofAssetIds,
          section.state,
        ],
      );
    }

    await client.query('COMMIT');
    return {
      status: 'imported',
      workspaceId,
      siteId,
      siteVersionId,
      siteVersionNumber,
      pageId,
      sectionCount: importedSections.length,
      proofAssetCount: proofRecords.length,
    };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  }
}
