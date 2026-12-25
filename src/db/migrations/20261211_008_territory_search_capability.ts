import type { SqlMigration } from './20261209_001_orchestration_core';

export const territorySearchCapabilityMigration: SqlMigration = {
  id: '20261211_008_territory_search_capability',
  description: 'Register governed, read-only Google Places territory discovery for existing and new workspaces.',
  sql: `
    INSERT INTO capability_definitions (
      id, contractor_id, capability_id, version, name, description,
      risk_level, requires_approval, handler_name,
      input_schema_json, output_schema_json, timeout_seconds,
      max_attempts, enabled, idempotent, frozen
    )
    SELECT
      'hal_global_territory_search_v1',
      NULL,
      'tool.territory_search.run',
      1,
      'Search business territories',
      'Discover public business listings through Google Places Text Search. Results remain UNVERIFIED_STAGING and require human review before import or outreach.',
      'low',
      false,
      'territory_search',
      '{"type":"object","required":["city","niche"],"properties":{"city":{"type":"string","maxLength":160},"niche":{"type":"string","maxLength":120},"limit":{"type":"integer","minimum":1,"maximum":50}}}'::jsonb,
      '{"type":"object","required":["observedAt","city","niche","count","providers","results","notMeasured"]}'::jsonb,
      30,
      1,
      true,
      true,
      true
    WHERE NOT EXISTS (
      SELECT 1 FROM capability_definitions
      WHERE contractor_id IS NULL
        AND capability_id = 'tool.territory_search.run'
        AND version = 1
    );
  `,
};
