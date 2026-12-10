import { siteAuditTool } from './siteAudit';

export const HAL_TOOL_REGISTRY = [siteAuditTool] as const;
export type RegisteredTool = (typeof HAL_TOOL_REGISTRY)[number];

const toolsById = new Map<string, RegisteredTool>(
  HAL_TOOL_REGISTRY.map((tool) => [tool.id, tool]),
);

export function getToolDefinition(id: string): RegisteredTool | undefined {
  return toolsById.get(id);
}

export function listToolDefinitions() {
  return HAL_TOOL_REGISTRY.map(({ run: _run, inputSchema: _inputSchema, outputSchema: _outputSchema, ...definition }) => definition);
}
