import { describe, expect, it } from 'vitest';
import {
  evaluateWorkflowCondition,
  validateWorkflowDefinition,
  WorkflowDefinitionError,
} from '../../src/orchestration/domain/workflowDefinition';

const validWorkflow = {
  key: 'lead_qualification',
  version: 1,
  name: 'Lead qualification',
  trigger: 'lead.created',
  steps: [
    { key: 'verify_source', capability: 'lead.qualify', input: { strict: true } },
    {
      key: 'enrich',
      capability: 'lead.enrich',
      dependsOn: ['verify_source'],
      when: {
        path: 'steps.verify_source.output.score',
        operator: 'gte',
        value: 60,
      },
    },
    {
      key: 'prepare_draft',
      capability: 'communication.draft',
      dependsOn: ['enrich'],
    },
  ],
};

describe('constrained workflow definition language', () => {
  it('validates a dependency graph and creates an immutable definition hash', () => {
    const definition = validateWorkflowDefinition(validWorkflow);
    expect(definition.steps).toHaveLength(3);
    expect(definition.definitionHash).toMatch(/^[a-f0-9]{64}$/);
    expect(validateWorkflowDefinition(validWorkflow).definitionHash).toBe(definition.definitionHash);
  });

  it('keeps the hash stable when object key order changes', () => {
    const reordered = {
      trigger: validWorkflow.trigger,
      name: validWorkflow.name,
      version: validWorkflow.version,
      key: validWorkflow.key,
      steps: validWorkflow.steps.map((step) => ({ ...step })),
    };
    expect(validateWorkflowDefinition(reordered).definitionHash)
      .toBe(validateWorkflowDefinition(validWorkflow).definitionHash);
  });

  it('rejects unknown capabilities and unknown step dependencies', () => {
    expect(() => validateWorkflowDefinition({
      ...validWorkflow,
      steps: [{ key: 'step_a', capability: 'not.registered' }],
    })).toThrow(WorkflowDefinitionError);

    expect(() => validateWorkflowDefinition({
      ...validWorkflow,
      steps: [{ key: 'step_a', capability: 'lead.qualify', dependsOn: ['missing'] }],
    })).toThrow(/missing step/);
  });

  it('rejects dependency cycles and repeated dependencies', () => {
    expect(() => validateWorkflowDefinition({
      ...validWorkflow,
      steps: [
        { key: 'step_a', capability: 'lead.qualify', dependsOn: ['step_b'] },
        { key: 'step_b', capability: 'lead.enrich', dependsOn: ['step_a'] },
      ],
    })).toThrow(/cycle/);

    expect(() => validateWorkflowDefinition({
      ...validWorkflow,
      steps: [{ key: 'step_a', capability: 'lead.qualify', dependsOn: ['step_b', 'step_b'] }, { key: 'step_b', capability: 'lead.enrich' }],
    })).toThrow(/more than once/);
  });

  it('requires condition data to come from a declared dependency', () => {
    expect(() => validateWorkflowDefinition({
      ...validWorkflow,
      steps: [
        { key: 'verify_source', capability: 'lead.qualify' },
        { key: 'enrich', capability: 'lead.enrich', when: { path: 'steps.verify_source.output.score', operator: 'gte', value: 60 } },
      ],
    })).toThrow(/must depend on condition source/);
  });

  it('rejects arbitrary scripts and unsupported expression fields', () => {
    expect(() => validateWorkflowDefinition({
      ...validWorkflow,
      steps: [{
        key: 'run_code',
        capability: 'lead.qualify',
        script: 'return process.env.SECRET',
      }],
    })).toThrow(WorkflowDefinitionError);
  });

  it('supports deterministic JSON condition evaluation without executing code', () => {
    const outputs = { verify_source: { score: 82, verified: true, label: 'A' } };
    expect(evaluateWorkflowCondition({
      path: 'steps.verify_source.output.score',
      operator: 'gte',
      value: 60,
    }, outputs)).toBe(true);
    expect(evaluateWorkflowCondition({
      path: 'steps.verify_source.output.label',
      operator: 'in',
      value: ['B', 'A'],
    }, outputs)).toBe(true);
    expect(evaluateWorkflowCondition({
      path: 'steps.verify_source.output.verified',
      operator: 'exists',
    }, outputs)).toBe(true);
    expect(evaluateWorkflowCondition({
      path: 'steps.verify_source.output.score',
      operator: 'gt',
      value: '80',
    }, outputs)).toBe(false);
  });
});
