import { apiFetch } from '../lib/apiClient';

export type OpenAIChatMessage = { role: string; content: string; [key: string]: any };
export type OpenAITool = {
  name: string;
  description: string;
  inputSchema: { type: 'object'; properties: Record<string, any>; required?: string[] };
};

type OpenAIResponseItem = {
  type?: string;
  name?: string;
  call_id?: string;
  arguments?: string;
  content?: Array<{ type?: string; text?: string }>;
  [key: string]: any;
};

function responseText(payload: any): string {
  if (typeof payload?.output_text === 'string') return payload.output_text.trim();
  const chunks: string[] = [];
  for (const item of payload?.output || []) {
    if (item?.type !== 'message' || !Array.isArray(item.content)) continue;
    for (const part of item.content) {
      if (part?.type === 'output_text' && typeof part.text === 'string') chunks.push(part.text);
    }
  }
  return chunks.join('\n').trim();
}

/**
 * OpenAI Responses API adapter. GPT-6.3 Astra requires Responses for
 * function calling. Credentials are supplied per authenticated workspace
 * by the server and are never read from browser storage.
 */
export async function callOpenAIWithTools(args: {
  apiKey: string;
  messages: OpenAIChatMessage[];
  tools?: OpenAITool[];
  execute?: (name: string, input: Record<string, any>) => Promise<any>;
  model?: string;
}): Promise<{ text: string; toolCalls: Array<{ name: string; result: any }>; model: string }> {
  const apiKey = args.apiKey?.trim();
  if (!apiKey) throw new Error('OpenAI API key is not configured.');
  const model = args.model || process.env.HAL_OPENAI_MODEL || 'gpt-6.3-astra';
  const input: any[] = args.messages.map(message => ({
    role: message.role,
    content: message.content
  }));
  const tools = (args.tools || []).map(tool => ({
    type: 'function',
    name: tool.name,
    description: tool.description,
    parameters: tool.inputSchema,
    strict: false
  }));
  const toolCalls: Array<{ name: string; result: any }> = [];
  const deadline = AbortSignal.timeout(45_000);

  for (let round = 0; round < 4; round += 1) {
    let response: Response;
    try {
      response = await apiFetch('https://api.openai.com/v1/responses', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`
        },
        signal: deadline,
        body: JSON.stringify({
          model,
          input,
          ...(tools.length && args.execute ? { tools, tool_choice: 'auto' } : {})
        })
      });
    } catch (error) {
      if (toolCalls.length) {
        return {
          text: 'OpenAI connection ended after HAL tool execution. Review Work Queue and Work History; HAL did not retry completed actions.',
          toolCalls,
          model
        };
      }
      throw error;
    }

    if (!response.ok) {
      const detail = (await response.text()).slice(0, 500);
      if (toolCalls.length) {
        return {
          text: 'OpenAI returned an error after HAL tool execution. Review Work Queue and Work History; completed actions were not repeated.',
          toolCalls,
          model
        };
      }
      throw new Error(`OpenAI Responses API failed (${response.status}): ${detail}`);
    }

    let payload: any;
    try {
      payload = await response.json();
    } catch (error) {
      if (toolCalls.length) {
        return {
          text: 'OpenAI returned an unreadable response after HAL tool execution. Review Work Queue and Work History; completed actions were not repeated.',
          toolCalls,
          model
        };
      }
      throw error;
    }
    const output = Array.isArray(payload.output) ? payload.output as OpenAIResponseItem[] : [];
    const calls = output.filter(item => item?.type === 'function_call').slice(0, 4);

    if (!calls.length || !args.execute) {
      const text = responseText(payload);
      if (!text && toolCalls.length === 0) throw new Error('OpenAI returned an empty response.');
      return { text, toolCalls, model: payload.model || model };
    }

    // Responses API requires the complete returned output items to be supplied
    // again before their corresponding function_call_output items.
    input.push(...output);
    for (const call of calls) {
      const name = call.name;
      const callId = call.call_id;
      if (typeof name !== 'string' || typeof callId !== 'string') continue;
      let params: Record<string, any> = {};
      try {
        const parsed = JSON.parse(call.arguments || '{}');
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) params = parsed;
      } catch {
        params = {};
      }

      let result: any;
      try {
        result = await args.execute(name, params);
      } catch (error: any) {
        result = { success: false, error: String(error?.message || 'HAL tool execution failed.').slice(0, 500) };
      }
      toolCalls.push({ name, result });
      input.push({
        type: 'function_call_output',
        call_id: callId,
        output: JSON.stringify(result ?? null).slice(0, 12_000)
      });
    }
  }

  return {
    text: toolCalls.length
      ? 'HAL processed the approved tool calls but reached the OpenAI response-round limit. Review Work Queue and Work History for each result.'
      : '',
    toolCalls,
    model
  };
}

export async function callOpenAI(apiKey: string, prompt: string): Promise<string> {
  const result = await callOpenAIWithTools({
    apiKey,
    messages: [{ role: 'user', content: prompt }]
  });
  if (!result.text.trim()) throw new Error('OpenAI returned an empty health-check response.');
  return result.text;
}
