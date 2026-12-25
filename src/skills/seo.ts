import { Skill } from './types';
import { ToolUnavailableError } from './errors';
import { generateResponse } from '../services/nemotron';

export const seoSkill: Skill = {
  id: 'seo_analytics',
  name: 'SEO & Keyword Stratagems',
  description: "Evaluates localized keyword gaps, competitor search real estate, and drafts a geo-targeted landing page structure using NEMOTRON.",
  category: 'seo',
  icon: 'TrendingUp',
  inputs: [
    {
      name: 'businessName',
      label: 'Business Name',
      type: 'string',
      required: true,
      defaultValue: '',
    },
    {
      name: 'websiteUrl',
      label: 'Website URL',
      type: 'string',
      required: true,
      defaultValue: '',
    },
    {
      name: 'niche',
      label: 'Niche Service',
      type: 'string',
      required: true,
      defaultValue: '',
    },
    {
      name: 'city',
      label: 'Target City',
      type: 'string',
      required: true,
      defaultValue: '',
    }
  ],
  execute: async (inputs, contractorId) => {
    const { businessName, websiteUrl, niche, city } = inputs;
    if (!businessName || !niche || !city) {
      throw new Error('Business Name, Niche, and Target City are required for SEO Stratagems');
    }

    const systemPrompt = `You are HAL, the core SEO Intelligence Auditor of HALBiz.
Generate highly specific, localized search engine optimization plans. Skip general advice, intro/outro paragraphs, or marketing fluff.
Format all findings as direct, engineering-grade strategic assessments.`;

    const userPrompt = `Create a localized SEO strategy for:
Business Name: ${businessName}
Website: ${websiteUrl || 'No current website'}
Niche: ${niche}
City: ${city}

Your plan MUST outline:
1. TARGET LOCAL KEYWORDS: Provide 3 high-intent geo-targeted search phrases (e.g. "${niche} repair ${city}") with estimated search volumes and difficulty index.
2. COMPETITIVE SEARCH GAP: Analyze what competitors occupying the top-3 Google spots are doing (e.g. local backlinks, domain authority) and where ${businessName} falls short.
3. SITE STRUCTURE RECOMMENDATION: Recommend a clean folder URL structure (e.g., /services/${niche}-${city}) to capture suburban and neighboring traffic.

Format your output in clean Markdown.`;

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
      businessName,
      city,
      niche,
      report: reportText,
      compiledAt: new Date().toISOString()
    };
  }
};
