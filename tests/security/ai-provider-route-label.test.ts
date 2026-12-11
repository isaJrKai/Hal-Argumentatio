import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

describe('AI route label truthfulness', () => {
  it('labels the UI as a selected route rather than a confirmed inference provider', () => {
    const source = readFileSync('src/components/IntelligencePanel.tsx', 'utf8');
    expect(source).toContain("SELECTED ROUTE: {activeAi === 'gemini' ? 'GOOGLE GEMINI' : 'NVIDIA NEMOTRON'}");
    expect(source).not.toContain("PROVIDER: {activeAi === 'gemini' ? 'GOOGLE GEMINI' : 'NVIDIA NEMOTRON'}");
  });
});
