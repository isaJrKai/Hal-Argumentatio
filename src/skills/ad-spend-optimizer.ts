import { Skill } from './types';
import { ToolUnavailableError } from './errors';
import { generateResponse } from '../services/nemotron';

export const adSpendOptimizerSkill: Skill = {
  id: 'ad_spend_optimizer',
  name: 'Ad Spend & ROI Optimizer',
  description: "Evaluates marketing acquisition costs (CPL), budget allocations, and models a 90-day ROI projection using NEMOTRON.",
  category: 'forecast',
  icon: 'TrendingUp',
  inputs: [
    {
      name: 'monthlyBudget',
      label: 'Monthly Ad Spend ($)',
      type: 'number',
      required: true,
      defaultValue: 1500,
    },
    {
      name: 'costPerLead',
      label: 'Current Cost Per Lead ($)',
      type: 'number',
      required: true,
      defaultValue: 75,
    },
    {
      name: 'conversionRate',
      label: 'Lead-to-Job Conversion (%)',
      type: 'number',
      required: true,
      defaultValue: 15,
    },
    {
      name: 'averageContractValue',
      label: 'Average Job Value ($)',
      type: 'number',
      required: true,
      defaultValue: 1200,
    }
  ],
  execute: async (inputs, contractorId) => {
    const monthlyBudget = Number(inputs.monthlyBudget || 1500);
    const costPerLead = Number(inputs.costPerLead || 75);
    const conversionRate = Number(inputs.conversionRate || 15) / 100;
    const averageContractValue = Number(inputs.averageContractValue || 1200);

    // Calculate baseline math
    const expectedLeads = Math.floor(monthlyBudget / costPerLead);
    const expectedJobs = Math.floor(expectedLeads * conversionRate);
    const grossRevenue = expectedJobs * averageContractValue;
    const adSpendRoi = monthlyBudget > 0 ? (grossRevenue - monthlyBudget) / monthlyBudget : 0;

    const systemPrompt = `You are HAL, the premier Financial and Marketing Analytics Optimizer. 
You generate Swiss-style, objective, highly precise cost-efficiency recommendations. No fluff, no exclamation marks.`;

    const userPrompt = `Analyze the following performance metrics and write a highly analytical budget-optimization report:
- Monthly Budget: $${monthlyBudget}
- Cost Per Lead (CPL): $${costPerLead}
- Lead-to-Job Conversion Rate: ${(conversionRate * 100).toFixed(1)}%
- Average Job Value: $${averageContractValue}
- Generated Leads: ${expectedLeads}
- Converted Jobs: ${expectedJobs}
- Gross Revenue Projection: $${grossRevenue}
- Net ROI Factor: ${(adSpendRoi * 100).toFixed(1)}%

Please compile the report following this strict structure:
1. COST ACCRUAL ASSESSMENT: Evaluate if the current CPL of $${costPerLead} is healthy for their industry niche, and outline conversion-funnel bottlenecks.
2. OPTIMAL RE-ALLOCATION RATIOS: Recommend a split of the budget between Google Local Services Ads (LSA), standard Google Search Ads, and organic SEO.
3. 90-DAY FORECAST MATRIX: A Markdown table demonstrating expected leads, jobs, and ROI improvements if conversion rate is increased by 5%.`;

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
      monthlyBudget,
      costPerLead,
      conversionRate,
      averageContractValue,
      grossRevenue,
      report: reportText,
      executedAt: new Date().toISOString()
    };
  }
};
