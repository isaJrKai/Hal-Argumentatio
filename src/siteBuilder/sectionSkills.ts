import { z } from 'zod';
import type { BuilderSkill, SkillContext } from './types';

const copyTone = z.enum(['plain_reassuring', 'direct_tradesperson', 'warm_professional']);
const primaryAction = z.enum(['call', 'request_quote']);
const emptyInput = z.object({}).strict();

const hasToken = (value: string, token: string): boolean => value.includes('{' + token + '}');
const knownService = (ctx: Readonly<SkillContext>, id: string) =>
  ctx.profile.services.find((service) => service.id === id);
const verified = (ctx: Readonly<SkillContext>) => ctx.proofAssets.filter((asset) => asset.verified);

function matchingRatingProof(ctx: Readonly<SkillContext>): string | null {
  const { googleRating, googleReviewCount } = ctx.profile;
  if (googleRating === null || googleReviewCount === null) return null;
  const match = verified(ctx).find((asset) =>
    asset.kind === 'review' &&
    (asset.source === 'google' || asset.source === 'manual_verified') &&
    asset.valueJson?.rating === googleRating &&
    asset.valueJson?.reviewCount === googleReviewCount
  );
  return match?.id ?? null;
}

function eligiblePublicProof(ctx: Readonly<SkillContext>): string[] {
  return verified(ctx)
    .filter((asset) =>
      ['award', 'press', 'certification', 'case_study'].includes(asset.kind) &&
      Boolean(asset.evidenceUrl && asset.evidenceUrl.startsWith('https://'))
    )
    .map((asset) => asset.id);
}

/* Tier 3 — section skills. Outputs contain profile tokens, profile IDs or proof IDs. */

const heroInput = z.object({
  tone: copyTone.default('plain_reassuring'),
  primaryAction: primaryAction.default('request_quote'),
}).strict();
const heroOutput = z.object({
  headlineTemplate: z.string().min(1),
  subheadlineTemplate: z.string().min(1),
  primaryCtaLabel: z.string().min(1),
  primaryCtaTarget: z.enum(['booking', 'phone']),
}).strict();

export const homeServiceHeroSkill: BuilderSkill<typeof heroInput, typeof heroOutput> = {
  id: 'skill.section.hero.home_service',
  version: 1,
  purpose: 'Write a local hero around a real service and one working conversion target.',
  inputSchema: heroInput,
  outputSchema: heroOutput,
  mayInventCopy: true,
  mayStateFacts: false,
  requiresProfileFields: ['offered_services', 'primary_city'],
  acceptance: [{
    id: 'hero-profile-tokens',
    description: 'Hero headline must retain profile-bound service and city tokens.',
    check: (output) => ({
      passed: hasToken(output.headlineTemplate, 'primaryService') &&
        hasToken(output.headlineTemplate, 'primaryCity'),
      reason: 'Hero facts must be injected from the verified profile.',
    }),
  }],
  run: (input, ctx) => ({
    headlineTemplate: '{primaryService} in {primaryCity}',
    subheadlineTemplate: input.tone === 'direct_tradesperson'
      ? 'Tell us what needs attention. We will help you identify the right next step.'
      : 'Get clear information about the work, the options and the next step.',
    primaryCtaLabel: input.primaryAction === 'call' && ctx.profile.phoneE164
      ? 'Call the business'
      : 'Request a quote',
    primaryCtaTarget: input.primaryAction === 'call' && ctx.profile.phoneE164 ? 'phone' : 'booking',
  }),
};

const servicesGridInput = z.object({ maxItems: z.number().int().min(1).max(12).default(6) }).strict();
const serviceCardSchema = z.object({
  sourceServiceId: z.string().min(1),
  titleTemplate: z.literal('{serviceName}'),
  descriptionTemplate: z.string().min(1),
  hrefTemplate: z.literal('/services/{serviceSlug}'),
}).strict();
const servicesGridOutput = z.object({
  title: z.string().min(1),
  items: z.array(serviceCardSchema).min(1),
}).strict();

export const servicesGridSkill: BuilderSkill<typeof servicesGridInput, typeof servicesGridOutput> = {
  id: 'skill.section.services_grid',
  version: 1,
  purpose: 'Create cards only for services recorded in the contractor profile.',
  inputSchema: servicesGridInput,
  outputSchema: servicesGridOutput,
  mayInventCopy: true,
  mayStateFacts: false,
  requiresProfileFields: ['offered_services'],
  acceptance: [{
    id: 'service-cards-bound-to-profile',
    description: 'Every service card must reference a service from this workspace profile.',
    check: (output, ctx) => {
      const ids = new Set(ctx.profile.services.map((service) => service.id));
      return { passed: output.items.every((item) => ids.has(item.sourceServiceId)), reason: 'Unknown service ID.' };
    },
  }],
  run: (input, ctx) => ({
    title: 'Services',
    items: ctx.profile.services.slice(0, input.maxItems).map((service) => ({
      sourceServiceId: service.id,
      titleTemplate: '{serviceName}' as const,
      descriptionTemplate: 'Ask about {serviceName}, including the scope and options available.',
      hrefTemplate: '/services/{serviceSlug}' as const,
    })),
  }),
};

const serviceDetailInput = z.object({ serviceId: z.string().min(1) }).strict();
const serviceDetailOutput = z.object({
  sourceServiceId: z.string().min(1),
  titleTemplate: z.literal('{serviceName}'),
  introTemplate: z.string().min(1),
  scopePrompt: z.string().min(1),
}).strict();

export const serviceDetailSkill: BuilderSkill<typeof serviceDetailInput, typeof serviceDetailOutput> = {
  id: 'skill.section.service_detail',
  version: 1,
  purpose: 'Generate helpful service-page copy without inventing process, pricing or guarantees.',
  inputSchema: serviceDetailInput,
  outputSchema: serviceDetailOutput,
  mayInventCopy: true,
  mayStateFacts: false,
  requiresProfileFields: ['offered_services'],
  acceptance: [{
    id: 'service-detail-profile-source',
    description: 'Service detail must reference a recorded profile service.',
    check: (output, ctx) => ({
      passed: Boolean(knownService(ctx, output.sourceServiceId)),
      reason: 'Service detail referenced an unlisted service.',
    }),
  }],
  run: (input, ctx) => {
    if (!knownService(ctx, input.serviceId)) throw new Error('The service is not in this workspace profile.');
    return {
      sourceServiceId: input.serviceId,
      titleTemplate: '{serviceName}',
      introTemplate: 'Ask {displayName} about {serviceName} and whether it suits your property.',
      scopePrompt: 'Confirm the exact work, materials, availability and price before booking.',
    };
  },
};

const serviceAreaInput = z.object({ areaName: z.string().trim().min(1).max(120) }).strict();
const serviceAreaOutput = z.object({
  sourceAreaIndex: z.number().int().nonnegative(),
  titleTemplate: z.string().min(1),
  bodyTemplate: z.string().min(1),
}).strict();

export const serviceAreaSkill: BuilderSkill<typeof serviceAreaInput, typeof serviceAreaOutput> = {
  id: 'skill.section.service_area',
  version: 1,
  purpose: 'Create local copy only for coverage areas the contractor has confirmed.',
  inputSchema: serviceAreaInput,
  outputSchema: serviceAreaOutput,
  mayInventCopy: true,
  mayStateFacts: false,
  requiresProfileFields: ['offered_services', 'service_areas', 'primary_city'],
  acceptance: [{
    id: 'area-profile-source',
    description: 'The selected area index must resolve to a profile service area.',
    check: (output, ctx) => ({
      passed: output.sourceAreaIndex < ctx.profile.serviceAreas.length,
      reason: 'Service area is not present in the verified profile.',
    }),
  }],
  run: (input, ctx) => {
    const sourceAreaIndex = ctx.profile.serviceAreas.findIndex((area) => area === input.areaName);
    if (sourceAreaIndex < 0) throw new Error('The requested area is not in this workspace profile.');
    return {
      sourceAreaIndex,
      titleTemplate: '{primaryService} in {serviceArea}',
      bodyTemplate: 'Contact {displayName} to confirm availability for work in {serviceArea}.',
    };
  },
};

const trustOutput = z.object({
  licenceProofAssetId: z.string().nullable(),
  insuranceProofAssetId: z.string().nullable(),
  ratingProofAssetId: z.string().nullable(),
  publicProofAssetIds: z.array(z.string()),
  ownerPrompts: z.array(z.string()),
}).strict();

export const trustBarSkill: BuilderSkill<typeof emptyInput, typeof trustOutput> = {
  id: 'skill.section.trust_bar',
  version: 1,
  purpose: 'Select verified proof only; never create trust badges, awards or credentials.',
  inputSchema: emptyInput,
  outputSchema: trustOutput,
  mayInventCopy: false,
  mayStateFacts: false,
  requiresProfileFields: [],
  acceptance: [{
    id: 'trust-proof-is-eligible',
    description: 'Every returned proof asset must meet profile and evidence requirements.',
    check: (output, ctx) => {
      const assets = new Map(ctx.proofAssets.map((asset) => [asset.id, asset]));
      const licence = output.licenceProofAssetId ? assets.get(output.licenceProofAssetId) : null;
      const insurance = output.insuranceProofAssetId ? assets.get(output.insuranceProofAssetId) : null;
      const rating = output.ratingProofAssetId ? assets.get(output.ratingProofAssetId) : null;
      const publicIds = output.publicProofAssetIds.every((id) => eligiblePublicProof(ctx).includes(id));
      return {
        passed:
          (!output.licenceProofAssetId || Boolean(licence?.verified && licence.kind === 'licence' && ctx.profile.licenceNumber)) &&
          (!output.insuranceProofAssetId || Boolean(insurance?.verified && insurance.kind === 'insurance' && ctx.profile.insured === true)) &&
          (!output.ratingProofAssetId || Boolean(rating?.id === matchingRatingProof(ctx))) &&
          publicIds,
        reason: 'Trust section referenced unverified or unsupported evidence.',
      };
    },
  }],
  run: (_input, ctx) => {
    const licence = ctx.profile.licenceNumber
      ? verified(ctx).find((asset) => asset.kind === 'licence')
      : undefined;
    const insurance = ctx.profile.insured === true
      ? verified(ctx).find((asset) => asset.kind === 'insurance')
      : undefined;
    const ratingProofAssetId = matchingRatingProof(ctx);
    const ownerPrompts: string[] = [];
    if (!licence) ownerPrompts.push('Add verified licence evidence before displaying a licensed claim.');
    if (!insurance) ownerPrompts.push('Add verified insurance evidence before displaying an insured claim.');
    if (ctx.profile.googleRating === null || ctx.profile.googleReviewCount === null) {
      ownerPrompts.push('Connect or verify the Google rating and review count before displaying them.');
    } else if (!ratingProofAssetId) {
      ownerPrompts.push('Verify a source record matching the saved rating and review count.');
    }
    return {
      licenceProofAssetId: licence?.id ?? null,
      insuranceProofAssetId: insurance?.id ?? null,
      ratingProofAssetId,
      publicProofAssetIds: eligiblePublicProof(ctx),
      ownerPrompts,
    };
  },
};

const reviewOutput = z.object({
  visibleReviewIds: z.array(z.string()),
  ownerPrompts: z.array(z.string()),
}).strict();

export const reviewsSkill: BuilderSkill<typeof emptyInput, typeof reviewOutput> = {
  id: 'skill.section.reviews',
  version: 1,
  purpose: 'Select real verified review records or omit testimonials and prompt the owner.',
  inputSchema: emptyInput,
  outputSchema: reviewOutput,
  mayInventCopy: false,
  mayStateFacts: false,
  requiresProfileFields: [],
  acceptance: [{
    id: 'reviews-have-evidence',
    description: 'Every rendered review is backed by a verified review proof asset.',
    check: (output, ctx) => {
      const ids = new Set(verified(ctx).filter((asset) => asset.kind === 'review').map((asset) => asset.id));
      return { passed: output.visibleReviewIds.every((id) => ids.has(id)), reason: 'An unverified review was selected.' };
    },
  }],
  run: (_input, ctx) => {
    const visibleReviewIds = verified(ctx)
      .filter((asset) => asset.kind === 'review' && Boolean(asset.statement?.trim()) &&
        Boolean(asset.valueJson?.reviewerName || asset.valueJson?.authorName) &&
        Number.isInteger(asset.valueJson?.stars ?? asset.valueJson?.rating) &&
        Number(asset.valueJson?.stars ?? asset.valueJson?.rating) >= 1 &&
        Number(asset.valueJson?.stars ?? asset.valueJson?.rating) <= 5)
      .map((asset) => asset.id);
    return {
      visibleReviewIds,
      ownerPrompts: visibleReviewIds.length > 0
        ? []
        : ['Add real customer reviews with source evidence to enable testimonials.'],
    };
  },
};

const aboutInput = z.object({ tone: copyTone.default('plain_reassuring') }).strict();
const aboutOutput = z.object({
  bodyTemplate: z.string().min(1),
  ownerPrompt: z.string().nullable(),
}).strict();

export const aboutSectionSkill: BuilderSkill<typeof aboutInput, typeof aboutOutput> = {
  id: 'skill.section.about',
  version: 1,
  purpose: 'Explain the business without inventing its history, scale or qualifications.',
  inputSchema: aboutInput,
  outputSchema: aboutOutput,
  mayInventCopy: true,
  mayStateFacts: false,
  requiresProfileFields: ['display_name'],
  acceptance: [{
    id: 'about-has-factual-tokens',
    description: 'The about text keeps business identity profile-bound and cannot add years in business.',
    check: (output) => ({
      passed: hasToken(output.bodyTemplate, 'displayName') &&
        !/since\s+\d{4}|over\s+\d+\s+years|trusted\s+by\s+\d+/i.test(output.bodyTemplate),
      reason: 'About section attempted to state unsupported business history or scale.',
    }),
  }],
  run: (input) => ({
    bodyTemplate: input.tone === 'direct_tradesperson'
      ? 'Learn about {displayName} and the work the business is set up to discuss with you.'
      : 'Get to know {displayName} and how to contact the business about your project.',
    ownerPrompt: 'Add a short owner-approved business story if you want more detail on this section.',
  }),
};

const guaranteeOutput = z.object({
  visible: z.boolean(),
  guaranteeToken: z.literal('{guaranteeText}').nullable(),
  ownerPrompt: z.string().nullable(),
}).strict();

export const guaranteeSkill: BuilderSkill<typeof emptyInput, typeof guaranteeOutput> = {
  id: 'skill.section.guarantee',
  version: 1,
  purpose: 'Show only a guarantee supplied in the verified business profile.',
  inputSchema: emptyInput,
  outputSchema: guaranteeOutput,
  mayInventCopy: false,
  mayStateFacts: false,
  requiresProfileFields: [],
  acceptance: [{
    id: 'guarantee-is-profile-bound',
    description: 'A visible guarantee must have a non-empty profile guarantee field.',
    check: (output, ctx) => ({
      passed: output.visible
        ? output.guaranteeToken === '{guaranteeText}' && Boolean(ctx.profile.guaranteeText?.trim())
        : output.guaranteeToken === null,
      reason: 'A guarantee cannot be shown unless it is recorded in the profile.',
    }),
  }],
  run: (_input, ctx) => ({
    visible: Boolean(ctx.profile.guaranteeText?.trim()),
    guaranteeToken: ctx.profile.guaranteeText?.trim() ? '{guaranteeText}' : null,
    ownerPrompt: ctx.profile.guaranteeText?.trim()
      ? null
      : 'Add the exact guarantee the business offers, or leave this section off.',
  }),
};

const faqOutput = z.object({
  items: z.array(z.object({
    question: z.string().min(1),
    answer: z.null(),
    state: z.literal('needs_input'),
    ownerPrompt: z.string().min(1),
  }).strict()).min(1),
}).strict();

export const faqSkill: BuilderSkill<typeof emptyInput, typeof faqOutput> = {
  id: 'skill.section.faq',
  version: 1,
  purpose: 'Prepare useful FAQ prompts without inventing business policies or service promises.',
  inputSchema: emptyInput,
  outputSchema: faqOutput,
  mayInventCopy: true,
  mayStateFacts: false,
  requiresProfileFields: [],
  acceptance: [{
    id: 'faq-answers-require-owner-input',
    description: 'No FAQ answer is publishable until the owner supplies it.',
    check: (output) => ({
      passed: output.items.every((item) => item.answer === null && item.state === 'needs_input'),
      reason: 'FAQ answers must remain owner-supplied facts.',
    }),
  }],
  run: () => ({
    items: [
      { question: 'What work can the business help with?', answer: null, state: 'needs_input', ownerPrompt: 'Add the services and work types the business accepts.' },
      { question: 'Which areas does the business cover?', answer: null, state: 'needs_input', ownerPrompt: 'Confirm the service areas before publishing an answer.' },
      { question: 'How are visits and prices arranged?', answer: null, state: 'needs_input', ownerPrompt: 'Explain how customers request a visit and receive a price.' },
    ],
  }),
};

const bookingOutput = z.object({
  primaryChannel: z.enum(['phone', 'lead_form']),
  phoneToken: z.literal('{phoneE164}').nullable(),
  heading: z.string().min(1),
  helperText: z.string().min(1),
  ownerPrompt: z.string().nullable(),
}).strict();

export const bookingSkill: BuilderSkill<typeof emptyInput, typeof bookingOutput> = {
  id: 'skill.section.booking',
  version: 1,
  purpose: 'Choose a conversion path that exists in the profile or the site lead form.',
  inputSchema: emptyInput,
  outputSchema: bookingOutput,
  mayInventCopy: true,
  mayStateFacts: false,
  requiresProfileFields: [],
  acceptance: [{
    id: 'booking-channel-has-target',
    description: 'Phone conversion requires a phone token; otherwise use the internal lead form.',
    check: (output, ctx) => ({
      passed: output.primaryChannel === 'phone'
        ? Boolean(ctx.profile.phoneE164 && output.phoneToken === '{phoneE164}')
        : output.phoneToken === null,
      reason: 'Booking CTA has no valid destination.',
    }),
  }],
  run: (_input, ctx) => ({
    primaryChannel: ctx.profile.phoneE164 ? 'phone' : 'lead_form',
    phoneToken: ctx.profile.phoneE164 ? '{phoneE164}' : null,
    heading: ctx.profile.phoneE164 ? 'Speak with the business' : 'Request a quote',
    helperText: 'Share what you need and the business can follow up.',
    ownerPrompt: ctx.profile.phoneE164 ? null : 'Add a public business phone number to enable direct calling.',
  }),
};

const footprintOutput = z.object({
  cityToken: z.literal('{primaryCity}'),
  areaIndexes: z.array(z.number().int().nonnegative()),
  hoursToken: z.literal('{hoursSummary}').nullable(),
  phoneToken: z.literal('{phoneE164}').nullable(),
  ownerPrompts: z.array(z.string()),
}).strict();

export const serviceFootprintSkill: BuilderSkill<typeof emptyInput, typeof footprintOutput> = {
  id: 'skill.section.service_footprint',
  version: 1,
  purpose: 'Represent only contractor-confirmed locations, hours and contact details.',
  inputSchema: emptyInput,
  outputSchema: footprintOutput,
  mayInventCopy: false,
  mayStateFacts: false,
  requiresProfileFields: ['primary_city'],
  acceptance: [{
    id: 'footprint-indexes-valid',
    description: 'Area references must index the verified service-area list.',
    check: (output, ctx) => ({
      passed: output.areaIndexes.every((index) => index < ctx.profile.serviceAreas.length),
      reason: 'Service footprint references an unconfirmed coverage area.',
    }),
  }],
  run: (_input, ctx) => ({
    cityToken: '{primaryCity}',
    areaIndexes: ctx.profile.serviceAreas.map((_area, index) => index),
    hoursToken: ctx.profile.hoursSummary ? '{hoursSummary}' : null,
    phoneToken: ctx.profile.phoneE164 ? '{phoneE164}' : null,
    ownerPrompts: [
      ...(ctx.profile.serviceAreas.length ? [] : ['Add the neighbourhoods and areas the business actually covers.']),
      ...(ctx.profile.hoursSummary ? [] : ['Add the business opening hours if customers need them.']),
    ],
  }),
};

const ctaInput = z.object({ action: primaryAction.default('request_quote') }).strict();
const ctaOutput = z.object({
  label: z.string().min(1),
  target: z.enum(['phone', 'booking']),
  hrefTemplate: z.string().min(1),
}).strict();

export const ctaBandSkill: BuilderSkill<typeof ctaInput, typeof ctaOutput> = {
  id: 'skill.section.cta_band',
  version: 1,
  purpose: 'Create one clear CTA with an actual phone or on-page booking target.',
  inputSchema: ctaInput,
  outputSchema: ctaOutput,
  mayInventCopy: true,
  mayStateFacts: false,
  requiresProfileFields: [],
  acceptance: [{
    id: 'cta-target-is-real',
    description: 'CTA links must resolve to phone or the builder booking section.',
    check: (output, ctx) => ({
      passed: output.target === 'phone'
        ? Boolean(ctx.profile.phoneE164 && output.hrefTemplate === 'tel:{phoneE164}')
        : output.hrefTemplate === '#booking',
      reason: 'CTA is a dead-end or has no real destination.',
    }),
  }],
  run: (input, ctx) => input.action === 'call' && ctx.profile.phoneE164
    ? { label: 'Call the business', target: 'phone', hrefTemplate: 'tel:{phoneE164}' }
    : { label: 'Request a quote', target: 'booking', hrefTemplate: '#booking' },
};

const footerOutput = z.object({
  displayNameToken: z.literal('{displayName}'),
  cityToken: z.literal('{primaryCity}'),
  phoneToken: z.literal('{phoneE164}').nullable(),
  serviceIds: z.array(z.string()),
  ownerPrompts: z.array(z.string()),
}).strict();

export const footerSkill: BuilderSkill<typeof emptyInput, typeof footerOutput> = {
  id: 'skill.section.footer',
  version: 1,
  purpose: 'Build consistent footer identity, contact and navigation from the profile.',
  inputSchema: emptyInput,
  outputSchema: footerOutput,
  mayInventCopy: false,
  mayStateFacts: false,
  requiresProfileFields: ['display_name', 'primary_city'],
  acceptance: [{
    id: 'footer-services-profile-bound',
    description: 'Footer links must point to profile services only.',
    check: (output, ctx) => {
      const ids = new Set(ctx.profile.services.map((service) => service.id));
      return { passed: output.serviceIds.every((id) => ids.has(id)), reason: 'Footer contains an unknown service link.' };
    },
  }],
  run: (_input, ctx) => ({
    displayNameToken: '{displayName}',
    cityToken: '{primaryCity}',
    phoneToken: ctx.profile.phoneE164 ? '{phoneE164}' : null,
    serviceIds: ctx.profile.services.map((service) => service.id),
    ownerPrompts: ctx.profile.email ? [] : ['Add a public email address if customers should contact the business by email.'],
  }),
};
