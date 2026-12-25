import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import type { BudgetMeter } from './types';

/**
 * Daily workspace budget with atomic reservations. Configure the limit from
 * server-side deployment settings; an unset or invalid ceiling fails closed.
 */
export class PostgresBudgetMeter implements BudgetMeter {
  constructor(
    private readonly pool: Pick<Pool, 'connect'>,
    private readonly dailyLimitUnits: number,
    private readonly now: () => Date = () => new Date(),
  ) {
    if (!Number.isFinite(dailyLimitUnits) || dailyLimitUnits <= 0) {
      throw new Error('HAL_TOOL_DAILY_BUDGET_UNITS must be a positive finite number.');
    }
  }

  async reserve(workspaceId: string, toolId: string, maxCostUnits: number): Promise<string | null> {
    if (!workspaceId.trim() || !toolId.trim() || !Number.isFinite(maxCostUnits) || maxCostUnits < 0) {
      throw new Error('Invalid tool budget reservation request.');
    }
    const periodStart = this.now().toISOString().slice(0, 10);
    const id = randomUUID();
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        `INSERT INTO tool_budget_buckets (workspace_id, period_start, daily_limit_units)
         VALUES ($1,$2,$3) ON CONFLICT (workspace_id, period_start) DO NOTHING`,
        [workspaceId, periodStart, this.dailyLimitUnits],
      );
      const reserved = await client.query(
        `UPDATE tool_budget_buckets
         SET reserved_units = reserved_units + $3, updated_at = NOW()
         WHERE workspace_id = $1 AND period_start = $2
           AND consumed_units + reserved_units + $3 <= daily_limit_units
         RETURNING workspace_id`,
        [workspaceId, periodStart, maxCostUnits],
      );
      if (reserved.rowCount !== 1) {
        await client.query('ROLLBACK');
        return null;
      }
      await client.query(
        `INSERT INTO tool_budget_reservations
          (id, workspace_id, tool_id, period_start, reserved_units, status)
         VALUES ($1,$2,$3,$4,$5,'reserved')`,
        [id, workspaceId, toolId, periodStart, maxCostUnits],
      );
      await client.query('COMMIT');
      return id;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }

  async settle(reservationId: string, actualCostUnits: number): Promise<void> {
    if (!Number.isFinite(actualCostUnits) || actualCostUnits < 0) {
      throw new Error('Actual tool cost must be a non-negative finite number.');
    }
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const found = await client.query<{
        workspace_id: string; period_start: Date | string; reserved_units: string; status: string;
      }>(
        `SELECT workspace_id, period_start, reserved_units, status
         FROM tool_budget_reservations WHERE id = $1 FOR UPDATE`,
        [reservationId],
      );
      const reservation = found.rows[0];
      if (!reservation) throw new Error('Tool budget reservation not found.');
      if (reservation.status === 'settled') {
        await client.query('COMMIT');
        return;
      }
      const reservedUnits = Number(reservation.reserved_units);
      if (actualCostUnits > reservedUnits) throw new Error('Actual cost exceeds the reserved budget ceiling.');
      await client.query(
        `UPDATE tool_budget_buckets
         SET reserved_units = reserved_units - $3,
             consumed_units = consumed_units + $4,
             updated_at = NOW()
         WHERE workspace_id = $1 AND period_start = $2`,
        [reservation.workspace_id, reservation.period_start, reservedUnits, actualCostUnits],
      );
      await client.query(
        `UPDATE tool_budget_reservations SET status = 'settled', actual_units = $2, settled_at = NOW()
         WHERE id = $1 AND status = 'reserved'`,
        [reservationId, actualCostUnits],
      );
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }
}
