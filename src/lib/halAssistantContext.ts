/** Remove common contact-address patterns from free-form context before it reaches a model. */
export function redactAssistantContactDetails(value: string): string {
  return value
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\\.[A-Z]{2,}/gi, '[email redacted]')
    .replace(/\\+\\d{1,3}[\\s().-]*\\d[\\d\\s().-]{6,}\\d/g, '[phone redacted]')
    .replace(/\\b0\\d{9}\\b/g, '[phone redacted]')
    .replace(/\\b\\d{3}[-.\\s]\\d{3}[-.\\s]\\d{4}\\b/g, '[phone redacted]');
}

export interface HalAssistantContextRequest {
  prompt: string;
  title: string;
  source: string;
}

/**
 * Open the existing HAL assistant with bounded context from the current
 * workspace. Contextual hand-offs are kept in a new conversation so editor
 * or record details cannot leak into an unrelated chat thread.
 */
export function openHalAssistantWithContext(request: HalAssistantContextRequest): void {
  if (typeof window === 'undefined') return;
  const prompt = request.prompt.trim().slice(0, 12_000);
  if (!prompt) return;

  const title = request.title.trim().slice(0, 80) || 'Workspace review';
  const source = request.source.trim().slice(0, 48) || 'workspace';
  window.dispatchEvent(new CustomEvent('hal:open-assistant', {
    detail: { prompt, title, source, contextual: true },
  }));
}
