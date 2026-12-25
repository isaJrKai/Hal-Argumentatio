import { apiFetch } from './apiClient';
import { db as pgDb } from '../db/index';
import { 
  googleAdsDailyPerformance, 
  campaigns, 
  revenueRecommendations, 
  notifications, 
  auditLogs,
  contractors,
  forecasts
} from '../db/schema';
import { eq, desc } from 'drizzle-orm';
import crypto from 'crypto';
import { requestTimesFmForecast, TimesFmForecastResponse } from './timesfmClient';
import { buildWeeklyDemandSeries, filterGoogleAdsTerritoryRecords, isCurrentOrFutureForecastWeek } from './forecastData';

export interface GoogleAdsBaseline {
  recordsCount: number;
  totalCost: number;
  totalClicks: number;
  totalImpressions: number;
  totalConversions: number;
  empiricalCpl: number;
  currencyCode: string | null;
  empiricalCtr: number;
  empiricalConversionRate: number;
  source: 'LIVE_POSTGRES_TABLE' | 'UNAVAILABLE';
  daysSampled: number;
  weeklyDemandSeries: number[];
  weeklyObservations?: number;
}

export interface WeatherTriggerSignal {
  city: string;
  region?: string;
  currentTempC: number;
  windspeedKmh: number;
  weatherCode: number;
  conditionTitle: string;
  hazardCategory: 'FREEZE_THAW' | 'HAIL_HIGH_WIND' | 'HEAVY_PRECIPITATION' | 'STABLE_SEASONAL';
  demandSurgeMultiplier: number;
  emergencyRepairWindowWeeks: number;
  strategicDirective: string;
  isLiveForecast: boolean;
}

export interface GuardrailEvaluationResult {
  targetCac: number | null;
  maxAllowableCpl: number | null;
  breachDetected: boolean;
  breachWeeks: string[];
  highestObservedCpl: number;
  suggestedAction: 'SCALE_UP' | 'MAINTAIN' | 'THROTTLE_BUDGET' | 'RESTRICT_BID_CEILING';
  budgetMultiplierRecommended: number;
  actionsExecuted: string[];
  recommendationId?: string;
}

export interface BrainForecastCurvePoint {
  week: string;
  predictedDemandIndex: number;
  baselineDemandIndex: number;
  weatherSurgeFactor: number;
  lowerBound: number;
  upperBound: number;
  observedCpl: number;
  currencyCode: string | null;
  isBreachingCplLimit: boolean;
}

export interface BrainSynchronizedForecastResult {
  success: boolean;
  engine: string;
  brainLayerAlignments: {
    layer2Goals: string;
    layer5Knowledge: string;
    layer6WorldModel: string;
    layer8Skills: string;
    layer10Execution: string;
    layer11Learning: string;
  };
  targetCity: string;
  targetNiche: string;
  horizonWeeks: number;
  googleAdsBaseline: GoogleAdsBaseline;
  weatherTrigger: WeatherTriggerSignal;
  budgetGuardrails: GuardrailEvaluationResult;
  forecastCurve: BrainForecastCurvePoint[];
  peakDemandWeek: string;
  recommendedCampaignBudgetMultiplier: number;
  timestamp: string;
}

/**
 * 1. Live Google Ads Ingestion Pipeline (Layer 5: Knowledge)
 * Ingests real historical records from `google_ads_daily_performance` for the contractor.
 * Missing contractor-specific records are reported as unavailable; no cross-tenant or synthetic baseline is used.
 */
export async function ingestAndCalibrateGoogleAds(
  contractorId: string,
  targetNiche: string = 'roofing',
  targetCity: string = 'Calgary'
): Promise<GoogleAdsBaseline> {
  try {
    const contractorRecords = await pgDb
      .select()
      .from(googleAdsDailyPerformance)
      .where(eq(googleAdsDailyPerformance.contractorId, contractorId))
      .orderBy(desc(googleAdsDailyPerformance.date));

    // Territory and trade are part of the model input. Unscoped rows are excluded
    // rather than allowing a city/niche selector to produce the same global series.
    const records = filterGoogleAdsTerritoryRecords(contractorRecords, targetNiche, targetCity);

    // Do not fall back to another contractor's or territory's campaign records.
    if (records.length === 0) {
      return {
        recordsCount: 0,
        totalCost: 0,
        totalClicks: 0,
        totalImpressions: 0,
        totalConversions: 0,
        empiricalCpl: 0,
        currencyCode: null,
        empiricalCtr: 0,
        empiricalConversionRate: 0,
        source: 'UNAVAILABLE',
        daysSampled: 0,
        weeklyDemandSeries: []
      };
    }

    const totalCost = records.reduce((acc, r) => acc + Number(r.cost || 0), 0);
    const totalClicks = records.reduce((acc, r) => acc + Number(r.clicks || 0), 0);
    const totalImpressions = records.reduce((acc, r) => acc + Number(r.impressions || 0), 0);
    const totalConversions = records.reduce((acc, r) => acc + Number(r.conversions || 0), 0);

    const weeklyDemandSeries = buildWeeklyDemandSeries(records);

    return {
      recordsCount: records.length,
      totalCost: Math.round(totalCost),
      totalClicks,
      totalImpressions,
      totalConversions,
      empiricalCpl: totalConversions > 0 ? parseFloat((totalCost / totalConversions).toFixed(2)) : 0,
      currencyCode: [...new Set(records.map(r => String(r.currencyCode || '').trim().toUpperCase()).filter(Boolean))].length === 1
        ? String(records.find(r => r.currencyCode)?.currencyCode).toUpperCase() : null,
      empiricalCtr: totalImpressions > 0 ? parseFloat((totalClicks / totalImpressions).toFixed(4)) : 0,
      empiricalConversionRate: totalClicks > 0 ? parseFloat((totalConversions / totalClicks).toFixed(4)) : 0,
      source: 'LIVE_POSTGRES_TABLE',
      daysSampled: new Set(records.map(r => String(r.date))).size,
      weeklyDemandSeries
    };
  } catch (err: any) {
    console.warn('Google Ads baseline unavailable:', err.message);
    return {
      recordsCount: 0,
      totalCost: 0,
      totalClicks: 0,
      totalImpressions: 0,
      totalConversions: 0,
      empiricalCpl: 0,
      currencyCode: null,
      empiricalCtr: 0,
      empiricalConversionRate: 0,
      source: 'UNAVAILABLE',
      daysSampled: 0,
      weeklyDemandSeries: []
    };
  }
}

/**
 * Reads live weather only for explicitly supported city coordinates.
 * Missing coordinates or API failure return an unavailable signal, never a synthetic forecast.
 */
export async function fetchTerritoryWeatherTrigger(
  city: string = 'Calgary',
  niche: string = 'roofing'
): Promise<WeatherTriggerSignal> {
  const normCity = city.trim();
  const lowerNiche = niche.toLowerCase();
  const cityCoords: Record<string, { lat: number; lon: number }> = {
    calgary: { lat: 51.0447, lon: -114.0719 },
    winnipeg: { lat: 49.8951, lon: -97.1384 },
    edmonton: { lat: 53.5461, lon: -113.4938 },
    austin: { lat: 30.2672, lon: -97.7431 },
    dallas: { lat: 32.7767, lon: -96.7970 },
    chicago: { lat: 41.8781, lon: -87.6298 },
    toronto: { lat: 43.6532, lon: -79.3832 },
    columbus: { lat: 39.9612, lon: -82.9988 },
    dubai: { lat: 25.2048, lon: 55.2708 },
    kampala: { lat: 0.3476, lon: 32.5825 },
    london: { lat: 51.5074, lon: -0.1278 },
    vancouver: { lat: 49.2827, lon: -123.1207 },
    montreal: { lat: 45.5017, lon: -73.5673 },
    'new york': { lat: 40.7128, lon: -74.0060 },
    houston: { lat: 29.7604, lon: -95.3698 },
    phoenix: { lat: 33.4484, lon: -112.0740 },
    miami: { lat: 25.7617, lon: -80.1918 }
  };
  const coords = cityCoords[normCity.toLowerCase()];
  const unavailable = (): WeatherTriggerSignal => ({
    city: normCity,
    currentTempC: 0,
    windspeedKmh: 0,
    weatherCode: -1,
    conditionTitle: 'Weather unavailable — no verified live reading',
    hazardCategory: 'STABLE_SEASONAL',
    demandSurgeMultiplier: 1,
    emergencyRepairWindowWeeks: 0,
    strategicDirective: 'No weather-driven recommendation is available until live weather data is confirmed.',
    isLiveForecast: false
  });
  if (!coords) return unavailable();

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);
    let res: Response;
    try {
      const weatherUrl = `https://api.open-meteo.com/v1/forecast?latitude=${coords.lat}&longitude=${coords.lon}&current_weather=true&hourly=precipitation&timezone=auto`;
      res = await apiFetch(weatherUrl, { signal: controller.signal });
    } finally {
      clearTimeout(timeoutId);
    }
    if (!res.ok) return unavailable();
    const data = await res.json();
    if (!data.current_weather || typeof data.current_weather.temperature !== 'number' || typeof data.current_weather.windspeed !== 'number') {
      return unavailable();
    }

    const currentTempC = Math.round(data.current_weather.temperature);
    const windspeedKmh = Math.round(data.current_weather.windspeed);
    const weatherCode = Number(data.current_weather.weathercode ?? -1);
    let hazardCategory: WeatherTriggerSignal['hazardCategory'] = 'STABLE_SEASONAL';
    let demandSurgeMultiplier = 1;
    let conditionTitle = `Live weather reading for ${normCity} (${currentTempC}°C)`;
    let strategicDirective = 'No severe weather trigger detected from the current reading.';
    let emergencyRepairWindowWeeks = 0;

    if (currentTempC <= 2) {
      hazardCategory = 'FREEZE_THAW';
      const isPlumbing = lowerNiche.includes('plumb') || lowerNiche.includes('pipe') || lowerNiche.includes('hvac');
      demandSurgeMultiplier = isPlumbing ? 1.55 : 1.35;
      conditionTitle = `Freeze-thaw signal from live weather in ${normCity} (${currentTempC}°C)`;
      strategicDirective = 'A freeze-thaw signal is present. Treat this as a scenario input, not a measured demand increase.';
      emergencyRepairWindowWeeks = 3;
    } else if (windspeedKmh >= 35 || [80, 81, 82].includes(weatherCode) || weatherCode >= 95) {
      hazardCategory = 'HAIL_HIGH_WIND';
      const isRoofing = lowerNiche.includes('roof') || lowerNiche.includes('exterior') || lowerNiche.includes('siding');
      demandSurgeMultiplier = isRoofing ? 1.78 : 1.40;
      conditionTitle = `High-wind or storm signal from live weather in ${normCity} (${windspeedKmh} km/h)`;
      strategicDirective = 'A severe-weather signal is present. Any demand multiplier remains a scenario assumption, not a measured market response.';
      emergencyRepairWindowWeeks = 4;
    } else if (weatherCode >= 51 && weatherCode <= 67) {
      hazardCategory = 'HEAVY_PRECIPITATION';
      demandSurgeMultiplier = 1.45;
      conditionTitle = `Precipitation signal from live weather in ${normCity}`;
      strategicDirective = 'A precipitation signal is present. Any demand multiplier remains a scenario assumption, not a measured market response.';
      emergencyRepairWindowWeeks = 2;
    }

    return {
      city: normCity,
      region: 'Unknown',
      currentTempC,
      windspeedKmh,
      weatherCode,
      conditionTitle,
      hazardCategory,
      demandSurgeMultiplier,
      emergencyRepairWindowWeeks,
      strategicDirective,
      isLiveForecast: true
    };
  } catch {
    return unavailable();
  }
}

/**
 * 3. Budget Guardrail Recommendations (Layer 2: Goals & Layer 10: Execution)
 * Compares the trailing observed CPL with a configured target CAC. It does not change ad budgets.
 */
export async function evaluateAndEnforceBudgetGuardrails(
  contractorId: string,
  forecastCurve: BrainForecastCurvePoint[],
  targetCac: number,
  applyGuardrails: boolean = false
): Promise<GuardrailEvaluationResult> {
  // Allowable CPL is typically ~30-35% of target CAC for home services
  const maxAllowableCpl = Math.round(targetCac * 0.35);
  
  const observedCpl = forecastCurve.length
    ? Math.max(...forecastCurve.map(point => point.observedCpl))
    : 0;
  const breachDetected = observedCpl > maxAllowableCpl;
  const breachWeeks: string[] = breachDetected ? ['CURRENT_BASELINE'] : [];
  const highestObservedCpl = observedCpl;
  for (const point of forecastCurve) {
    // CPL is a trailing observed baseline, not a weekly TimesFM forecast.
    point.isBreachingCplLimit = false;
  }

  let suggestedAction: GuardrailEvaluationResult['suggestedAction'] = 'MAINTAIN';
  let budgetMultiplierRecommended = 1.0;
  const actionsExecuted: string[] = [];
  let recId: string | undefined;

  if (breachDetected) {
    suggestedAction = 'THROTTLE_BUDGET';
    // Dampen spend pace by 25% to preserve CAC margins during inflated CPL weeks
    budgetMultiplierRecommended = 0.75;

    if (applyGuardrails) {
      try {
        // Record a recommendation for human review; this does not modify ad budgets.
        recId = crypto.randomUUID();
        await pgDb.insert(revenueRecommendations).values({
          id: recId,
          contractorId,
          category: 'budget',
          title: `Budget Guardrail Recommendation: CPL Ceiling Breach in ${breachWeeks.join(', ')}`,
          rationale: `The trailing observed CPL baseline (${highestObservedCpl}) is above the configured target CAC ceiling (${targetCac}). Human review is required; no future CPL prediction or financial impact estimate is available.`,
          citationData: {
            breachWeeks,
            highestObservedCpl,
            maxAllowableCpl,
            targetCac,
            throttleMultiplier: 0.75
          },
          impactScore: 0,
          confidenceScore: 0,
          expectedImpact: 'No impact estimate is available until a human approves a change and outcomes are measured.',
          status: 'proposed'
        });

        // Insert system notification
        await pgDb.insert(notifications).values({
          id: crypto.randomUUID(),
          contractorId,
          title: 'Budget guardrail recommendation needs review',
          message: `Trailing observed CPL is ${highestObservedCpl}, above your ${maxAllowableCpl} limit. HAL has not changed campaign spend.`,
          type: 'warning',
          read: false,
          createdAt: new Date()
        });

        // Log to audit log
        await pgDb.insert(auditLogs).values({
          id: crypto.randomUUID(),
          contractorId,
          action: 'HAL_BUDGET_GUARDRAIL_RECOMMENDATION_CREATED',
          details: `A human-review budget recommendation was recorded for contractor ${contractorId}; no spend change was made.`
        });
      } catch (err: any) {
        console.warn('Error recording budget guardrail recommendation:', err.message);
      }
    }
  } else {
    // Demand forecasts alone are not enough evidence to recommend scaling spend.
    suggestedAction = 'MAINTAIN';
    budgetMultiplierRecommended = 1.0;
  }

  return {
    targetCac,
    maxAllowableCpl,
    breachDetected,
    breachWeeks,
    highestObservedCpl,
    suggestedAction,
    budgetMultiplierRecommended,
    actionsExecuted,
    recommendationId: recId
  };
}

/**
 * 4. Brain-Synchronized Orchestrator
 * Executes the complete 11-Layer Brain synchronization loop:
 * Ingests tenant-scoped Google Ads -> runs TimesFM demand inference -> compares trailing CPL to a human-reviewed CAC guardrail.
 */
interface ScheduledTimesFmForecast {
  response: TimesFmForecastResponse;
  generatedAt: string;
  historicalMean: number;
  recordsCount: number;
  daysSampled: number;
  totalCost: number;
  totalConversions: number;
  empiricalCpl: number;
  currencyCode: string | null;
}

/**
 * Reads the last successful scheduled TimesFM batch result for this tenant and
 * territory. The batch workflow writes only model outputs and non-PII provenance
 * metadata to the existing forecasts table. Stale or incomplete snapshots fail closed.
 */
async function loadScheduledTimesFmForecast(
  contractorId: string,
  city: string,
  niche: string,
  horizonWeeks: number
): Promise<ScheduledTimesFmForecast | null> {
  const rows = await pgDb
    .select()
    .from(forecasts)
    .where(eq(forecasts.contractorId, contractorId))
    .orderBy(desc(forecasts.targetDate))
    .limit(2000);

  const now = Date.now();
  const cityNeedle = city.trim().toLowerCase();
  const nicheNeedle = niche.trim().toLowerCase();
  const candidates = rows.flatMap((row) => {
    if (row.metric !== 'conversions' || row.modelVersion !== 'timesfm-2.5-batch-v1') return [];
    const targetDate = new Date(row.targetDate as any);
    if (!isCurrentOrFutureForecastWeek(targetDate, new Date(now))) return [];
    let metadata: any;
    try {
      metadata = typeof row.assumptions === 'string' ? JSON.parse(row.assumptions) : row.assumptions;
    } catch {
      return [];
    }
    if (!metadata || typeof metadata !== 'object') return [];
    const storedCity = String(metadata.territory_city || '').trim().toLowerCase();
    const storedNiche = String(metadata.territory_trade || '').trim().toLowerCase();
    const cityMatches = Boolean(storedCity && cityNeedle)
      && (storedCity.includes(cityNeedle) || cityNeedle.includes(storedCity));
    const nicheMatches = Boolean(storedNiche && nicheNeedle)
      && (storedNiche.includes(nicheNeedle) || nicheNeedle.includes(storedNiche));
    if (!cityMatches || !nicheMatches) return [];

    const generatedAt = String(metadata.generated_at || '');
    const generatedMs = Date.parse(generatedAt);
    if (!Number.isFinite(generatedMs) || generatedMs > now || now - generatedMs > 24 * 60 * 60 * 1000) return [];

    const point = Number(row.predicted);
    const lower = Number(metadata.lower);
    const upper = Number(metadata.upper);
    if (![point, lower, upper].every(Number.isFinite) || lower < 0 || lower > point || point > upper) return [];
    return [{ row, metadata, generatedAt, generatedMs, targetDate, point, lower, upper }];
  });

  if (!candidates.length) return null;
  const latestGeneratedMs = Math.max(...candidates.map(item => item.generatedMs));
  const snapshot = candidates
    .filter(item => item.generatedMs === latestGeneratedMs)
    .sort((a, b) => a.targetDate.getTime() - b.targetDate.getTime())
    .slice(0, horizonWeeks);
  if (snapshot.length < horizonWeeks) return null;

  const firstMetadata = snapshot[0].metadata;
  const inputWeeks = Number(firstMetadata.input_weeks);
  const historicalMean = Number(firstMetadata.historical_mean);
  if (!Number.isInteger(inputWeeks) || inputWeeks < 8 || inputWeeks > 1024
    || !Number.isFinite(historicalMean) || historicalMean <= 0) return null;

  return {
    response: {
      success: true,
      model: 'google/timesfm-2.5-200m-pytorch',
      version: '2.5',
      backend: 'pytorch',
      input_points: inputWeeks,
      horizon: horizonWeeks,
      forecast: snapshot.map((item, index) => ({
        step: index + 1,
        point: item.point,
        lower: item.lower,
        upper: item.upper
      }))
    },
    generatedAt: snapshot[0].generatedAt,
    historicalMean,
    recordsCount: Number(firstMetadata.input_records) || 0,
    daysSampled: Number(firstMetadata.input_days) || 0,
    totalCost: Number(firstMetadata.input_total_cost) || 0,
    totalConversions: Number(firstMetadata.input_total_conversions) || 0,
    empiricalCpl: Number(firstMetadata.observed_cpl_account_currency) || 0,
    currencyCode: typeof firstMetadata.account_currency_code === 'string' ? firstMetadata.account_currency_code : null
  };
}

export async function executeBrainSynchronizedForecast(
  contractorId: string,
  options: {
    city?: string;
    niche?: string;
    horizonWeeks?: number;
    applyGuardrails?: boolean;
    targetCac?: number;
    targetCAC?: number;
  } = {}
): Promise<BrainSynchronizedForecastResult> {
  const city = options.city || 'Calgary';
  const niche = options.niche || 'roofing';
  const horizonWeeks = options.horizonWeeks || 12;
  const applyGuardrails = options.applyGuardrails ?? false;

  // Demand forecasting needs observed history. A configured target CAC is only
  // required when the operator explicitly requests budget guardrail evaluation.
  let targetCac: number | null = null;
  if (options.targetCac && Number.isFinite(options.targetCac) && options.targetCac > 0) {
    targetCac = Number(options.targetCac);
  } else if (options.targetCAC && Number.isFinite(options.targetCAC) && options.targetCAC > 0) {
    targetCac = Number(options.targetCAC);
  }

  if (!targetCac) {
    try {
      const [contractor] = await pgDb
        .select()
        .from(contractors)
        .where(eq(contractors.id, contractorId))
        .limit(1);
      const configuredTarget = Number((contractor as any)?.targetCAC);
      if (Number.isFinite(configuredTarget) && configuredTarget > 0) targetCac = configuredTarget;
    } catch {
      // Fail closed below. A database read failure is not a valid benchmark.
    }
  }
  if (!targetCac && applyGuardrails) {
    throw new Error('Forecast unavailable: configure a valid target CAC before running budget guardrails.');
  }

  const adsBaseline = await ingestAndCalibrateGoogleAds(contractorId, niche, city);
  if (adsBaseline.source !== 'LIVE_POSTGRES_TABLE' || adsBaseline.recordsCount === 0) {
    throw new Error('Forecast unavailable: no tenant-scoped Google Ads history was found.');
  }
  if (adsBaseline.weeklyDemandSeries.length < 8) {
    throw new Error('Forecast unavailable: at least 8 observed weekly conversion totals are required by TimesFM.');
  }
  if (!adsBaseline.weeklyDemandSeries.some(value => value > 0)) {
    throw new Error('Forecast unavailable: historical conversion totals contain no positive observations.');
  }

  // Prefer on-demand inference when a private HTTPS service is configured. If it
  // is not available, use only a fresh, tenant- and territory-scoped scheduled
  // TimesFM 2.5 result. Neither path has a heuristic or mock forecast fallback.
  let modelResult: TimesFmForecastResponse;
  let scheduledSnapshot: ScheduledTimesFmForecast | null = null;
  let inferenceMode: 'http' | 'scheduled_batch' = 'http';
  let forecastTimestamp = new Date().toISOString();
  const httpServiceConfigured = Boolean(process.env.TIMESFM_SERVICE_URL && process.env.TIMESFM_API_KEY);

  if (httpServiceConfigured) {
    try {
      modelResult = await requestTimesFmForecast(adsBaseline.weeklyDemandSeries, horizonWeeks);
    } catch (inferenceError) {
      scheduledSnapshot = await loadScheduledTimesFmForecast(contractorId, city, niche, horizonWeeks);
      if (!scheduledSnapshot) throw inferenceError;
      modelResult = scheduledSnapshot.response;
      forecastTimestamp = scheduledSnapshot.generatedAt;
      inferenceMode = 'scheduled_batch';
    }
  } else {
    scheduledSnapshot = await loadScheduledTimesFmForecast(contractorId, city, niche, horizonWeeks);
    if (!scheduledSnapshot) {
      throw new Error('Forecast unavailable: configure the private TimesFM service or wait for a fresh scheduled TimesFM batch forecast for this territory.');
    }
    modelResult = scheduledSnapshot.response;
    forecastTimestamp = scheduledSnapshot.generatedAt;
    inferenceMode = 'scheduled_batch';
  }

  const historicalMean = scheduledSnapshot?.historicalMean
    ?? adsBaseline.weeklyDemandSeries.reduce((sum, value) => sum + value, 0) / adsBaseline.weeklyDemandSeries.length;
  const observedCplBaseline = scheduledSnapshot?.empiricalCpl ?? adsBaseline.empiricalCpl;
  const cplCurrencyCode = scheduledSnapshot?.currencyCode ?? adsBaseline.currencyCode;
  if (!Number.isFinite(historicalMean) || historicalMean <= 0) {
    throw new Error('Forecast unavailable: historical demand baseline is invalid.');
  }

  // Weather is displayed as live context only. It is not applied as an untrained
  // multiplier or passed off as a learned TimesFM covariate.
  const weatherTrigger = await fetchTerritoryWeatherTrigger(city, niche);
  const forecastCurve: BrainForecastCurvePoint[] = modelResult.forecast.map((point) => {
    const toIndex = (value: number) => Math.min(100, Math.max(0, Math.round((value / historicalMean) * 50)));
    return {
      week: `W+${point.step}`,
      predictedDemandIndex: toIndex(point.point),
      baselineDemandIndex: 50,
      weatherSurgeFactor: 1,
      lowerBound: toIndex(point.lower),
      upperBound: Math.max(toIndex(point.point), toIndex(point.upper)),
      // CPL is the observed trailing CPL, not a TimesFM prediction.
      observedCpl: observedCplBaseline,
      currencyCode: cplCurrencyCode,
      isBreachingCplLimit: false
    };
  });

  // Step 4: Evaluate guardrails only when a real target CAC has been configured.
  const observedCpl = forecastCurve.length
    ? Math.max(...forecastCurve.map(point => point.observedCpl))
    : 0;
  const guardrailCurrencySupported = cplCurrencyCode === 'USD';
  if (applyGuardrails && targetCac && !guardrailCurrencySupported) {
    throw new Error(`Budget guardrails unavailable: the Google Ads account currency is ${cplCurrencyCode || 'unknown'}, while HAL's target CAC is stored in USD.`);
  }
  const guardrails: GuardrailEvaluationResult = targetCac && guardrailCurrencySupported
    ? await evaluateAndEnforceBudgetGuardrails(contractorId, forecastCurve, targetCac, applyGuardrails)
    : {
        targetCac: null,
        maxAllowableCpl: null,
        breachDetected: false,
        breachWeeks: [],
        highestObservedCpl: observedCpl,
        suggestedAction: 'MAINTAIN',
        budgetMultiplierRecommended: 1,
        actionsExecuted: []
      };

  // Identify peak demand week
  let peakWeek = 'W+1';
  let maxDemand = 0;
  for (const p of forecastCurve) {
    if (p.predictedDemandIndex > maxDemand) {
      maxDemand = p.predictedDemandIndex;
      peakWeek = p.week;
    }
  }

  return {
    success: true,
    engine: `Google TimesFM ${modelResult.version} (${modelResult.model}, ${modelResult.backend})${inferenceMode === 'scheduled_batch' ? ' — scheduled batch' : ''}`,
    brainLayerAlignments: {
      layer2Goals: !guardrailCurrencySupported
        ? `CPL guardrails are unavailable because the Google Ads account currency is ${cplCurrencyCode || 'unknown'} and HAL target CAC is stored in USD.`
        : `Contractor-configured target CAC: ${targetCac} (Max allowable CPL: ${guardrails.maxAllowableCpl}).`,
      layer5Knowledge: `TimesFM input: ${adsBaseline.weeklyDemandSeries.length} observed weekly conversion totals from ${adsBaseline.recordsCount} tenant-scoped Google Ads records. Trailing observed CPL: ${adsBaseline.empiricalCpl} ${cplCurrencyCode || '(currency unknown)'}.`,
      layer6WorldModel: `${weatherTrigger.conditionTitle}. Weather is contextual only; no demand multiplier is applied.`,
      layer8Skills: `${inferenceMode === 'scheduled_batch' ? 'Using the last successful scheduled' : 'Executed'} Google TimesFM ${modelResult.version} inference for a ${horizonWeeks}-week horizon${inferenceMode === 'scheduled_batch' ? ` (generated ${forecastTimestamp})` : ''}. Demand bands use the model's q10/q50/q90 output. CPL remains the trailing observed baseline, not a model forecast.`,
      layer10Execution: !targetCac
        ? 'Budget guardrails were skipped because no target CAC is configured. No ad budget was changed.'
        : guardrails.breachDetected
          ? `A budget guardrail recommendation is indicated: ${guardrails.suggestedAction}. It is based on trailing observed CPL; no ad budget was changed.`
          : !guardrailCurrencySupported
          ? 'Budget guardrails were skipped because CPL is not denominated in USD. No ad budget was changed.'
          : 'No trailing-CPL guardrail breach was found. This is not a profitability certification.',
      layer11Learning: `Model input is grounded in ${modelResult.input_points} weekly observations. No new learning or model fine-tuning is claimed by this inference.`
    },
    targetCity: city,
    targetNiche: niche,
    horizonWeeks,
    googleAdsBaseline: {
      ...adsBaseline,
      ...(scheduledSnapshot ? {
        recordsCount: scheduledSnapshot.recordsCount,
        totalCost: Math.round(scheduledSnapshot.totalCost),
        totalConversions: scheduledSnapshot.totalConversions,
        empiricalCpl: scheduledSnapshot.empiricalCpl,
        currencyCode: scheduledSnapshot.currencyCode,
        daysSampled: scheduledSnapshot.daysSampled
      } : {}),
      weeklyDemandSeries: [],
      weeklyObservations: modelResult.input_points
    },
    weatherTrigger,
    budgetGuardrails: guardrails,
    forecastCurve,
    peakDemandWeek: `${peakWeek} (TimesFM demand peak)`,
    recommendedCampaignBudgetMultiplier: guardrails.budgetMultiplierRecommended,
    timestamp: forecastTimestamp
  };
}
