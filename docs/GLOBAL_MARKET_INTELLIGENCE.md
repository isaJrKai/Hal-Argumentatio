# Global market intelligence

## Market coverage

The map city selector uses the shared city catalogue. It is grouped into North America, Africa, Europe, China, the Middle East, and other existing markets. The catalogue provides city-centre coordinates, time zones, countries, and trade-focus hints; those coordinates are for map centring only and are not fabricated business addresses.

To discover prospects, select a city and search for a trade or business type (for example, `solar installers near Nairobi`). Results continue through HAL's governed territory-search path and remain staged candidates until the operator imports them.

## Website inspection

The map can inspect a discovered candidate's public website before CRM import. The authenticated `POST /api/audit/website` endpoint retains the existing DNS and TLS checks and adds a bounded homepage HTML inspection.

Measured signals:
- Page title and meta description
- Canonical URL
- H1 heading count
- Mobile viewport declaration
- Robots meta noindex
- HTML language declaration
- JSON-LD or microdata presence
- Image alt-text coverage
- Internal and external link counts
- Origin-root `robots.txt` and `sitemap.xml` availability

The report is a technical homepage checklist, not a search ranking prediction or a Google ranking score. It does not measure PageSpeed, Lighthouse, Core Web Vitals, full-site crawl depth, accessibility conformance, traffic, conversion, lost leads, or revenue. Those fields remain null/not configured unless a future measured provider is added.

## Safety and evidence

The homepage inspector:
- Requires a public HTTP/HTTPS domain; IP literals and embedded credentials are rejected.
- Resolves DNS and rejects any private/reserved result.
- Pins the outbound request to a validated public IP while preserving the hostname for HTTP/TLS.
- Revalidates every redirect target and caps redirect depth.
- Applies request timeouts and a 1 MB response cap.
- Stores measured report evidence under the owning tenant's lead; imports preserve pre-import audit evidence.
- Does not send email, SMS, WhatsApp, or any other outreach.

## Regional map provider

The default map remains OpenFreeMap/MapLibre. For a provider and style licensed and reachable in mainland China, set the public Vite build variable `VITE_HAL_CHINA_MAP_STYLE_URL`. Without it, China city views fall back to the existing global map style. A regional style does not itself configure a China geocoder or convert provider-specific coordinate systems; those require a compatible provider adapter before claiming complete China-local map coverage.
