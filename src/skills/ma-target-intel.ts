import { Skill } from './types';
import { ToolUnavailableError } from './errors';
import { generateResponse } from '../services/nemotron';

export const maTargetIntelSkill: Skill = {
  id: 'ma_target_intel',
  name: 'M&A Target Intelligence & Valuation',
  description: 'Models valuation metrics (EBITDA multiples, discounted cashflow proxies), synergy potential, and strategic integration plans for local target acquisitions.',
  category: 'forecast',
  icon: 'TrendingUp',
  inputs: [
    {
      name: 'targetCompany',
      label: 'Target Company Name',
      type: 'string',
      required: true,
      defaultValue: '',
    },
    {
      name: 'estimatedRevenue',
      label: 'Estimated Annual Revenue (USD)',
      type: 'number',
      required: true,
      defaultValue: 1500000,
    },
    {
      name: 'industry',
      label: 'Industry Niche',
      type: 'string',
      required: true,
      defaultValue: 'Home Services / HVAC',
    }
  ],
  execute: async (inputs, contractorId) => {
    const { targetCompany, estimatedRevenue, industry } = inputs;
    if (!targetCompany) {
      throw new Error('Target Company Name is required for M&A Intelligence');
    }

    const systemPrompt = `You are HAL, lead Investment and Mergers & Acquisitions Strategy Advisor. 
Your tone is clinical, highly commercial, and mathematically rigorous. Use clear valuation formulas and strategic breakdowns.`;

    const userPrompt = `Build an M&A intelligence and valuation dossier on:
- Target Company: ${targetCompany}
- Estimated Revenue: $${estimatedRevenue.toLocaleString()}
- Industry Niche: ${industry}

Construct the strategic model:
1. VALUATION METHODOLOGY & METRICS: Calculate estimated EBITDA (assuming standard industry margin of 15%), multiple range (e.g. 4.0x - 6.5x), and enterprise value (EV).
2. OPERATIONAL & MARKET SYNERGIES: Highlight cost-savings, customer base overlap, cross-selling, and regional route density optimizations.
3. TRANSACTION RISK MATRIX: List critical M&A deal-breakers (regulatory, contract transition, staff attrition, customer churn).
4. POST-ACQUISITION INTEGRATION ROADMAP: Mapped phases (Day 1, Day 30, Day 90) for full technological and cultural synthesis.`;

    let reportText = '';

    try {
      reportText = await generateResponse(
        userPrompt,
        systemPrompt,
        0.2
      );
    } catch (error) {
      throw new ToolUnavailableError('configured AI provider', error instanceof Error ? error.message : 'Provider request failed.');
    }

    if (reportText.trim().length === 0) {
      throw new ToolUnavailableError('configured AI provider', 'Provider returned an empty response.');
    }

    return {
      success: true,
      targetCompany,
      estimatedRevenue,
      industry,
      report: reportText,
      executedAt: new Date().toISOString()
    };
  }
};
