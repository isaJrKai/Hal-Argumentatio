import { z } from 'zod';
import type { BuilderSkill, SkillContext } from './types';

const copyTone = z.enum(['plain_reassuring', 'direct_tradesperson', 'warm_professional']);
const primaryAction = z.enum(['call', 'request_quote', 'book']);

const homeServiceHeroInput = z.object({
  tone: copyTone.default('plain_reassuring'),
  primaryAction: primaryAction.default('request_quote'),
}).strict();

const homeServiceHeroOutput = z.object({
  headlineTemplate: z.string().min(1),
  subheadlineTemplate: z.string().min(1),
  primaryCtaLabel: z.string().min(1),
}).strict();

function hasRequiredTokens(value: string, tokens: string[]): boolean {
  return tokens.every((token) => value.includes(`{${token}}`));
}

export const homeServiceHeroSkill: BuilderSkill<typeof homeServiceHeroInput, typeof homeServiceHeroOutput> = {
  id: 'skill.section.hero.home_service',
  version: 1,
  purpose: 'Create a home-service hero copy template whose facts are bound from the verified business profile.',
  inputSchema: homeServiceHeroInput,
  outputSchema: homeServiceHeroOutput,
  mayInventCopy: true,
  mayStateFacts: false,
  requiresProfileFields: ['trade', 'primary_city', 'offered_services'],
  acceptance: [{
    id: 'hero-uses-profile-tokens',
    description: 'Hero headline must retain profile-bound service and city tokens.',
    check: (output) => ({
      passed: hasRequiredTokens(output.headlineTemplate, ['primaryService', 'primaryCity']),
      reason: 'The hero headline must use {primaryService} and {primaryCity}, not model-supplied facts.',
    }),
  }],
  run: (input) => ({
    headlineTemplate: '{primaryService} in {primaryCity}',
    subheadlineTemplate: input.tone === 'direct_tradesperson'
      ? 'Tell us what needs attention. We will help you identify the right next step.'
      : 'Get clear information about the work, the options and the next step.',
    primaryCtaLabel: input.primaryAction === 'call'
      ? 'Call the business'
      : input.primaryAction === 'book'
        ? 'Book a service'
        : 'Request a quote',
  }),
};

const servicesGridInput = z.object({
  maxItems: z.number().int().min(1).max(12).default(6),
}).strict();

const servicesGridOutput = z.object({
  title: z.string().min(1),
  items: z.array(z.object({
    sourceServiceId: z.string().min(1),
    titleToken: z.literal('{serviceName}'),
    descriptionTemplate: z.string().min(1),
    hrefTemplate: z.literal('/services/{serviceSlug}'),
  }).strict()).min(1),
}).strict();

export const servicesGridSkill: BuilderSkill<typeof servicesGridInput, typeof servicesGridOutput> = {
  id: 'skill.section.services_grid',
  version: 1,
  purpose: 'Build service cards from services explicitly listed in the verified business profile.',
  inputSchema: servicesGridInput,
  outputSchema: servicesGridOutput,
  mayInventCopy: true,
  mayStateFacts: false,
  requiresProfileFields: ['offered_services'],
  acceptance: [{
    id: 'service-cards-bound-to-profile',
    description: 'Every service card must point to a service in this profile and retain token-only factual fields.',
    check: (output, context) => {
      const known = new Set(context.profile.services.map((service) => service.id));
      return {
        passed: output.items.length > 0 && output.items.every((item) => known.has(item.sourceServiceId)),
        reason: 'A service card referenced a service that is not in the verified profile.',
      };
    },
  }],
  run: (input, context) => ({
    title: 'Services',
    items: context.profile.services.slice(0, input.maxItems).map((service) => ({
      sourceServiceId: service.id,
      titleToken: '{serviceName}' as const,
      descriptionTemplate: 'See what is included for {serviceName} and request the next step.',
      hrefTemplate: '/services/{serviceSlug}' as const,
    })),
  }),
};

const evidenceInput = z.object({}).strict();
const evidenceOutput = z.object({
  visibleAssetIds: z.array(z.string()),
  ownerPrompts: z.array(z.string()),
}).strict();

export const trustBarSkill: BuilderSkill<typeof evidenceInput, typeof evidenceOutput> = {
  id: 'skill.section.trust_bar',
  version: 1,
  purpose: 'Select verified credentials and public proof; never generate badges or credentials.',
  inputSchema: evidenceInput,
  outputSchema: evidenceOutput,
  mayInventCopy: false,
  mayStateFacts: false,
  requiresProfileFields: [],
  acceptance: [{
    id: 'trust-assets-verified',
    description: 'Only eligible, verified trust evidence for this workspace may be shown.',
    check: (output, context) => {
      const eligible = new Set(context.proofAssets
        .filter((asset) => asset.verified && (
          (asset.kind === 'licence' && Boolean(context.profile.licenceNumber)) ||
          (asset.kind === 'insurance' && context.profile.insured === true) ||
          ['award', 'press', 'certification', 'case_study'].includes(asset.kind)
        ))
        .map((asset) => asset.id));
      return {
        passed: output.visibleAssetIds.every((id) => eligible.has(id)),
        reason: 'An unverified, ineligible, or foreign proof asset was selected for publication.',
      };
    },
  }],
  run: (_input, context) => {
    const visibleAssetIds = context.proofAssets
      .filter((asset) => asset.verified && (
        (asset.kind === 'licence' && Boolean(context.profile.licenceNumber)) ||
        (asset.kind === 'insurance' && context.profile.insured === true) ||
        ['award', 'press', 'certification', 'case_study'].includes(asset.kind)
      ))
      .map((asset) => asset.id);
    const hasLicence = visibleAssetIds.some((id) =>
      context.proofAssets.some((asset) => asset.id === id && asset.kind === 'licence')
    );
    const hasInsurance = visibleAssetIds.some((id) =>
      context.proofAssets.some((asset) => asset.id === id && asset.kind === 'insurance')
    );
    const ownerPrompts: string[] = [];
    if (!hasLicence) ownerPrompts.push('Add and verify your licence details to show them here.');
    if (!hasInsurance) ownerPrompts.push('Add insurance evidence before displaying an insured claim.');
    if (context.profile.googleRating === null || context.profile.googleReviewCount === null) {
      ownerPrompts.push('Connect or verify your Google rating before displaying review statistics.');
    }
    return { visibleAssetIds, ownerPrompts };
  },
};

export const reviewsSkill: BuilderSkill<typeof evidenceInput, typeof evidenceOutput> = {
  id: 'skill.section.reviews',
  version: 1,
  purpose: 'Expose real, verified reviews or omit the section and prompt the owner.',
  inputSchema: evidenceInput,
  outputSchema: evidenceOutput,
  mayInventCopy: false,
  mayStateFacts: false,
  requiresProfileFields: [],
  acceptance: [{
    id: 'reviews-backed-by-proof',
    description: 'Review ids must map to verified review proof assets.',
    check: (output, context) => {
      const reviews = new Set(context.proofAssets
        .filter((asset) => asset.verified && asset.kind === 'review')
        .map((asset) => asset.id));
      return {
        passed: output.visibleAssetIds.every((id) => reviews.has(id)),
        reason: 'A review section attempted to include an unverified review.',
      };
    },
  }],
  run: (_input, context) => {
    const visibleAssetIds = context.proofAssets
      .filter((asset) => asset.verified && asset.kind === 'review')
      .map((asset) => asset.id);
    return {
      visibleAssetIds,
      ownerPrompts: visibleAssetIds.length > 0
        ? []
        : ['Add two real customer reviews and verify their sources to enable testimonials.'],
    };
  },
};

const aboutInput = z.object({
  tone: copyTone.default('plain_reassuring'),
}).strict();

const aboutOutput = z.object({
  bodyTemplate: z.string().min(1),
}).strict();

export const aboutSectionSkill: BuilderSkill<typeof aboutInput, typeof aboutOutput> = {
  id: 'skill.section.about',
  version: 1,
  purpose: 'Create an owner-story prompt without manufacturing business history.',
  inputSchema: aboutInput,
  outputSchema: aboutOutput,
  mayInventCopy: true,
  mayStateFacts: false,
  requiresProfileFields: ['display_name', 'primary_city'],
  acceptance: [{
    id: 'about-uses-profile-tokens',
    description: 'About copy must use verified profile identity tokens and avoid invented history.',
    check: (output) => ({
      passed: hasRequiredTokens(output.bodyTemplate, ['displayName', 'primaryCity']) &&
        !/since\s+\d{4}|over\s+\d+\s+years/i.test(output.bodyTemplate),
      reason: 'About section must not invent history or years in business.',
    }),
  }],
  run: (input) => ({
    bodyTemplate: input.tone === 'direct_tradesperson'
      ? 'Learn about {displayName}, the services offered in {primaryCity}, and how to request the right help.'
      : 'Get to know {displayName} and the services it offers in {primaryCity}.',
  }),
};
