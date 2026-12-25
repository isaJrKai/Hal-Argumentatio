import { Skill } from './types';
import { ToolUnavailableError } from './errors';
import { generateResponse } from '../services/nemotron';

export const outreachSkill: Skill = {
  id: 'outreach',
  name: 'Outbound Strategy & Copywriter',
  description: "Generates hyper-personalized outbound outreach strategies, email templates, cold scripts, and objection handling matrices tailored to a lead’s weaknesses using NEMOTRON.",
  category: 'outreach',
  icon: 'Mail',
  inputs: [
    {
      name: 'businessName',
      label: 'Business Name',
      type: 'string',
      required: true,
      defaultValue: '',
    },
    {
      name: 'ownerName',
      label: 'Owner Name',
      type: 'string',
      required: false,
      defaultValue: 'Owner',
    },
    {
      name: 'city',
      label: 'City',
      type: 'string',
      required: true,
      defaultValue: '',
    },
    {
      name: 'serviceType',
      label: 'Service Type / Niche',
      type: 'string',
      required: true,
      defaultValue: '',
    },
    {
      name: 'weaknesses',
      label: 'Digital Weaknesses',
      type: 'string',
      required: false,
      defaultValue: 'Slow mobile page load speed, no call-to-actions, missing SSL security.',
    },
    {
      name: 'channel',
      label: 'Outreach Channel',
      type: 'select',
      required: true,
      options: ['Email', 'Cold Call', 'Combined Omnichannel'],
      defaultValue: 'Email',
    }
  ],
  execute: async (inputs, contractorId) => {
    const { businessName, ownerName, city, serviceType, weaknesses, channel } = inputs;
    if (!businessName || !city || !serviceType) {
      throw new Error('Business Name, City, and Service Type are required.');
    }



    const systemPrompt = `You are HAL, the core Outreach & Communication Agent of HALBiz.
Your objective is to craft hyper-personalized, non-spammy, highly professional cold-outreach templates and scripts. 
You speak directly, offering heavy value first. Do not use generic corporate language, exclamation marks, or greetings like "I hope this email finds you well."`;

    const userPrompt = `Generate a comprehensive outbound campaign plan for:
Business: ${businessName}
Owner Name: ${ownerName || 'Owner'}
Location: ${city}
Niche: ${serviceType}
Identified Weaknesses: ${weaknesses || 'General web speed and CTA issues'}
Outreach Channel Mode: ${channel}

Include these distinct sections in your output:
1. CAMPAIGN ANGLE & HOOK: A short rationale of why this angle works (under 3 sentences).
2. OUTBOUND TEMPLATE / SCRIPT:
   - If channel is "Email", write a short, highly persuasive email (including a strong, direct Subject Line). Keep it under 150 words.
   - If channel is "Cold Call", write an interactive, conversational call script with an elegant elevator pitch and transition hook.
   - If "Combined Omnichannel", provide both a quick touchpoint LinkedIn message and an email.
3. OBJECTION HANDLING MATRIX: Provide 2 common objections the business owner might raise (e.g. "We have enough work", "I already have a web guy") and exactly how to dismantle them professionally.

Format your response in clean Markdown.`;

    let reportText = '';

    try {
      reportText = await generateResponse(
        userPrompt,
        systemPrompt,
        0.3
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
      ownerName,
      channel,
      report: reportText,
      generatedAt: new Date().toISOString()
    };
  }
};
