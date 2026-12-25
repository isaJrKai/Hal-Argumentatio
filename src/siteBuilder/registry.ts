import type { z } from 'zod';
import { executeBuilderSkill } from './runtime';
import {
  aboutSectionSkill,
  bookingSkill,
  ctaBandSkill,
  faqSkill,
  footerSkill,
  guaranteeSkill,
  homeServiceHeroSkill,
  reviewsSkill,
  serviceAreaSkill,
  serviceDetailSkill,
  serviceFootprintSkill,
  servicesGridSkill,
  trustBarSkill,
} from './sectionSkills';
import type { BuilderSkill, SkillContext } from './types';
import {
  areaExtractSkill,
  intakeInterviewSkill,
  proofAuditSkill,
  serviceExtractSkill,
  tradeClassifySkill,
} from './intakeSkills';
import { architectureGateASkill, internalLinksSkill, navigationSkill, sitemapSkill } from './architectureSkills';
import { truthCheckSkill } from './truthCheck';

export type AnyBuilderSkill = BuilderSkill<z.ZodType, z.ZodType>;

const registry = new Map<string, AnyBuilderSkill>();

function registryKey(id: string, version: number): string {
  return `${id}@${version}`;
}

export function registerBuilderSkill<TInput extends z.ZodType, TOutput extends z.ZodType>(
  skill: BuilderSkill<TInput, TOutput>
): void {
  if (!skill.id.trim() || !Number.isInteger(skill.version) || skill.version < 1) {
    throw new Error('Builder skills require a stable id and positive integer version.');
  }
  if (skill.mayStateFacts !== false) {
    throw new Error(`Builder skill "${skill.id}" cannot state facts.`);
  }
  const key = registryKey(skill.id, skill.version);
  if (registry.has(key)) throw new Error(`Builder skill "${key}" is already registered.`);
  registry.set(key, skill as AnyBuilderSkill);
}

export function getBuilderSkill(id: string, version = 1): AnyBuilderSkill | undefined {
  return registry.get(registryKey(id, version));
}

export function getAllBuilderSkills(): AnyBuilderSkill[] {
  return [...registry.values()].sort((a, b) => a.id.localeCompare(b.id) || a.version - b.version);
}

export async function runRegisteredBuilderSkill(
  id: string,
  rawInput: unknown,
  context: Readonly<SkillContext>,
  version = 1
): Promise<unknown> {
  const skill = getBuilderSkill(id, version);
  if (!skill) throw new Error(`Builder skill "${registryKey(id, version)}" is not registered.`);
  return executeBuilderSkill(skill, rawInput, context);
}

registerBuilderSkill(homeServiceHeroSkill);
registerBuilderSkill(servicesGridSkill);
registerBuilderSkill(trustBarSkill);
registerBuilderSkill(reviewsSkill);
registerBuilderSkill(aboutSectionSkill);
registerBuilderSkill(serviceDetailSkill);
registerBuilderSkill(serviceAreaSkill);
registerBuilderSkill(guaranteeSkill);
registerBuilderSkill(faqSkill);
registerBuilderSkill(bookingSkill);
registerBuilderSkill(serviceFootprintSkill);
registerBuilderSkill(ctaBandSkill);
registerBuilderSkill(footerSkill);

registerBuilderSkill(intakeInterviewSkill);
registerBuilderSkill(tradeClassifySkill);
registerBuilderSkill(serviceExtractSkill);
registerBuilderSkill(areaExtractSkill);
registerBuilderSkill(proofAuditSkill);

registerBuilderSkill(sitemapSkill);
registerBuilderSkill(internalLinksSkill);
registerBuilderSkill(navigationSkill);
registerBuilderSkill(architectureGateASkill);
registerBuilderSkill(truthCheckSkill);
