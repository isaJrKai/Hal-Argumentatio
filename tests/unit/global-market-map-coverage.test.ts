import { describe, expect, it } from 'vitest';
import { CITIES_CONFIG, CITY_COORDS_MAP } from '../../src/config/cities';

describe('global market map coverage', () => {
  it('includes configured city markets across the requested regions', () => {
    const regions = new Set(CITIES_CONFIG.map(city => city.marketRegion).filter(Boolean));
    expect(regions).toEqual(new Set(['Africa', 'Europe', 'China', 'Middle East']));
    expect(CITIES_CONFIG.some(city => city.country === 'USA')).toBe(true);
    expect(CITIES_CONFIG.some(city => city.country === 'Canada')).toBe(true);
  });

  it('keeps the city catalogue free of duplicate identifiers', () => {
    const ids = CITIES_CONFIG.map(city => city.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('provides valid map coordinates and time zones for every configured market city', () => {
    for (const city of CITIES_CONFIG) {
      expect(city.id).toBeTruthy();
      expect(city.name).toBeTruthy();
      expect(city.timezone).toBeTruthy();
      expect(Number.isFinite(city.coords.lat)).toBe(true);
      expect(Number.isFinite(city.coords.lng)).toBe(true);
      expect(city.coords.lat).toBeGreaterThanOrEqual(-90);
      expect(city.coords.lat).toBeLessThanOrEqual(90);
      expect(city.coords.lng).toBeGreaterThanOrEqual(-180);
      expect(city.coords.lng).toBeLessThanOrEqual(180);
      expect(CITY_COORDS_MAP[city.id]).toEqual(city.coords);
    }
  });

  it('includes representative metros in Africa, Europe, China and the Middle East', () => {
    const names = new Set(CITIES_CONFIG.map(city => city.name));
    for (const name of ['Nairobi', 'Lagos', 'Accra', 'Johannesburg', 'Paris', 'Berlin', 'Amsterdam', 'Shanghai', 'Beijing', 'Shenzhen', 'Riyadh', 'Doha', 'Abu Dhabi']) {
      expect(names.has(name), name).toBe(true);
    }
  });
});
