export const HERMES_QUEUE_TASK_TYPES = ['hermes_lab_asset', 'hermes_agent_task'] as const;

export interface HermesQueueTaskEligibility {
  status: string;
  assignedWorker: string;
  taskType: string;
  requiresApproval: boolean;
  approvedAt?: Date | string | null;
  attemptCount: number;
  maxAttempts: number;
}

/** Keep automated execution inside Hermes' explicitly verified task scope. */
export function isHermesQueueTaskEligible(task: HermesQueueTaskEligibility): boolean {
  return task.status === 'queued'
    && task.assignedWorker === 'hermes'
    && HERMES_QUEUE_TASK_TYPES.includes(task.taskType as typeof HERMES_QUEUE_TASK_TYPES[number])
    && (!task.requiresApproval || Boolean(task.approvedAt))
    && Number.isFinite(task.attemptCount)
    && Number.isFinite(task.maxAttempts)
    && task.attemptCount < task.maxAttempts;
}
