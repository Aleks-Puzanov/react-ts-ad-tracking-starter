import type {
  AdEventName,
  AdParamKey,
  AdParams,
  EnhancedUserData,
  StoredAttribution,
  TrackedEventRecord,
  TrackEventPayload,
} from '../types/adTech';

export const AD_PARAM_KEYS: readonly AdParamKey[] = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_content',
  'utm_term',
  'gclid',
  'gbraid',
  'wbraid',
  'fbclid',
] as const;

const STORAGE_KEY = 'pulsetrack_ad_attribution_v1';
const COOKIE_KEY = 'pt_ad_attr';
const DEFAULT_TTL_DAYS = 30;

type TrackerListener = () => void;

const listeners = new Set<TrackerListener>();
let eventLog: TrackedEventRecord[] = [];
let currentAttribution: StoredAttribution | null = null;

function notifyListeners(): void {
  listeners.forEach((listener) => listener());
}

export function subscribeTracker(listener: TrackerListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function generateEventId(prefix = 'evt'): string {
  const randomPart = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${randomPart}`;
}

export async function sha256Hex(value: string): Promise<string> {
  const normalized = value.trim().toLowerCase();
  if (!normalized) return '';

  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    const encoded = new TextEncoder().encode(normalized);
    const hashBuffer = await window.crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(hashBuffer))
      .map((byte) => byte.toString(16).padStart(2, '0'))
      .join('');
  }

  // Deterministic fallback hash when Web Crypto is unavailable
  let h = 0x811c9dc5;
  for (let i = 0; i < normalized.length; i += 1) {
    h ^= normalized.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(64, '0');
}

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = document.cookie.match(new RegExp(`(?:^|; )${escaped}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

function writeCookie(name: string, value: string, ttlDays: number): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const expires = new Date(Date.now() + ttlDays * 86400000).toUTCString();
    document.cookie = `${name}=${encodeURIComponent(value)}; expires=${expires}; path=/; SameSite=Lax`;
    return readCookie(name) !== null;
  } catch {
    return false;
  }
}

function deleteCookie(name: string): void {
  if (typeof document === 'undefined') return;
  document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; SameSite=Lax`;
}

function resolveClickId(params: AdParams): {
  clickId: string;
  clickIdSource: StoredAttribution['clickIdSource'];
} {
  if (params.gclid) return { clickId: params.gclid, clickIdSource: 'gclid' };
  if (params.gbraid) return { clickId: params.gbraid, clickIdSource: 'gbraid' };
  if (params.wbraid) return { clickId: params.wbraid, clickIdSource: 'wbraid' };
  if (params.fbclid) return { clickId: params.fbclid, clickIdSource: 'fbclid' };
  return {
    clickId: `org_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    clickIdSource: 'generated',
  };
}

function extractParamsFromSearch(search: string): AdParams {
  const urlParams = new URLSearchParams(search);
  const extracted: AdParams = {};
  for (const key of AD_PARAM_KEYS) {
    const value = urlParams.get(key);
    if (value && value.trim().length > 0) {
      extracted[key] = value.trim();
    }
  }
  return extracted;
}

function isExpired(isoDate: string): boolean {
  return Date.now() > new Date(isoDate).getTime();
}

function persistAttribution(
  params: AdParams,
  ttlDays = DEFAULT_TTL_DAYS,
  landingUrl = typeof window !== 'undefined' ? window.location.href : ''
): StoredAttribution {
  const now = new Date();
  const expires = new Date(now.getTime() + ttlDays * 86400000);
  const { clickId, clickIdSource } = resolveClickId(params);

  let persistedInLocalStorage = false;
  const record: StoredAttribution = {
    params,
    capturedAt: now.toISOString(),
    expiresAt: expires.toISOString(),
    ttlDays,
    landingUrl,
    clickId,
    clickIdSource,
    persistedInLocalStorage: false,
    persistedInCookie: false,
  };

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(record));
    persistedInLocalStorage = true;
  } catch {
    persistedInLocalStorage = false;
  }

  const cookieCompact = JSON.stringify({
    p: params,
    c: clickId,
    s: clickIdSource,
    e: record.expiresAt,
  });
  const persistedInCookie = writeCookie(COOKIE_KEY, cookieCompact, ttlDays);

  record.persistedInLocalStorage = persistedInLocalStorage;
  record.persistedInCookie = persistedInCookie;

  try {
    if (persistedInLocalStorage) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(record));
    }
  } catch {
    // Ignore storage quota errors
  }

  currentAttribution = record;
  notifyListeners();
  return record;
}

export function loadStoredAttribution(): StoredAttribution | null {
  if (currentAttribution && !isExpired(currentAttribution.expiresAt)) {
    return currentAttribution;
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StoredAttribution;
      if (parsed.expiresAt && !isExpired(parsed.expiresAt)) {
        parsed.persistedInCookie = readCookie(COOKIE_KEY) !== null;
        currentAttribution = parsed;
        return parsed;
      }
      localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Ignore malformed localStorage
  }

  const rawCookie = readCookie(COOKIE_KEY);
  if (rawCookie) {
    try {
      const parsed = JSON.parse(rawCookie) as {
        p: AdParams;
        c: string;
        s: StoredAttribution['clickIdSource'];
        e: string;
      };
      if (parsed.e && !isExpired(parsed.e)) {
        const restored: StoredAttribution = {
          params: parsed.p || {},
          capturedAt: new Date().toISOString(),
          expiresAt: parsed.e,
          ttlDays: DEFAULT_TTL_DAYS,
          landingUrl: typeof window !== 'undefined' ? window.location.href : '',
          clickId: parsed.c,
          clickIdSource: parsed.s || 'generated',
          persistedInLocalStorage: false,
          persistedInCookie: true,
        };
        currentAttribution = restored;
        return restored;
      }
      deleteCookie(COOKIE_KEY);
    } catch {
      deleteCookie(COOKIE_KEY);
    }
  }

  return null;
}

export function initAdTracker(ttlDays = DEFAULT_TTL_DAYS): StoredAttribution {
  ensureVendorStubs();
  const urlParams =
    typeof window !== 'undefined' ? extractParamsFromSearch(window.location.search) : {};
  const existing = loadStoredAttribution();

  if (Object.keys(urlParams).length > 0) {
    const merged: AdParams = { ...(existing?.params ?? {}), ...urlParams };
    return persistAttribution(merged, ttlDays);
  }

  if (existing) {
    currentAttribution = existing;
    notifyListeners();
    return existing;
  }

  return persistAttribution({}, ttlDays);
}

export type SimulationPreset = 'google_ads' | 'meta_paid' | 'omnichannel';

export function simulatePaidAdClick(preset: SimulationPreset = 'omnichannel'): StoredAttribution {
  const rand = Math.random().toString(36).slice(2, 9).toUpperCase();
  const presets: Record<SimulationPreset, AdParams> = {
    google_ads: {
      utm_source: 'google',
      utm_medium: 'cpc',
      utm_campaign: 'q4_enterprise_attribution_search',
      utm_content: 'rsa_s2s_postback_v3',
      utm_term: 'server side conversion tracking',
      gclid: `Cj0KCQiA_${rand}_9xL2mPq`,
      gbraid: `0AAAAAD_${rand}_iOS18`,
      wbraid: `ClgKCQiA_${rand}_WebToApp`,
    },
    meta_paid: {
      utm_source: 'facebook',
      utm_medium: 'paid_social',
      utm_campaign: 'lookalike_2pct_growth_leaders',
      utm_content: 'video_funnel_audit_hook_02',
      utm_term: 'capi_deduplication_broad',
      fbclid: `IwZXh0bgNhZW0_${rand}_aem_k9P2qR`,
    },
    omnichannel: {
      utm_source: 'google',
      utm_medium: 'cpc',
      utm_campaign: 'high_intent_adtech_scale_2026',
      utm_content: 'hero_s2s_engine_v4',
      utm_term: 'gtm enhanced conversions react',
      gclid: `EAIaIQobChMI_${rand}_gcl`,
      gbraid: `0AAAAAC_${rand}_gb`,
      wbraid: `CkwKCQiB_${rand}_wb`,
      fbclid: `IwAR2_${rand}_fb_retarget`,
    },
  };

  const chosen = presets[preset];

  if (typeof window !== 'undefined' && window.history?.replaceState) {
    const url = new URL(window.location.href);
    AD_PARAM_KEYS.forEach((k) => url.searchParams.delete(k));
    Object.entries(chosen).forEach(([k, v]) => {
      if (v) url.searchParams.set(k, v);
    });
    window.history.replaceState({}, '', url.toString());
  }

  const stored = persistAttribution(chosen, DEFAULT_TTL_DAYS);

  trackEvent('ad_click_simulated', {
    metadata: {
      preset,
      click_id_source: stored.clickIdSource,
      captured_param_count: Object.keys(chosen).length,
    },
  });

  return stored;
}

export function clearAttribution(): StoredAttribution {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
  deleteCookie(COOKIE_KEY);

  if (typeof window !== 'undefined' && window.history?.replaceState) {
    const url = new URL(window.location.href);
    AD_PARAM_KEYS.forEach((k) => url.searchParams.delete(k));
    window.history.replaceState({}, '', url.toString());
  }

  currentAttribution = null;
  return persistAttribution({}, DEFAULT_TTL_DAYS);
}

function ensureVendorStubs(): void {
  if (typeof window === 'undefined') return;
  if (!Array.isArray(window.dataLayer)) {
    window.dataLayer = [];
  }
  if (typeof window.fbq !== 'function') {
    const fbqQueue: Array<unknown[]> = [];
    const stub = (
      command: 'track' | 'trackCustom',
      eventName: string,
      params?: Record<string, unknown>,
      options?: { eventID?: string }
    ) => {
      fbqQueue.push([command, eventName, params, options]);
    };
    window.fbq = stub;
  }
}

function mapToMetaEventName(event: AdEventName): {
  command: 'track' | 'trackCustom';
  name: string;
} {
  switch (event) {
    case 'page_view':
      return { command: 'track', name: 'PageView' };
    case 'offer_selected':
      return { command: 'track', name: 'ViewContent' };
    case 'lead_qualified':
      return { command: 'track', name: 'InitiateCheckout' };
    case 'generate_lead':
      return { command: 'track', name: 'Lead' };
    case 'purchase_intent':
      return { command: 'track', name: 'Subscribe' };
    default:
      return { command: 'trackCustom', name: event };
  }
}

export interface TrackEventOptions {
  value?: number;
  currency?: string;
  funnelStep?: number;
  funnelStepName?: string;
  offerId?: string;
  offerName?: string;
  leadScore?: number;
  leadTier?: string;
  transactionId?: string;
  userData?: EnhancedUserData;
  metadata?: Record<string, string | number | boolean | string[]>;
}

export function trackEvent(
  event: AdEventName,
  options: TrackEventOptions = {}
): TrackedEventRecord {
  ensureVendorStubs();
  const attribution = loadStoredAttribution() ?? initAdTracker();
  const eventId = generateEventId('evt');
  const timestamp = new Date().toISOString();

  const dataLayerPayload: TrackEventPayload = {
    event,
    event_id: eventId,
    timestamp,
    value: options.value,
    currency: options.currency ?? (options.value !== undefined ? 'USD' : undefined),
    funnel_step: options.funnelStep,
    funnel_step_name: options.funnelStepName,
    offer_id: options.offerId,
    offer_name: options.offerName,
    lead_score: options.leadScore,
    lead_tier: options.leadTier,
    transaction_id: options.transactionId,
    attribution: attribution.params,
    click_id: attribution.clickId,
    user_data: options.userData,
    metadata: options.metadata,
  };

  // Push to GTM / GA4 window.dataLayer
  window.dataLayer?.push({ ...dataLayerPayload });

  // Push to Meta Pixel window.fbq with deduplication eventID
  const metaMapping = mapToMetaEventName(event);
  const metaPixelPayload: Record<string, unknown> = {
    value: options.value,
    currency: dataLayerPayload.currency,
    content_name: options.offerName,
    content_ids: options.offerId ? [options.offerId] : undefined,
    funnel_step: options.funnelStepName,
    lead_tier: options.leadTier,
    utm_source: attribution.params.utm_source,
    utm_campaign: attribution.params.utm_campaign,
    fbclid: attribution.params.fbclid,
    event_id: eventId,
  };

  window.fbq?.(metaMapping.command, metaMapping.name, metaPixelPayload, {
    eventID: eventId,
  });

  const record: TrackedEventRecord = {
    id: eventId,
    event,
    metaEvent: `${metaMapping.command}('${metaMapping.name}')`,
    timestamp,
    dataLayerPayload,
    metaPixelPayload,
  };

  eventLog = [record, ...eventLog].slice(0, 80);
  notifyListeners();
  return record;
}

export function getAttributionSnapshot(): StoredAttribution | null {
  return currentAttribution ?? loadStoredAttribution();
}

export function getEventLogSnapshot(): TrackedEventRecord[] {
  return eventLog;
}

export function clearEventLog(): void {
  eventLog = [];
  notifyListeners();
}
