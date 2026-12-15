export type AdParamKey =
  | 'utm_source'
  | 'utm_medium'
  | 'utm_campaign'
  | 'utm_content'
  | 'utm_term'
  | 'gclid'
  | 'gbraid'
  | 'wbraid'
  | 'fbclid';

export type AdParams = Partial<Record<AdParamKey, string>>;

export interface StoredAttribution {
  params: AdParams;
  capturedAt: string;
  expiresAt: string;
  ttlDays: number;
  landingUrl: string;
  clickId: string;
  clickIdSource: 'gclid' | 'gbraid' | 'wbraid' | 'fbclid' | 'generated';
  persistedInLocalStorage: boolean;
  persistedInCookie: boolean;
}

export type AdEventName =
  | 'page_view'
  | 'ad_click_simulated'
  | 'funnel_step_view'
  | 'offer_selected'
  | 'addon_toggled'
  | 'lead_qualified'
  | 'generate_lead'
  | 'purchase_intent'
  | 's2s_postback_queued'
  | 's2s_postback_delivered'
  | 's2s_postback_failed';

export interface EnhancedUserData {
  sha256_email_address?: string;
  sha256_phone_number?: string;
}

export interface TrackEventPayload {
  event: AdEventName;
  event_id: string;
  timestamp: string;
  value?: number;
  currency?: string;
  funnel_step?: number;
  funnel_step_name?: string;
  offer_id?: string;
  offer_name?: string;
  lead_score?: number;
  lead_tier?: string;
  transaction_id?: string;
  attribution: AdParams;
  click_id?: string;
  user_data?: EnhancedUserData;
  metadata?: Record<string, string | number | boolean | string[]>;
}

export interface TrackedEventRecord {
  id: string;
  event: AdEventName;
  metaEvent: string;
  timestamp: string;
  dataLayerPayload: TrackEventPayload;
  metaPixelPayload: Record<string, unknown>;
}

export type PostbackStatus = 'pending' | 'retrying' | 'delivered' | 'failed';

export interface S2SPostbackPayload {
  click_id: string;
  payout: number;
  currency: string;
  status: 'lead' | 'qualified' | 'approved' | 'rejected';
  event_name: string;
  transaction_id: string;
  utm_source: string;
  utm_campaign: string;
  timestamp: string;
}

export interface S2SPostbackJob {
  id: string;
  endpointBase: string;
  url: string;
  payload: S2SPostbackPayload;
  status: PostbackStatus;
  attempts: number;
  maxRetries: number;
  simulated: boolean;
  httpStatus?: number;
  latencyMs?: number;
  responseBody?: string;
  createdAt: string;
  updatedAt: string;
}

export interface OfferPlan {
  id: string;
  name: string;
  badge: string;
  tagline: string;
  monthlyPrice: number;
  estimatedPayout: number;
  targetRoas: string;
  features: string[];
}

export interface OfferAddon {
  id: string;
  name: string;
  description: string;
  priceDelta: number;
  payoutBonus: number;
}

export interface QualificationState {
  monthlySpend: string;
  channels: string[];
  primaryChallenge: string;
  timeline: string;
}

export interface LeadFormState {
  fullName: string;
  workEmail: string;
  phone: string;
  companyDomain: string;
  consent: boolean;
}

declare global {
  interface Window {
    dataLayer?: Record<string, unknown>[];
    fbq?: (
      command: 'track' | 'trackCustom',
      eventName: string,
      params?: Record<string, unknown>,
      options?: { eventID?: string }
    ) => void;
  }
}
