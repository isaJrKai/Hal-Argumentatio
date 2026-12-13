import { describe, expect, it } from 'vitest';
import { isHermesQueueTaskEligible } from '../../src/lib/hermesQueueEligibility';

const baseTask = {
  status: 'queued',
  assignedWorker: 'hermes',
  taskType: 'hermes_agent_task',
  requiresApproval: false,
  approvedAt: null,
  attemptCount: 0,
  maxAttempts: 3,
};

describe('Hermes queue eligibility', () => {
  it('accepts supported queued Hermes tasks without an approval requirement', () => {
    expect(isHermesQueueTaskEligible(baseTask)).toBe(true);
  });

  it('accepts approval-gated work only after explicit approval', () => {
    expect(isHermesQueueTaskEligible({ ...baseTask, requiresApproval: true, approvedAt: null })).toBe(false);
    expect(isHermesQueueTaskEligible({ ...baseTask, requiresApproval: true, approvedAt: new Date() })).toBe(true);
  });

  it('never claims another worker, unsupported task type, or non-queued task', () => {
    expect(isHermesQueueTaskEligible({ ...baseTask, assignedWorker: 'nemotron' })).toBe(false);
    expect(isHermesQueueTaskEligible({ ...baseTask, taskType: 'send_campaign' })).toBe(false);
    expect(isHermesQueueTaskEligible({ ...baseTask, status: 'awaiting_approval', requiresApproval: true })).toBe(false);
    expect(isHermesQueueTaskEligible({ ...baseTask, status: 'running' })).toBe(false);
  });

  it('stops trying tasks that have exhausted their attempt limit', () => {
    expect(isHermesQueueTaskEligible({ ...baseTask, attemptCount: 3, maxAttempts: 3 })).toBe(false);
  });
});
