# Global market intelligence

## Market coverage

The map city selector uses the shared city catalogue. It is grouped into North America, Africa, Europe, China, the Middle East, and other existing markets. The catalogue provides city-centre coordinates, time zones, countries, and trade-focus hints; those coordinates are for map centring only and are not fabricated business addresses.

To discover prospects, select a city and search for a trade or business type (for example, `solar installers near Nairobi`). Results continue through HAL's governed territory-search path and remain staged candidates until the operator imports them.

## Website inspection

The map can inspect a discovered candidate's public website before CRM import. The authenticated `POST /api/audit/website` endpoint retains the existing DNS and TLS checks and adds a bounded homepage HTML inspection plus up to four same-origin HTML pages from the root sitemap.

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
- Mobile and desktop Lighthouse category scores through Google PageSpeed Insights (performance, SEO, accessibility and best practices)
- Lighthouse lab metrics where returned (LCP, CLS, INP, FCP, total blocking time and Speed Index)
- Lighthouse improvement opportunities

The report is a bounded technical site inspection, not a search ranking prediction or a Google ranking score. PageSpeed/Lighthouse is run on the homepage; sitemap pages receive the bounded HTML technical checks. PageSpeed/Lighthouse scores and lab metrics are requested for mobile and desktop; the report explicitly marks partial or unavailable results when Google does not return them. Lighthouse lab metrics are not the same as real-user field measurements. The PageSpeed API can be called without a key for occasional use; set the server-side `GOOGLE_PAGESPEED_API_KEY` for frequent automated audits and higher quota reliability. The audit does not crawl the full site or measure search rankings, traffic, conversion, lost leads, or revenue.

## Safety and evidence

The homepage inspector and PageSpeed integration:
- Requires a public HTTP/HTTPS domain; IP literals and embedded credentials are rejected.
- Resolves DNS and rejects any private/reserved result.
- Pins the outbound request to a validated public IP while preserving the hostname for HTTP/TLS.
- Revalidates every redirect target and caps redirect depth.
- Reads the root robots.txt policy and skips sitemap URLs disallowed for `User-agent: *` or `HAL-Website-Audit`; if robots.txt cannot be inspected, additional sitemap crawling is skipped.
- Applies request timeouts and a 1 MB response cap.
- Stores measured report evidence under the owning tenant's lead; imports preserve pre-import audit evidence.
- Does not send email, SMS, WhatsApp, or any other outreach.

## Regional map provider

The default map remains OpenFreeMap/MapLibre. For a provider and style licensed and reachable in mainland China, set the public Vite build variable `VITE_HAL_CHINA_MAP_STYLE_URL`. Without it, China city views fall back to the existing global map style. A regional style does not itself configure a China geocoder or convert provider-specific coordinate systems; those require a compatible provider adapter before claiming complete China-local map coverage.
