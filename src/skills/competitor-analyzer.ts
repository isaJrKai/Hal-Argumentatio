import { Skill } from './types';
import { ToolUnavailableError } from './errors';
import { generateResponse } from '../services/nemotron';

export const competitorAnalyzerSkill: Skill = {
  id: 'competitor_analyzer',
  name: 'Local Competitor & Maps Analyzer',
  description: "Audits localized Google Maps pack competitors, identifies reviews deficits, and drafts a market penetration plan using NEMOTRON.",
  category: 'research',
  icon: 'Map',
  inputs: [
    {
      name: 'city',
      label: 'Target Location (City)',
      type: 'string',
      required: true,
      defaultValue: '',
    },
    {
      name: 'niche',
      label: 'Business Niche',
      type: 'string',
      required: true,
      defaultValue: 'Plumber',
    },
    {
      name: 'competitorNames',
      label: 'Direct Competitors (Comma separated)',
      type: 'string',
      required: false,
      defaultValue: 'Roto-Rooter, Benjamin Franklin Plumbing',
    }
  ],
  execute: async (inputs, contractorId) => {
    const { city, niche, competitorNames } = inputs;
    if (!city || !niche) {
      throw new Error('Target Location (City) and Business Niche are required inputs.');
    }



    const systemPrompt = `You are HAL, the premier Local Market Penetration Planner. 
Your analysis is Swiss-style, objective, data-driven, and highly actionable. No fluff or conversational filler.`;

    const userPrompt = `Generate a localized competitor maps pack audit and strategic penetration plan:
- Target Territory: ${city}
- Industry Niche: ${niche}
- Provided Competitor Names: ${competitorNames || 'Unspecified'}

Compile the report following this structure:
1. TERRITORY PENETRATION DIFFICULTY: Map the baseline competition volume in ${city} for ${niche} services and determine if the market is saturated or open.
2. COMPETITIVE DEFICIT MATRIX: Contrast the main visual indicators (Review counts, rating averages, website speed, photo density, and GMB posting activity).
3. MAPS PACK PENETRATION PLAN: A 4-step tactical blueprint on how to secure a top-3 spot in the local maps pack.`;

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
      city,
      niche,
      competitorNames,
      report: reportText,
      executedAt: new Date().toISOString()
    };
  }
};
