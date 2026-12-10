import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { applyDatabaseMigrations, DATABASE_MIGRATIONS } from '../../src/db/migrations/runner';
import { importLegacyLandingPageArtifact } from '../../src/siteBuilder/legacyImport';

const databaseUrl = process.env.HAL_MIGRATION_TEST_DATABASE_URL ||
  (process.env.CI === 'true' ? process.env.DATABASE_URL : undefined);
const suite = databaseUrl ? describe : describe.skip;

suite('home-service site builder PostgreSQL content model', () => {
  const schema = `site_builder_test_${randomUUID().replace(/-/g, '')}`;
  let adminPool: Pool;
  let migrationPool: Pool;

  beforeAll(async () => {
    adminPool = new Pool({ connectionString: databaseUrl });
    await adminPool.query(`CREATE SCHEMA "${schema}"`);
    migrationPool = new Pool({
      connectionString: databaseUrl,
      options: `-c search_path=${schema}`,
      max: 2,
    });
  }, 20_000);

  afterAll(async () => {
    await migrationPool?.end();
    if (adminPool) {
      await adminPool.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      await adminPool.end();
    }
  }, 20_000);

  it('creates all eight tenant-scoped builder entities in the checksummed migration set', async () => {
    const result = await applyDatabaseMigrations(migrationPool);
    expect(result.applied.map((migration) => migration.id)).toEqual(
      DATABASE_MIGRATIONS.map((migration) => migration.id)
    );

    const tables = await migrationPool.query(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = $1 ORDER BY table_name`,
      [schema]
    );
    const names = new Set(tables.rows.map((row) => row.table_name));
    for (const name of [
      'business_profiles',
      'proof_assets',
      'sites',
      'site_versions',
      'pages',
      'sections',
      'media_assets',
      'site_deployments',
    ]) {
      expect(names.has(name), `missing table ${name}`).toBe(true);
    }
  }, 20_000);

  it('prevents child records from crossing workspace boundaries', async () => {
    await migrationPool.query(`
      INSERT INTO business_profiles
        (id, workspace_id, legal_name, display_name, trade, primary_city, offered_services_json)
      VALUES
        ('profile-a', 'workspace-a', 'A Ltd', 'A Plumbing', 'plumbing', 'Kampala',
          '[{"id":"drains","name":"Drain clearing","slug":"drain-clearing"}]'::jsonb),
        ('profile-b', 'workspace-b', 'B Ltd', 'B Roofing', 'roofing', 'Entebbe',
          '[{"id":"roof","name":"Roof repair","slug":"roof-repair"}]'::jsonb)
    `);

    await expect(migrationPool.query(`
      INSERT INTO proof_assets (id, workspace_id, profile_id, kind, source, verified)
      VALUES ('foreign-proof', 'workspace-b', 'profile-a', 'review', 'google', true)
    `)).rejects.toMatchObject({ code: '23503' });

    await expect(migrationPool.query(`
      INSERT INTO sites (id, workspace_id, business_profile_id, site_key)
      VALUES ('foreign-site', 'workspace-b', 'profile-a', 'primary')
    `)).rejects.toMatchObject({ code: '23503' });

    await migrationPool.query(`
      INSERT INTO sites (id, workspace_id, business_profile_id)
      VALUES ('site-a', 'workspace-a', 'profile-a'), ('site-b', 'workspace-b', 'profile-b')
    `);
    await migrationPool.query(`
      INSERT INTO site_versions
        (id, workspace_id, site_id, number, snapshot_json, content_hash, built_by_type, quality_report_json)
      VALUES
        ('version-a', 'workspace-a', 'site-a', 1, '{"pages":[]}'::jsonb,
          repeat('a',64), 'system', '{"allPassed":false}'::jsonb),
        ('version-b', 'workspace-b', 'site-b', 1, '{"pages":[]}'::jsonb,
          repeat('b',64), 'system', '{"allPassed":false}'::jsonb)
    `);

    await expect(migrationPool.query(`
      INSERT INTO pages (id, workspace_id, site_version_id, page_type, slug, title)
      VALUES ('foreign-page', 'workspace-b', 'version-a', 'home', '/', 'Foreign page')
    `)).rejects.toMatchObject({ code: '23503' });

    await migrationPool.query(`
      INSERT INTO pages (id, workspace_id, site_version_id, page_type, slug, title)
      VALUES ('page-a', 'workspace-a', 'version-a', 'home', '/', 'A home')
    `);

    await expect(migrationPool.query(`
      INSERT INTO sections (id, workspace_id, page_id, type, order_index, content_json)
      VALUES ('foreign-section', 'workspace-b', 'page-a', 'hero', 0, '{"headline":"x"}'::jsonb)
    `)).rejects.toMatchObject({ code: '23503' });

    await expect(migrationPool.query(`
      INSERT INTO site_deployments
        (id, workspace_id, site_id, site_version_id, provider, status, url)
      VALUES ('foreign-deploy', 'workspace-b', 'site-b', 'version-a', 'render', 'queued',
        'https://example.test')
    `)).rejects.toMatchObject({ code: '23503' });
  });

  it('keeps version content immutable and binds approval to the exact content hash', async () => {
    await migrationPool.query(`
      INSERT INTO business_profiles (id, workspace_id, legal_name, display_name, trade, primary_city)
      VALUES ('profile-c', 'workspace-c', 'C Ltd', 'C HVAC', 'hvac', 'Jinja')
    `);
    await migrationPool.query(`
      INSERT INTO sites (id, workspace_id, business_profile_id)
      VALUES ('site-c', 'workspace-c', 'profile-c')
    `);
    await migrationPool.query(`
      INSERT INTO site_versions
        (id, workspace_id, site_id, number, snapshot_json, content_hash, built_by_type, quality_report_json)
      VALUES ('version-c', 'workspace-c', 'site-c', 1, '{"pages":[]}'::jsonb,
        repeat('c',64), 'system', '{"allPassed":true}'::jsonb)
    `);

    await expect(migrationPool.query(
      `UPDATE site_versions SET snapshot_json = '{"changed":true}'::jsonb WHERE id = 'version-c'`
    )).rejects.toMatchObject({ code: '55000' });

    await expect(migrationPool.query(`
      UPDATE site_versions
      SET approved_by = 'owner-c', approved_content_hash = repeat('d',64), approved_at = NOW()
      WHERE id = 'version-c'
    `)).rejects.toMatchObject({ code: '23514' });

    await migrationPool.query(`
      UPDATE site_versions
      SET approved_by = 'owner-c', approved_content_hash = content_hash, approved_at = NOW()
      WHERE id = 'version-c'
    `);
    await migrationPool.query(
      `UPDATE site_versions SET published_at = NOW() WHERE id = 'version-c'`
    );

    await expect(migrationPool.query(
      `DELETE FROM site_versions WHERE id = 'version-c'`
    )).rejects.toMatchObject({ code: '55000' });

    await expect(migrationPool.query(`
      INSERT INTO site_deployments
        (id, workspace_id, site_id, site_version_id, provider, status, url, verified_at, verification_json)
      VALUES ('unverified-live', 'workspace-c', 'site-c', 'version-c', 'render', 'live',
        'https://example.test', NULL, '{}'::jsonb)
    `)).rejects.toMatchObject({ code: '23514' });

    await migrationPool.query(`
      INSERT INTO site_deployments
        (id, workspace_id, site_id, site_version_id, provider, status, url, verified_at, verification_json)
      VALUES ('verified-live', 'workspace-c', 'site-c', 'version-c', 'render', 'live',
        'https://example.test', NOW(), '{"httpStatus":"200","structuredDataValid":true,"coreWebVitalsSampled":true}'::jsonb)
    `);
  });
  it('imports a tenant-owned legacy landing page once and holds all inherited claims for owner review', async () => {
    const client = await migrationPool.connect();
    try {
      const artifact = {
        id: 'legacy-page-1',
        contractorId: 'workspace-legacy',
        toolId: 'landing_page',
        title: 'Kampala Drain Services',
        status: 'ready',
        updatedAt: new Date('2026-12-01T10:00:00.000Z'),
        metadata: { versionHash: 'a'.repeat(64) },
        content: {
          pageConfig: {
            id: 'legacy-page-1',
            contractorId: 'workspace-legacy',
            title: 'Kampala Drain Services',
            trade: 'plumbing',
            businessName: 'Kampala Drain Services',
            city: 'Kampala',
            phone: '+256700000001',
            sectionOrder: ['hero', 'trust_bar', 'services', 'reviews', 'footer'],
            sections: {
              hero: { active: true, headline: 'Emergency drains in Kampala', subheadline: 'Call today.' },
              trust_bar: { active: true, badges: [{ id: 'badge-1', title: 'Licensed', subtitle: 'MP-123' }] },
              services: { active: true, items: [{ id: 'service-1', title: 'Drain clearing', description: 'Clear blocked drains.' }] },
              reviews: { active: true, items: [{ id: 'review-1', name: 'Customer', text: 'A real review awaiting verification.' }] },
              footer: { active: true, address: 'Kampala' },
            },
            seo: { metaTitle: 'Kampala Drain Services', metaDescription: 'Drain service in Kampala.' },
          },
          renderedOutput: '<!doctype html><html><body>Legacy output</body></html>',
        },
      };

      const first = await importLegacyLandingPageArtifact(client, artifact, {
        verifiedLegalName: 'Kampala Drain Services Limited',
      });
      expect(first).toMatchObject({
        status: 'imported',
        workspaceId: 'workspace-legacy',
        proofAssetCount: 2,
        sectionCount: 5,
      });

      const profile = await client.query(
        'SELECT legal_name, display_name, trade, primary_city, phone_e164, licence_number, insured, google_rating, offered_services_json, service_areas FROM business_profiles WHERE workspace_id = $1',
        ['workspace-legacy']
      );
      expect(profile.rows[0]).toMatchObject({
        legal_name: 'Kampala Drain Services Limited',
        display_name: 'Kampala Drain Services Limited',
        trade: '',
        primary_city: '',
        phone_e164: null,
        licence_number: null,
        insured: null,
        google_rating: null,
        offered_services_json: [],
        service_areas: [],
      });
      const importedSnapshot = await client.query(
        'SELECT snapshot_json FROM site_versions WHERE id = $1',
        [first.siteVersionId]
      );
      expect(importedSnapshot.rows[0].snapshot_json.legacyPageConfig).toMatchObject({
        businessName: 'Kampala Drain Services',
        trade: 'plumbing',
        city: 'Kampala',
        phone: '+256700000001',
      });

      const version = await client.query(
        'SELECT source_artifact_id, source_artifact_updated_at, published_at, quality_report_json FROM site_versions WHERE id = $1',
        [first.siteVersionId]
      );
      expect(version.rows[0].source_artifact_id).toBe('legacy-page-1');
      expect(version.rows[0].source_artifact_updated_at.toISOString()).toBe('2026-12-01T10:00:00.000Z');
      expect(version.rows[0].published_at).toBeNull();
      expect(version.rows[0].quality_report_json.allPassed).toBe(false);

      const proof = await client.query(
        'SELECT kind, verified, source FROM proof_assets WHERE workspace_id = $1 ORDER BY kind',
        ['workspace-legacy']
      );
      expect(proof.rows).toHaveLength(2);
      expect(proof.rows.every((row) => row.verified === false && row.source === 'imported')).toBe(true);

      const sections = await client.query(
        'SELECT type, state, bound_proof_asset_ids FROM sections WHERE workspace_id = $1 ORDER BY order_index',
        ['workspace-legacy']
      );
      expect(sections.rows.map((row) => row.type)).toEqual([
        'hero', 'trust_bar', 'services_grid', 'reviews', 'footer',
      ]);
      expect(sections.rows.every((row) => row.state === 'needs_input')).toBe(true);
      expect(sections.rows[1].bound_proof_asset_ids).toHaveLength(1);
      expect(sections.rows[3].bound_proof_asset_ids).toHaveLength(1);

      const second = await importLegacyLandingPageArtifact(client, artifact, {
        verifiedLegalName: 'Kampala Drain Services Limited',
      });
      expect(second).toMatchObject({
        status: 'already_imported',
        siteVersionId: first.siteVersionId,
        siteVersionNumber: first.siteVersionNumber,
      });
      const versions = await client.query(
        'SELECT count(*)::int AS count FROM site_versions WHERE workspace_id = $1 AND source_artifact_id = $2',
        ['workspace-legacy', 'legacy-page-1']
      );
      expect(versions.rows[0].count).toBe(1);
    } finally {
      client.release();
    }
  });

  it('requires an owner-confirmed legal name and rejects spoofed legacy ownership', async () => {
    const client = await migrationPool.connect();
    const artifact = {
      id: 'legacy-page-invalid',
      contractorId: 'workspace-legacy-invalid',
      toolId: 'landing_page',
      title: 'Invalid legacy page',
      status: 'draft',
      content: {
        pageConfig: {
          id: 'legacy-page-invalid',
          contractorId: 'some-other-workspace',
          businessName: 'Wrong owner',
          trade: 'plumbing',
          city: 'Kampala',
        },
        renderedOutput: '<html></html>',
      },
    };
    try {
      await expect(importLegacyLandingPageArtifact(client, artifact, {
        verifiedLegalName: ' ',
      })).rejects.toThrow(/confirmed legal business name/);
      await expect(importLegacyLandingPageArtifact(client, artifact, {
        verifiedLegalName: 'Workspace Legacy Limited',
      })).rejects.toThrow(/does not match its persisted artifact/);

      await client.query(`
        INSERT INTO business_profiles
          (id, workspace_id, legal_name, display_name, trade, primary_city)
        VALUES ('pre-existing-profile', 'workspace-profile-conflict', 'Other Legal Name',
          'Other Business', 'roofing', 'Entebbe')
      `);
      const validButConflicting = {
        ...artifact,
        id: 'legacy-page-conflict',
        contractorId: 'workspace-profile-conflict',
        content: {
          pageConfig: {
            ...artifact.content.pageConfig,
            id: 'legacy-page-conflict',
            contractorId: 'workspace-profile-conflict',
            businessName: 'Other Business',
            trade: 'roofing',
            city: 'Entebbe',
          },
          renderedOutput: '<html></html>',
        },
      };
      await expect(importLegacyLandingPageArtifact(client, validButConflicting, {
        verifiedLegalName: 'A Different Legal Name',
      })).rejects.toThrow(/different business profile/);
      const conflictingSite = await client.query(
        'SELECT count(*)::int AS count FROM sites WHERE workspace_id = $1',
        ['workspace-profile-conflict']
      );
      expect(conflictingSite.rows[0].count).toBe(0);
    } finally {
      client.release();
    }
  });

});
