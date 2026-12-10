import { z } from 'zod';
import type { BuilderSkill, SkillContext } from './types';

const claimKind = z.enum([
  'business_name',
  'trade',
  'service',
  'service_area',
  'phone',
  'hours',
  'licence',
  'insurance',
  'google_rating',
  'review_count',
  'review',
  'years_in_business',
  'guarantee',
  'price',
  'business_metric',
  'award',
  'press',
  'certification',
  'case_study',
]);

const claimSchema = z.object({
  kind: claimKind,
  text: z.string().trim().min(1).max(1200),
  value: z.union([z.string(), z.number(), z.boolean()]),
  sourceId: z.string().optional(),
  evidenceAssetIds: z.array(z.string()).default([]),
}).strict();

const sectionSchema = z.object({
  id: z.string().min(1),
  type: z.string().min(1),
  copy: z.array(z.string().max(10000)).max(100),
  claims: z.array(claimSchema).max(200),
}).strict();

const truthCheckInput = z.object({
  sections: z.array(sectionSchema).min(1).max(100),
}).strict();

const failedClaimSchema = z.object({
  text: z.string(),
  kind: z.string(),
  reason: z.string(),
}).strict();

const truthCheckOutput = z.object({
  allPassed: z.boolean(),
  sectionResults: z.array(z.object({
    sectionId: z.string(),
    passed: z.boolean(),
    failedClaims: z.array(failedClaimSchema),
  }).strict()),
  regenerateSectionIds: z.array(z.string()),
  ownerPrompts: z.array(z.string()),
}).strict();

type Claim = z.output<typeof claimSchema>;
type Section = z.output<typeof sectionSchema>;
type FailedClaim = z.output<typeof failedClaimSchema>;

function includesExact(values: readonly string[], candidate: unknown): boolean {
  return typeof candidate === 'string' &&
    values.some((value) => value.toLocaleLowerCase() === candidate.trim().toLocaleLowerCase());
}

function evidenceFor(
  claim: Claim,
  context: Readonly<SkillContext>,
  kind: string,
  options: { requireUrl?: boolean; source?: string } = {}
) {
  return context.proofAssets.find((asset) =>
    claim.evidenceAssetIds.includes(asset.id) &&
    asset.workspaceId === context.workspaceId &&
    asset.verified &&
    asset.kind === kind &&
    (!options.requireUrl || Boolean(asset.evidenceUrl)) &&
    (!options.source || asset.source === options.source)
  );
}

function evaluateClaim(claim: Claim, context: Readonly<SkillContext>): string | null {
  const profile = context.profile;
  switch (claim.kind) {
    case 'business_name':
      return typeof claim.value === 'string' &&
        (claim.value === profile.displayName || claim.value === profile.legalName)
        ? null : 'Business name does not match the verified business profile.';
    case 'trade':
      return typeof claim.value === 'string' && claim.value.toLowerCase() === profile.trade.toLowerCase()
        ? null : 'Trade does not match the verified business profile.';
    case 'service': {
      const service = profile.services.find((item) =>
        item.id === claim.sourceId && item.name === claim.value
      );
      return service ? null : 'Service is not present in the verified business profile.';
    }
    case 'service_area':
      return includesExact([profile.primaryCity, ...profile.serviceAreas], claim.value)
        ? null : 'Service area is not listed in the verified service footprint.';
    case 'phone':
      return typeof claim.value === 'string' &&
        (claim.value === profile.phoneE164 || claim.value === profile.whatsappE164)
        ? null : 'Phone number does not match a verified profile contact.';
    case 'hours': {
      const hours = profile.hoursSummary;
      return typeof claim.value === 'string' && hours === claim.value
        ? null : 'Opening-hours claim does not match the profile hours.';
    }
    case 'licence': {
      if (typeof claim.value !== 'string' || claim.value !== profile.licenceNumber) {
        return 'Licence claim does not match the profile licence number.';
      }
      return evidenceFor(claim, context, 'licence', { requireUrl: true })
        ? null : 'Licence claim has no matching verified licence evidence.';
    }
    case 'insurance':
      if (claim.value !== true || profile.insured !== true) {
        return 'Insured claim is not confirmed by the business profile.';
      }
      return evidenceFor(claim, context, 'insurance', { requireUrl: true })
        ? null : 'Insured claim has no matching verified insurance evidence.';
    case 'google_rating': {
      if (typeof claim.value !== 'number' || profile.googleRating !== claim.value) {
        return 'Rating does not match the verified business profile.';
      }
      return evidenceFor(claim, context, 'review', { source: 'google' })?.valueJson?.googleRating === claim.value
        ? null : 'Rating has no matching verified Google evidence.';
    }
    case 'review_count': {
      if (typeof claim.value !== 'number' || profile.googleReviewCount !== claim.value) {
        return 'Review count does not match the verified business profile.';
      }
      return evidenceFor(claim, context, 'review', { source: 'google' })?.valueJson?.googleReviewCount === claim.value
        ? null : 'Review count has no matching verified Google evidence.';
    }
    case 'review': {
      if (typeof claim.value !== 'string') return 'Review text must be a string.';
      const asset = evidenceFor(claim, context, 'review');
      return asset && asset.statement === claim.value
        ? null : 'Review text is not backed by a matching verified review asset.';
    }
    case 'years_in_business': {
      if (typeof claim.value !== 'number' || profile.yearsInBusiness !== claim.value) {
        return 'Years-in-business claim does not match the profile.';
      }
      return evidenceFor(claim, context, 'case_study')?.valueJson?.yearsInBusiness === claim.value
        ? null : 'Years-in-business claim has no matching dated evidence.';
    }
    case 'guarantee': {
      if (typeof claim.value !== 'string' || profile.guaranteeText !== claim.value) {
        return 'Guarantee does not match the contractor-stated profile text.';
      }
      return evidenceFor(claim, context, 'case_study')?.valueJson?.confirmedGuaranteeText === claim.value
        ? null : 'Guarantee has not been confirmed as real and honoured by evidence.';
    }
    case 'price':
      return 'Pricing is not a verified field in the current business profile; omit it until a pricing source is added.';
    case 'business_metric': {
      const asset = evidenceFor(claim, context, 'case_study');
      const label = asset?.valueJson?.metricLabel;
      const metricValue = asset?.valueJson?.metricValue;
      return asset && label === claim.sourceId && metricValue === claim.value
        ? null : 'Business metric has no matching verified case-study evidence.';
    }
    case 'award':
    case 'press':
    case 'certification':
    case 'case_study': {
      const asset = evidenceFor(claim, context, claim.kind, { requireUrl: true });
      return asset && typeof claim.value === 'string' && asset.statement === claim.value
        ? null : `${claim.kind} claim has no matching verified evidence asset.`;
    }
  }
}

const unannotatedDetectors: Array<{ kind: Claim['kind']; pattern: RegExp; prompt: string }> = [
  { kind: 'licence', pattern: /\b(?:licensed|licenced|licence|license)\b/i, prompt: 'Verify the licence number and evidence before using a licensed claim.' },
  { kind: 'insurance', pattern: /\b(?:insured|insurance)\b/i, prompt: 'Verify current insurance evidence before using an insured claim.' },
  { kind: 'google_rating', pattern: /\b[0-5](?:\.\d)?\s*(?:stars?|\/5)\b/i, prompt: 'Verify the rating against the matching Google source record.' },
  { kind: 'review_count', pattern: /\b\d[\d,]*\s+reviews?\b/i, prompt: 'Verify the review count against the matching source record.' },
  { kind: 'years_in_business', pattern: /\b(?:since\s+20\d{2}|\d+\s+years?\s+(?:in\s+business|of\s+experience))\b/i, prompt: 'Provide dated evidence for the years-in-business claim or remove it.' },
  { kind: 'business_metric', pattern: /\b\d[\d,]*\s+(?:jobs|projects|customers|clients)\b/i, prompt: 'Provide a verified case study for this business metric or remove it.' },
  { kind: 'guarantee', pattern: /\b(?:guarantee|guaranteed|warranty|warranted)\b/i, prompt: 'Confirm the guarantee is real and honoured before displaying it.' },
  { kind: 'price', pattern: /\b(?:UGX|KES|USD|KSh)\s?\d[\d,]*(?:\.\d{1,2})?\b|\$\s?\d[\d,]*(?:\.\d{1,2})?/i, prompt: 'Add a verified current price source or remove the price claim.' },
  { kind: 'phone', pattern: /\+[1-9][0-9\s()-]{7,}/, prompt: 'Use only a phone number stored in the verified business profile.' },
  { kind: 'award', pattern: /\b(?:award[- ]winning|winner of an award)\b/i, prompt: 'Attach a verified award evidence record or remove the claim.' },
  { kind: 'press', pattern: /\bas seen in\b/i, prompt: 'Attach a verified press evidence record or remove the claim.' },
  { kind: 'certification', pattern: /\bcertified\b/i, prompt: 'Attach a verified certification evidence record or remove the claim.' },
];

const ignoredLocationWords = new Set([
  'the', 'our', 'your', 'this', 'these', 'every', 'all', 'january', 'february',
  'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october',
  'november', 'december',
]);

function scanCopy(section: Section, context: Readonly<SkillContext>): FailedClaim[] {
  const failures: FailedClaim[] = [];
  for (const copy of section.copy) {
    for (const detector of unannotatedDetectors) {
      if (detector.pattern.test(copy)) {
        const annotated = section.claims.some((claim) =>
          claim.kind === detector.kind && copy.includes(claim.text)
        );
        if (!annotated) {
          failures.push({
            text: copy,
            kind: detector.kind,
            reason: 'Fact-like copy contains an unannotated claim.',
          });
        }
      }
    }

    const locationPattern = /\b(?:serving|serves|serve|near|around|in|across)\s+([A-Z][A-Za-z'-]+(?:\s+[A-Z][A-Za-z'-]+){0,2})\b/g;
    for (const match of copy.matchAll(locationPattern)) {
      const location = match[1]?.trim();
      if (!location || ignoredLocationWords.has(location.toLowerCase())) continue;
      const matchesServiceName = context.profile.services.some((service) =>
        service.name.toLowerCase() === location.toLowerCase()
      );
      if (matchesServiceName) continue;
      if (!includesExact([context.profile.primaryCity, ...context.profile.serviceAreas], location)) {
        failures.push({
          text: match[0],
          kind: 'service_area',
          reason: `Location "${location}" is not present in the verified service footprint.`,
        });
      }
    }

  }
  return failures;
}

export const truthCheckSkill: BuilderSkill<typeof truthCheckInput, typeof truthCheckOutput> = {
  id: 'skill.quality.truth_check',
  version: 1,
  purpose: 'Reject unsourced or invented factual claims by section and return only failing sections for regeneration.',
  inputSchema: truthCheckInput,
  outputSchema: truthCheckOutput,
  mayInventCopy: false,
  mayStateFacts: false,
  requiresProfileFields: [],
  acceptance: [{
    id: 'all-rendered-claims-have-profile-or-proof-backing',
    description: 'No unsourced trust, price, location, contact or numerical business claim reaches the next stage.',
    check: (output) => ({
      passed: output.allPassed === (output.regenerateSectionIds.length === 0) &&
        output.sectionResults.every((section) => section.passed === (section.failedClaims.length === 0)),
      reason: 'One or more rendered sections contain unverified claims.',
    }),
  }],
  run: (input, context) => {
    const sectionResults = input.sections.map((section) => {
      const failedClaims: FailedClaim[] = [];
      for (const claim of section.claims) {
        const appearsInCopy = section.copy.some((copy) => copy.includes(claim.text));
        if (!appearsInCopy) {
          failedClaims.push({
            text: claim.text,
            kind: claim.kind,
            reason: 'Claim annotation is not present in the rendered copy.',
          });
          continue;
        }
        const reason = evaluateClaim(claim, context);
        if (reason) failedClaims.push({ text: claim.text, kind: claim.kind, reason });
      }
      failedClaims.push(...scanCopy(section, context));
      const uniqueFailures = [...new Map(
        failedClaims.map((failure) => [
          `${failure.kind}:${failure.text}:${failure.reason}`,
          failure,
        ])
      ).values()];
      return {
        sectionId: section.id,
        passed: uniqueFailures.length === 0,
        failedClaims: uniqueFailures,
      };
    });
    const regenerateSectionIds = sectionResults
      .filter((section) => !section.passed)
      .map((section) => section.sectionId);
    const ownerPrompts = [...new Set(sectionResults.flatMap((section) =>
      section.failedClaims.map((failure) => failure.reason)
    ))];
    return {
      allPassed: regenerateSectionIds.length === 0,
      sectionResults,
      regenerateSectionIds,
      ownerPrompts,
    };
  },
};
