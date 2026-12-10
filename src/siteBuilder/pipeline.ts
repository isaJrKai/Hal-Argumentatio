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
import { bindBusinessProfileTokens } from './bindings';
import type { SkillContext } from './types';

export interface HomeServiceSectionDraft {
  hero: { headline: string; subheadline: string; primaryCtaLabel: string; primaryCtaTarget: 'phone' | 'booking' };
  services: { title: string; items: Array<{ sourceServiceId: string; title: string; description: string; href: string }> };
  serviceDetails: Array<{ sourceServiceId: string; title: string; intro: string; scopePrompt: string }>;
  serviceAreas: Array<{ sourceAreaIndex: number; title: string; body: string }>;
  trust: { licenceProofAssetId: string | null; insuranceProofAssetId: string | null; ratingProofAssetId: string | null; publicProofAssetIds: string[]; ownerPrompts: string[] };
  reviews: { visibleReviewIds: string[]; ownerPrompts: string[] };
  about: { body: string; ownerPrompt: string | null };
  guarantee: { visible: boolean; text: string | null; ownerPrompt: string | null };
  faqs: Array<{ question: string; answer: null; state: 'needs_input'; ownerPrompt: string }>;
  booking: { primaryChannel: 'phone' | 'lead_form'; phone: string | null; heading: string; helperText: string; ownerPrompt: string | null };
  footprint: { city: string; areas: string[]; hours: string | null; phone: string | null; ownerPrompts: string[] };
  ctaBand: { label: string; href: string };
  footer: { displayName: string; city: string; phone: string | null; serviceLinks: Array<{ name: string; href: string }>; ownerPrompts: string[] };
}

export async function buildHomeServiceSectionDraft(
  context: Readonly<SkillContext>
): Promise<HomeServiceSectionDraft> {
  const [
    hero, services, trust, reviews, about, guarantee, faqs,
    booking, footprint, cta, footer,
  ] = await Promise.all([
    executeBuilderSkill(homeServiceHeroSkill, {}, context),
    executeBuilderSkill(servicesGridSkill, { maxItems: 6 }, context),
    executeBuilderSkill(trustBarSkill, {}, context),
    executeBuilderSkill(reviewsSkill, {}, context),
    executeBuilderSkill(aboutSectionSkill, {}, context),
    executeBuilderSkill(guaranteeSkill, {}, context),
    executeBuilderSkill(faqSkill, {}, context),
    executeBuilderSkill(bookingSkill, {}, context),
    executeBuilderSkill(serviceFootprintSkill, {}, context),
    executeBuilderSkill(ctaBandSkill, { action: 'request_quote' }, context),
    executeBuilderSkill(footerSkill, {}, context),
  ]);

  const serviceDetails = await Promise.all(context.profile.services.map(async (service) => {
    const detail = await executeBuilderSkill(serviceDetailSkill, { serviceId: service.id }, context);
    return {
      sourceServiceId: service.id,
      title: bindBusinessProfileTokens(detail.titleTemplate, context.profile, { serviceName: service.name }),
      intro: bindBusinessProfileTokens(detail.introTemplate, context.profile, { serviceName: service.name }),
      scopePrompt: detail.scopePrompt,
    };
  }));

  const serviceAreas = await Promise.all(context.profile.serviceAreas.map(async (area) => {
    const areaDraft = await executeBuilderSkill(serviceAreaSkill, { areaName: area }, context);
    return {
      sourceAreaIndex: areaDraft.sourceAreaIndex,
      title: bindBusinessProfileTokens(areaDraft.titleTemplate, context.profile, { serviceArea: area }),
      body: bindBusinessProfileTokens(areaDraft.bodyTemplate, context.profile, { serviceArea: area }),
    };
  }));

  const serviceCards = services.items.map((item) => {
    const service = context.profile.services.find((candidate) => candidate.id === item.sourceServiceId);
    if (!service) throw new Error('A services-grid skill returned a service outside the verified profile.');
    return {
      sourceServiceId: service.id,
      title: bindBusinessProfileTokens(item.titleTemplate, context.profile, { serviceName: service.name }),
      description: bindBusinessProfileTokens(item.descriptionTemplate, context.profile, { serviceName: service.name }),
      href: item.hrefTemplate.replace('{serviceSlug}', service.slug),
    };
  });

  const phone = context.profile.phoneE164;
  const areas = footprint.areaIndexes.map((index) => context.profile.serviceAreas[index]);
  const serviceLinks = footer.serviceIds.flatMap((id) => {
    const service = context.profile.services.find((candidate) => candidate.id === id);
    return service ? [{ name: service.name, href: '/services/' + service.slug }] : [];
  });

  return {
    hero: {
      headline: bindBusinessProfileTokens(hero.headlineTemplate, context.profile),
      subheadline: hero.subheadlineTemplate,
      primaryCtaLabel: hero.primaryCtaLabel,
      primaryCtaTarget: hero.primaryCtaTarget,
    },
    services: { title: services.title, items: serviceCards },
    serviceDetails,
    serviceAreas,
    trust: {
      licenceProofAssetId: trust.licenceProofAssetId ?? null,
      insuranceProofAssetId: trust.insuranceProofAssetId ?? null,
      ratingProofAssetId: trust.ratingProofAssetId ?? null,
      publicProofAssetIds: trust.publicProofAssetIds ?? [],
      ownerPrompts: trust.ownerPrompts ?? [],
    },
    reviews,
    about: {
      body: bindBusinessProfileTokens(about.bodyTemplate, context.profile),
      ownerPrompt: about.ownerPrompt,
    },
    guarantee: {
      visible: guarantee.visible,
      text: guarantee.guaranteeToken
        ? bindBusinessProfileTokens(guarantee.guaranteeToken, context.profile)
        : null,
      ownerPrompt: guarantee.ownerPrompt,
    },
    faqs: faqs.items,
    booking: {
      primaryChannel: booking.primaryChannel,
      phone: booking.phoneToken && phone ? phone : null,
      heading: booking.heading,
      helperText: booking.helperText,
      ownerPrompt: booking.ownerPrompt,
    },
    footprint: {
      city: bindBusinessProfileTokens(footprint.cityToken, context.profile),
      areas,
      hours: footprint.hoursToken ? bindBusinessProfileTokens(footprint.hoursToken, context.profile) : null,
      phone: footprint.phoneToken && phone ? phone : null,
      ownerPrompts: footprint.ownerPrompts,
    },
    ctaBand: {
      label: cta.label,
      href: cta.target === 'phone' && phone
        ? bindBusinessProfileTokens(cta.hrefTemplate, context.profile)
        : '#booking',
    },
    footer: {
      displayName: bindBusinessProfileTokens(footer.displayNameToken, context.profile),
      city: bindBusinessProfileTokens(footer.cityToken, context.profile),
      phone: footer.phoneToken && phone ? phone : null,
      serviceLinks,
      ownerPrompts: footer.ownerPrompts,
    },
  };
}
