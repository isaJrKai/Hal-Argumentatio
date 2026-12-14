import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../../src/lib/gemini.ts', import.meta.url), 'utf8');
const configStart = source.indexOf('const config: any = {');
const configEnd = source.indexOf('\n        };', configStart);
const geminiConfig = source.slice(configStart, configEnd);

describe('Gemini 3.8 Flash runtime compatibility', () => {
  it('does not send unsupported sampling parameters to Gemini 3.8 Flash', () => {
    expect(configStart).toBeGreaterThanOrEqual(0);
    expect(configEnd).toBeGreaterThan(configStart);
    expect(geminiConfig).not.toMatch(/\btemperature\s*:/);
    expect(geminiConfig).not.toMatch(/\btop_p\s*:/);
    expect(geminiConfig).not.toMatch(/\btop_k\s*:/);
  });

  it('does not retry grounding after a HAL tool has executed', () => {
    expect(source).toContain('if (usedGrounding && !toolCalls.length)');
  });

  it('returns durable tool results before attempting the Nemotron fallback', () => {
    const providerStart = source.indexOf("if (activeAI === 'gemini' || activeAI === 'dual')");
    const fallbackStart = source.indexOf('// Fallback to NVIDIA Nemotron', providerStart);
    const providerBlock = source.slice(providerStart, fallbackStart);
    const receiptGuard = providerBlock.indexOf('if (toolCalls.length) {');
    const nemotronFallback = providerBlock.indexOf('trying Nemotron fallback');
    expect(providerStart).toBeGreaterThanOrEqual(0);
    expect(fallbackStart).toBeGreaterThan(providerStart);
    expect(receiptGuard).toBeGreaterThanOrEqual(0);
    expect(nemotronFallback).toBeGreaterThan(receiptGuard);
  });
});
