import { apiFetch } from '../lib/apiClient';

export type OpenAIChatMessage = { role: string; content: string; [key: string]: any };
export type OpenAITool = {
  name: string;
  description: string;
  inputSchema: { type: 'object'; properties: Record<string, any>; required?: string[] };
};

/**
 * OpenAI Chat Completions adapter. Credentials are supplied per authenticated
 * workspace by the server and are never read from browser storage.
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
  const messages: OpenAIChatMessage[] = args.messages.map(message => ({ ...message }));
  const tools = (args.tools || []).map(tool => ({
    type: 'function',
    function: {
      name: tool.name,
      description: tool.description,
      parameters: tool.inputSchema
    }
  }));
  const toolCalls: Array<{ name: string; result: any }> = [];
  const deadline = AbortSignal.timeout(45_000);

  for (let round = 0; round < 4; round += 1) {
    let response: Response;
    try {
      response = await apiFetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`
        },
        signal: deadline,
        body: JSON.stringify({
          model,
          messages,
          stream: false,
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
      throw new Error(`OpenAI Chat Completions failed (${response.status}): ${detail}`);
    }

    const payload: any = await response.json();
    const assistant = payload.choices?.[0]?.message;
    if (!assistant) throw new Error('OpenAI returned no assistant message.');
    const calls = Array.isArray(assistant.tool_calls) ? assistant.tool_calls.slice(0, 4) : [];

    if (!calls.length || !args.execute) {
      const text = typeof assistant.content === 'string' ? assistant.content.trim() : '';
      if (!text && toolCalls.length === 0) throw new Error('OpenAI returned an empty response.');
      return { text, toolCalls, model: payload.model || model };
    }

    messages.push(assistant);
    for (const call of calls) {
      const name = call.function?.name;
      const callId = call.id;
      if (typeof name !== 'string' || typeof callId !== 'string') continue;
      let input: Record<string, any> = {};
      try {
        const parsed = JSON.parse(call.function?.arguments || '{}');
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) input = parsed;
      } catch {
        input = {};
      }
      let result: any;
      try {
        result = await args.execute(name, input);
      } catch (error: any) {
        result = { success: false, error: String(error?.message || 'HAL tool execution failed.').slice(0, 500) };
      }
      toolCalls.push({ name, result });
      messages.push({
        role: 'tool',
        tool_call_id: callId,
        content: JSON.stringify(result ?? null).slice(0, 12_000)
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
