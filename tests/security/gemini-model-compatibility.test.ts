import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const source = readFileSync(new URL('../../src/lib/gemini.ts', import.meta.url), 'utf8');
const nemotronService = readFileSync(new URL('../../src/services/nemotron.ts', import.meta.url), 'utf8');
const landingGenerator = readFileSync(new URL('../../src/services/landingGenerator.ts', import.meta.url), 'utf8');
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
    expect(source).not.toMatch(/\btemperature\s*[:,]/);
    expect(source).not.toMatch(/\btop_p\s*:/);
    expect(source).not.toMatch(/\btop_k\s*:/);
    const callGeminiStart = nemotronService.indexOf('export async function callGemini(');
    const callGeminiEnd = nemotronService.indexOf('/**\n * Dual-Drive Co-Synthesis', callGeminiStart);
    expect(callGeminiStart).toBeGreaterThanOrEqual(0);
    expect(callGeminiEnd).toBeGreaterThan(callGeminiStart);
    expect(nemotronService.slice(callGeminiStart, callGeminiEnd)).not.toMatch(/\btemperature\s*:/);
    expect(landingGenerator).not.toMatch(/\btemperature\s*:/);
  });

  it('validates every Gemini function-call ID before executing any tool and echoes it in responses', () => {
    const helperStart = source.indexOf('for (let round = 0; round < 5 && response?.functionCalls?.length; round += 1)');
    const helperPreflight = source.indexOf('for (const call of response.functionCalls)', helperStart);
    const helperExecute = source.indexOf('result = await execute(call.name', helperStart);
    const mainStart = source.indexOf('while (response?.functionCalls?.length && toolRuntime && round < 5)');
    const mainPreflight = source.indexOf('for (const call of calls)', mainStart);
    const mainExecute = source.indexOf('result = await toolRuntime.execute(call.name', mainStart);

    expect(helperStart).toBeGreaterThanOrEqual(0);
    expect(helperPreflight).toBeGreaterThan(helperStart);
    expect(helperExecute).toBeGreaterThan(helperPreflight);
    expect(mainStart).toBeGreaterThanOrEqual(0);
    expect(mainPreflight).toBeGreaterThan(mainStart);
    expect(mainExecute).toBeGreaterThan(mainPreflight);
    expect(source.match(/typeof call\.id !== 'string' \|\| !call\.id\.trim\(\)/g)).toHaveLength(2);
    expect(source).toContain('id: call.id,');
    expect(source).toContain('no tools were executed.');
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
