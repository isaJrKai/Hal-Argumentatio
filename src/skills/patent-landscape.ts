import { Skill } from './types';
import { ToolUnavailableError } from './errors';
import { generateResponse } from '../services/nemotron';

export const patentLandscapeSkill: Skill = {
  id: 'patent_landscape',
  name: 'IP, Patent & Trademark Landscape Auditor',
  description: 'Audits trademark registry databases, analyzes patent portfolios, and maps regulatory compliance barriers for new business brands or local products.',
  category: 'seo', // Maps nicely under SEO/Semantic Category
  icon: 'Globe',
  inputs: [
    {
      name: 'proposedBrand',
      label: 'Proposed Brand / Product Name',
      type: 'string',
      required: true,
      defaultValue: '',
    },
    {
      name: 'industrySector',
      label: 'Industry / Product Sector',
      type: 'string',
      required: true,
      defaultValue: 'SaaS Software',
    }
  ],
  execute: async (inputs, contractorId) => {
    const { proposedBrand, industrySector } = inputs;
    if (!proposedBrand) {
      throw new Error('Proposed Brand Name is required for IP Landscape Audit');
    }

    const systemPrompt = `You are HAL, Chief intellectual Property & Regulatory Compliance Counsel. 
Your tone is clinical, meticulous, and legally robust. Use high-density bullet points and precise legal risk tiers.`;

    const userPrompt = `Audit the intellectual property landscape for the proposed concept:
- Proposed Brand: ${proposedBrand}
- Industry Sector: ${industrySector}

Generate an IP Clearance Dossier:
1. TRADEMARK SEARCH ANALYSIS: Audit major trademark systems (USPTO, WIPO) for phonetically or semantically similar marks in matching international classes.
2. PATENT FILING LANDSCAPE: Map active patent portfolios, competitive overlaps, or high-risk claims in the specified tech space.
3. REGULATORY COMPLIANCE AND LICENSING: List state/federal licensing, FCC/FDA, data privacy (GDPR/CCPA), or certifications required.
4. INTELLECTUAL PROPERTY ACTION PLAN: 3 strategic steps to clear, register, and safeguard the brand.`;

    let reportText = '';

    try {
      reportText = await generateResponse(
        userPrompt,
        systemPrompt,
        0.15
      );
    } catch (error) {
      throw new ToolUnavailableError('configured AI provider', error instanceof Error ? error.message : 'Provider request failed.');
    }

    if (reportText.trim().length === 0) {
      throw new ToolUnavailableError('configured AI provider', 'Provider returned an empty response.');
    }

    return {
      success: true,
      proposedBrand,
      industrySector,
      report: reportText,
      executedAt: new Date().toISOString()
    };
  }
};
