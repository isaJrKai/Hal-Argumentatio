import type { SqlMigration } from './20261209_001_orchestration_core';

export const siteBuilderContentModelMigration: SqlMigration = {
  id: '20261210_006_site_builder_content_model',
  description: 'Add tenant-scoped business facts, proof assets, versioned site trees, media assets and verified deployments.',
  sql: `
    CREATE TABLE IF NOT EXISTS business_profiles (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      legal_name TEXT NOT NULL,
      display_name TEXT NOT NULL,
      trade TEXT NOT NULL,
      primary_city TEXT NOT NULL,
      service_areas TEXT[] NOT NULL DEFAULT '{}',
      offered_services_json JSONB NOT NULL DEFAULT '[]'::jsonb,
      phone_e164 TEXT,
      whatsapp_e164 TEXT,
      email TEXT,
      hours_json JSONB NOT NULL DEFAULT '{}'::jsonb,
      years_in_business INTEGER,
      licence_number TEXT,
      insured BOOLEAN,
      google_rating NUMERIC(2,1),
      google_review_count INTEGER,
      guarantee_text TEXT,
      currency TEXT NOT NULL DEFAULT 'UGX',
      tone TEXT NOT NULL DEFAULT 'plain_reassuring',
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT business_profiles_workspace_id_unique UNIQUE (workspace_id),
      CONSTRAINT business_profiles_id_workspace_unique UNIQUE (id, workspace_id),
      CONSTRAINT business_profiles_services_array_check CHECK (jsonb_typeof(offered_services_json) = 'array'),
      CONSTRAINT business_profiles_hours_object_check CHECK (jsonb_typeof(hours_json) = 'object'),
      CONSTRAINT business_profiles_years_check CHECK (years_in_business IS NULL OR years_in_business >= 0),
      CONSTRAINT business_profiles_rating_check CHECK (google_rating IS NULL OR google_rating BETWEEN 0 AND 5),
      CONSTRAINT business_profiles_review_count_check CHECK (google_review_count IS NULL OR google_review_count >= 0),
      CONSTRAINT business_profiles_phone_e164_check CHECK (phone_e164 IS NULL OR phone_e164 ~ '^[+][1-9][0-9]{7,14}$'),
      CONSTRAINT business_profiles_whatsapp_e164_check CHECK (whatsapp_e164 IS NULL OR whatsapp_e164 ~ '^[+][1-9][0-9]{7,14}$'),
      CONSTRAINT business_profiles_currency_check CHECK (currency ~ '^[A-Z]{3}$')
    );

    CREATE TABLE IF NOT EXISTS proof_assets (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      profile_id TEXT NOT NULL,
      kind TEXT NOT NULL CHECK (kind IN ('review','photo','licence','insurance','award','press','certification','case_study')),
      statement TEXT,
      value_json JSONB NOT NULL DEFAULT '{}'::jsonb,
      source TEXT NOT NULL CHECK (source IN ('google','contractor_upload','manual_verified','imported')),
      verified BOOLEAN NOT NULL DEFAULT false,
      evidence_url TEXT,
      captured_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT proof_assets_id_workspace_unique UNIQUE (id, workspace_id),
      CONSTRAINT proof_assets_profile_workspace_fk
        FOREIGN KEY (profile_id, workspace_id)
        REFERENCES business_profiles (id, workspace_id) ON DELETE RESTRICT,
      CONSTRAINT proof_assets_evidence_https_check
        CHECK (evidence_url IS NULL OR evidence_url ~ '^https://')
    );

    CREATE TABLE IF NOT EXISTS sites (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      business_profile_id TEXT NOT NULL,
      site_key TEXT NOT NULL DEFAULT 'primary',
      primary_domain TEXT,
      status TEXT NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft','building','live','paused','archived')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT sites_id_workspace_unique UNIQUE (id, workspace_id),
      CONSTRAINT sites_workspace_key_unique UNIQUE (workspace_id, site_key),
      CONSTRAINT sites_one_primary_site_per_workspace UNIQUE (workspace_id),
      CONSTRAINT sites_profile_workspace_fk
        FOREIGN KEY (business_profile_id, workspace_id)
        REFERENCES business_profiles (id, workspace_id) ON DELETE RESTRICT
    );

    CREATE TABLE IF NOT EXISTS site_versions (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      site_id TEXT NOT NULL,
      source_artifact_id TEXT,
      source_artifact_updated_at TIMESTAMPTZ,
      number INTEGER NOT NULL CHECK (number > 0),
      snapshot_json JSONB NOT NULL,
      content_hash TEXT NOT NULL CHECK (content_hash ~ '^[a-f0-9]{64}$'),
      built_by_type TEXT NOT NULL CHECK (built_by_type IN ('human','agent','system','integration')),
      approved_by TEXT,
      approved_content_hash TEXT,
      approved_at TIMESTAMPTZ,
      quality_report_json JSONB NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      published_at TIMESTAMPTZ,
      CONSTRAINT site_versions_id_workspace_unique UNIQUE (id, workspace_id),
      CONSTRAINT site_versions_id_workspace_site_unique UNIQUE (id, workspace_id, site_id),
      CONSTRAINT site_versions_site_number_unique UNIQUE (site_id, number),
      CONSTRAINT site_versions_site_workspace_fk
        FOREIGN KEY (site_id, workspace_id)
        REFERENCES sites (id, workspace_id) ON DELETE RESTRICT,
      CONSTRAINT site_versions_approval_hash_check
        CHECK (
          (approved_at IS NULL AND approved_by IS NULL AND approved_content_hash IS NULL)
          OR
          (approved_at IS NOT NULL AND approved_by IS NOT NULL AND approved_content_hash IS NOT NULL AND approved_content_hash = content_hash)
        ),
      CONSTRAINT site_versions_published_requires_approval_check
        CHECK (published_at IS NULL OR approved_at IS NOT NULL),
      CONSTRAINT site_versions_publish_quality_check
        CHECK (published_at IS NULL OR COALESCE(quality_report_json->>'allPassed', 'false') = 'true')
    );

    CREATE TABLE IF NOT EXISTS pages (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      site_version_id TEXT NOT NULL,
      page_type TEXT NOT NULL CHECK (page_type IN ('home','services_index','service','area','about','reviews','contact','legal')),
      slug TEXT NOT NULL,
      title TEXT NOT NULL,
      meta_description TEXT,
      primary_keyword TEXT,
      canonical_path TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT pages_id_workspace_unique UNIQUE (id, workspace_id),
      CONSTRAINT pages_version_slug_unique UNIQUE (site_version_id, slug),
      CONSTRAINT pages_version_workspace_fk
        FOREIGN KEY (site_version_id, workspace_id)
        REFERENCES site_versions (id, workspace_id) ON DELETE RESTRICT,
      CONSTRAINT pages_slug_clean_check CHECK (
        slug = '/' OR (slug !~ '^/' AND slug !~ '(^|/)\.\.?(/|$)' AND slug !~ '[A-Z ?#]')
      ),
      CONSTRAINT pages_canonical_path_check CHECK (canonical_path IS NULL OR canonical_path LIKE '/%')
    );

    CREATE TABLE IF NOT EXISTS sections (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      page_id TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN (
        'hero','services_grid','service_detail','service_area','trust_bar','reviews',
        'about','guarantee','faq','booking','service_footprint','cta_band','footer'
      )),
      order_index INTEGER NOT NULL CHECK (order_index >= 0),
      content_json JSONB NOT NULL,
      bound_profile_fields TEXT[] NOT NULL DEFAULT '{}',
      bound_proof_asset_ids TEXT[] NOT NULL DEFAULT '{}',
      state TEXT NOT NULL DEFAULT 'draft' CHECK (state IN ('draft','needs_input','ready')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT sections_id_workspace_unique UNIQUE (id, workspace_id),
      CONSTRAINT sections_page_order_unique UNIQUE (page_id, order_index),
      CONSTRAINT sections_page_workspace_fk
        FOREIGN KEY (page_id, workspace_id)
        REFERENCES pages (id, workspace_id) ON DELETE RESTRICT,
      CONSTRAINT sections_content_object_check CHECK (jsonb_typeof(content_json) = 'object')
    );

    CREATE TABLE IF NOT EXISTS media_assets (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      profile_id TEXT,
      storage_key TEXT NOT NULL,
      source_url TEXT,
      mime_type TEXT NOT NULL,
      byte_size BIGINT NOT NULL CHECK (byte_size > 0),
      width INTEGER,
      height INTEGER,
      sha256 TEXT,
      alt_text TEXT,
      trade_tag TEXT,
      variants_json JSONB NOT NULL DEFAULT '{}'::jsonb,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','ready','rejected')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT media_assets_id_workspace_unique UNIQUE (id, workspace_id),
      CONSTRAINT media_assets_storage_key_unique UNIQUE (workspace_id, storage_key),
      CONSTRAINT media_assets_profile_workspace_fk
        FOREIGN KEY (profile_id, workspace_id)
        REFERENCES business_profiles (id, workspace_id) ON DELETE RESTRICT,
      CONSTRAINT media_assets_source_https_check CHECK (source_url IS NULL OR source_url ~ '^https://'),
      CONSTRAINT media_assets_dimensions_check CHECK (
        (width IS NULL AND height IS NULL) OR (width > 0 AND height > 0)
      ),
      CONSTRAINT media_assets_sha256_check CHECK (sha256 IS NULL OR sha256 ~ '^[a-f0-9]{64}$'),
      CONSTRAINT media_assets_variants_object_check CHECK (jsonb_typeof(variants_json) = 'object')
    );

    CREATE TABLE IF NOT EXISTS site_deployments (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      site_id TEXT NOT NULL,
      site_version_id TEXT NOT NULL,
      provider TEXT NOT NULL,
      environment TEXT NOT NULL DEFAULT 'production' CHECK (environment IN ('production','preview')),
      url TEXT,
      deploy_reference TEXT,
      status TEXT NOT NULL DEFAULT 'queued'
        CHECK (status IN ('queued','deploying','live','failed','rolled_back')),
      verification_json JSONB NOT NULL DEFAULT '{}'::jsonb,
      verified_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT site_deployments_id_workspace_unique UNIQUE (id, workspace_id),
      CONSTRAINT site_deployments_site_workspace_fk
        FOREIGN KEY (site_id, workspace_id)
        REFERENCES sites (id, workspace_id) ON DELETE RESTRICT,
      CONSTRAINT site_deployments_version_workspace_fk
        FOREIGN KEY (site_version_id, workspace_id, site_id)
        REFERENCES site_versions (id, workspace_id, site_id) ON DELETE RESTRICT,
      CONSTRAINT site_deployments_live_verification_check
        CHECK (
          status <> 'live' OR (
            url IS NOT NULL AND url ~ '^https://' AND verified_at IS NOT NULL
            AND COALESCE(verification_json->>'httpStatus', '') = '200'
            AND COALESCE(verification_json->>'structuredDataValid', 'false') = 'true'
            AND COALESCE(verification_json->>'coreWebVitalsSampled', 'false') = 'true'
          )
        ),
      CONSTRAINT site_deployments_verification_object_check
        CHECK (jsonb_typeof(verification_json) = 'object')
    );

    CREATE INDEX IF NOT EXISTS business_profiles_workspace_idx ON business_profiles (workspace_id);
    CREATE INDEX IF NOT EXISTS proof_assets_workspace_profile_kind_idx ON proof_assets (workspace_id, profile_id, kind);
    CREATE INDEX IF NOT EXISTS proof_assets_verified_lookup_idx ON proof_assets (workspace_id, kind, verified) WHERE verified = true;
    CREATE INDEX IF NOT EXISTS sites_workspace_status_idx ON sites (workspace_id, status);
    CREATE UNIQUE INDEX IF NOT EXISTS site_versions_workspace_source_artifact_unique_idx
      ON site_versions (workspace_id, source_artifact_id)
      WHERE source_artifact_id IS NOT NULL;
    CREATE INDEX IF NOT EXISTS site_versions_workspace_site_created_idx ON site_versions (workspace_id, site_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS pages_workspace_version_idx ON pages (workspace_id, site_version_id, sort_order);
    CREATE INDEX IF NOT EXISTS pages_workspace_keyword_idx ON pages (workspace_id, primary_keyword) WHERE primary_keyword IS NOT NULL;
    CREATE INDEX IF NOT EXISTS sections_workspace_page_order_idx ON sections (workspace_id, page_id, order_index);
    CREATE INDEX IF NOT EXISTS media_assets_workspace_profile_status_idx ON media_assets (workspace_id, profile_id, status);
    CREATE INDEX IF NOT EXISTS site_deployments_workspace_site_status_idx ON site_deployments (workspace_id, site_id, status, created_at DESC);

    CREATE OR REPLACE FUNCTION validate_section_proof_asset_workspace() RETURNS trigger
    LANGUAGE plpgsql AS $$
    BEGIN
      IF EXISTS (
        SELECT 1
        FROM unnest(NEW.bound_proof_asset_ids) AS p(proof_id)
        LEFT JOIN proof_assets asset
          ON asset.id = p.proof_id AND asset.workspace_id = NEW.workspace_id
        WHERE asset.id IS NULL
      ) THEN
        RAISE EXCEPTION 'Section proof assets must belong to the section workspace.'
          USING ERRCODE = '23503';
      END IF;
      RETURN NEW;
    END;
    $$;

    DROP TRIGGER IF EXISTS sections_proof_assets_workspace_guard ON sections;
    CREATE TRIGGER sections_proof_assets_workspace_guard
      BEFORE INSERT OR UPDATE OF bound_proof_asset_ids, workspace_id ON sections
      FOR EACH ROW EXECUTE FUNCTION validate_section_proof_asset_workspace();

    CREATE OR REPLACE FUNCTION prevent_site_version_mutation() RETURNS trigger
    LANGUAGE plpgsql AS $$
    BEGIN
      IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'Published site version records cannot be deleted.'
          USING ERRCODE = '55000';
      END IF;

      IF ROW(
        NEW.id, NEW.workspace_id, NEW.site_id, NEW.source_artifact_id,
        NEW.source_artifact_updated_at, NEW.number, NEW.snapshot_json,
        NEW.content_hash, NEW.built_by_type, NEW.quality_report_json, NEW.created_at
      ) IS DISTINCT FROM ROW(
        OLD.id, OLD.workspace_id, OLD.site_id, OLD.source_artifact_id,
        OLD.source_artifact_updated_at, OLD.number, OLD.snapshot_json,
        OLD.content_hash, OLD.built_by_type, OLD.quality_report_json, OLD.created_at
      ) THEN
        RAISE EXCEPTION 'Site version content and provenance are immutable.'
          USING ERRCODE = '55000';
      END IF;

      IF OLD.approved_at IS NOT NULL AND ROW(
        NEW.approved_by, NEW.approved_content_hash, NEW.approved_at
      ) IS DISTINCT FROM ROW(
        OLD.approved_by, OLD.approved_content_hash, OLD.approved_at
      ) THEN
        RAISE EXCEPTION 'Site version approval is immutable once recorded.'
          USING ERRCODE = '55000';
      END IF;

      IF OLD.approved_at IS NULL AND NEW.approved_at IS NOT NULL AND (
        NEW.approved_by IS NULL OR NEW.approved_content_hash IS DISTINCT FROM OLD.content_hash
      ) THEN
        RAISE EXCEPTION 'Approval must identify an approver and bind to the exact content hash.'
          USING ERRCODE = '23514';
      END IF;

      IF OLD.published_at IS NOT NULL AND NEW.published_at IS DISTINCT FROM OLD.published_at THEN
        RAISE EXCEPTION 'Published timestamp is immutable once recorded.'
          USING ERRCODE = '55000';
      END IF;

      IF OLD.published_at IS NULL AND NEW.published_at IS NOT NULL AND NEW.approved_at IS NULL THEN
        RAISE EXCEPTION 'A site version cannot publish before approval.'
          USING ERRCODE = '23514';
      END IF;

      RETURN NEW;
    END;
    $$;

    DROP TRIGGER IF EXISTS site_versions_immutable_update ON site_versions;
    CREATE TRIGGER site_versions_immutable_update
      BEFORE UPDATE ON site_versions
      FOR EACH ROW EXECUTE FUNCTION prevent_site_version_mutation();

    DROP TRIGGER IF EXISTS site_versions_immutable_delete ON site_versions;
    CREATE TRIGGER site_versions_immutable_delete
      BEFORE DELETE ON site_versions
      FOR EACH ROW EXECUTE FUNCTION prevent_site_version_mutation();
  `,
};
