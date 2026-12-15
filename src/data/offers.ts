import type { OfferAddon, OfferPlan } from '../types/adTech';

export const OFFER_PLANS: OfferPlan[] = [
  {
    id: 'growth_starter',
    name: 'Performance Core',
    badge: 'Fast Launch',
    tagline: 'Client + Server tracking foundation for scaling paid acquisition.',
    monthlyPrice: 1490,
    estimatedPayout: 185,
    targetRoas: '3.4x ROAS',
    features: [
      'GTM + GA4 Enhanced Conversions with SHA-256 hashing',
      'Persistent 30-day UTM, GCLID, GBRAID, WBRAID & FBCLID storage',
      'Meta Pixel + Event ID deduplication bridge',
    ],
  },
  {
    id: 'enterprise_s2s',
    name: 'Enterprise S2S Engine',
    badge: 'Most Popular',
    tagline: 'Full server-side postback pipeline for high-volume performance teams.',
    monthlyPrice: 3290,
    estimatedPayout: 420,
    targetRoas: '4.8x ROAS',
    features: [
      'Everything in Performance Core + multi-touch attribution',
      'S2S Postback relay with exponential backoff retry queue',
      'CRM offline conversion sync (HubSpot, Salesforce, n8n)',
    ],
  },
  {
    id: 'custom_adtech',
    name: 'Dedicated Attribution Cloud',
    badge: 'Custom SLA',
    tagline: 'Bespoke first-party collector, BigQuery warehouse & custom BI dashboards.',
    monthlyPrice: 5900,
    estimatedPayout: 780,
    targetRoas: '5.6x ROAS',
    features: [
      'First-party CNAME tracking domain bypassing ITP/ad-blockers',
      'Real-time BigQuery streaming + Looker Studio LTV attribution',
      'Dedicated Solutions Architect & 99.99% uptime SLA',
    ],
  },
];

export const OFFER_ADDONS: OfferAddon[] = [
  {
    id: 'meta_capi',
    name: 'Meta CAPI Gateway',
    description: 'Boost Event Match Quality to 8.5+ with server-side deduplication.',
    priceDelta: 450,
    payoutBonus: 65,
  },
  {
    id: 'offline_crm',
    name: 'Offline CRM Feedback Loop',
    description: 'Push SQL & Closed-Won deals back into Google Ads Smart Bidding.',
    priceDelta: 650,
    payoutBonus: 95,
  },
  {
    id: 'fraud_shield',
    name: 'Click-Fraud Telemetry Shield',
    description: 'Filter bot clicks before firing paid conversion postbacks.',
    priceDelta: 350,
    payoutBonus: 50,
  },
];

export const SPEND_BRACKETS = [
  { value: 'under_25k', label: '$10k - $25k / mo', score: 15 },
  { value: '25k_100k', label: '$25k - $100k / mo', score: 30 },
  { value: '100k_500k', label: '$100k - $500k / mo', score: 45 },
  { value: 'over_500k', label: '$500k+ / mo', score: 55 },
] as const;

export const AD_CHANNELS = [
  'Google Search & PMax',
  'Meta Ads (FB / IG)',
  'TikTok Ads',
  'YouTube Performance',
  'LinkedIn B2B',
  'Native / Affiliate',
] as const;

export const ATTRIBUTION_CHALLENGES = [
  'iOS 18 / ITP cookie loss dropping reported ROAS',
  'Duplicate or missing conversions between GA4 & Meta CAPI',
  'No S2S postback sync from CRM back to ad networks',
  'Slow landing pages hurting paid Quality Score',
] as const;

export const LAUNCH_TIMELINES = [
  { value: 'immediate', label: 'Immediately (This week)', score: 25 },
  { value: '30_days', label: 'Within 30 days', score: 18 },
  { value: 'quarter', label: 'This quarter', score: 10 },
] as const;

export function calculateLeadScore(
  monthlySpend: string,
  channels: string[],
  timeline: string
): { score: number; tier: 'A+ Enterprise' | 'A Growth' | 'B Standard'; multiplier: number } {
  const spendScore = SPEND_BRACKETS.find((b) => b.value === monthlySpend)?.score ?? 15;
  const timelineScore = LAUNCH_TIMELINES.find((t) => t.value === timeline)?.score ?? 10;
  const channelScore = Math.min(channels.length * 6, 20);
  const total = Math.min(100, spendScore + timelineScore + channelScore);

  if (total >= 80) {
    return { score: total, tier: 'A+ Enterprise', multiplier: 1.35 };
  }
  if (total >= 55) {
    return { score: total, tier: 'A Growth', multiplier: 1.15 };
  }
  return { score: total, tier: 'B Standard', multiplier: 1.0 };
}
