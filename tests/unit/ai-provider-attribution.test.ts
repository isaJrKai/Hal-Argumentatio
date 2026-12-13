import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const nemotronSource = readFileSync('src/services/nemotron.ts', 'utf8');
const geminiSource = readFileSync('src/lib/gemini.ts', 'utf8');
const hermesSource = readFileSync('src/services/hermesLab.ts', 'utf8');
const landingSource = readFileSync('src/services/landingGenerator.ts', 'utf8');

describe('AI provider identity and attribution', () => {
  it('uses NVIDIA Nemotron model IDs only and avoids retired or unrelated model families', () => {
    expect(nemotronSource).not.toContain('openai/gpt-oss-20b');
    expect(nemotronSource).not.toContain('meta/llama-3.2-11b-vision-instruct');
    expect(nemotronSource).toContain('nvidia/nemotron-3.5-bolt-e4b');
    expect(nemotronSource).not.toContain('nvidia/nemotron-3-nano-30b-a3b');
    expect(nemotronSource).not.toContain('nvidia/nemotron-3-nano-omni-30b-a3b-reasoning');
  });

  it('labels Nemotron results as Nemotron and does not claim an incorrect 70B model', () => {
    expect(geminiSource).toContain("source: 'nvidia-nemotron'");
    expect(geminiSource).not.toContain('nvidia-nemotron-70b');
  });

  it('uses low thinking effort on latency-sensitive Gemini and Hermes paths', () => {
    expect(geminiSource).toMatch(/thinkingConfig: \\{ thinkingLevel: 'LOW'(?: as any)? \\}/);
    expect(geminiSource).not.toMatch(/temperature:\s*0\.[234],/);
    expect(hermesSource).toMatch(/thinkingConfig: \\{ thinkingLevel: 'LOW'(?: as any)? \\}/);
    expect(nemotronSource).toMatch(/thinkingConfig: \\{ thinkingLevel: 'LOW'(?: as any)? \\}/);
    expect(landingSource).toMatch(/thinkingConfig: \\{ thinkingLevel: 'LOW'(?: as any)? \\}/);
    expect(landingSource).toContain('timeout: 12_000');
    expect(landingSource).not.toContain('gemini-flash-latest');
    expect(landingSource).not.toContain('gemini-3.1-flash-lite');
  });

  it('uses current Gemini 3.8 wording for the configured Gemini 3.8 Flash model', () => {
    expect(geminiSource).toContain('Gemini 3.8 Flash');
    expect(geminiSource).not.toContain('Strictly 3.5');
  });
});
