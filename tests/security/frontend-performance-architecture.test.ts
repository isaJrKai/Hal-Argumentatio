import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const app = readFileSync('src/App.tsx', 'utf8');
const entry = readFileSync('src/main.tsx', 'utf8');
const vite = readFileSync('vite.config.ts', 'utf8');
const mapWrapper = readFileSync('src/components/MapPanelWithProvider.tsx', 'utf8');
const styles = readFileSync('src/index.css', 'utf8');
const chat = readFileSync('src/components/ChatBotPanel.tsx', 'utf8');
const map = readFileSync('src/components/MapPanel.tsx', 'utf8');

describe('frontend loading and accessibility architecture', () => {
  it('keeps the Google Maps provider out of the application entry point', () => {
    expect(entry).not.toContain("@vis.gl/react-google-maps");
    expect(entry).not.toContain('<APIProvider');
    expect(app).toContain("lazy(() => import('./components/MapPanelWithProvider'))");
    expect(mapWrapper).toContain('<APIProvider');
  });

  it('separates map and chart dependencies from the initial application bundle', () => {
    expect(vite).toContain("return 'maps'");
    expect(vite).toContain("return 'charts'");
  });

  it('provides visible keyboard focus and reduced-motion support', () => {
    expect(styles).toContain(':focus-visible');
    expect(styles).toContain('prefers-reduced-motion: reduce');
  });

  it('keeps the eight primary workspaces and advanced Maps destination available in the mobile navigation', () => {
    expect(app).toContain("group: 'WORKSPACE'");
    expect(app).toContain("group: 'MORE TOOLS'");
    expect(app).toContain("id: 'map', label: 'Lead Map'");
    expect(app).toContain("id: 'leads', label: 'Leads'");
    expect(app).toContain("group.group !== 'MORE TOOLS' || showMoreNavigation");
    expect(app.match(/aria-expanded=\\{showMoreNavigation\\}/g)?.length).toBe(2);
  });

  it('uses a mobile chat-history drawer and gives the map priority on small screens', () => {
    expect(chat).toContain("matchMedia('(min-width: 768px)')");
    expect(chat).toContain('max-md:fixed');
    expect(chat).toContain('aria-label="Open chat history"');
    expect(map).toContain('order-1 lg:order-2');
    expect(map).toContain('h-[60dvh]');
  });

  it('exposes the mobile navigation as a labelled dialog', () => {
    expect(app).toContain('aria-modal="true"');
    expect(app).toContain('aria-label="Main navigation"');
    expect(app).toContain('mobileDrawerRef');
    expect(app).toContain("event.key === 'Escape'");
    expect(app).toContain("event.key !== 'Tab'");
    expect(app).toContain('[aria-label="Open navigation menu"]');
  });
});
