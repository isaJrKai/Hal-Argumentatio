import type { PageSpeedAuditSummary, WebsitePageAudit } from './services/websiteAudit';

export interface Lead {
  id: string;
  contractorId: string;
  businessName: string;
  ownerName?: string;
  email?: string;
  phone?: string;
  city: string;
  niche?: string;
  latitude?: number | null;
  longitude?: number | null;
  serviceType: string;
  source: string;
  status: 'new' | 'contacted' | 'qualified' | 'sal' | 'proposal' | 'closed_won' | 'closed_lost' | 'converted' | 'dead' | 'retained' | 'churned' | 'reactivated';
  urgencyScore: number | null;
  predictedLtvUsd: number | null;
  notes?: string;
  isSynthetic?: boolean;
  sourceType?: 'live_harvest' | 'google_places' | 'ai_discovery_unverified' | 'synthetic_fallback' | 'manual' | 'google_ads' | 'spreadsheet_import' | 'openstreetmap_poi' | 'unknown';
  verificationStatus?: 'VERIFIED' | 'UNVERIFIED_STAGING' | 'FABRICATED_REJECTED';
  dnsVerified?: boolean;
  businessIdentityConfirmed?: boolean;
  groundingEvidence?: {
    hostname?: string;
    dnsResolved?: boolean;
    httpReachable?: boolean;
    sslSecured?: boolean;
    phoneValid?: boolean;
    isDummyPhone?: boolean;
    businessIdentityConfirmed?: boolean;
    identityConfirmation?: {
      method?: 'human_review';
      confirmed?: boolean;
      sourceUrl?: string;
      notes?: string;
      confirmedBy?: string;
      confirmedAt?: string;
      identityHash?: string;
    } | null;
    network?: {
      hostname?: string;
      dnsResolved?: boolean;
      httpReachable?: boolean;
      httpStatus?: number;
      sslSecured?: boolean;
      phoneValid?: boolean;
      isDummyPhone?: boolean;
      reasons?: string[];
      verifiedAt?: string;
    } | null;
    reasons?: string[];
    verifiedAt?: string;
    source?: string;
    osmType?: string;
    osmId?: number;
    latitude?: number;
    longitude?: number;
    attribution?: string;
    verificationNote?: string;
    businessAddress?: string;
    geocoding?: {
      provider: 'geoapify';
      latitude: number;
      longitude: number;
      formattedAddress?: string;
      resultType: string;
      confidence: number;
      precision: 'public_business_address' | 'named_business_poi';
      geocodedAt: string;
      attribution: string;
    };
  };
  createdAt: string;
  updatedAt: string;

  // Phase 2: Sourced Real Business Intelligence Properties
  websiteUrl?: string;
  seoScore?: number | null;
  performanceScore?: number | null;
  sslStatus?: 'secured' | 'missing' | null;
  googleRating?: number | null;
  reviewCount?: number | null;
  sentimentScore?: number | null;
  outreachStrategy?: string;
}

export interface LeadEvent {
  id: string;
  leadId: string;
  eventType: string;
  previousStage?: string;
  newStage?: string;
  dealValue?: number;
  currency?: string;
  metadata?: any;
  notes?: string;
  createdBy?: string;
  createdAt: string;
  businessName?: string;
  city?: string;
}

export interface Campaign {
  id: string;
  contractorId: string;
  marketId?: string;
  name: string;
  platform: string;
  budget: number;
  spent: number;
  status: 'draft' | 'active' | 'paused' | 'completed';
  startDate?: string;
  endDate?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PerformanceSnapshot {
  id: string;
  campaignId: string;
  date: string;
  leads: number;
  spend: number;
  cpl: number;
  clicks: number;
  impressions: number;
  createdAt: string;
}

export interface Revenue {
  id: string;
  leadId: string;
  contractorId: string;
  amountUsd: number;
  source: string;
  recordedAt: string;
}

export interface Forecast {
  id: string;
  contractorId: string;
  metric: string;
  predicted: number;
  confidenceScore: number;
  targetDate: string;
  modelVersion: string;
  evaluated: boolean;
  assumptions?: string;
  createdAt: string;
}

export interface PredictionOutcome {
  id: string;
  forecastId: string;
  predicted: number;
  actual: number;
  deviation: number;
  evaluatedAt: string;
}

export interface LearningInsight {
  id: string;
  category: string;
  insight: string;
  confidence: number;
  sourceForecastId?: string;
  observedCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface Recommendation {
  id: string;
  contractorId: string;
  category: string;
  action: string;
  rationale: string;
  confidence: number;
  evidence?: string;
  status: 'pending' | 'approved' | 'rejected' | 'executed' | 'evaluated';
  outcome?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Lesson {
  id: string;
  category: string;
  title: string;
  description: string;
  evidence?: string;
  confidence: number;
  timesObserved: number;
  lastObserved: string;
  createdAt: string;
}

export interface SchedulerJob {
  id: string;
  contractorId?: string;
  job: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  startedAt?: string;
  completedAt?: string;
  error?: string;
  result?: string;
  createdAt: string;
}

export interface ApiKey {
  id: string;
  contractorId: string;
  keyHash: string;
  prefix: string;
  name: string;
  lastUsedAt?: string;
  expiresAt?: string;
  createdAt: string;
}

export interface Notification {
  id: string;
  contractorId: string;
  type: string;
  title: string;
  message: string;
  read: boolean;
  createdAt: string;
  targetTab?: string;
  targetEntityId?: string;
}

export interface Contractor {
  id: string;
  email: string;
  name: string;
  role: 'admin' | 'user';
  marketId?: string;
}

export interface MissionStep {
  id: string;
  missionId: string;
  title: string;
  description: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  result?: string;
  updatedAt: string;
}

export interface Mission {
  id: string;
  contractorId: string;
  title: string;
  description: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  city: string;
  niche: string;
  createdAt: string;
  updatedAt: string;
  steps: MissionStep[];
}

export interface OutreachSequenceStep {
  day: number;
  channel: 'email' | 'sms' | 'call' | 'linkedin';
  title: string;
  template: string;
  purpose: string;
}

export interface OutreachSequence {
  id: string;
  name: string;
  niche?: string;
  steps: OutreachSequenceStep[];
  createdAt: string;
}

export interface WinLossRecord {
  id: string;
  leadId: string;
  businessName: string;
  city: string;
  niche: string;
  outcome: 'won' | 'lost';
  closedValueUsd: number;
  primaryReason: string;
  keyLesson: string;
  outreachChannelUsed: string;
  closedAt: string;
}

export interface TechAuditReport {
  targetUrl: string;
  businessName?: string;
  city?: string;
  sslStatus: 'secured' | 'missing' | 'unknown' | null;
  sslExpiryDays: number | null;
  mobileSpeedScore: number | null;
  desktopSpeedScore: number | null;
  seoHealthScore: number | null;
  seoScoreSource?: 'lighthouse_mobile' | 'homepage_checklist' | 'unavailable';
  technicalSeoStatus?: 'measured_homepage' | 'unavailable' | 'not_reachable';
  technicalSeoAudit?: WebsitePageAudit | null;
  pageSpeedAudit?: PageSpeedAuditSummary | null;
  measurementLimitations?: string[];
  mobileViewportOptimized: boolean | null;
  hasGoogleMapsEmbed: boolean | null;
  estimatedLostLeadsMonthly: number | null;
  estimatedLostRevenueMonthlyUsd: number | null;
  dnsResolved: boolean;
  httpReachable: boolean;
  httpStatus: number | null;
  measurementStatus: 'measured' | 'partial' | 'unreachable';
  pageSpeedStatus: 'not_configured' | 'measured' | 'partial' | 'unavailable';
  identifiedVulnerabilities: string[];
  recommendedFixes: string[];
  generatedAt: string;
}

export interface ProposalDeck {
  id: string;
  leadId: string;
  clientName: string;
  companyName: string;
  preparedBy: string;
  packageTier: 'Growth' | 'Dominance' | 'Enterprise';
  monthlyRetainerUsd: number;
  setupFeeUsd: number;
  deliverables: string[];
  roiEstimateAnnualUsd: number | null;
  auditHighlights: string[];
  validUntil: string;
  persistenceStatus?: 'generated_only_not_persisted';
}

export interface ClientMilestone {
  id: string;
  title: string;
  description: string;
  status: 'pending' | 'in_progress' | 'completed';
  completedAt?: string;
  deliverablesProof?: string;
}

export interface ClientAsset {
  id: string;
  name: string;
  category: 'logo' | 'brand_guidelines' | 'domain_access' | 'analytics_access' | 'photos' | 'copy';
  status: 'received' | 'pending' | 'verified';
  uploadedAt?: string;
  notes?: string;
}

export interface ClientProject {
  id: string;
  contractorId: string;
  leadId: string;
  clientName: string;
  businessName: string;
  city: string;
  serviceType: string;
  packageTier: 'Growth' | 'Dominance' | 'Enterprise';
  monthlyRetainerUsd: number;
  startDate: string;
  status: 'onboarding' | 'active_delivery' | 'review' | 'completed' | 'cancelled' | 'canceled' | 'churned' | 'archived';
  initialAuditScore: number | null;
  currentScore: number | null;
  targetScore: number | null;
  milestones: ClientMilestone[];
  assets: ClientAsset[];
  notes?: string;
  portalAccessToken: string;
  createdAt: string;
  updatedAt: string;
}

export interface FinancialSnapshot {
  currentMrrUsd: number;
  arrUsd: number;
  activeClientCount: number;
  averageContractLengthMonths: number | null;
  averageLtvUsd: number | null;
  blendedCacUsd: number | null;
  ltvToCacRatio: number | null;
  churnRatePercent: number | null;
  cashRunwayMonths: number | null;
  projectedMrr6Months: number | null;
  projectedMrr12Months: number | null;
  mrrHistory: { month: string; mrr: number; clients: number; newRevenue: number; churnedRevenue: number }[];
  tierDistribution: { tier: string; count: number; totalRevenue: number }[];
}



