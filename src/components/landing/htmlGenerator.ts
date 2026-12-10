import { apiFetch } from '../../lib/apiClient';
import { LandingPageConfig } from './types';

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[char] || char));
}

function escapeConfigStrings<T>(value: T): T {
  if (typeof value === 'string') return escapeHtml(value) as T;
  if (Array.isArray(value)) return value.map(item => escapeConfigStrings(item)) as T;
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .map(([key, item]) => [key, escapeConfigStrings(item)])
    ) as T;
  }
  return value;
}

export function generateLandingPageHtml(config: LandingPageConfig): string {
  // Escape dynamic strings before they reach HTML text/attribute contexts.
  // Keep a separately JSON-serialized subset for the inline form handler.
  const scriptData = JSON.stringify({
    id: config.id,
    city: config.city,
    phone: config.phone || ''
  }).replace(/</g, '\\u003c');
  const safeConfig = escapeConfigStrings(config);
  const {
    id,
    businessName,
    city,
    phone,
    licenseNumber,
    branding,
    sectionOrder,
    sections,
    seo
  } = safeConfig;

  const cleanPhone = phone.replace(/[^0-9+]/g, '');
  const primaryColor = branding.primaryColor || '#0284c7';
  const secondaryColor = branding.secondaryColor || '#0f172a';
  const accentColor = branding.accentColor || '#f59e0b';
  const heroImageUrl = (() => {
    try {
      const candidate = new URL(config.sections.hero?.heroImageUrl || '');
      return candidate.protocol === 'https:' && candidate.hostname === 'images.unsplash.com'
        ? escapeHtml(candidate.toString())
        : '';
    } catch {
      return '';
    }
  })();

  // Include only business details supplied by the contractor; do not invent hours or pricing.
  const businessAddress = sections.footer?.address || '';
  const schemaJson = {
    "@context": "https://schema.org",
    "@type": seo.schemaType || "LocalBusiness",
    "name": businessName,
    ...(phone ? { "telephone": phone } : {}),
    // Hosting URL is unknown at generation time; omit rather than invent a canonical URL.
    "areaServed": city,
    "address": {
      "@type": "PostalAddress",
      "addressLocality": city,
      ...(businessAddress && !businessAddress.startsWith('Business address not provided')
        ? { "streetAddress": businessAddress }
        : {})
    }
  };

  // Render individual sections based on sectionOrder
  let renderedSections = '';

  for (const secKey of sectionOrder) {
    switch (secKey) {
      case 'announcement_bar':
        if (sections.announcement_bar?.active) {
          renderedSections += `
  <!-- Announcement Bar -->
  <div class="bg-amber-500 text-slate-950 px-4 py-2 text-center text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 shadow-sm">
    <span class="inline-block px-1.5 py-0.5 rounded bg-slate-950 text-amber-400 text-[10px] font-black mr-1">${sections.announcement_bar.urgencyBadge}</span>
    <span>${sections.announcement_bar.text}</span>
  </div>\n`;
        }
        break;

      case 'header':
        if (sections.header?.active) {
          renderedSections += `
  <!-- Header -->
  <header class="border-b border-slate-800/80 bg-slate-950/80 backdrop-blur-md sticky top-0 z-40">
    <div class="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
      <div class="flex items-center gap-3">
        <div class="w-9 h-9 rounded-xl bg-gradient-to-tr from-sky-500 to-amber-500 flex items-center justify-center font-black text-slate-950 text-base shadow-md">
          ${(branding.logoText || businessName).slice(0, 2).toUpperCase()}
        </div>
        <div>
          <span class="font-extrabold text-base sm:text-lg tracking-tight text-white block leading-tight">
            ${branding.logoText || businessName}
          </span>
          <span class="text-[11px] text-slate-400 block">${licenseNumber}</span>
        </div>
      </div>
      <div class="flex items-center gap-3">
        <div class="hidden sm:block text-right">
          <div class="text-[10px] uppercase font-bold text-amber-400 tracking-wider">Contact the Business</div>
          <div class="text-sm font-black text-white">${phone}</div>
        </div>
        <a href="${cleanPhone ? 'tel:' + cleanPhone : '#lead-form'}" class="bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold px-4 py-2.5 rounded-xl text-xs sm:text-sm transition flex items-center gap-2 shadow-lg hover:shadow-amber-500/20">
          <span>📞</span>
          <span class="hidden sm:inline">${sections.header.ctaText}</span>
          <span class="sm:hidden">\${cleanPhone ? 'Call Now' : 'Request a Quote'}</span>
        </a>
      </div>
    </div>
  </header>\n`;
        }
        break;

      case 'hero':
        if (sections.hero?.active) {
          renderedSections += `
  <!-- Hero Section -->
  <section class="relative overflow-hidden pt-8 pb-16 px-4 sm:px-6">
    <div class="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
      <div class="lg:col-span-7 space-y-6 text-center lg:text-left">
        <div class="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-800/90 border border-slate-700 text-sky-400 text-xs font-semibold shadow-inner">
          <span class="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
          <span>${sections.hero.badgeText}</span>
        </div>
        <h1 class="text-3xl sm:text-5xl font-black text-white tracking-tight leading-tight">
          ${sections.hero.headline}
        </h1>
        <p class="text-slate-300 text-sm sm:text-base leading-relaxed max-w-xl mx-auto lg:mx-0">
          ${sections.hero.subheadline}
        </p>

        <!-- Business Contact Details -->
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-left">
          <div class="p-3 rounded-xl bg-slate-800/50 border border-slate-700/60">
            <div class="text-amber-400 font-bold text-xs sm:text-sm">Service Area</div>
            <div class="text-[11px] text-slate-400 mt-0.5">${city}</div>
          </div>
          <div class="p-3 rounded-xl bg-slate-800/50 border border-slate-700/60">
            <div class="text-sky-400 font-bold text-xs sm:text-sm">Contact</div>
            <div class="text-[11px] text-slate-400 mt-0.5">${phone || 'Use the service request form'}</div>
          </div>
        </div>
        ${heroImageUrl ? `<figure class="mt-6 relative overflow-hidden rounded-2xl border border-slate-700/70 bg-slate-900/40 shadow-xl">
          <img src="${heroImageUrl}" alt="Illustrative trade photography" loading="eager" decoding="async" class="w-full h-52 sm:h-64 object-cover" />
          <figcaption class="absolute bottom-3 left-3 px-2.5 py-1 rounded-full bg-slate-950/80 text-slate-200 text-[10px] tracking-wide">Illustrative image</figcaption>
        </figure>` : ''}
      </div>

      <!-- Lead Capture Card (3-Field High Conversion) -->
      <div id="lead-form" class="lg:col-span-5">
        <div class="p-6 sm:p-7 rounded-2xl bg-slate-900/90 border border-slate-700/80 shadow-2xl relative backdrop-blur-md">
          <div class="absolute -top-3 right-6 bg-emerald-500 text-slate-950 font-black text-[10px] uppercase px-3 py-1 rounded-full shadow-md">
            Service Request
          </div>
          <h3 class="text-xl font-bold text-white mb-1">${sections.lead_form?.title || 'Contact the Business'}</h3>
          <p class="text-xs text-slate-400 mb-5 leading-relaxed">${sections.lead_form?.subtitle || 'Share your contact details and a brief description of the work you need.'}</p>

          <form id="contractor-dispatch-form" onsubmit="handleFormSubmit(event)" class="space-y-3.5">
            <div>
              <label class="block text-[11px] font-semibold text-slate-300 mb-1">Your Full Name *</label>
              <input type="text" id="lead-name" name="name" required placeholder="e.g. Sarah Jenkins" class="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white placeholder-slate-500 text-sm focus:outline-none focus:border-amber-400 transition" />
            </div>

            <div>
              <label class="block text-[11px] font-semibold text-slate-300 mb-1">Phone Number (For ETA SMS) *</label>
              <input type="tel" id="lead-phone" name="phone" required placeholder="Enter phone number" class="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white placeholder-slate-500 text-sm focus:outline-none focus:border-amber-400 transition" />
            </div>

            <div>
              <label class="block text-[11px] font-semibold text-slate-300 mb-1">Describe The Issue Or Service Needed *</label>
              <textarea id="lead-details" name="details" required rows="2" placeholder="e.g. Water leak under basement sink or no heat" class="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-white placeholder-slate-500 text-sm focus:outline-none focus:border-amber-400 transition"></textarea>
            </div>

            <button type="submit" id="submit-btn" class="w-full py-3.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-sm transition flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20 cursor-pointer">
              <span>${sections.lead_form?.buttonText || '⚡ Dispatch Technician Now'}</span>
            </button>
            <p class="text-[10.5px] text-slate-400 text-center mt-2">${sections.lead_form?.dispatchNote || 'Zero trip fee. Upfront quote guaranteed.'}</p>
          </form>

          <div id="form-success" class="hidden p-4 rounded-xl bg-emerald-950/80 border border-emerald-500 text-center space-y-2 mt-2">
            <div class="text-emerald-400 text-2xl font-bold">✓ Request Confirmed</div>
            <p class="text-xs text-slate-200">Your request was submitted. The business will contact you using the details you provided.</p>
          </div>
        </div>
      </div>
    </div>
  </section>\n`;
        }
        break;

      case 'trust_bar':
        if (sections.trust_bar?.active && sections.trust_bar.badges?.length > 0) {
          renderedSections += `
  <!-- Trust Bar -->
  <section class="max-w-6xl mx-auto px-4 sm:px-6 py-6">
    <div class="grid grid-cols-2 md:grid-cols-4 gap-3">
      ${sections.trust_bar.badges.map(b => `
        <div class="p-4 rounded-xl bg-slate-900/60 border border-slate-800 text-center">
          <div class="text-amber-400 text-base font-bold mb-1">${b.title}</div>
          <div class="text-xs text-slate-400">${b.subtitle}</div>
        </div>
      `).join('')}
    </div>
  </section>\n`;
        }
        break;

      case 'seasonal_alert':
        if (sections.seasonal_alert?.active) {
          renderedSections += `
  <!-- Seasonal Emergency Module -->
  <section class="max-w-4xl mx-auto px-4 sm:px-6 py-8">
    <div class="p-6 sm:p-8 rounded-2xl bg-gradient-to-r from-amber-950/40 via-slate-900 to-slate-900 border border-amber-500/40 shadow-xl space-y-4">
      <div class="inline-block px-3 py-1 rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/30 text-[10px] font-black tracking-wider uppercase">
        ${sections.seasonal_alert.tag}
      </div>
      <h3 class="text-2xl font-black text-white">${sections.seasonal_alert.title}</h3>
      <p class="text-xs sm:text-sm text-slate-300 leading-relaxed">${sections.seasonal_alert.description}</p>
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
        ${(sections.seasonal_alert.bulletPoints || []).map(pt => `
          <div class="p-3 rounded-xl bg-slate-950/60 border border-slate-800 text-xs text-slate-300 flex items-start gap-2">
            <span class="text-amber-400 font-bold shrink-0">✓</span>
            <span>${pt}</span>
          </div>
        `).join('')}
      </div>
    </div>
  </section>\n`;
        }
        break;

      case 'services':
        if (sections.services?.active && sections.services.items?.length > 0) {
          renderedSections += `
  <!-- Services: responsive bento composition -->
  <section class="max-w-6xl mx-auto px-4 sm:px-6 py-12">
    <div class="max-w-2xl mb-8 space-y-2">
      <p class="text-xs font-bold uppercase tracking-[0.18em] text-amber-400">What We Do</p>
      <h2 class="text-2xl sm:text-4xl font-black text-white tracking-tight">${sections.services.title}</h2>
      <p class="text-sm sm:text-base text-slate-400 leading-relaxed">${sections.services.subtitle}</p>
    </div>
    <div class="grid grid-cols-1 md:grid-cols-6 gap-4">
      ${sections.services.items.map((s, index) => {
        const spanClass = sections.services.items.length === 1
          ? 'md:col-span-6'
          : sections.services.items.length === 3
            ? (index === 0 ? 'md:col-span-4 min-h-64' : index === 1 ? 'md:col-span-2 min-h-64' : 'md:col-span-6')
            : 'md:col-span-3';
        return `
        <article class="${spanClass} p-6 sm:p-7 rounded-2xl bg-slate-900/60 border border-slate-800 hover:border-slate-600 transition flex flex-col justify-between gap-6">
          <div class="max-w-2xl space-y-3">
            <span class="text-[10px] font-bold uppercase tracking-[0.16em] text-amber-400">Service</span>
            <h3 class="text-lg sm:text-xl font-bold text-white tracking-tight">${s.title}</h3>
            <p class="text-sm text-slate-400 leading-relaxed">${s.description}</p>
          </div>
          <div class="pt-4 border-t border-slate-800/80 flex items-center justify-between gap-4">
            <span class="text-sm font-semibold text-slate-300">${s.priceEstimate || 'Discuss Scope'}</span>
            <a href="#lead-form" class="text-xs text-amber-400 hover:text-amber-300 font-bold flex items-center gap-1">
              Request details <span aria-hidden="true">→</span>
            </a>
          </div>
        </article>`;
      }).join('')}
    </div>
  </section>\\n`;
        }
        break;

      case 'before_after':
        if (sections.before_after?.active && sections.before_after.items?.length > 0) {
          renderedSections += `
  <!-- Before & After Showcase -->
  <section class="max-w-5xl mx-auto px-4 sm:px-6 py-10">
    <div class="text-center max-w-xl mx-auto mb-8 space-y-2">
      <h2 class="text-2xl font-black text-white">${sections.before_after.title}</h2>
      <p class="text-xs text-slate-400">${sections.before_after.subtitle}</p>
    </div>
    <div class="space-y-6">
      ${sections.before_after.items.map(item => `
        <div class="p-6 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-4">
          <div class="flex items-center justify-between">
            <h4 class="text-base font-bold text-white">${item.title}</h4>
            <span class="text-xs text-slate-400 font-mono">📍 ${item.location}</span>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div class="rounded-xl overflow-hidden border border-slate-700/60 relative group">
              <span class="absolute top-2 left-2 bg-red-600 text-white text-[10px] font-black uppercase px-2 py-0.5 rounded shadow">Before</span>
              <img src="${item.beforeImg}" alt="Before" class="w-full h-48 sm:h-56 object-cover" />
            </div>
            <div class="rounded-xl overflow-hidden border border-slate-700/60 relative group">
              <span class="absolute top-2 left-2 bg-emerald-600 text-white text-[10px] font-black uppercase px-2 py-0.5 rounded shadow">After</span>
              <img src="${item.afterImg}" alt="After" class="w-full h-48 sm:h-56 object-cover" />
            </div>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-2">
            <div class="p-3 rounded-lg bg-slate-950/60 border border-slate-800/80">
              <strong class="text-red-400 block mb-0.5">The Challenge:</strong>
              <span class="text-slate-400">${item.challenge}</span>
            </div>
            <div class="p-3 rounded-lg bg-slate-950/60 border border-slate-800/80">
              <strong class="text-emerald-400 block mb-0.5">The Solution:</strong>
              <span class="text-slate-300">${item.solution}</span>
            </div>
          </div>
        </div>
      `).join('')}
    </div>
  </section>\n`;
        }
        break;

      case 'reviews':
        if (sections.reviews?.active && sections.reviews.items?.length > 0) {
          renderedSections += `
  <!-- Reviews Section -->
  <section class="max-w-6xl mx-auto px-4 sm:px-6 py-12">
    <div class="text-center max-w-xl mx-auto mb-8 space-y-2">
      <div class="flex items-center justify-center gap-1 text-amber-400 text-sm">
        <span>★★★★★</span>
        <span class="text-white font-bold text-xs ml-1">${sections.reviews.rating} / 5.0</span>
        <span class="text-slate-400 text-xs">(${sections.reviews.totalReviews} Google Reviews)</span>
      </div>
      <h2 class="text-2xl font-black text-white">${sections.reviews.title}</h2>
      <p class="text-xs text-slate-400">${sections.reviews.subtitle}</p>
    </div>
    <div class="grid grid-cols-1 md:grid-cols-3 gap-5">
      ${sections.reviews.items.map(r => `
        <div class="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 flex flex-col justify-between space-y-3">
          <div class="space-y-2">
            <div class="flex items-center justify-between text-xs">
              <div class="flex text-amber-400">★★★★★</div>
              <span class="text-[10.5px] text-slate-400">${r.date}</span>
            </div>
            <p class="text-xs text-slate-300 leading-relaxed italic">"${r.text}"</p>
          </div>
          <div class="pt-3 border-t border-slate-800/80 flex items-center justify-between">
            <div>
              <div class="text-xs font-bold text-white">${r.name}</div>
              <div class="text-[11px] text-slate-400">${r.location}</div>
            </div>
            <span class="text-[10px] text-emerald-400 bg-emerald-950/60 border border-emerald-500/30 px-2 py-0.5 rounded-full">✓ Verified Client</span>
          </div>
        </div>
      `).join('')}
    </div>
  </section>\n`;
        }
        break;

      case 'service_areas':
        if (sections.service_areas?.active) {
          renderedSections += `
  <!-- Service Areas (Local SEO) -->
  <section class="max-w-4xl mx-auto px-4 sm:px-6 py-10">
    <div class="p-6 sm:p-8 rounded-2xl bg-slate-900/70 border border-slate-800 text-center space-y-4">
      <h3 class="text-xl font-bold text-white">${sections.service_areas.title}</h3>
      <p class="text-xs text-slate-400 max-w-xl mx-auto">${sections.service_areas.subtitle}</p>
      <div class="flex flex-wrap items-center justify-center gap-2 pt-2">
        ${(sections.service_areas.cities || []).map(c => `
          <span class="px-3 py-1 rounded-full bg-slate-950 border border-slate-800 text-xs font-medium text-slate-300">
            📍 ${c}
          </span>
        `).join('')}
      </div>
      <p class="text-[11px] text-amber-400 pt-2 font-medium">${sections.service_areas.guaranteeText}</p>
    </div>
  </section>\n`;
        }
        break;

      case 'guarantee':
        if (sections.guarantee?.active) {
          renderedSections += `
  <!-- Risk Reversal Guarantee -->
  <section class="max-w-4xl mx-auto px-4 sm:px-6 py-8">
    <div class="p-6 sm:p-8 rounded-2xl bg-gradient-to-br from-slate-900 via-sky-950/30 to-slate-900 border border-sky-500/40 text-center space-y-3 shadow-xl">
      <div class="inline-block px-3 py-1 rounded-full bg-sky-500/20 border border-sky-500/40 text-sky-400 text-[10px] font-black uppercase">
        ${sections.guarantee.badgeText}
      </div>
      <h3 class="text-2xl font-black text-white">${sections.guarantee.title}</h3>
      <p class="text-xs sm:text-sm text-slate-300 max-w-2xl mx-auto leading-relaxed">
        ${sections.guarantee.description}
      </p>
      <div class="pt-3">
        <a href="#lead-form" class="inline-flex items-center gap-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black px-6 py-3 rounded-xl text-xs sm:text-sm transition shadow-lg">
          <span>${sections.guarantee.ctaText}</span>
        </a>
      </div>
    </div>
  </section>\n`;
        }
        break;

      case 'online_booking':
        if (sections.online_booking?.active) {
          renderedSections += `
  <!-- Online Booking & Schedule -->
  <section class="max-w-3xl mx-auto px-4 sm:px-6 py-8">
    <div class="p-6 rounded-2xl bg-slate-900/60 border border-slate-800 text-center space-y-3">
      <h3 class="text-lg font-bold text-white">${sections.online_booking.title}</h3>
      <p class="text-xs text-slate-400 max-w-lg mx-auto">${sections.online_booking.description}</p>
      <a href="${sections.online_booking.bookingUrl || '#lead-form'}" class="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold transition border border-slate-700">
        <span>📅 ${sections.online_booking.buttonText}</span>
      </a>
    </div>
  </section>\n`;
        }
        break;

      case 'faq':
        if (sections.faq?.active && sections.faq.items?.length > 0) {
          renderedSections += `
  <!-- FAQ -->
  <section class="max-w-3xl mx-auto px-4 sm:px-6 py-10">
    <h3 class="text-xl font-bold text-white text-center mb-6">${sections.faq.title}</h3>
    <div class="space-y-3">
      ${sections.faq.items.map(f => `
        <details class="group p-4 rounded-xl bg-slate-900/60 border border-slate-800 text-xs text-slate-300 cursor-pointer">
          <summary class="font-bold text-white flex items-center justify-between list-none">
            <span>${f.question}</span>
            <span class="transition-transform group-open:rotate-180">▾</span>
          </summary>
          <p class="mt-2 text-slate-400 leading-relaxed border-t border-slate-800/80 pt-2">${f.answer}</p>
        </details>
      `).join('')}
    </div>
  </section>\n`;
        }
        break;

      case 'footer':
        if (sections.footer?.active) {
          renderedSections += `
  <!-- Footer -->
  <footer class="border-t border-slate-800/80 py-8 px-4 sm:px-6 mt-12 bg-slate-950 text-center space-y-2 text-xs text-slate-400">
    <p class="font-medium text-slate-400">${businessName}${licenseNumber ? ` • ${licenseNumber}` : ''}</p>
    ${sections.footer.address || phone ? `<p>${sections.footer.address || ''}${phone ? ` • Phone: <a href="tel:${cleanPhone}" class="text-amber-400 font-bold hover:underline">${phone}</a>` : ''}</p>` : ''}
    <p class="text-[11px] text-slate-400">${sections.footer.copyright || '© 2026 All Rights Reserved.'}</p>
  </footer>\n`;
        }
        break;

      case 'bento_features':
        if (sections.bento_features?.active && sections.bento_features.items?.length > 0) {
          renderedSections += `
  <!-- Bento Capabilities Grid -->
  <section class="max-w-6xl mx-auto px-4 sm:px-6 py-12">
    <div class="text-center max-w-2xl mx-auto mb-10 space-y-2">
      ${sections.bento_features.badge ? `<span class="inline-block px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400 text-[11px] font-bold tracking-wider uppercase">${sections.bento_features.badge}</span>` : ''}
      <h2 class="text-2xl sm:text-4xl font-black text-white tracking-tight">${sections.bento_features.title}</h2>
      <p class="text-xs sm:text-sm text-slate-400">${sections.bento_features.subtitle}</p>
    </div>
    <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
      ${sections.bento_features.items.map(item => {
        const colClass = item.colSpan === '2' ? 'md:col-span-2' : item.colSpan === '3' ? 'md:col-span-3' : 'md:col-span-1';
        return `
        <div class="${colClass} p-6 rounded-2xl bg-slate-900/70 border border-slate-800 hover:border-slate-700 transition flex flex-col justify-between space-y-4">
          <div class="space-y-2">
            <div class="flex items-center justify-between">
              ${item.tag ? `<span class="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-amber-500/10 text-amber-400 border border-amber-500/20">${item.tag}</span>` : '<span></span>'}
              ${item.icon ? `<span class="text-xl">${item.icon}</span>` : ''}
            </div>
            <h3 class="text-lg font-bold text-white tracking-tight">${item.title}</h3>
            <p class="text-xs text-slate-400 leading-relaxed">${item.subtitle}</p>
          </div>
          ${item.value ? `
          <div class="pt-3 border-t border-slate-800/80 flex items-baseline gap-2">
            <span class="text-2xl font-black text-white">${item.value}</span>
            <span class="text-[11px] text-slate-500">Verified Metric</span>
          </div>` : ''}
        </div>`;
      }).join('')}
    </div>
  </section>\n`;
        }
        break;

      case 'pricing_packages':
        if (sections.pricing_packages?.active && sections.pricing_packages.items?.length > 0) {
          renderedSections += `
  <!-- Upfront Transparent Pricing Packages -->
  <section class="max-w-6xl mx-auto px-4 sm:px-6 py-12">
    <div class="text-center max-w-2xl mx-auto mb-10 space-y-2">
      ${sections.pricing_packages.badge ? `<span class="inline-block px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-[11px] font-bold tracking-wider uppercase">${sections.pricing_packages.badge}</span>` : ''}
      <h2 class="text-2xl sm:text-4xl font-black text-white tracking-tight">${sections.pricing_packages.title}</h2>
      <p class="text-xs sm:text-sm text-slate-400">${sections.pricing_packages.subtitle}</p>
    </div>
    <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
      ${sections.pricing_packages.items.map(tier => `
        <div class="p-6 sm:p-7 rounded-2xl flex flex-col justify-between transition relative ${tier.popular ? 'bg-gradient-to-b from-slate-900 to-slate-950 border-2 border-amber-500 shadow-xl shadow-amber-500/10' : 'bg-slate-900/60 border border-slate-800'}">
          ${tier.popular ? `
          <div class="absolute -top-3 left-1/2 -translate-x-1/2 bg-amber-500 text-slate-950 font-black text-[10px] uppercase tracking-wider px-3 py-0.5 rounded-full shadow-md">
            Most Popular
          </div>` : ''}
          <div>
            <div class="flex items-center justify-between">
              <h3 class="text-lg font-black text-white">${tier.name}</h3>
            </div>
            <p class="text-xs text-slate-400 mt-1 mb-4">${tier.tagline}</p>
            <div class="flex items-baseline gap-1 my-3">
              <span class="text-3xl font-black text-white tracking-tight">${tier.price}</span>
              ${tier.period ? `<span class="text-xs text-slate-400 font-medium">${tier.period}</span>` : ''}
            </div>
            <div class="space-y-2.5 pt-3 border-t border-slate-800/80 my-4 text-xs">
              ${(tier.features || []).map(f => `
                <div class="flex items-start gap-2 text-slate-300">
                  <span class="text-amber-400 font-bold shrink-0">✓</span>
                  <span>${f}</span>
                </div>
              `).join('')}
            </div>
          </div>
          <div class="pt-2">
            <a href="#lead-form" class="w-full py-3 px-4 rounded-xl text-center font-bold text-xs transition block ${tier.popular ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-md shadow-amber-500/20' : 'bg-slate-800 hover:bg-slate-700 text-white border border-slate-700'}">
              ${tier.ctaText || 'Select Package'}
            </a>
          </div>
        </div>
      `).join('')}
    </div>
  </section>\n`;
        }
        break;

      case 'sticky_mobile_call':
        if (sections.sticky_mobile_call?.active) {
          renderedSections += `
  <!-- Sticky Mobile Call Bar (One-Tap Dialing) -->
  <div class="fixed bottom-0 inset-x-0 bg-slate-950/95 backdrop-blur-md border-t border-amber-500/40 p-3 z-50 flex items-center justify-between gap-3 sm:hidden shadow-2xl">
    <div class="text-xs text-white truncate">
      <span class="text-amber-400 font-bold block">${sections.sticky_mobile_call.crewStatus}</span>
      <span class="text-slate-400 text-[10.5px]">Service enquiries</span>
    </div>
    <a href="${cleanPhone ? 'tel:' + cleanPhone : '#lead-form'}" class="bg-amber-500 hover:bg-amber-400 text-slate-950 font-black px-4 py-2.5 rounded-xl text-xs shrink-0 flex items-center gap-1.5 shadow-lg">
      <span>${sections.sticky_mobile_call.buttonText || '📞 Call Now'}</span>
    </a>
  </div>\n`;
        }
        break;
    }
  }

  const isPaper = branding.colorPreset === 'paper_ink';

  return `<!DOCTYPE html>
<html lang="en" class="scroll-smooth">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${seo.metaTitle || `${businessName} - ${city}`}</title>
  <meta name="description" content="${seo.metaDescription || `Professional contractor services in ${city}. Call ${phone}.`}" />
  <meta property="og:title" content="${seo.metaTitle || businessName}" />
  <meta property="og:description" content="${seo.metaDescription || `Contact ${businessName} in ${city} about local services.`}" />
  <meta property="og:type" content="website" />
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,400;0,9..40,500;0,9..40,600;0,9..40,700;1,9..40,400&family=Newsreader:ital,opsz,wght@0,6..72,400;0,6..72,500;0,6..72,600;0,6..72,700;1,6..72,400&family=IBM+Plex+Mono:ital,wght@0,400;0,500;0,600;1,400&display=swap" rel="stylesheet">
  <script src="https://cdn.tailwindcss.com"></script>
  <script>
    tailwind.config = {
      theme: {
        extend: {
          fontFamily: {
            sans: ['DM Sans', 'system-ui', 'sans-serif'],
            serif: ['Newsreader', 'Georgia', 'serif'],
            mono: ['IBM Plex Mono', 'monospace']
          }
        }
      }
    }
  </script>
  <style>
    /* Tactile Motion Bar: purposeful transforms, zero layout thrashing */
    * {
      -webkit-font-smoothing: antialiased;
      text-rendering: optimizeLegibility;
    }
    button, a {
      transition: transform 180ms cubic-bezier(0.16, 1, 0.3, 1), opacity 180ms ease, background-color 180ms ease, box-shadow 180ms ease;
    }
    button:active, a:active {
      transform: scale(0.98);
    }
    @media (prefers-reduced-motion: reduce) {
      *, ::before, ::after {
        animation-duration: 0.01ms !important;
        animation-iteration-count: 1 !important;
        transition-duration: 0.01ms !important;
        scroll-behavior: auto !important;
      }
    }

    /* ─── ARCHIVAL PAPER & INK EDITORIAL THEME ─── */
    body.theme-paper-ink {
      background-color: #f7f5f0 !important;
      color: #18181b !important;
      font-family: 'DM Sans', system-ui, sans-serif !important;
    }
    .theme-paper-ink h1,
    .theme-paper-ink h2,
    .theme-paper-ink h3,
    .theme-paper-ink h4,
    .theme-paper-ink h5 {
      font-family: 'Newsreader', Georgia, serif !important;
      color: #18181b !important;
      letter-spacing: -0.015em !important;
    }
    .theme-paper-ink header {
      background-color: rgba(247, 245, 240, 0.96) !important;
      border-bottom: 1px solid #dcd5c7 !important;
      box-shadow: 0 1px 4px rgba(24, 24, 27, 0.03) !important;
    }
    .theme-paper-ink header span.text-white,
    .theme-paper-ink header .text-white {
      color: #18181b !important;
    }
    .theme-paper-ink header .text-slate-400 {
      color: #71717a !important;
    }
    .theme-paper-ink .text-white {
      color: #18181b !important;
    }
    .theme-paper-ink .text-slate-200,
    .theme-paper-ink .text-slate-300 {
      color: #3f3f46 !important;
    }
    .theme-paper-ink .text-slate-400,
    .theme-paper-ink .text-slate-500 {
      color: #71717a !important;
    }
    .theme-paper-ink .text-slate-600 {
      color: #a1a1aa !important;
    }
    .theme-paper-ink .text-amber-400,
    .theme-paper-ink .text-amber-500,
    .theme-paper-ink .text-sky-400,
    .theme-paper-ink .text-sky-300 {
      color: #9a3412 !important;
    }

    /* Cards & Containers */
    .theme-paper-ink [class*="bg-slate-900"],
    .theme-paper-ink [class*="bg-slate-950"] {
      background-color: #ffffff !important;
      border-color: #dcd5c7 !important;
      color: #18181b !important;
      box-shadow: 0 1px 3px rgba(24, 24, 27, 0.04) !important;
    }
    .theme-paper-ink [class*="bg-slate-800"] {
      background-color: #f2ece1 !important;
      border-color: #dcd5c7 !important;
      color: #18181b !important;
    }
    .theme-paper-ink [class*="border-slate-"],
    .theme-paper-ink [class*="border-sky-"],
    .theme-paper-ink [class*="border-amber-"] {
      border-color: #dcd5c7 !important;
    }

    /* Gradients: flatten to crisp paper cards */
    .theme-paper-ink [class*="bg-gradient-"] {
      background-image: none !important;
      background-color: #ffffff !important;
      border-color: #dcd5c7 !important;
    }

    /* Primary CTAs & Buttons: Deep Carbon Ink */
    .theme-paper-ink .bg-amber-500,
    .theme-paper-ink .bg-amber-400,
    .theme-paper-ink button[type="submit"],
    .theme-paper-ink a[href^="tel:"].bg-amber-500 {
      background-color: #18181b !important;
      color: #f7f5f0 !important;
      border: 1px solid #18181b !important;
      box-shadow: 0 2px 5px rgba(24, 24, 27, 0.12) !important;
    }
    .theme-paper-ink .bg-amber-500:hover,
    .theme-paper-ink .bg-amber-400:hover,
    .theme-paper-ink button[type="submit"]:hover {
      background-color: #27272a !important;
      color: #ffffff !important;
    }
    .theme-paper-ink .text-slate-950 {
      color: #f7f5f0 !important;
    }

    /* Secondary Badges & Pills */
    .theme-paper-ink [class*="bg-amber-500/"],
    .theme-paper-ink [class*="bg-sky-500/"],
    .theme-paper-ink [class*="bg-emerald-500/"] {
      background-color: #faebe5 !important;
      color: #9a3412 !important;
      border-color: #f0c5b5 !important;
    }

    /* Form Fields */
    .theme-paper-ink input,
    .theme-paper-ink textarea {
      background-color: #ffffff !important;
      border: 1px solid #dcd5c7 !important;
      color: #18181b !important;
      box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.03) !important;
    }
    .theme-paper-ink input:focus,
    .theme-paper-ink textarea:focus {
      border-color: #18181b !important;
      outline: 2px solid rgba(24, 24, 27, 0.08) !important;
    }
    .theme-paper-ink input::placeholder,
    .theme-paper-ink textarea::placeholder {
      color: #a1a1aa !important;
    }

    /* Announcement Bar */
    .theme-paper-ink div.bg-amber-500 {
      background-color: #18181b !important;
      color: #f7f5f0 !important;
      border-bottom: 1px solid #27272a !important;
    }
    .theme-paper-ink div.bg-amber-500 span.bg-slate-950 {
      background-color: #9a3412 !important;
      color: #ffffff !important;
    }

    /* Accordion Details */
    .theme-paper-ink details {
      background-color: #ffffff !important;
      border: 1px solid #dcd5c7 !important;
      color: #18181b !important;
    }
    .theme-paper-ink details summary span {
      color: #18181b !important;
    }
    .theme-paper-ink details p {
      color: #52525b !important;
      border-top-color: #dcd5c7 !important;
    }

    /* Footer */
    .theme-paper-ink footer {
      background-color: #eee9df !important;
      border-top: 1px solid #dcd5c7 !important;
      color: #71717a !important;
    }
    .theme-paper-ink footer p {
      color: #71717a !important;
    }

    /* Sticky Mobile Call Bar */
    .theme-paper-ink .fixed.bottom-0 {
      background-color: rgba(247, 245, 240, 0.98) !important;
      border-top: 1px solid #dcd5c7 !important;
    }
    .theme-paper-ink .fixed.bottom-0 span.text-amber-400 {
      color: #9a3412 !important;
    }

    /* ─── EXECUTIVE CARBON THEME ─── */
    body.theme-executive-carbon {
      background-color: #09090b !important;
      color: #f4f4f5 !important;
    }
    .theme-executive-carbon header {
      background-color: rgba(9, 9, 11, 0.95) !important;
      border-bottom: 1px solid #27272a !important;
    }
    .theme-executive-carbon [class*="bg-slate-900"],
    .theme-executive-carbon [class*="bg-slate-950"] {
      background-color: #121215 !important;
      border-color: #27272a !important;
    }
    .theme-executive-carbon [class*="border-slate-"] {
      border-color: #27272a !important;
    }
    .theme-executive-carbon .bg-amber-500,
    .theme-executive-carbon .bg-amber-400 {
      background-color: #f4f4f5 !important;
      color: #09090b !important;
    }
    .theme-executive-carbon .text-amber-400 {
      color: #e4e4e7 !important;
    }

    /* ─── MODERN SWISS THEME ─── */
    body.theme-modern-swiss {
      background-color: #ffffff !important;
      color: #0f172a !important;
    }
    .theme-modern-swiss header {
      background-color: rgba(255, 255, 255, 0.96) !important;
      border-bottom: 1px solid #e2e8f0 !important;
    }
    .theme-modern-swiss header .text-white { color: #0f172a !important; }
    .theme-modern-swiss .text-white { color: #0f172a !important; }
    .theme-modern-swiss .text-slate-300,
    .theme-modern-swiss .text-slate-400 { color: #475569 !important; }
    .theme-modern-swiss [class*="bg-slate-900"],
    .theme-modern-swiss [class*="bg-slate-950"] {
      background-color: #f8fafc !important;
      border-color: #e2e8f0 !important;
      color: #0f172a !important;
    }
    .theme-modern-swiss [class*="border-slate-"] {
      border-color: #e2e8f0 !important;
    }
    .theme-modern-swiss .bg-amber-500,
    .theme-modern-swiss .bg-amber-400 {
      background-color: #e11d48 !important;
      color: #ffffff !important;
    }
    .theme-modern-swiss .text-amber-400 {
      color: #e11d48 !important;
    }

    /* ─── NORDIC OBSIDIAN THEME ─── */
    body.theme-nordic-obsidian {
      background-color: #030712 !important;
      color: #f8fafc !important;
    }
    .theme-nordic-obsidian header {
      background-color: rgba(3, 7, 18, 0.95) !important;
      border-bottom: 1px solid #1e293b !important;
    }
    .theme-nordic-obsidian [class*="bg-slate-900"],
    .theme-nordic-obsidian [class*="bg-slate-950"] {
      background-color: #0b1329 !important;
      border-color: #1e293b !important;
    }
    .theme-nordic-obsidian [class*="border-slate-"] {
      border-color: #1e293b !important;
    }
    .theme-nordic-obsidian .bg-amber-500,
    .theme-nordic-obsidian .bg-amber-400 {
      background-color: #38bdf8 !important;
      color: #030712 !important;
    }
    .theme-nordic-obsidian .text-amber-400 {
      color: #38bdf8 !important;
    }

    /* ─── ARTISAN WARMTH THEME ─── */
    body.theme-artisan-warmth {
      background-color: #292524 !important;
      color: #fafaf9 !important;
    }
    .theme-artisan-warmth header {
      background-color: rgba(41, 37, 36, 0.95) !important;
      border-bottom: 1px solid #44403c !important;
    }
    .theme-artisan-warmth [class*="bg-slate-900"],
    .theme-artisan-warmth [class*="bg-slate-950"] {
      background-color: #1c1917 !important;
      border-color: #44403c !important;
    }
    .theme-artisan-warmth [class*="border-slate-"] {
      border-color: #44403c !important;
    }
    .theme-artisan-warmth .bg-amber-500,
    .theme-artisan-warmth .bg-amber-400 {
      background-color: #d97706 !important;
      color: #fafaf9 !important;
    }
    .theme-artisan-warmth .text-amber-400 {
      color: #f59e0b !important;
    }
  </style>
  <script type="application/ld+json">
    ${JSON.stringify(schemaJson, null, 2).replace(/</g, '\\u003c')}
  </script>
</head>
<body class="${
  branding.colorPreset === 'paper_ink' ? 'theme-paper-ink bg-[#f7f5f0] text-[#18181b]' :
  branding.colorPreset === 'executive_carbon' ? 'theme-executive-carbon bg-[#09090b] text-[#f4f4f5]' :
  branding.colorPreset === 'modern_swiss' ? 'theme-modern-swiss bg-[#ffffff] text-[#0f172a]' :
  branding.colorPreset === 'nordic_obsidian' ? 'theme-nordic-obsidian bg-[#030712] text-[#f8fafc]' :
  branding.colorPreset === 'artisan_warmth' ? 'theme-artisan-warmth bg-[#292524] text-[#fafaf9]' :
  'bg-slate-950 text-slate-100'
} font-sans antialiased min-h-screen pb-16 sm:pb-0">

  ${renderedSections}

  <script>
    const pageData = ${scriptData};
    async function handleFormSubmit(e) {
      e.preventDefault();
      const btn = document.getElementById('submit-btn');
      const name = document.getElementById('lead-name').value;
      const phone = document.getElementById('lead-phone').value;
      const details = document.getElementById('lead-details').value;

      if (!name || !phone || !details) return;

      btn.disabled = true;
      btn.innerText = 'Sending request...';

      try {
        const res = await apiFetch('/api/public/landing-leads', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            landingPageId: pageData.id,
            name: name,
            phone: phone,
            serviceDetails: details,
            city: pageData.city
          })
        });
        
        if (!res.ok) throw new Error('Request failed (' + res.status + ')');
        document.getElementById('contractor-dispatch-form').classList.add('hidden');
        document.getElementById('form-success').classList.remove('hidden');
      } catch (err) {
        btn.disabled = false;
        btn.innerText = 'Try Again';
        alert('Sorry, your request did not go through. Please call us directly at ' + pageData.phone + '.');
      }
    }
  </script>
</body>
</html>`;
}
