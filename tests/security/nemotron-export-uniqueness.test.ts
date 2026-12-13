import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const source = readFileSync('src/services/nemotron.ts', 'utf8');

describe('Nemotron service export contract', () => {
  it('declares each public service export exactly once', () => {
    const exportedNames = [...source.matchAll(/^\\s*export\\s+(?:async\\s+)?(?:function|type|const|class)\\s+(\\w+)/gm)]
      .map((match) => match[1]);
    const expected = [
      'cleanJSONResponse',
      'callNemotronWithTools',
      'callNemotron',
      'AIModelType',
      'getActiveAI',
      'callGemini',
      'generateDualDriveResponse',
      'generateResponse'
    ];

    for (const name of expected) {
      expect(exportedNames.filter((exportedName) => exportedName === name), name).toHaveLength(1);
    }
    expect(exportedNames).toHaveLength(expected.length);
  });

  it('uses one bounded Gemini candidate rather than serially probing retired aliases', () => {
    expect(source).toContain("const model = 'gemini-3.8-flash'");
    expect(source).not.toContain('gemini-flash-latest');
    expect(source).not.toContain('gemini-3.1-flash-lite');
  });
});
