import type { BuilderProfileContext } from './types';

const profileTokenValues = (profile: BuilderProfileContext): Record<string, string | null> => ({
  displayName: profile.displayName,
  legalName: profile.legalName,
  trade: profile.trade,
  primaryCity: profile.primaryCity,
  primaryService: profile.services[0]?.name ?? null,
  serviceName: profile.services[0]?.name ?? null,
  phoneE164: profile.phoneE164,
  whatsappE164: profile.whatsappE164,
  email: profile.email,
  hoursSummary: profile.hoursSummary,
  guaranteeText: profile.guaranteeText,
  currency: profile.currency,
});

export function bindBusinessProfileTokens(
  template: string,
  profile: BuilderProfileContext,
  additionalTokens: Readonly<Record<string, string>> = {}
): string {
  const values: Record<string, string | null> = {
    ...profileTokenValues(profile),
    ...additionalTokens,
  };
  return template.replace(/\{([A-Za-z][A-Za-z0-9]*)\}/g, (_token, name: string) => {
    if (!(name in values)) throw new Error('Unsupported business-profile token "{' + name + '}".');
    const value = values[name];
    if (value === null || value === undefined || value.trim() === '') {
      throw new Error('Business profile is missing the required value for "{' + name + '}".');
    }
    return value;
  });
}
