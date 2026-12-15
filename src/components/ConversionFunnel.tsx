import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  Check,
  CheckCircle2,
  Cpu,
  DollarSign,
  Layers,
  Lock,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  AD_CHANNELS,
  ATTRIBUTION_CHALLENGES,
  calculateLeadScore,
  LAUNCH_TIMELINES,
  OFFER_ADDONS,
  OFFER_PLANS,
  SPEND_BRACKETS,
} from '../data/offers';
import type {
  LeadFormState,
  QualificationState,
  S2SPostbackJob,
  StoredAttribution,
} from '../types/adTech';
import { generateEventId, sha256Hex, trackEvent } from '../utils/adTracker';
import { dispatchS2SPostback } from '../utils/s2sPostback';

interface ConversionFunnelProps {
  attribution: StoredAttribution | null;
  onOpenConsole: (tab?: 'attribution' | 'events' | 'postbacks') => void;
}

interface FormErrors {
  fullName?: string;
  workEmail?: string;
  phone?: string;
  companyDomain?: string;
  consent?: string;
}

const STEP_LABELS = [
  { step: 1, title: 'Configuration', subtitle: 'Offer & Stack' },
  { step: 2, title: 'Qualification', subtitle: 'Traffic & Spend' },
  { step: 3, title: 'Lead Details', subtitle: 'Enhanced Auth' },
  { step: 4, title: 'Confirmation', subtitle: 'S2S Attribution' },
] as const;

export function ConversionFunnel({ attribution, onOpenConsole }: ConversionFunnelProps) {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [selectedOfferId, setSelectedOfferId] = useState<string>(OFFER_PLANS[1].id);
  const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>(['meta_capi']);

  const [qualification, setQualification] = useState<QualificationState>({
    monthlySpend: '100k_500k',
    channels: ['Google Search & PMax', 'Meta Ads (FB / IG)'],
    primaryChallenge: ATTRIBUTION_CHALLENGES[0],
    timeline: 'immediate',
  });

  const [leadForm, setLeadForm] = useState<LeadFormState>({
    fullName: '',
    workEmail: '',
    phone: '',
    companyDomain: '',
    consent: true,
  });

  const [errors, setErrors] = useState<FormErrors>({});
  const [hashedEmailPreview, setHashedEmailPreview] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submissionResult, setSubmissionResult] = useState<{
    transactionId: string;
    finalPayout: number;
    monthlyTotal: number;
    postbackJob: S2SPostbackJob;
    hashedEmail: string;
    submittedAt: string;
  } | null>(null);

  const selectedOffer = useMemo(
    () => OFFER_PLANS.find((o) => o.id === selectedOfferId) ?? OFFER_PLANS[1],
    [selectedOfferId]
  );

  const selectedAddons = useMemo(
    () => OFFER_ADDONS.filter((a) => selectedAddonIds.includes(a.id)),
    [selectedAddonIds]
  );

  const leadRating = useMemo(
    () =>
      calculateLeadScore(
        qualification.monthlySpend,
        qualification.channels,
        qualification.timeline
      ),
    [qualification]
  );

  const pricing = useMemo(() => {
    const addonsPrice = selectedAddons.reduce((sum, a) => sum + a.priceDelta, 0);
    const addonsPayout = selectedAddons.reduce((sum, a) => sum + a.payoutBonus, 0);
    const monthlyTotal = selectedOffer.monthlyPrice + addonsPrice;
    const basePayout = selectedOffer.estimatedPayout + addonsPayout;
    const dynamicPayout = Math.round(basePayout * leadRating.multiplier * 100) / 100;
    return { monthlyTotal, basePayout, dynamicPayout };
  }, [selectedOffer, selectedAddons, leadRating.multiplier]);

  useEffect(() => {
    const stepMeta = STEP_LABELS.find((s) => s.step === step);
    trackEvent('funnel_step_view', {
      funnelStep: step,
      funnelStepName: stepMeta?.title ?? `Step ${step}`,
      offerId: selectedOffer.id,
      offerName: selectedOffer.name,
      value: pricing.dynamicPayout,
    });
    // Track each distinct step transition
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  useEffect(() => {
    let active = true;
    const email = leadForm.workEmail.trim();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setHashedEmailPreview('');
      return;
    }
    void sha256Hex(email).then((hash) => {
      if (active) setHashedEmailPreview(hash);
    });
    return () => {
      active = false;
    };
  }, [leadForm.workEmail]);

  const handleSelectOffer = (offerId: string) => {
    setSelectedOfferId(offerId);
    const offer = OFFER_PLANS.find((o) => o.id === offerId);
    if (offer) {
      trackEvent('offer_selected', {
        funnelStep: 1,
        funnelStepName: 'Configuration',
        offerId: offer.id,
        offerName: offer.name,
        value: offer.estimatedPayout,
      });
    }
  };

  const handleToggleAddon = (addonId: string) => {
    const exists = selectedAddonIds.includes(addonId);
    const next = exists
      ? selectedAddonIds.filter((id) => id !== addonId)
      : [...selectedAddonIds, addonId];
    setSelectedAddonIds(next);

    const addon = OFFER_ADDONS.find((a) => a.id === addonId);
    if (addon) {
      trackEvent('addon_toggled', {
        funnelStep: 1,
        funnelStepName: 'Configuration',
        offerId: selectedOffer.id,
        value: addon.payoutBonus,
        metadata: { addon_id: addon.id, enabled: !exists },
      });
    }
  };

  const handleToggleChannel = (channel: string) => {
    setQualification((prev) => {
      const exists = prev.channels.includes(channel);
      const nextChannels = exists
        ? prev.channels.filter((c) => c !== channel)
        : [...prev.channels, channel];
      return {
        ...prev,
        channels: nextChannels.length > 0 ? nextChannels : [channel],
      };
    });
  };

  const goToStep3 = () => {
    trackEvent('lead_qualified', {
      funnelStep: 2,
      funnelStepName: 'Qualification',
      offerId: selectedOffer.id,
      offerName: selectedOffer.name,
      leadScore: leadRating.score,
      leadTier: leadRating.tier,
      value: pricing.dynamicPayout,
      metadata: {
        monthly_spend: qualification.monthlySpend,
        channels: qualification.channels,
        timeline: qualification.timeline,
      },
    });
    setStep(3);
  };

  const validateForm = (): FormErrors => {
    const next: FormErrors = {};
    if (leadForm.fullName.trim().length < 2) {
      next.fullName = 'Please enter your full name (at least 2 characters).';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(leadForm.workEmail.trim())) {
      next.workEmail = 'Enter a valid work email address.';
    }
    const digits = leadForm.phone.replace(/\D/g, '');
    if (digits.length < 8 || digits.length > 15) {
      next.phone = 'Enter a valid phone number (8 to 15 digits).';
    }
    if (
      leadForm.companyDomain.trim().length > 0 &&
      !/^(https?:\/\/)?([a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}(\/.*)?$/.test(
        leadForm.companyDomain.trim()
      )
    ) {
      next.companyDomain = 'Enter a valid domain (e.g. acme.io).';
    }
    if (!leadForm.consent) {
      next.consent = 'Please confirm tracking and contact consent to submit.';
    }
    return next;
  };

  const fillDemoContact = () => {
    setLeadForm({
      fullName: 'Elena Vance',
      workEmail: 'elena.vance@scalegrid.io',
      phone: '+1 (415) 890-4412',
      companyDomain: 'scalegrid.io',
      consent: true,
    });
    setErrors({});
  };

  const handleSubmitLead = async (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateForm();
    setErrors(validation);
    if (Object.keys(validation).length > 0) return;

    setIsSubmitting(true);
    try {
      const transactionId = generateEventId('conv');
      const [hashedEmail, hashedPhone] = await Promise.all([
        sha256Hex(leadForm.workEmail),
        sha256Hex(leadForm.phone.replace(/\D/g, '')),
      ]);

      trackEvent('generate_lead', {
        funnelStep: 3,
        funnelStepName: 'Lead Details',
        offerId: selectedOffer.id,
        offerName: selectedOffer.name,
        leadScore: leadRating.score,
        leadTier: leadRating.tier,
        value: pricing.dynamicPayout,
        currency: 'USD',
        transactionId,
        userData: {
          sha256_email_address: hashedEmail,
          sha256_phone_number: hashedPhone,
        },
        metadata: {
          company_domain: leadForm.companyDomain.trim() || 'not_provided',
          addons_count: selectedAddons.length,
        },
      });

      const postbackJob = await dispatchS2SPostback({
        click_id: attribution?.clickId ?? 'direct_session',
        payout: pricing.dynamicPayout,
        currency: 'USD',
        status: leadRating.score >= 80 ? 'approved' : 'qualified',
        event_name: 'generate_lead',
        transaction_id: transactionId,
        utm_source: attribution?.params.utm_source ?? 'direct',
        utm_campaign: attribution?.params.utm_campaign ?? 'organic',
        timestamp: new Date().toISOString(),
      });

      setSubmissionResult({
        transactionId,
        finalPayout: pricing.dynamicPayout,
        monthlyTotal: pricing.monthlyTotal,
        postbackJob,
        hashedEmail,
        submittedAt: new Date().toISOString(),
      });
      setStep(4);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRestart = () => {
    setSubmissionResult(null);
    setStep(1);
    setErrors({});
  };

  return (
    <div className="rounded-2xl border border-slate-800/90 bg-slate-900/75 shadow-2xl shadow-indigo-950/30 backdrop-blur-xl">
      {/* Stepper Header */}
      <div className="border-b border-slate-800/80 px-4 py-5 sm:px-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs font-semibold text-indigo-300">
              <Sparkles className="h-3.5 w-3.5" />
              Interactive Attribution Funnel
            </div>
            <h2 className="mt-2 text-xl font-bold tracking-tight text-white sm:text-2xl">
              Configure Your Server-Side Conversion Stack
            </h2>
          </div>

          <div className="flex items-center gap-3 rounded-xl border border-slate-800 bg-slate-950/70 px-4 py-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
              <DollarSign className="h-5 w-5" />
            </div>
            <div>
              <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                Dynamic S2S Payout
              </div>
              <div className="font-mono text-lg font-bold text-emerald-400">
                ${pricing.dynamicPayout.toFixed(2)}
                <span className="ml-1.5 text-xs font-normal text-slate-400">
                  ({leadRating.tier})
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Step Indicator */}
        <div className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {STEP_LABELS.map((item) => {
            const isActive = step === item.step;
            const isCompleted = step > item.step;
            return (
              <div
                key={item.step}
                className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 transition-all ${
                  isActive
                    ? 'border-indigo-500/70 bg-indigo-500/15 text-white shadow-sm shadow-indigo-500/20'
                    : isCompleted
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                    : 'border-slate-800/80 bg-slate-950/40 text-slate-500'
                }`}
              >
                <div
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                    isCompleted
                      ? 'bg-emerald-500 text-slate-950'
                      : isActive
                      ? 'bg-indigo-500 text-white'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {isCompleted ? <Check className="h-4 w-4" /> : item.step}
                </div>
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold">{item.title}</div>
                  <div className="truncate text-[11px] opacity-75">{item.subtitle}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Step Body */}
      <div className="p-4 sm:p-8">
        {step === 1 && (
          <div className="space-y-6">
            <div>
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
                  1. Select Attribution Architecture
                </h3>
                <span className="text-xs text-slate-400">
                  Each selection fires <code className="text-indigo-300">offer_selected</code>
                </span>
              </div>

              <div className="grid gap-4 lg:grid-cols-3">
                {OFFER_PLANS.map((plan) => {
                  const selected = plan.id === selectedOfferId;
                  return (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() => handleSelectOffer(plan.id)}
                      className={`group flex flex-col justify-between rounded-xl border p-5 text-left transition-all ${
                        selected
                          ? 'border-indigo-500 bg-indigo-500/10 ring-1 ring-indigo-500/40'
                          : 'border-slate-800 bg-slate-950/50 hover:border-slate-700 hover:bg-slate-950/80'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              selected
                                ? 'bg-indigo-500 text-white'
                                : 'bg-slate-800 text-slate-300'
                            }`}
                          >
                            {plan.badge}
                          </span>
                          <span className="font-mono text-xs font-semibold text-emerald-400">
                            {plan.targetRoas}
                          </span>
                        </div>
                        <h4 className="mt-3 text-lg font-bold text-white">{plan.name}</h4>
                        <p className="mt-1 text-xs leading-relaxed text-slate-400">
                          {plan.tagline}
                        </p>

                        <div className="mt-4 flex items-baseline gap-1">
                          <span className="text-2xl font-extrabold text-white">
                            ${plan.monthlyPrice.toLocaleString()}
                          </span>
                          <span className="text-xs text-slate-400">/mo</span>
                          <span className="ml-auto font-mono text-xs text-indigo-300">
                            Payout: ${plan.estimatedPayout}
                          </span>
                        </div>

                        <ul className="mt-4 space-y-2 border-t border-slate-800/80 pt-4">
                          {plan.features.map((feat) => (
                            <li
                              key={feat}
                              className="flex items-start gap-2 text-xs text-slate-300"
                            >
                              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                              <span>{feat}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="mt-5 flex items-center justify-between border-t border-slate-800/70 pt-3 text-xs font-semibold">
                        <span className={selected ? 'text-indigo-300' : 'text-slate-400'}>
                          {selected ? 'Selected Configuration' : 'Choose Plan'}
                        </span>
                        <div
                          className={`flex h-5 w-5 items-center justify-center rounded-full border ${
                            selected
                              ? 'border-indigo-400 bg-indigo-500 text-white'
                              : 'border-slate-700'
                          }`}
                        >
                          {selected && <Check className="h-3 w-3" />}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Add-ons */}
            <div>
              <h3 className="mb-3 text-sm font-semibold uppercase tracking-wider text-slate-300">
                2. Optional Signal Boosters
              </h3>
              <div className="grid gap-3 md:grid-cols-3">
                {OFFER_ADDONS.map((addon) => {
                  const enabled = selectedAddonIds.includes(addon.id);
                  return (
                    <button
                      key={addon.id}
                      type="button"
                      onClick={() => handleToggleAddon(addon.id)}
                      className={`flex items-start gap-3 rounded-xl border p-4 text-left transition-all ${
                        enabled
                          ? 'border-emerald-500/60 bg-emerald-500/10'
                          : 'border-slate-800 bg-slate-950/40 hover:border-slate-700'
                      }`}
                    >
                      <div
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                          enabled
                            ? 'border-emerald-400 bg-emerald-500 text-slate-950'
                            : 'border-slate-600 bg-slate-900'
                        }`}
                      >
                        {enabled && <Check className="h-3.5 w-3.5" />}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-white">{addon.name}</span>
                          <span className="font-mono text-xs text-emerald-400">
                            +${addon.priceDelta}
                          </span>
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-slate-400">
                          {addon.description}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col items-center justify-between gap-4 border-t border-slate-800/80 pt-5 sm:flex-row">
              <div className="text-xs text-slate-400">
                Estimated Monthly Investment:{' '}
                <span className="font-mono text-sm font-bold text-white">
                  ${pricing.monthlyTotal.toLocaleString()}/mo
                </span>{' '}
                | Base Conversion Value:{' '}
                <span className="font-mono text-sm font-bold text-emerald-400">
                  ${pricing.basePayout}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setStep(2)}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500 sm:w-auto"
              >
                Continue to Qualification
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-6">
            <div className="grid gap-6 lg:grid-cols-3">
              <div className="space-y-5 lg:col-span-2">
                <div>
                  <label className="mb-2.5 block text-sm font-semibold text-slate-200">
                    Monthly Paid Media Spend
                  </label>
                  <div className="grid grid-cols-2 gap-2.5">
                    {SPEND_BRACKETS.map((bracket) => {
                      const active = qualification.monthlySpend === bracket.value;
                      return (
                        <button
                          key={bracket.value}
                          type="button"
                          onClick={() =>
                            setQualification((prev) => ({
                              ...prev,
                              monthlySpend: bracket.value,
                            }))
                          }
                          className={`rounded-xl border px-4 py-3 text-left text-sm font-medium transition ${
                            active
                              ? 'border-indigo-500 bg-indigo-500/15 text-white'
                              : 'border-slate-800 bg-slate-950/50 text-slate-300 hover:border-slate-700'
                          }`}
                        >
                          {bracket.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="mb-2.5 block text-sm font-semibold text-slate-200">
                    Active Acquisition Channels
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {AD_CHANNELS.map((channel) => {
                      const active = qualification.channels.includes(channel);
                      return (
                        <button
                          key={channel}
                          type="button"
                          onClick={() => handleToggleChannel(channel)}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition ${
                            active
                              ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-200'
                              : 'border-slate-800 bg-slate-950/50 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                          }`}
                        >
                          {active && <Check className="h-3.5 w-3.5 text-emerald-400" />}
                          {channel}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="challenge-select"
                      className="mb-2 block text-sm font-semibold text-slate-200"
                    >
                      Primary Attribution Bottleneck
                    </label>
                    <select
                      id="challenge-select"
                      value={qualification.primaryChallenge}
                      onChange={(e) =>
                        setQualification((prev) => ({
                          ...prev,
                          primaryChallenge: e.target.value,
                        }))
                      }
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
                    >
                      {ATTRIBUTION_CHALLENGES.map((item) => (
                        <option key={item} value={item}>
                          {item}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="timeline-select"
                      className="mb-2 block text-sm font-semibold text-slate-200"
                    >
                      Target Rollout Timeline
                    </label>
                    <select
                      id="timeline-select"
                      value={qualification.timeline}
                      onChange={(e) =>
                        setQualification((prev) => ({ ...prev, timeline: e.target.value }))
                      }
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
                    >
                      {LAUNCH_TIMELINES.map((item) => (
                        <option key={item.value} value={item.value}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Live Qualification Telemetry Card */}
              <div className="flex flex-col justify-between rounded-xl border border-indigo-500/30 bg-slate-950/80 p-5">
                <div>
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-300">
                    <Award className="h-4 w-4" />
                    Real-Time Lead Scoring
                  </div>
                  <div className="mt-4 flex items-end justify-between">
                    <div>
                      <div className="text-3xl font-extrabold text-white">
                        {leadRating.score}
                        <span className="text-base font-normal text-slate-500">/100</span>
                      </div>
                      <div className="mt-1 inline-flex rounded-md bg-emerald-500/15 px-2 py-0.5 text-xs font-semibold text-emerald-300">
                        Tier: {leadRating.tier}
                      </div>
                    </div>
                    <TrendingUp className="h-8 w-8 text-indigo-400/70" />
                  </div>

                  <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-emerald-400 transition-all duration-300"
                      style={{ width: `${leadRating.score}%` }}
                    />
                  </div>

                  <dl className="mt-5 space-y-2.5 border-t border-slate-800 pt-4 text-xs">
                    <div className="flex justify-between">
                      <dt className="text-slate-400">Selected Offer</dt>
                      <dd className="font-semibold text-white">{selectedOffer.name}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-400">Tier Multiplier</dt>
                      <dd className="font-mono text-indigo-300">{leadRating.multiplier}x</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-400">Calculated S2S Payout</dt>
                      <dd className="font-mono font-bold text-emerald-400">
                        ${pricing.dynamicPayout.toFixed(2)} USD
                      </dd>
                    </div>
                  </dl>
                </div>

                <p className="mt-4 rounded-lg bg-slate-900/90 p-3 text-[11px] leading-relaxed text-slate-400">
                  Advancing emits <code className="text-indigo-300">lead_qualified</code> to GTM{' '}
                  <code className="text-emerald-300">dataLayer</code> and Meta{' '}
                  <code className="text-cyan-300">InitiateCheckout</code> with your dynamic payout.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-slate-800/80 pt-5">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-950 px-4 py-2.5 text-sm font-semibold text-slate-300 transition hover:border-slate-600 hover:text-white"
              >
                <ArrowLeft className="h-4 w-4" />
                Back
              </button>
              <button
                type="button"
                onClick={goToStep3}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500"
              >
                Continue to Lead Form
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <form onSubmit={handleSubmitLead} noValidate className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3">
              <div className="flex items-center gap-2.5 text-xs text-slate-300">
                <Lock className="h-4 w-4 text-emerald-400" />
                <span>
                  PII is hashed locally via Web Crypto <strong>SHA-256</strong> before pushing to
                  GA4 Enhanced Conversions.
                </span>
              </div>
              <button
                type="button"
                onClick={fillDemoContact}
                className="rounded-lg border border-indigo-500/40 bg-indigo-500/15 px-3 py-1.5 text-xs font-semibold text-indigo-300 transition hover:bg-indigo-500/25"
              >
                Auto-Fill Demo Lead
              </button>
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              <div>
                <label
                  htmlFor="full-name"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300"
                >
                  Full Name *
                </label>
                <input
                  id="full-name"
                  type="text"
                  value={leadForm.fullName}
                  onChange={(e) => setLeadForm((p) => ({ ...p, fullName: e.target.value }))}
                  placeholder="Elena Vance"
                  className={`w-full rounded-xl border bg-slate-950 px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none ${
                    errors.fullName
                      ? 'border-rose-500 focus:border-rose-400'
                      : 'border-slate-700 focus:border-indigo-500'
                  }`}
                />
                {errors.fullName && (
                  <p className="mt-1 text-xs text-rose-400">{errors.fullName}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="work-email"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300"
                >
                  Work Email *
                </label>
                <input
                  id="work-email"
                  type="email"
                  value={leadForm.workEmail}
                  onChange={(e) => setLeadForm((p) => ({ ...p, workEmail: e.target.value }))}
                  placeholder="elena@company.io"
                  className={`w-full rounded-xl border bg-slate-950 px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none ${
                    errors.workEmail
                      ? 'border-rose-500 focus:border-rose-400'
                      : 'border-slate-700 focus:border-indigo-500'
                  }`}
                />
                {errors.workEmail && (
                  <p className="mt-1 text-xs text-rose-400">{errors.workEmail}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="phone"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300"
                >
                  Phone Number *
                </label>
                <input
                  id="phone"
                  type="tel"
                  value={leadForm.phone}
                  onChange={(e) => setLeadForm((p) => ({ ...p, phone: e.target.value }))}
                  placeholder="+1 (415) 890-4412"
                  className={`w-full rounded-xl border bg-slate-950 px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none ${
                    errors.phone
                      ? 'border-rose-500 focus:border-rose-400'
                      : 'border-slate-700 focus:border-indigo-500'
                  }`}
                />
                {errors.phone && <p className="mt-1 text-xs text-rose-400">{errors.phone}</p>}
              </div>

              <div>
                <label
                  htmlFor="company-domain"
                  className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-300"
                >
                  Company Website
                </label>
                <input
                  id="company-domain"
                  type="text"
                  value={leadForm.companyDomain}
                  onChange={(e) =>
                    setLeadForm((p) => ({ ...p, companyDomain: e.target.value }))
                  }
                  placeholder="scalegrid.io"
                  className={`w-full rounded-xl border bg-slate-950 px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none ${
                    errors.companyDomain
                      ? 'border-rose-500 focus:border-rose-400'
                      : 'border-slate-700 focus:border-indigo-500'
                  }`}
                />
                {errors.companyDomain && (
                  <p className="mt-1 text-xs text-rose-400">{errors.companyDomain}</p>
                )}
              </div>
            </div>

            {hashedEmailPreview && (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-300">
                  Live GA4 Enhanced Conversion SHA-256 Email Hash
                </div>
                <div className="mt-1 break-all font-mono text-xs text-slate-300">
                  {hashedEmailPreview}
                </div>
              </div>
            )}

            <div>
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={leadForm.consent}
                  onChange={(e) => setLeadForm((p) => ({ ...p, consent: e.target.checked }))}
                  className="mt-1 h-4 w-4 rounded border-slate-600 bg-slate-900 text-indigo-500 focus:ring-indigo-500"
                />
                <span className="text-xs leading-relaxed text-slate-400">
                  I agree to process this demo submission locally to simulate GA4 Enhanced
                  Conversions, Meta Pixel deduplication, and S2S Postback dispatch. No personal data
                  leaves your browser in Simulation Mode.
                </span>
              </label>
              {errors.consent && <p className="mt-1 text-xs text-rose-400">{errors.consent}</p>}
            </div>

            <div className="flex items-center justify-between border-t border-slate-800/80 pt-5">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-950 px-4 py-2.5 text-sm font-semibold text-slate-300 transition hover:border-slate-600 hover:text-white"
              >
                <ArrowLeft className="h-4 w-4" />
                Back
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-6 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:opacity-60"
              >
                <Send className="h-4 w-4" />
                {isSubmitting ? 'Dispatching S2S Postback...' : 'Submit & Fire Conversion'}
              </button>
            </div>
          </form>
        )}

        {step === 4 && submissionResult && (
          <div className="space-y-6">
            <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-4">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-500 text-slate-950">
                    <ShieldCheck className="h-6 w-6" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-emerald-300">
                      Conversion Verified & Attributed
                    </div>
                    <h3 className="mt-1 text-xl font-bold text-white">
                      Lead Captured & S2S Postback Delivered
                    </h3>
                    <p className="mt-1 text-xs text-slate-300">
                      Transaction ID:{' '}
                      <code className="font-mono text-emerald-300">
                        {submissionResult.transactionId}
                      </code>
                    </p>
                  </div>
                </div>
                <div className="rounded-xl border border-emerald-500/30 bg-slate-950/70 px-4 py-3 text-right">
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">
                    Attributed Payout
                  </div>
                  <div className="font-mono text-2xl font-extrabold text-emerald-400">
                    ${submissionResult.finalPayout.toFixed(2)}
                  </div>
                </div>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-indigo-300">
                  <Layers className="h-4 w-4" />
                  Attribution Source
                </div>
                <dl className="mt-3 space-y-2 text-xs">
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-400">Click ID</dt>
                    <dd className="truncate font-mono text-white">
                      {attribution?.clickId ?? 'direct'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-400">Source / Medium</dt>
                    <dd className="font-mono text-slate-200">
                      {attribution?.params.utm_source || 'direct'} /{' '}
                      {attribution?.params.utm_medium || 'none'}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-400">Campaign</dt>
                    <dd className="truncate font-mono text-slate-200">
                      {attribution?.params.utm_campaign || 'organic'}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
                  <Cpu className="h-4 w-4" />
                  S2S Postback Receipt
                </div>
                <dl className="mt-3 space-y-2 text-xs">
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-400">Status</dt>
                    <dd className="font-mono uppercase text-emerald-400">
                      {submissionResult.postbackJob.status} (HTTP{' '}
                      {submissionResult.postbackJob.httpStatus ?? 200})
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-400">Latency / Attempts</dt>
                    <dd className="font-mono text-slate-200">
                      {submissionResult.postbackJob.latencyMs ?? 140}ms /{' '}
                      {submissionResult.postbackJob.attempts}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-400">Mode</dt>
                    <dd className="font-mono text-indigo-300">
                      {submissionResult.postbackJob.simulated ? 'Safe Simulation' : 'Live HTTP'}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-cyan-300">
                  <Lock className="h-4 w-4" />
                  Enhanced Conversions
                </div>
                <dl className="mt-3 space-y-2 text-xs">
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-400">Lead Score</dt>
                    <dd className="font-mono text-white">
                      {leadRating.score}/100 ({leadRating.tier})
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-400">Plan Value</dt>
                    <dd className="font-mono text-slate-200">
                      ${submissionResult.monthlyTotal.toLocaleString()}/mo
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-slate-400">SHA-256 Email</dt>
                    <dd className="truncate font-mono text-cyan-300">
                      {submissionResult.hashedEmail.slice(0, 14)}...
                    </dd>
                  </div>
                </dl>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 pt-5">
              <button
                type="button"
                onClick={() => onOpenConsole('postbacks')}
                className="inline-flex items-center gap-2 rounded-xl border border-indigo-500/40 bg-indigo-500/15 px-4 py-2.5 text-sm font-semibold text-indigo-200 transition hover:bg-indigo-500/25"
              >
                Inspect S2S Postback & dataLayer
              </button>
              <button
                type="button"
                onClick={handleRestart}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-950 px-4 py-2.5 text-sm font-semibold text-slate-200 transition hover:border-slate-600"
              >
                <RefreshCw className="h-4 w-4" />
                Run Another Funnel Test
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
