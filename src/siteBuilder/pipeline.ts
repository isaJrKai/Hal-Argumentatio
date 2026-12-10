import { executeBuilderSkill } from './runtime';
import {
  aboutSectionSkill,
  homeServiceHeroSkill,
  reviewsSkill,
  servicesGridSkill,
  trustBarSkill,
} from './sectionSkills';
import { bindBusinessProfileTokens } from './bindings';
import type { SkillContext } from './types';

export interface HomeServiceSectionDraft {
  hero: {
    headline: string;
    subheadline: string;
    primaryCtaLabel: string;
  };
  services: {
    title: string;
    items: Array<{ sourceServiceId: string; title: string; description: string; href: string }>;
  };
  trust: { visibleAssetIds: string[]; ownerPrompts: string[] };
  reviews: { visibleAssetIds: string[]; ownerPrompts: string[] };
  about: { body: string };
}

/**
 * Compose a draft section tree from verified profile facts and proof assets.
 * Skills return copy templates/tokens only; this binding stage supplies facts.
 */
export async function buildHomeServiceSectionDraft(
  context: Readonly<SkillContext>
): Promise<HomeServiceSectionDraft> {
  const [hero, services, trust, reviews, about] = await Promise.all([
    executeBuilderSkill(homeServiceHeroSkill, {}, context),
    executeBuilderSkill(servicesGridSkill, { maxItems: 6 }, context),
    executeBuilderSkill(trustBarSkill, {}, context),
    executeBuilderSkill(reviewsSkill, {}, context),
    executeBuilderSkill(aboutSectionSkill, {}, context),
  ]);

  return {
    hero: {
      headline: bindBusinessProfileTokens(hero.headlineTemplate, context.profile),
      subheadline: hero.subheadlineTemplate,
      primaryCtaLabel: hero.primaryCtaLabel,
    },
    services: {
      title: services.title,
      items: services.items.map((item) => {
        const service = context.profile.services.find((candidate) => candidate.id === item.sourceServiceId);
        if (!service) throw new Error('A service skill returned an item outside the current profile.');
        return {
          sourceServiceId: service.id,
          title: bindBusinessProfileTokens(item.titleToken, {
            ...context.profile,
            services: [service],
          }),
          description: bindBusinessProfileTokens(item.descriptionTemplate, {
            ...context.profile,
            services: [service],
          }),
          href: item.hrefTemplate.replace('{serviceSlug}', service.slug),
        };
      }),
    },
    trust: trust,
    reviews: reviews,
    about: {
      body: bindBusinessProfileTokens(about.bodyTemplate, context.profile),
    },
  };
}
