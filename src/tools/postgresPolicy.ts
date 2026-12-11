import type { Pool } from 'pg';
import type { ToolPolicy, ToolPolicyDecision } from './types';

interface CapabilityRow {
  risk_level: string;
  requires_approval: boolean;
  enabled: boolean;
}

export class PostgresToolPolicy implements ToolPolicy {
  constructor(private readonly pool: Pick<Pool, 'query'>) {}

  async authorize(input: {
    workspaceId: string;
    actor: { type: 'human' | 'agent' | 'workflow'; id: string; permissions: readonly string[] };
    capability: string;
    risk: 'read' | 'write' | 'external_effect' | 'financial' | 'regulated';
    requiresApproval: boolean;
  }): Promise<ToolPolicyDecision> {
    if (!input.workspaceId || !input.actor.id || !input.capability) {
      return { decision: 'deny', policy: 'tool.identity.required', reason: 'Authenticated workspace identity is required.' };
    }
    if (input.actor.type !== 'human' && !input.actor.permissions.includes(input.capability)) {
      return { decision: 'deny', policy: 'tool.actor.permission', reason: 'The actor is not granted this tool capability.' };
    }

    const result = await this.pool.query<CapabilityRow>(
      `SELECT risk_level, requires_approval, enabled
       FROM capability_definitions
       WHERE capability_id = $1 AND (contractor_id = $2 OR contractor_id IS NULL)
       ORDER BY (contractor_id = $2) DESC NULLS LAST, version DESC
       LIMIT 1`,
      [input.capability, input.workspaceId],
    );
    const capability = result.rows[0];
    if (!capability || !capability.enabled) {
      return { decision: 'deny', policy: 'tool.capability.not_registered', reason: 'This capability is not registered and enabled for the workspace.' };
    }
    if (input.risk !== 'read' || capability.risk_level !== 'low') {
      return { decision: 'deny', policy: 'tool.risk.not_enabled', reason: 'Only read-only low-risk tools are currently enabled in this runtime.' };
    }
    if (input.requiresApproval || capability.requires_approval) {
      return { decision: 'deny', policy: 'tool.approval.not_configured', reason: 'This approval-gated capability cannot run until its approval workflow is connected.' };
    }
    return { decision: 'allow', policy: 'tool.capability.allowed', reason: 'Registered read-only capability allowed.' };
  }
}
