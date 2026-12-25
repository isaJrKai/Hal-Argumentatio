import { afterEach, describe, expect, it, vi } from 'vitest';
import { callNemotron, callNemotronWithTools } from '../../src/services/nemotron';

const tool = {
  name: 'hal_get_operational_context',
  description: 'Read tenant-scoped business context.',
  inputSchema: { type: 'object', properties: {} }
};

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

describe('Nemotron authenticated function calling', () => {
  it('executes a declared tool and returns its result to the model', async () => {
    vi.stubEnv('NVIDIA_API_KEY', 'test-key');
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse({
        choices: [{ message: {
          role: 'assistant',
          content: null,
          tool_calls: [{ id: 'call_1', type: 'function', function: { name: tool.name, arguments: '{}' } }]
        } }]
      }))
      .mockResolvedValueOnce(jsonResponse({
        choices: [{ message: { role: 'assistant', content: 'I found the latest workspace records.' } }]
      }));
    vi.stubGlobal('fetch', fetchMock);
    const execute = vi.fn().mockResolvedValue({ recentLeads: [{ id: 'lead_1' }] });

    const result = await callNemotronWithTools(
      [{ role: 'system', content: 'You are HAL.' }, { role: 'user', content: 'Inspect my workspace.' }],
      [tool],
      execute
    );

    expect(execute).toHaveBeenCalledTimes(1);
    expect(execute).toHaveBeenCalledWith(tool.name, {});
    const firstPayload = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(firstPayload.model).toBe('nvidia/nemotron-3.5-bolt-e4b');
    expect(result.text).toBe('I found the latest workspace records.');
    expect(result.toolCalls).toHaveLength(1);
    const secondPayload = JSON.parse(fetchMock.mock.calls[1][1].body as string);
    expect(secondPayload.messages.some((message: any) => message.role === 'tool' && message.tool_call_id === 'call_1')).toBe(true);
  });

  it('does not repeat a completed tool action when the provider fails afterward', async () => {
    vi.stubEnv('NVIDIA_API_KEY', 'test-key');
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse({
        choices: [{ message: {
          role: 'assistant',
          content: null,
          tool_calls: [{ id: 'call_2', type: 'function', function: { name: tool.name, arguments: '{}' } }]
        } }]
      }))
      .mockResolvedValueOnce(jsonResponse({ error: 'temporary outage' }, 503));
    vi.stubGlobal('fetch', fetchMock);
    const execute = vi.fn().mockResolvedValue({ tasks: [] });

    const result = await callNemotronWithTools(
      [{ role: 'user', content: 'Inspect tasks.' }],
      [tool],
      execute
    );

    expect(execute).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const requestPayload = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(requestPayload.model).toBe('nvidia/nemotron-3.5-bolt-e4b');
    expect(result.toolCalls).toHaveLength(1);
    expect(result.text).toContain('completed tools were not repeated');
  });

  it('falls back to text-only inference when NVIDIA marks its hosted tool function as degraded', async () => {
    vi.stubEnv('NVIDIA_API_KEY', 'deployment-key');
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(jsonResponse({
        detail: "Function id 'fn_123': DEGRADED function cannot be invoked"
      }, 400))
      .mockResolvedValueOnce(jsonResponse({
        choices: [{ message: { content: 'HAL answered without invoking tools.' } }]
      }));
    vi.stubGlobal('fetch', fetchMock);
    const execute = vi.fn();

    const result = await callNemotronWithTools(
      [{ role: 'user', content: 'Explain the current situation.' }],
      [tool],
      execute,
      0,
      'workspace-nvidia-key'
    );

    expect(result.text).toBe('HAL answered without invoking tools.');
    expect(result.toolCalls).toHaveLength(0);
    expect(result.toolFallback).toBe(true);
    expect(execute).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe('Bearer workspace-nvidia-key');
    const firstPayload = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    const fallbackPayload = JSON.parse(fetchMock.mock.calls[1][1].body as string);
    expect(firstPayload.tools).toHaveLength(1);
    expect(fallbackPayload.tools).toBeUndefined();
  });
});

describe('Nemotron single-attempt inference', () => {
  it('uses the current fast model once and returns its response', async () => {
    vi.stubEnv('NVIDIA_API_KEY', 'test-key');
    const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse({
      choices: [{ message: { content: 'HAL_PROVIDER_HEALTH_OK' } }]
    }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await callNemotron(
      [{ role: 'user', content: 'Return the health marker.' }],
      0,
      false
    );

    expect(result).toBe('HAL_PROVIDER_HEALTH_OK');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const payload = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(payload.model).toBe('nvidia/nemotron-3.5-bolt-e4b');
    expect(payload.stream).toBe(false);
    expect(fetchMock.mock.calls[0][1].signal).toBeDefined();
  });

  it('fails promptly on provider errors rather than trying a retired second model', async () => {
    vi.stubEnv('NVIDIA_API_KEY', 'test-key');
    const fetchMock = vi.fn().mockResolvedValueOnce(jsonResponse({ error: 'model unavailable' }, 410));
    vi.stubGlobal('fetch', fetchMock);

    await expect(callNemotron([{ role: 'user', content: 'test' }])).rejects.toThrow('410');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
