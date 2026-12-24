import { afterEach, describe, expect, it, vi } from 'vitest';
import { callOpenAIWithTools } from '../../src/services/openai';

describe('HAL OpenAI adapter', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('uses the tenant credential and configured model without exposing the key in its result', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      model: 'configured-model',
      choices: [{ message: { role: 'assistant', content: 'Ready.' }, finish_reason: 'stop' }]
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await callOpenAIWithTools({
      apiKey: 'tenant-openai-secret',
      model: 'configured-model',
      messages: [{ role: 'user', content: 'Hello' }]
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const request = fetchMock.mock.calls[0];
    expect(request[0]).toBe('https://api.openai.com/v1/chat/completions');
    expect(request[1].headers.Authorization).toBe('Bearer tenant-openai-secret');
    expect(JSON.parse(request[1].body).model).toBe('configured-model');
    expect(result).toEqual({ text: 'Ready.', toolCalls: [], model: 'configured-model' });
    expect(JSON.stringify(result)).not.toContain('tenant-openai-secret');
  });

  it('executes only the server-supplied tool and returns its persisted result to the model', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({
        model: 'configured-model',
        choices: [{
          message: {
            role: 'assistant',
            content: null,
            tool_calls: [{
              id: 'call_1',
              type: 'function',
              function: { name: 'read_workspace', arguments: '{"scope":"summary"}' }
            }]
          },
          finish_reason: 'tool_calls'
        }]
      }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        model: 'configured-model',
        choices: [{ message: { role: 'assistant', content: 'Workspace inspected.' }, finish_reason: 'stop' }]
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
    const secondRequest = JSON.parse(fetchMock.mock.calls[1][1].body);
    expect(secondRequest.messages).toContainEqual({
      role: 'tool',
      tool_call_id: 'call_1',
      content: JSON.stringify({ success: true, count: 3 })
    });
  });

  it('does not retry or switch providers after a tool has executed and the provider request fails', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({
        model: 'configured-model',
        choices: [{
          message: {
            role: 'assistant',
            tool_calls: [{
              id: 'call_1',
              type: 'function',
              function: { name: 'create_review_task', arguments: '{}' }
            }]
          }
        }]
      }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
      .mockRejectedValueOnce(new Error('socket closed'));
    vi.stubGlobal('fetch', fetchMock);
    const execute = vi.fn().mockResolvedValue({ success: true, taskId: 'task_1' });

    const result = await callOpenAIWithTools({
      apiKey: 'tenant-secret',
      model: 'configured-model',
      messages: [{ role: 'user', content: 'Create a review task' }],
      tools: [{ name: 'create_review_task', description: 'Create a review task', inputSchema: { type: 'object', properties: {} } }],
      execute
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(execute).toHaveBeenCalledTimes(1);
    expect(result.toolCalls).toEqual([{ name: 'create_review_task', result: { success: true, taskId: 'task_1' } }]);
    expect(result.text).toContain('did not retry');
  });

  it('returns completed tool receipts without throwing when a follow-up HTTP response fails', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({
        model: 'configured-model',
        choices: [{
          message: {
            role: 'assistant',
            tool_calls: [{
              id: 'call_1',
              type: 'function',
              function: { name: 'create_review_task', arguments: '{}' }
            }]
          }
        }]
      }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
      .mockResolvedValueOnce(new Response('upstream failure', { status: 503 }));
    vi.stubGlobal('fetch', fetchMock);
    const execute = vi.fn().mockResolvedValue({ success: true, taskId: 'task_2' });

    const result = await callOpenAIWithTools({
      apiKey: 'tenant-secret',
      model: 'configured-model',
      messages: [{ role: 'user', content: 'Create a review task' }],
      tools: [{ name: 'create_review_task', description: 'Create a review task', inputSchema: { type: 'object', properties: {} } }],
      execute
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(execute).toHaveBeenCalledTimes(1);
    expect(result.toolCalls).toEqual([{ name: 'create_review_task', result: { success: true, taskId: 'task_2' } }]);
    expect(result.text).toContain('did not retry');
  });

  it('fails closed when a model is not configured', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    await expect(callOpenAIWithTools({
      apiKey: 'tenant-secret',
      model: '',
      messages: [{ role: 'user', content: 'Hello' }]
    })).rejects.toThrow('HAL_OPENAI_MODEL');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
