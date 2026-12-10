import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { executeSkill, getSkillById } from '../../src/skills/registry';
import { ToolUnavailableError } from '../../src/skills/errors';

vi.mock('../../src/services/nemotron', () => ({
  generateResponse: vi.fn().mockRejectedValue(new Error('provider offline')),
}));

afterEach(() => {
  vi.clearAllMocks();
});

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return entry.name.endsWith('.ts') || entry.name.endsWith('.tsx') ? [path] : [];
  });
}

const providerBackedSkillIds = [
  'ad_spend_breakeven',
  'ad_spend_optimizer',
  'automation_ops_product',
  'competitor_analyzer',
  'list_subscription_pricing',
  'ma_target_intel',
  'outreach',
  'patent_landscape',
  'pricing_margin_calculator',
  'review_booster',
  'seo_schema_generator',
  'seo_analytics',
  'talent_arbitrage_bridge',
  'verified_lead_lists',
];

describe('HAL tool estate Phase 0 safety', () => {
  it.each([
    'compliance_screener',
    'due_diligence_underwriting',
    'jupyter_live_kernel',
    'xurl_engagement',
  ])('does not register removed capability %s', (id) => {
    expect(getSkillById(id)).toBeUndefined();
  });

  it.each(providerBackedSkillIds)('%s returns a typed unavailable failure when its provider is down', async (id) => {
    const skill = getSkillById(id);
    expect(skill).toBeDefined();
    const inputs = Object.fromEntries(skill!.inputs.map((input) => {
      if (input.defaultValue !== undefined && input.defaultValue !== '') {
        return [input.name, input.defaultValue];
      }
      if (input.type === 'number') return [input.name, 1];
      if (input.type === 'boolean') return [input.name, true];
      if (input.type === 'select') return [input.name, input.options?.[0] ?? 'test'];
      return [input.name, 'Test input'];
    }));

    await expect(executeSkill(id, inputs, 'workspace-test'))
      .rejects.toBeInstanceOf(ToolUnavailableError);
  });

  it('contains no legacy empty-report fallback branch in src/', () => {
    const matches = sourceFiles(join(process.cwd(), 'src')).flatMap((path) => {
      const content = readFileSync(path, 'utf8');
      return content.includes('if (!reportText)') ? [path] : [];
    });
    expect(matches).toEqual([]);
  });

  it('does not derive coordinates from city defaults or lead identifiers', () => {
    const content = readFileSync(join(process.cwd(), 'src/skills/geo-map.ts'), 'utf8');
    expect(content).not.toContain('CITY_COORDS');
    expect(content).not.toContain('positiveHash');
    expect(content).toContain("coords: null");
    expect(content).toContain("locationStatus: 'not_geocoded'");
  });
});
