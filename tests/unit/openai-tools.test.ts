import { afterEach, describe, expect, it, vi } from 'vitest';
import { callOpenAI, callOpenAIWithTools } from '../../src/services/openai';

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' }
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('OpenAI workspace-keyed chat adapter', () => {
  it('uses the supplied workspace key and returns a direct provider response', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse({
      model: 'gpt-6.3-astra',
      output_text: 'HAL_PROVIDER_HEALTH_OK',
      output: [{ type: 'message', role: 'assistant', content: [{ type: 'output_text', text: 'HAL_PROVIDER_HEALTH_OK' }] }]
    }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await callOpenAI('workspace-openai-key', 'Return the health marker.');

    expect(result).toBe('HAL_PROVIDER_HEALTH_OK');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe('Bearer workspace-openai-key');
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.openai.com/v1/responses');
    const payload = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(payload.model).toBe('gpt-6.3-astra');
    expect(payload.input).toEqual([{ role: 'user', content: 'Return the health marker.' }]);
  });

  it('does not invite a fallback provider to repeat tools after OpenAI fails after execution', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse({
        output: [{
          type: 'function_call',
          call_id: 'call_once',
          name: 'hal_get_operational_context',
          arguments: '{}'
        }]
      }))
      .mockResolvedValueOnce(jsonResponse({ error: { message: 'temporary outage' } }, 503));
    vi.stubGlobal('fetch', fetchMock);
    const execute = vi.fn().mockResolvedValue({ success: true, recentTasks: [] });

    const result = await callOpenAIWithTools({
      apiKey: 'workspace-openai-key',
      messages: [{ role: 'user', content: 'Inspect my tasks.' }],
      tools: [{
        name: 'hal_get_operational_context',
        description: 'Read tenant-scoped context.',
        inputSchema: { type: 'object', properties: {} }
      }],
      execute
    });

    expect(execute).toHaveBeenCalledTimes(1);
    expect(result.toolCalls).toHaveLength(1);
    expect(result.text).toContain('completed actions were not repeated');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('executes only server-supplied tools and returns their tool result to OpenAI', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse({
        output: [{
          type: 'function_call',
          call_id: 'call_1',
          name: 'hal_get_operational_context',
          arguments: '{}'
        }]
      }))
      .mockResolvedValueOnce(jsonResponse({
        model: 'gpt-6.3-astra',
        output_text: 'I inspected the workspace.',
        output: [{ type: 'message', role: 'assistant', content: [{ type: 'output_text', text: 'I inspected the workspace.' }] }]
      }));
    vi.stubGlobal('fetch', fetchMock);
    const execute = vi.fn().mockResolvedValue({ success: true, recentTasks: [] });

    const result = await callOpenAIWithTools({
      apiKey: 'workspace-openai-key',
      messages: [{ role: 'user', content: 'Inspect my tasks.' }],
      tools: [{
        name: 'hal_get_operational_context',
        description: 'Read tenant-scoped context.',
        inputSchema: { type: 'object', properties: {} }
      }],
      execute
    });

    expect(execute).toHaveBeenCalledTimes(1);
    expect(execute).toHaveBeenCalledWith('hal_get_operational_context', {});
    expect(result.text).toBe('I inspected the workspace.');
    expect(result.toolCalls).toHaveLength(1);
    const secondPayload = JSON.parse(fetchMock.mock.calls[1][1].body as string);
    expect(secondPayload.input.some((item: any) => item.type === 'function_call_output' && item.call_id === 'call_1')).toBe(true);
    expect(secondPayload.input.some((item: any) => item.type === 'function_call' && item.call_id === 'call_1')).toBe(true);
    expect(secondPayload.tools[0].name).toBe('hal_get_operational_context');
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.openai.com/v1/responses');
  });
});
