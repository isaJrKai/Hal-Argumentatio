import { afterEach, describe, expect, it, vi } from 'vitest';
import { callOpenAIWithTools } from '../../src/services/openai';

describe('HAL OpenAI Responses API adapter', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('uses the tenant credential and configured model without exposing the key in its result', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      model: 'configured-model',
      output_text: 'Ready.',
      output: [{ type: 'message', content: [{ type: 'output_text', text: 'Ready.' }] }]
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await callOpenAIWithTools({
      apiKey: 'tenant-openai-secret',
      model: 'configured-model',
      messages: [{ role: 'user', content: 'Hello' }]
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, request] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.openai.com/v1/responses');
    expect(request.headers.Authorization).toBe('Bearer tenant-openai-secret');
    expect(JSON.parse(request.body).model).toBe('configured-model');
    expect(result).toEqual({ text: 'Ready.', toolCalls: [], model: 'configured-model' });
    expect(JSON.stringify(result)).not.toContain('tenant-openai-secret');
  });

  it('executes only server-supplied tools and returns the persisted result to the model', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({
        model: 'configured-model',
        output: [{
          type: 'function_call',
          name: 'read_workspace',
          call_id: 'call_1',
          arguments: '{"scope":"summary"}'
        }]
      }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        model: 'configured-model',
        output_text: 'Workspace inspected.',
        output: [{ type: 'message', content: [{ type: 'output_text', text: 'Workspace inspected.' }] }]
      }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);
    const execute = vi.fn().mockResolvedValue({ success: true, count: 3 });

    const result = await callOpenAIWithTools({
      apiKey: 'tenant-secret',
      model: 'configured-model',
      messages: [{ role: 'user', content: 'Inspect the workspace' }],
      tools: [{
        name: 'read_workspace',
        description: 'Read scoped workspace data',
        inputSchema: { type: 'object', properties: { scope: { type: 'string' } }, required: ['scope'] }
      }],
      execute
    });

    expect(execute).toHaveBeenCalledTimes(1);
    expect(execute).toHaveBeenCalledWith('read_workspace', { scope: 'summary' });
    expect(result.text).toBe('Workspace inspected.');
    expect(result.toolCalls).toEqual([{ name: 'read_workspace', result: { success: true, count: 3 } }]);
    const secondInput = JSON.parse(fetchMock.mock.calls[1][1].body).input;
    expect(secondInput).toContainEqual({
      type: 'function_call_output',
      call_id: 'call_1',
      output: JSON.stringify({ success: true, count: 3 })
    });
  });

  it('does not retry completed actions when the follow-up provider request fails', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({
        model: 'configured-model',
        output: [{
          type: 'function_call',
          name: 'create_review_task',
          call_id: 'call_1',
          arguments: '{}'
        }]
      }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
      .mockRejectedValueOnce(new Error('socket closed'));
    vi.stubGlobal('fetch', fetchMock);
    const execute = vi.fn().mockResolvedValue({ success: true, taskId: 'task_1' });

    const result = await callOpenAIWithTools({
      apiKey: 'tenant-secret',
      model: 'configured-model',
      messages: [{ role: 'user', content: 'Create a review task' }],
      tools: [{
        name: 'create_review_task',
        description: 'Create a review task',
        inputSchema: { type: 'object', properties: {} }
      }],
      execute
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(execute).toHaveBeenCalledTimes(1);
    expect(result.toolCalls).toEqual([{ name: 'create_review_task', result: { success: true, taskId: 'task_1' } }]);
    expect(result.text).toContain('did not retry');
  });

  it('fails closed when the tenant API key is missing', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(callOpenAIWithTools({
      apiKey: '',
      model: 'configured-model',
      messages: [{ role: 'user', content: 'Hello' }]
    })).rejects.toThrow('OpenAI API key is not configured.');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
