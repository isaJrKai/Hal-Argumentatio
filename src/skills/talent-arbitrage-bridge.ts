import { Skill } from './types';
import { ToolUnavailableError } from './errors';
import { generateResponse } from '../services/nemotron';

export const talentArbitrageBridgeSkill: Skill = {
  id: 'talent_arbitrage_bridge',
  name: 'Talent Arbitrage & Bridge Scoper',
  description: "Frames a high-trust, managed matchmaking business model bridging affordable remote workers (e.g. East Africa) with small businesses overseas using NEMOTRON.",
  category: 'general',
  icon: 'Cpu',
  inputs: [
    {
      name: 'serviceCategory',
      label: 'Service Category (e.g. Bookkeeping, VA, customer chat)',
      type: 'string',
      required: true,
      defaultValue: 'Bookkeeping Data Entry',
    },
    {
      name: 'talentLocation',
      label: 'Talent Location / Region',
      type: 'string',
      required: true,
      defaultValue: 'Uganda / East Africa',
    },
    {
      name: 'targetOverseasMarket',
      label: 'Target Overseas Market',
      type: 'string',
      required: true,
      defaultValue: 'North America',
    },
    {
      name: 'pricingMarkupPercent',
      label: 'Managed Markup % (e.g. 50)',
      type: 'string',
      required: true,
      defaultValue: '50',
    },
    {
      name: 'riskMitigationOffer',
      label: 'Low-Risk Hook / Pilot Offer',
      type: 'string',
      required: true,
      defaultValue: 'A 1-week/10-hour trial task before commit',
    }
  ],
  execute: async (inputs, contractorId) => {
    const { serviceCategory, talentLocation, targetOverseasMarket, pricingMarkupPercent, riskMitigationOffer } = inputs;
    if (!serviceCategory) {
      throw new Error('Service Category is required to evaluate arbitrage scope.');
    }



    const systemPrompt = `You are HAL, the premier AI Business Operating Intelligence system.
Your operational guidance is Swiss-style, objective, highly professional, precise, confident, and free of fluff or conversational filler.
You are scoping a business under the "Talent Arbitrage & Bridge" model.`;

    const userPrompt = `Generate a comprehensive, high-fidelity business scope and operational plan for a managed Talent Arbitrage/Placement business matching skilled remote workers with international clients.

INPUT CONSTANTS:
- Narrow Service Category: ${serviceCategory}
- Talent Sourcing Region: ${talentLocation}
- Target Overseas Client Market: ${targetOverseasMarket}
- Target Pricing Markup: ${pricingMarkupPercent}% markup over talent pay
- Low-Risk Trust Hook: ${riskMitigationOffer}

YOUR PLAN MUST STRICTLY INCORPORATE AND EXPAND UPON THESE FIVE CORE PRINCIPLES:
1. **Narrow Service Selection**: Validate why "${serviceCategory}" is easier to vet, scale, and pitch than generalized virtual assistance. Define the exact deliverables.
2. **Quality Control & Vetting Protocol**: Outline a rigorous vetting sequence (test task, communication check, trial duration) specifically tailored for candidates in ${talentLocation}.
3. **The Managed Service Trust Bridge**: Detail how to pitch "quality control and active accountability" to buyers in ${targetOverseasMarket} who are fearful of offshore outsourcing. Contrast this with standard self-serve freelance marketplaces.
4. **Unit Economics & Spread Strategy**: Analyze the pricing spreads. E.g., if local talent is compensated fairly at $X/hour, how the ${pricingMarkupPercent}% markup defines the final client fee of $Y/hour, demonstrating a sustainable wage for talent while maintaining premium positioning.
5. **Mitigating Perceived Buyer Risk**: Elaborate on how to deploy "${riskMitigationOffer}" as the primary conversion hook to remove any risk for a new overseas client.

Format your output in beautifully clean, highly professional, hierarchical Markdown. Deliver immediate, actionable directives.`;

    let reportText = '';

    try {
      reportText = await generateResponse(
        userPrompt,
        systemPrompt,
        0.25
      );
    } catch (error) {
      throw new ToolUnavailableError('configured AI provider', error instanceof Error ? error.message : 'Provider request failed.');
    }

    if (reportText.trim().length === 0) {
      throw new ToolUnavailableError('configured AI provider', 'Provider returned an empty response.');
    }

    return {
      success: true,
      serviceCategory,
      talentLocation,
      targetOverseasMarket,
      pricingMarkupPercent,
      riskMitigationOffer,
      report: reportText,
      executedAt: new Date().toISOString()
    };
  }
};
