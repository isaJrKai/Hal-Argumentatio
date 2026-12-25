import { Skill } from './types';
import { ToolUnavailableError } from './errors';
import { generateResponse } from '../services/nemotron';

export const reviewBoosterSkill: Skill = {
  id: 'review_booster',
  name: 'Reputation & Review Booster',
  description: "Constructs highly persuasive customer outreach sequences optimized for securing 5-star Google ratings using NEMOTRON.",
  category: 'outreach',
  icon: 'Mail',
  inputs: [
    {
      name: 'clientName',
      label: 'Client Name',
      type: 'string',
      required: true,
      defaultValue: '',
    },
    {
      name: 'servicePerformed',
      label: 'Service Performed',
      type: 'string',
      required: true,
      defaultValue: 'A/C Repair',
    },
    {
      name: 'channel',
      label: 'Outreach Channel',
      type: 'select',
      required: true,
      options: ['SMS (Short Message)', 'Email (Detailed)'],
      defaultValue: 'SMS (Short Message)',
    }
  ],
  execute: async (inputs, contractorId) => {
    const { clientName, servicePerformed, channel } = inputs;
    if (!clientName || !servicePerformed) {
      throw new Error('Client Name and Service Performed are required inputs.');
    }



    const systemPrompt = `You are HAL, the expert Customer Relations and Reputation Strategist. 
You write extremely professional, direct, conversion-optimized review request scripts. No exclamation marks, no desperate filler.`;

    const userPrompt = `Draft a review-acquisition script for a homeowner customer:
- Client Name: ${clientName}
- Service Performed: ${servicePerformed}
- Outreach Medium: ${channel}

Structure the output as follows:
1. COGNITIVE REASONING: Explain why this specific script layout minimizes friction and maximizes follow-through rates.
2. OUTREACH TEMPLATE: The exact message copy ready for SMS or Email dispatch.
3. CONVERSION BEST PRACTICES: 3 concrete action-points to implement when prompting homeowners for Google feedback.`;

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
      clientName,
      servicePerformed,
      channel,
      report: reportText,
      executedAt: new Date().toISOString()
    };
  }
};
