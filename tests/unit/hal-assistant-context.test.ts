import { describe, expect, it } from 'vitest';
import { redactAssistantContactDetails } from '../../src/lib/halAssistantContext';

describe('HAL contextual prompt contact redaction', () => {
  it('redacts email, international and local phone numbers', () => {
    const result = redactAssistantContactDetails(
      'Email owner@example.com or call +256 772 123 456 / 0772123456.'
    );

    expect(result).not.toContain('owner@example.com');
    expect(result).not.toContain('+256 772 123 456');
    expect(result).not.toContain('0772123456');
    expect(result.match(/\[email redacted\]/g)).toHaveLength(1);
    expect(result.match(/\[phone redacted\]/g)).toHaveLength(2);
  });

  it('keeps ordinary financial figures and dates intact', () => {
    const value = 'MRR $1,200.00; ARR $14,400; reviewed 2026-12-11; ratio 3.2x.';
    expect(redactAssistantContactDetails(value)).toBe(value);
  });
});
