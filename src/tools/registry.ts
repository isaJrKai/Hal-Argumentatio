import { siteAuditTool } from './siteAudit';
import { territorySearchTool } from './territorySearch';
import type { ToolDefinition } from './types';

export const HAL_TOOL_REGISTRY = [
  territorySearchTool,
  siteAuditTool,
] as const satisfies readonly ToolDefinition<any, any>[];

export type RegisteredTool = (typeof HAL_TOOL_REGISTRY)[number];

const toolsById = new Map<string, ToolDefinition<any, any>>(
  HAL_TOOL_REGISTRY.map((tool) => [tool.id, tool]),
);

export function getToolDefinition(id: string): ToolDefinition<any, any> | undefined {
  return toolsById.get(id);
}

export function listToolDefinitions() {
  return HAL_TOOL_REGISTRY.map(({ run: _run, inputSchema: _inputSchema, outputSchema: _outputSchema, ...definition }) => definition);
}
