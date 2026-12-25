import { Skill } from './types';
import { ToolUnavailableError } from './errors';
import { generateResponse } from '../services/nemotron';

export const seoSchemaGeneratorSkill: Skill = {
  id: 'seo_schema_generator',
  name: 'Local SEO Schema Generator',
  description: "Generates structured JSON-LD LocalBusiness Schema markup to enhance local Google Maps and search rankings using NEMOTRON.",
  category: 'seo',
  icon: 'Search',
  inputs: [
    {
      name: 'businessName',
      label: 'Business Name',
      type: 'string',
      required: true,
      defaultValue: '',
    },
    {
      name: 'serviceType',
      label: 'Business Category / Niche',
      type: 'string',
      required: true,
      defaultValue: 'Plumbing',
    },
    {
      name: 'city',
      label: 'Target Location (City, State)',
      type: 'string',
      required: true,
      defaultValue: '',
    },
    {
      name: 'phone',
      label: 'Business Telephone',
      type: 'string',
      required: false,
      defaultValue: '',
    }
  ],
  execute: async (inputs, contractorId) => {
    const { businessName, serviceType, city, phone } = inputs;
    if (!businessName || !serviceType || !city) {
      throw new Error('Business Name, Category, and Target Location are required');
    }



    const systemPrompt = `You are HAL, the expert Search Engine Optimization Architect. 
Your goal is to output valid JSON-LD LocalBusiness schema, followed by precise, Swiss-style directives on how and where to inject it.`;

    const userPrompt = `Compile a fully functional, schema-validated LocalBusiness JSON-LD block and optimization directives for:
- Business Name: ${businessName}
- Category: ${serviceType}
- Target City: ${city}
- Telephone: ${phone || 'N/A'}

Your report must follow this strict structure:
1. SCHEMA.ORG MARKUP: A code block containing the exact JSON-LD markup.
2. RELEVANCY REASONING: Explain how adding this structured data improves their local Google Maps "bento-box" ranking position.
3. INJECTION DIRECTIVES: Step-by-step instructions for placing this code in their website header (CMS platforms like WordPress, Wix, or custom HTML).`;

    let reportText = '';

    try {
      reportText = await generateResponse(
        userPrompt,
        systemPrompt,
        0.1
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
      serviceType,
      city,
      report: reportText,
      executedAt: new Date().toISOString()
    };
  }
};
