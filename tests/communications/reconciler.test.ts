import { describe, expect, it, vi } from 'vitest';
import { reconcileProcessingRows } from '../../src/services/communications/reconciler';

describe('communications processing-row reconciler', () => {
  it('moves stale unknown processing rows to manual review without resending', async () => {
    const client = {
      query: vi.fn()
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [{ id: 'stale-1' }, { id: 'stale-2' }] })
        .mockResolvedValueOnce({ rows: [] }),
      release: vi.fn(),
    };
    const pool = { connect: vi.fn().mockResolvedValue(client) };
    const result = await reconcileProcessingRows(pool as any, { now: new Date('2026-01-01T00:30:00Z') });
    expect(result).toEqual({ inspected: 2, markedManual: 2 });
    expect(client.query.mock.calls[1][0]).toContain("status = 'processing'");
    expect(client.query.mock.calls[1][0]).toContain('FOR UPDATE SKIP LOCKED');
    expect(client.query.mock.calls[1][0]).toContain("status = 'requires_manual_reconciliation'");
    expect(client.release).toHaveBeenCalled();
  });

  it('rolls back when the reconciliation statement fails', async () => {
    const client = {
      query: vi.fn().mockResolvedValueOnce({ rows: [] }).mockRejectedValueOnce(new Error('db unavailable')),
      release: vi.fn(),
    };
    const pool = { connect: vi.fn().mockResolvedValue(client) };
    await expect(reconcileProcessingRows(pool as any)).rejects.toThrow('db unavailable');
    expect(client.query).toHaveBeenCalledWith('ROLLBACK');
  });
});
