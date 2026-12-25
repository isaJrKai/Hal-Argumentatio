import { Skill } from './types';
import { ToolUnavailableError } from './errors';
import { generateResponse } from '../services/nemotron';

export const verifiedLeadListsSkill: Skill = {
  id: 'verified_lead_lists',
  name: 'Verified Lead List Packager',
  description: "Scopes, builds, verifies, and packages high-intent business contact lists (enriched with review count, ad status, and web presence) to sell as a data product using NEMOTRON.",
  category: 'research',
  icon: 'Database',
  inputs: [
    {
      name: 'niche',
      label: 'Target Niche',
      type: 'string',
      required: true,
      defaultValue: 'Plumbing & Drainage Contractors',
    },
    {
      name: 'geography',
      label: 'Geography / Target Cities',
      type: 'string',
      required: true,
      defaultValue: 'Fredericton, New Brunswick',
    },
    {
      name: 'verificationSources',
      label: 'Verification Sources',
      type: 'string',
      required: true,
      defaultValue: 'Google Business Profile, BBB, Yelp, Chamber of Commerce, Company Websites',
    },
    {
      name: 'enrichmentSignals',
      label: 'Enrichment Signals (e.g. Review count, ad status)',
      type: 'string',
      required: true,
      defaultValue: 'Review count, Google Ads active status, website speed, years in business',
    },
    {
      name: 'pricingStrategy',
      label: 'Product Packaging & Pricing (e.g. $149/city pack)',
      type: 'string',
      required: true,
      defaultValue: '$199 per city/niche combo, recurring list updates at $49/month',
    }
  ],
  execute: async (inputs, contractorId) => {
    const { niche, geography, verificationSources, enrichmentSignals, pricingStrategy } = inputs;
    if (!niche || !geography) {
      throw new Error('Target Niche and Geography are required to package verified lead lists.');
    }



    const systemPrompt = `You are HAL, the premier AI Business Operating Intelligence system.
Your operational guidance is Swiss-style, objective, highly professional, precise, confident, and free of fluff or conversational filler.
You are scoping a data business under the "Verified Lead Lists" model.`;

    const userPrompt = `Generate a highly detailed operational guide and product scoping document for packaging and selling a verified lead list.

INPUT CONSTANTS:
- Target Niche: ${niche}
- Geography: ${geography}
- Sourced directories / verification sites: ${verificationSources}
- Signals tracked & enriched: ${enrichmentSignals}
- Distribution / Pricing strategy: ${pricingStrategy}

YOUR PLAN MUST STRICTLY INCORPORATE AND EXPAND UPON THESE CORE PRINCIPLES:
1. **Verification Before Inclusion (Non-Negotiable)**: Define the rigorous verification workflow to guarantee zero guessed or fabricated emails/phones. Explain how to document verification dates and live sources.
2. **Deep Enrichment and Signal Tracking**: Detail how the signals (${enrichmentSignals}) raise the list value above cheap web scrapes, enabling high-value tiering.
3. **Territory Multi-Tier Lead Scoring**: Apply a precise Tier A/B/C tiering model for this niche and geography to save buyers hours of sorting.
4. **Data Privacy and Maintenance Cadence**: Detail guidelines for respecting CAN-SPAM, GDPR, or CASL (since it is Canada-based if New Brunswick), and how the update frequency (${pricingStrategy}) protects client outreach reputation.
5. **A Sample Enriched List Table**: Present a mock-up of 3 sample records for "${niche}" in "${geography}" based on real directories, showing exactly how verified data, source URLs, and enrichment signals must be structured in the final delivery sheet.

Format your output in beautifully clean, highly professional, hierarchical Markdown. Deliver immediate, actionable directives.`;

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
      niche,
      geography,
      verificationSources,
      enrichmentSignals,
      pricingStrategy,
      report: reportText,
      executedAt: new Date().toISOString()
    };
  }
};
