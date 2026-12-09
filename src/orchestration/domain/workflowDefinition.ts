import { z } from 'zod';
import { createHash } from 'node:crypto';
import { CAPABILITY_IDS, type CapabilityId } from './capability';
import { canonicalJson } from './approval';

const safeKey = /^[a-z][a-z0-9_]{0,63}$/;
const outputPath = /^steps\.[a-z][a-z0-9_]{0,63}\.output(?:\.[a-zA-Z][a-zA-Z0-9_]*)*$/;

const ConditionSchema = z.object({
  path: z.string().regex(outputPath, 'Condition paths must address a prior step output.'),
  operator: z.enum(['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'in', 'exists']),
  value: z.unknown().optional(),
}).strict();

const StepSchema = z.object({
  key: z.string().regex(safeKey, 'Step keys must use lowercase snake_case.'),
  capability: z.enum(CAPABILITY_IDS),
  dependsOn: z.array(z.string().regex(safeKey)).default([]),
  input: z.record(z.string(), z.unknown()).default({}),
  when: ConditionSchema.optional(),
}).strict();

const WorkflowSchema = z.object({
  key: z.string().regex(safeKey, 'Workflow keys must use lowercase snake_case.'),
  version: z.number().int().positive(),
  name: z.string().trim().min(1).max(160),
  description: z.string().max(2000).optional(),
  trigger: z.string().trim().min(1).max(120),
  steps: z.array(StepSchema).min(1).max(50),
}).strict();

export type WorkflowStepDefinition = z.infer<typeof StepSchema> & {
  capability: CapabilityId;
};
export type WorkflowDefinition = z.infer<typeof WorkflowSchema> & {
  steps: WorkflowStepDefinition[];
  definitionHash: string;
};

export interface WorkflowValidationIssue {
  code: string;
  message: string;
  stepKey?: string;
}

export class WorkflowDefinitionError extends Error {
  constructor(public readonly issues: WorkflowValidationIssue[]) {
    super(issues.map((issue) => issue.message).join(' '));
    this.name = 'WorkflowDefinitionError';
  }
}

function collectGraphIssues(
  steps: WorkflowStepDefinition[]
): WorkflowValidationIssue[] {
  const issues: WorkflowValidationIssue[] = [];
  const byKey = new Map<string, WorkflowStepDefinition>();

  for (const step of steps) {
    if (byKey.has(step.key)) {
      issues.push({
        code: 'DUPLICATE_STEP_KEY',
        stepKey: step.key,
        message: `Workflow step key "${step.key}" is duplicated.`,
      });
    } else {
      byKey.set(step.key, step);
    }
  }

  for (const step of steps) {
    const seenDependencies = new Set<string>();
    for (const dependency of step.dependsOn) {
      if (dependency === step.key) {
        issues.push({
          code: 'SELF_DEPENDENCY',
          stepKey: step.key,
          message: `Step "${step.key}" cannot depend on itself.`,
        });
      } else if (seenDependencies.has(dependency)) {
        issues.push({
          code: 'DUPLICATE_DEPENDENCY',
          stepKey: step.key,
          message: `Step "${step.key}" lists dependency "${dependency}" more than once.`,
        });
      } else if (!byKey.has(dependency)) {
        issues.push({
          code: 'UNKNOWN_DEPENDENCY',
          stepKey: step.key,
          message: `Step "${step.key}" depends on missing step "${dependency}".`,
        });
      }
      seenDependencies.add(dependency);
    }

    if (step.when) {
      const sourceStep = step.when.path.split('.')[1];
      if (!byKey.has(sourceStep)) {
        issues.push({
          code: 'UNKNOWN_CONDITION_SOURCE',
          stepKey: step.key,
          message: `Step "${step.key}" condition refers to missing step "${sourceStep}".`,
        });
      } else if (!step.dependsOn.includes(sourceStep)) {
        issues.push({
          code: 'CONDITION_SOURCE_NOT_DEPENDENCY',
          stepKey: step.key,
          message: `Step "${step.key}" must depend on condition source "${sourceStep}".`,
        });
      }
      if (step.when.operator !== 'exists' && step.when.value === undefined) {
        issues.push({
          code: 'CONDITION_VALUE_REQUIRED',
          stepKey: step.key,
          message: `Condition "${step.when.operator}" on step "${step.key}" requires a value.`,
        });
      }
      if (step.when.operator === 'in' && !Array.isArray(step.when.value)) {
        issues.push({
          code: 'CONDITION_LIST_REQUIRED',
          stepKey: step.key,
          message: `Condition "in" on step "${step.key}" requires an array value.`,
        });
      }
      try {
        if (step.when.value !== undefined) canonicalJson(step.when.value);
      } catch {
        issues.push({
          code: 'CONDITION_VALUE_NOT_JSON',
          stepKey: step.key,
          message: `Condition value on step "${step.key}" must be JSON-safe.`,
        });
      }
    }

    try {
      canonicalJson(step.input);
    } catch {
      issues.push({
        code: 'STEP_INPUT_NOT_JSON',
        stepKey: step.key,
        message: `Input for step "${step.key}" must contain JSON values only.`,
      });
    }
  }

  const visiting = new Set<string>();
  const visited = new Set<string>();
  const visit = (key: string) => {
    if (visiting.has(key)) {
      issues.push({
        code: 'DEPENDENCY_CYCLE',
        stepKey: key,
        message: `Workflow dependency graph contains a cycle at "${key}".`,
      });
      return;
    }
    if (visited.has(key)) return;
    visiting.add(key);
    const step = byKey.get(key);
    for (const dependency of step?.dependsOn || []) {
      if (byKey.has(dependency)) visit(dependency);
    }
    visiting.delete(key);
    visited.add(key);
  };
  for (const key of byKey.keys()) visit(key);

  return issues;
}

/**
 * Validates a constrained JSON workflow grammar. It deliberately has no
 * JavaScript expression, eval, arbitrary callback or provider-specific field.
 */
export function validateWorkflowDefinition(input: unknown): WorkflowDefinition {
  const parsed = WorkflowSchema.safeParse(input);
  if (!parsed.success) {
    throw new WorkflowDefinitionError(parsed.error.issues.map((issue) => ({
      code: issue.code,
      message: issue.message,
    })));
  }

  const issues = collectGraphIssues(parsed.data.steps as WorkflowStepDefinition[]);
  if (issues.length > 0) throw new WorkflowDefinitionError(issues);

  const definitionJson = canonicalJson(parsed.data);
  const definitionHash = createHash('sha256').update(definitionJson, 'utf8').digest('hex');

  return {
    ...parsed.data,
    steps: parsed.data.steps as WorkflowStepDefinition[],
    definitionHash,
  };
}


export function evaluateWorkflowCondition(
  condition: NonNullable<WorkflowStepDefinition['when']>,
  stepOutputs: Record<string, unknown>
): boolean {
  const segments = condition.path.split('.');
  if (segments.length < 4 || segments[0] !== 'steps' || segments[2] !== 'output') return false;

  let actual: unknown = stepOutputs[segments[1]];
  if (actual === undefined) return false;
  for (const segment of segments.slice(3)) {
    if (!actual || typeof actual !== 'object' || Array.isArray(actual)) return false;
    if (segment === '__proto__' || segment === 'prototype' || segment === 'constructor') return false;
    actual = (actual as Record<string, unknown>)[segment];
    if (actual === undefined) return false;
  }

  if (condition.operator === 'exists') return actual !== undefined;
  if (condition.value === undefined) return false;

  let actualCanonical: string;
  let expectedCanonical: string;
  try {
    actualCanonical = canonicalJson(actual);
    expectedCanonical = canonicalJson(condition.value);
  } catch {
    return false;
  }

  switch (condition.operator) {
    case 'eq':
      return actualCanonical === expectedCanonical;
    case 'neq':
      return actualCanonical !== expectedCanonical;
    case 'gt':
      return typeof actual === 'number' && typeof condition.value === 'number' && actual > condition.value;
    case 'gte':
      return typeof actual === 'number' && typeof condition.value === 'number' && actual >= condition.value;
    case 'lt':
      return typeof actual === 'number' && typeof condition.value === 'number' && actual < condition.value;
    case 'lte':
      return typeof actual === 'number' && typeof condition.value === 'number' && actual <= condition.value;
    case 'in':
      return Array.isArray(condition.value) &&
        condition.value.some((value) => {
          try { return canonicalJson(value) === actualCanonical; }
          catch { return false; }
        });
    case 'exists':
      return true;
    default:
      return false;
  }
}
