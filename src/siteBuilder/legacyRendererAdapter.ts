import { applyVerifiedBusinessDetails } from '../services/landingGenerator';
import { generateLandingPageHtml } from '../components/landing/htmlGenerator';
import type {
  LandingPageConfig,
  ReviewItem,
  ServiceItem,
  TradeType,
  TrustBadgeItem,
} from '../components/landing/types';
import { buildHomeServiceSectionDraft, type HomeServiceSectionDraft } from './pipeline';
import type { BuilderProofAssetContext, SkillContext } from './types';

const TRADE_TYPES: readonly TradeType[] = [
  'plumbing', 'hvac', 'roofing', 'electrical', 'landscaping', 'renovation',
  'general', 'sump_pump', 'waterproofing', 'flood_restoration', 'emergency_dispatch',
];

function legacyTrade(value: string): TradeType {
  return TRADE_TYPES.includes(value as TradeType) ? value as TradeType : 'general';
}

function stringValue(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function numberValue(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function toReview(asset: Readonly<BuilderProofAssetContext>): ReviewItem | null {
  if (!asset.verified || asset.kind !== 'review' || !asset.statement?.trim()) return null;
  const value = asset.valueJson || {};
  const author = stringValue(value.reviewerName) || stringValue(value.authorName);
  const stars = numberValue(value.stars) ?? numberValue(value.rating);
  if (!author || stars === null || !Number.isInteger(stars) || stars < 1 || stars > 5) return null;
  return {
    id: asset.id,
    name: author,
    location: stringValue(value.location) || '',
    date: stringValue(value.date) || '',
    stars,
    text: asset.statement,
    avatarUrl: stringValue(value.avatarUrl) || undefined,
    verified: true,
  };
}

function evidenceBadge(asset: Readonly<BuilderProofAssetContext>): TrustBadgeItem {
  return {
    id: asset.id,
    icon: '✓',
    title: asset.statement || 'Verified business evidence',
    subtitle: 'Evidence checked',
  };
}

/**
 * Bridges the governed Tier 3 section pipeline to HAL's existing HTML renderer.
 * It keeps the existing visual templates but strips demonstration claims.
 * This creates preview HTML only; it does not persist or publish a site.
 */
export interface LegacyRendererPreview {
  config: LandingPageConfig;
  sections: HomeServiceSectionDraft;
  html: string;
}

export async function renderHomeServiceSkillPreview(
  baseTemplate: LandingPageConfig,
  context: Readonly<SkillContext>
): Promise<LegacyRendererPreview> {
  if (baseTemplate.contractorId && baseTemplate.contractorId !== context.workspaceId) {
    throw new Error('The selected landing template belongs to another workspace.');
  }

  const sections = await buildHomeServiceSectionDraft(context);
  const profile = context.profile;
  const trade = legacyTrade(profile.trade);
  const config = JSON.parse(JSON.stringify(baseTemplate)) as LandingPageConfig;

  applyVerifiedBusinessDetails(config, {
    businessName: profile.displayName,
    city: profile.primaryCity,
    phone: profile.phoneE164 || '',
    address: '',
    trade,
    prompt: '',
  }, false);

  config.contractorId = context.workspaceId;
  config.businessName = profile.displayName;
  config.city = profile.primaryCity;
  config.phone = profile.phoneE164 || '';
  config.trade = trade;
  config.licenseNumber = sections.trust.licenceProofAssetId ? profile.licenceNumber || '' : '';
  config.title = profile.displayName + ' — ' + trade.replace(/_/g, ' ') + ' Services in ' + profile.primaryCity;
  config.branding.logoText = profile.displayName;

  config.sections.hero.headline = sections.hero.headline;
  config.sections.hero.subheadline = sections.hero.subheadline;
  config.sections.hero.badgeText = trade.replace(/_/g, ' ') + ' in ' + profile.primaryCity;
  config.sections.hero.heroImageUrl = '';

  config.sections.header.active = true;
  config.sections.header.ctaText = sections.hero.primaryCtaLabel;
  config.sections.lead_form.active = true;
  config.sections.lead_form.title = 'Request a quote from ' + profile.displayName;
  config.sections.lead_form.subtitle = 'Share the work you need and the business can follow up.';
  config.sections.lead_form.buttonText = 'Request a quote';
  config.sections.lead_form.dispatchNote = 'The business will contact you to discuss your request.';

  const serviceItems: ServiceItem[] = sections.services.items.map((item) => ({
    id: item.sourceServiceId,
    title: item.title,
    description: item.description,
  }));
  config.sections.services.active = serviceItems.length > 0;
  config.sections.services.title = sections.services.title;
  config.sections.services.subtitle = 'Ask the business to confirm scope, availability and pricing.';
  config.sections.services.items = serviceItems;

  const assetById = new Map(context.proofAssets.map((asset) => [asset.id, asset]));
  const badges: TrustBadgeItem[] = [];

  if (sections.trust.licenceProofAssetId && profile.licenceNumber) {
    const asset = assetById.get(sections.trust.licenceProofAssetId);
    if (asset?.verified && asset.kind === 'licence') {
      badges.push({ id: asset.id, icon: '✓', title: 'Licensed', subtitle: profile.licenceNumber });
    }
  }
  if (sections.trust.insuranceProofAssetId && profile.insured === true) {
    const asset = assetById.get(sections.trust.insuranceProofAssetId);
    if (asset?.verified && asset.kind === 'insurance') {
      badges.push({ id: asset.id, icon: '✓', title: 'Insured', subtitle: 'Verified insurance evidence' });
    }
  }
  if (sections.trust.ratingProofAssetId && profile.googleRating !== null && profile.googleReviewCount !== null) {
    badges.push({
      id: sections.trust.ratingProofAssetId,
      icon: '★',
      title: profile.googleRating.toFixed(1) + ' / 5.0',
      subtitle: profile.googleReviewCount + ' Google reviews',
    });
  }
  for (const proofId of sections.trust.publicProofAssetIds) {
    const asset = assetById.get(proofId);
    if (
      asset?.verified &&
      ['award', 'press', 'certification', 'case_study'].includes(asset.kind) &&
      asset.evidenceUrl?.startsWith('https://')
    ) badges.push(evidenceBadge(asset));
  }
  config.sections.trust_bar.active = badges.length > 0;
  config.sections.trust_bar.badges = badges;

  const reviews: ReviewItem[] = sections.reviews.visibleReviewIds.flatMap((id) => {
    const asset = assetById.get(id);
    const item = asset ? toReview(asset) : null;
    return item ? [item] : [];
  });
  const canShowAggregateRating = Boolean(
    sections.trust.ratingProofAssetId &&
    profile.googleRating !== null &&
    profile.googleReviewCount !== null
  );
  config.sections.reviews.active = reviews.length > 0;
  config.sections.reviews.title = 'Customer reviews';
  config.sections.reviews.subtitle = 'Verified review records supplied with the business profile.';
  config.sections.reviews.items = reviews;
  config.sections.reviews.rating = canShowAggregateRating ? profile.googleRating as number : 0;
  config.sections.reviews.totalReviews = canShowAggregateRating ? profile.googleReviewCount as number : 0;

  config.sections.service_areas.active = profile.serviceAreas.length > 0;
  config.sections.service_areas.title = 'Areas served';
  config.sections.service_areas.subtitle = 'Coverage areas confirmed by the business.';
  config.sections.service_areas.cities = [...profile.serviceAreas];
  config.sections.service_areas.guaranteeText = '';

  config.sections.guarantee.active = sections.guarantee.visible && Boolean(profile.guaranteeText?.trim());
  config.sections.guarantee.badgeText = config.sections.guarantee.active ? 'Business-stated guarantee' : '';
  config.sections.guarantee.title = config.sections.guarantee.active ? 'Guarantee' : '';
  config.sections.guarantee.description = config.sections.guarantee.active ? profile.guaranteeText || '' : '';
  config.sections.guarantee.ctaText = config.sections.guarantee.active ? 'Request a quote' : '';

  // The existing renderer has a real #lead-form anchor; this is the only
  // non-phone target. No fake booking URL or package link is generated.
  config.sections.faq.active = false;
  config.sections.faq.items = [];
  config.sections.online_booking.active = false;
  config.sections.online_booking.bookingUrl = '';
  config.sections.before_after.active = false;
  config.sections.before_after.items = [];
  config.sections.seasonal_alert.active = false;
  config.sections.seasonal_alert.bulletPoints = [];
  config.sections.announcement_bar.active = false;
  config.sections.announcement_bar.text = '';
  config.sections.announcement_bar.urgencyBadge = '';
  if (config.sections.bento_features) {
    config.sections.bento_features.active = false;
    config.sections.bento_features.items = [];
  }
  if (config.sections.pricing_packages) {
    config.sections.pricing_packages.active = false;
    config.sections.pricing_packages.items = [];
  }

  config.sections.sticky_mobile_call.active = Boolean(profile.phoneE164);
  config.sections.sticky_mobile_call.crewStatus = 'Contact the business';
  config.sections.sticky_mobile_call.buttonText = profile.phoneE164 ? 'Call ' + profile.phoneE164 : 'Request a quote';
  config.sections.footer.active = true;
  config.sections.footer.address = '';
  config.sections.footer.copyright = '© ' + new Date().getFullYear() + ' ' + profile.displayName + '.';

  config.seo.metaTitle = profile.displayName + ' | ' + trade.replace(/_/g, ' ') + ' in ' + profile.primaryCity;
  config.seo.metaDescription = 'Contact ' + profile.displayName + ' in ' + profile.primaryCity + ' about ' + trade.replace(/_/g, ' ') + ' services.';
  config.seo.schemaType = 'LocalBusiness';
  config.sectionOrder = [
    'hero', 'trust_bar', 'services', 'service_areas', 'reviews',
    'guarantee', 'lead_form', 'footer',
  ];

  return { config, sections, html: generateLandingPageHtml(config) };
}
