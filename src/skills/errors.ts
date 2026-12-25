export class ToolUnavailableError extends Error {
  readonly code = 'TOOL_UNAVAILABLE';
  readonly retryable = true;

  constructor(
    readonly provider: string,
    readonly reason: string,
  ) {
    super(`${provider} is unavailable: ${reason}`);
    this.name = 'ToolUnavailableError';
  }
}

export class SkillNotFoundError extends Error {
  readonly code = 'SKILL_NOT_FOUND';

  constructor(readonly skillId: string) {
    super(`Skill "${skillId}" is not registered in HALBiz.`);
    this.name = 'SkillNotFoundError';
  }
}
