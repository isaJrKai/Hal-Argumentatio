import { describe, expect, it } from 'vitest';
import {
  areaExtractSkill,
  intakeInterviewSkill,
  proofAuditSkill,
  serviceExtractSkill,
  tradeClassifySkill,
} from '../../src/siteBuilder/intakeSkills';
import { executeBuilderSkill } from '../../src/siteBuilder/runtime';
import { getAllBuilderSkills, runRegisteredBuilderSkill } from '../../src/siteBuilder/registry';
import type { SkillContext } from '../../src/siteBuilder/types';

const context: SkillContext = {
  workspaceId: 'workspace-intake',
  requestId: 'intake-1',
  profile: {
    workspaceId: 'workspace-intake',
    legalName: '',
    displayName: '',
    trade: '',
    primaryCity: '',
    serviceAreas: [],
    services: [],
    phoneE164: null,
    whatsappE164: null,
    email: null,
    hoursSummary: null,
    yearsInBusiness: null,
    licenceNumber: null,
    insured: null,
    googleRating: null,
    googleReviewCount: null,
    guaranteeText: null,
    currency: 'UGX',
    tone: 'plain_reassuring',
  },
  proofAssets: [],
};

describe('Tier 1 home-service intake and proof audit skills', () => {
  it('registers every Tier 1 intake skill under a versioned, fact-disabled contract', () => {
    const ids = getAllBuilderSkills().map((skill) => skill.id);
    expect(ids).toEqual(expect.arrayContaining([
      'skill.intake.interview',
      'skill.intake.trade_classify',
      'skill.intake.service_extract',
      'skill.intake.area_extract',
      'skill.intake.proof_audit',
    ]));
    expect(getAllBuilderSkills().every((skill) => skill.mayStateFacts === false)).toBe(true);
  });

  it('asks only for missing required facts and preserves supplied answers as unconfirmed', async () => {
    const output = await executeBuilderSkill(intakeInterviewSkill, {
      answers: {
        legalName: 'Kampala Drain Services Limited',
        displayName: 'Kampala Drain Services',
        primaryCity: 'Kampala',
        offeredServices: ['Drain clearing', 'Leak repairs'],
      },
    }, context);

    expect(output.draft.legalName).toBe('Kampala Drain Services Limited');
    expect(output.fieldStatus.legalName).toBe('owner_supplied_pending_confirmation');
    expect(output.fieldStatus.tradeDescription).toBe('not_supplied');
    expect(output.missingRequiredFields).toEqual(['tradeDescription']);
    expect(output.ownerQuestions).toEqual([{
      field: 'tradeDescription',
      question: 'What type of home-service work does the business actually provide?',
    }]);
    expect(output.canCreateVerifiedProfile).toBe(false);
  });

  it('proposes a trade only from explicit wording and never writes it as a verified fact', async () => {
    const output = await executeBuilderSkill(tradeClassifySkill, {
      description: 'Our plumbing team repairs leaking pipes, blocked drains and water heaters.',
    }, context);
    expect(output.proposedTrade).toBe('plumbing');
    expect(output.matchedTerms).toEqual(expect.arrayContaining(['plumb', 'drain']));
    expect(output.status).toBe('proposed_needs_owner_confirmation');
    expect(output.canWriteToVerifiedProfile).toBe(false);
  });

  it('does not guess a trade from an ambiguous business description', async () => {
    const output = await executeBuilderSkill(tradeClassifySkill, {
      description: 'We provide quality home services.',
    }, context);
    expect(output.proposedTrade).toBeNull();
    expect(output.status).toBe('unclassified_needs_owner_input');
  });

  it('extracts only explicitly listed services and keeps all candidates unconfirmed', async () => {
    const output = await executeBuilderSkill(serviceExtractSkill, {
      offeredServices: ['Drain clearing', 'Leak repairs', 'Drain clearing'],
    }, context);
    expect(output.candidates.map((item) => item.name)).toEqual(['Drain clearing', 'Leak repairs']);
    expect(output.candidates.every((item) => item.status === 'needs_owner_confirmation')).toBe(true);
    expect(output.canWriteToVerifiedProfile).toBe(false);
  });

  it('keeps service coverage to explicitly named places and does not add neighbouring areas', async () => {
    const output = await executeBuilderSkill(areaExtractSkill, {
      primaryCity: 'Kampala',
      serviceAreas: ['Ntinda', 'Bukoto', 'Ntinda'],
    }, context);
    expect(output.primaryCity).toBe('Kampala');
    expect(output.serviceAreas.map((area) => area.name)).toEqual(['Ntinda', 'Bukoto']);
    expect(output.canWriteToVerifiedProfile).toBe(false);
  });

  it('clears a licence claim only with a profile number and verified licence evidence', async () => {
    const profileContext: SkillContext = {
      ...context,
      profile: { ...context.profile, licenceNumber: 'LIC-UG-123' },
      proofAssets: [{
        id: 'verified-licence',
        workspaceId: context.workspaceId,
        kind: 'licence',
        verified: true,
        source: 'manual_verified',
        evidenceUrl: 'https://evidence.example.test/licence.pdf',
      }],
    };
    const output = await executeBuilderSkill(proofAuditSkill, {}, profileContext);
    expect(output.claims.licence).toBe('verified');
    expect(output.publishableProofAssetIds).toEqual(['verified-licence']);
  });

  it('requires matching Google source data for a rating and refuses imported reviews as rating evidence', async () => {
    const profileContext: SkillContext = {
      ...context,
      profile: { ...context.profile, googleRating: 4.8, googleReviewCount: 120 },
      proofAssets: [{
        id: 'legacy-review',
        workspaceId: context.workspaceId,
        kind: 'review',
        verified: true,
        source: 'imported',
        valueJson: { googleRating: 4.8, googleReviewCount: 120 },
      }],
    };
    const blocked = await executeBuilderSkill(proofAuditSkill, {}, profileContext);
    expect(blocked.claims.googleRating).toBe('missing_matching_google_evidence');

    const backed: SkillContext = {
      ...profileContext,
      proofAssets: [{
        ...profileContext.proofAssets[0],
        id: 'google-rating-proof',
        source: 'google',
        evidenceUrl: 'https://evidence.example.test/google-rating',
      }],
    };
    const approved = await executeBuilderSkill(proofAuditSkill, {}, backed);
    expect(approved.claims.googleRating).toBe('verified');
    expect(approved.publishableProofAssetIds).toEqual([]);
  });


  it('treats absent optional trust fields as no claim rather than a publication blocker', async () => {
    const output = await executeBuilderSkill(proofAuditSkill, {}, context);
    expect(output.claims).toMatchObject({
      licence: 'not_claimed',
      insurance: 'not_claimed',
      googleRating: 'not_claimed',
      yearsInBusiness: 'not_claimed',
      guarantee: 'not_claimed',
    });
    expect(output.allTrustClaimsCleared).toBe(true);
    expect(output.publishableProofAssetIds).toEqual([]);
  });

  it('keeps insurance, years and guarantees blocked until their specific gates are met', async () => {
    const profileContext: SkillContext = {
      ...context,
      profile: {
        ...context.profile,
        insured: true,
        yearsInBusiness: 12,
        guaranteeText: 'Workmanship guarantee',
      },
    };
    const output = await runRegisteredBuilderSkill('skill.intake.proof_audit', {}, profileContext) as {
      claims: Record<string, string>;
      ownerPrompts: string[];
    };
    expect(output.claims.insurance).toBe('missing_verified_evidence');
    expect(output.claims.yearsInBusiness).toBe('requires_evidence');
    expect(output.claims.guarantee).toBe('requires_owner_confirmation');
    expect(output.ownerPrompts).toHaveLength(3);
  });
});
