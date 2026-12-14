/**
 * OpenAI Chat Completions adapter for HAL.
 *
 * The tenant API key is supplied by authenticated server code. Model selection
 * is deployment configuration (HAL_OPENAI_MODEL), not model-controlled input.
 * Tools are always the server's registered HAL capabilities.
 */
export interface OpenAIChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_call_id?: string;
  tool_calls?: Array<{
    id: string;
    type: 'function';
    function: { name: string; arguments: string };
  }>;
}

export interface OpenAIToolDefinition {
  name: string;
  description: string;
  inputSchema: { type: 'object'; properties: Record<string, any>; required?: string[] };
}

export async function callOpenAIWithTools(args: {
  apiKey: string;
  model?: string;
  messages: OpenAIChatMessage[];
  tools?: OpenAIToolDefinition[];
  execute?: (name: string, input: Record<string, any>) => Promise<any>;
}): Promise<{ text: string; toolCalls: Array<{ name: string; result: any }>; model: string }> {
  const model = args.model || process.env.HAL_OPENAI_MODEL;
  if (!args.apiKey) throw new Error('A tenant OpenAI API key is required.');
  if (!model || !model.trim()) throw new Error('HAL_OPENAI_MODEL must be configured before OpenAI can be used.');
  const tools = (args.tools || []).map(tool => ({
    type: 'function',
    function: {
      name: tool.name,
      description: tool.description,
      parameters: tool.inputSchema
    }
  }));
  const messages: OpenAIChatMessage[] = args.messages.map(message => ({ ...message }));
  const toolCalls: Array<{ name: string; result: any }> = [];
  const deadline = AbortSignal.timeout(45_000);

  for (let round = 0; round < 5; round += 1) {
    let response: Response;
    try {
      response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${args.apiKey}`,
          'Content-Type': 'application/json'
        },
        signal: deadline,
        body: JSON.stringify({
          model,
          messages,
          temperature: 0.3,
          ...(tools.length && args.execute ? { tools, tool_choice: 'auto' } : {})
        })
      });
    } catch (error) {
      // Never switch providers after a tool may have run. That could duplicate
      // an external action if the model request failed after the receipt.
      if (toolCalls.length) {
        return {
          text: 'OpenAI connection ended after HAL tool execution. Review each recorded result in Work Queue and Work History; HAL did not retry those actions.',
          toolCalls,
          model
        };
      }
      throw error;
    }

    if (!response.ok) {
      const status = response.status;
      if (toolCalls.length) {
        return {
          text: 'OpenAI returned an error after HAL tool execution. Review each recorded result in Work Queue and Work History; HAL did not retry those actions.',
          toolCalls,
          model
        };
      }
      const detail = (await response.text()).slice(0, 400);
      const error = new Error(`OpenAI Chat Completions API failed (HTTP ${status}): ${detail}`);
      (error as any).status = status;
      throw error;
    }

    let payload: any;
    try {
      payload = await response.json();
    } catch {
      if (toolCalls.length) {
        return {
          text: 'OpenAI returned an unreadable response after HAL tool execution. Review each recorded result in Work Queue and Work History; HAL did not retry those actions.',
          toolCalls,
          model
        };
      }
      throw new Error('OpenAI returned an invalid chat completion payload.');
    }
    const reportedModel = typeof payload.model === 'string' ? payload.model : model;
    const choice = payload.choices?.[0];
    const assistantMessage = choice?.message;
    if (!assistantMessage || typeof assistantMessage !== 'object') {
      if (toolCalls.length) {
        return {
          text: 'OpenAI returned an incomplete response after HAL tool execution. Review each recorded result in Work Queue and Work History; HAL did not retry those actions.',
          toolCalls,
          model: reportedModel
        };
      }
      throw new Error('OpenAI returned an invalid chat completion response.');
    }

    const calls = Array.isArray(assistantMessage.tool_calls) ? assistantMessage.tool_calls : [];
    if (calls.length === 0 || !args.execute) {
      const text = typeof assistantMessage.content === 'string' ? assistantMessage.content : '';
      return { text, toolCalls, model: reportedModel };
    }

    const selectedCalls = calls.slice(0, 4);
    messages.push({
      role: 'assistant',
      content: typeof assistantMessage.content === 'string' ? assistantMessage.content : null,
      tool_calls: selectedCalls.map((call: any) => ({
        id: String(call.id || ''),
        type: 'function',
        function: {
          name: String(call.function?.name || ''),
          arguments: String(call.function?.arguments || '{}')
        }
      }))
    });

    for (const call of selectedCalls) {
      const name = call.function?.name;
      const callId = call.id;
      if (typeof name !== 'string' || !name || typeof callId !== 'string' || !callId) continue;

      let result: any;
      try {
        const parsed = JSON.parse(call.function?.arguments || '{}');
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          throw new Error('Tool arguments must be a JSON object.');
        }
        result = await args.execute(name, parsed as Record<string, any>);
      } catch (error: any) {
        result = {
          success: false,
          error: String(error?.message || 'HAL tool execution failed.').slice(0, 500)
        };
      }

      toolCalls.push({ name, result });
      messages.push({
        role: 'tool',
        tool_call_id: callId,
        content: JSON.stringify(result ?? null).slice(0, 12000)
      });
    }
  }

  return {
    text: toolCalls.length
      ? 'HAL processed the available OpenAI tool calls but reached its response-round limit. Review Work History for each recorded result.'
      : '',
    toolCalls,
    model
  };
}
