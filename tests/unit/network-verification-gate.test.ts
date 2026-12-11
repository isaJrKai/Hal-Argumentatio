import { describe, expect, it } from 'vitest';
import {
  enforceFailClosedOutreachGate,
  FailClosedOutreachError,
} from '../../src/lib/networkVerification';

describe('fail-closed outreach grounding gate', () => {
  const verifiedLead = {
    id: 'lead_verified',
    businessName: 'Verified Contractor',
    isSynthetic: false,
    sourceType: 'live_harvest',
    verificationStatus: 'VERIFIED',
    dnsVerified: true,
    businessIdentityConfirmed: true,
    websiteUrl: 'https://contractor.example.org',
    email: 'owner@contractor.example.org',
    channel: 'email' as const,
  };

  it('blocks unverified leads even when DNS is marked resolved', () => {
    expect(() => enforceFailClosedOutreachGate({
      ...verifiedLead,
      verificationStatus: 'UNVERIFIED_STAGING',
    })).toThrow(FailClosedOutreachError);
  });

  it('blocks AI-discovered leads until independent verification is recorded', () => {
    expect(() => enforceFailClosedOutreachGate({
      ...verifiedLead,
      sourceType: 'ai_discovery_unverified',
    })).toThrow(FailClosedOutreachError);
  });

  it('blocks synthetic leads even if other verification fields look valid', () => {
    expect(() => enforceFailClosedOutreachGate({
      ...verifiedLead,
      isSynthetic: true,
    })).toThrow(FailClosedOutreachError);
  });

  it('allows a verified, non-synthetic lead with a usable email address', () => {
    expect(() => enforceFailClosedOutreachGate(verifiedLead)).not.toThrow();
  });

  it('blocks leads that passed technical checks but lack human business-identity confirmation', () => {
    expect(() => enforceFailClosedOutreachGate({
      ...verifiedLead,
      businessIdentityConfirmed: false,
    })).toThrow(FailClosedOutreachError);

    expect(() => enforceFailClosedOutreachGate({
      ...verifiedLead,
      businessIdentityConfirmed: undefined,
    })).toThrow(FailClosedOutreachError);
  });

  it('blocks placeholder email addresses', () => {
    expect(() => enforceFailClosedOutreachGate({
      ...verifiedLead,
      email: 'dummy@example.com',
    })).toThrow(FailClosedOutreachError);
  });
});
