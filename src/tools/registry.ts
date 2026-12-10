import type { ToolDefinition } from './types';
import { siteAuditTool } from './siteAudit';

export const HAL_TOOL_REGISTRY: readonly ToolDefinition<any, any>[] = [
  siteAuditTool,
];

const toolsById = new Map(HAL_TOOL_REGISTRY.map((tool) => [tool.id, tool]));

export function getToolDefinition(id: string): ToolDefinition<any, any> | undefined {
  return toolsById.get(id);
}

export function listToolDefinitions(): Array<Pick<ToolDefinition<any, any>, 'id' | 'version' | 'name' | 'description' | 'truthMode' | 'capability' | 'risk' | 'requiresApproval' | 'category' | 'limits' | 'cache' | 'dependencies'>> {
  return HAL_TOOL_REGISTRY.map(({ run: _run, inputSchema: _inputSchema, outputSchema: _outputSchema, ...definition }) => definition);
}
