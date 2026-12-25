import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

describe('legacy skill route retirement', () => {
  it('does not mount the ungoverned skill executor or custom skill registration', () => {
    const server = readFileSync(join(process.cwd(), 'server.ts'), 'utf8');
    expect(server).not.toContain('executeSkill(');
    expect(server).not.toContain('registerCustomSkill(');
    expect(server).not.toContain('unregisterCustomSkill(');
    expect(server).toContain("app.all('/api/skills', authenticate, retiredSkillsResponse)");
    expect(server).toContain("app.all('/api/skills/:id/execute', authenticate, retiredSkillsResponse)");
    expect(server).toContain('res.status(410)');
    expect(server).toContain('replacement: \'/api/tools\'');
  });

  it('does not retain the disconnected legacy Skills panel', () => {
    expect(existsSync(join(process.cwd(), 'src/components/SkillsPanel.tsx'))).toBe(false);
  });
});
