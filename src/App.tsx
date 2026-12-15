import { useEffect, useState } from 'react';
import {
  Activity,
  Cpu,
  Database,
  ExternalLink,
  Layers,
  Radio,
  ShieldCheck,
  Terminal,
  Zap,
} from 'lucide-react';
import {
  AdTechDebugConsole,
  type DebugTab,
} from './components/AdTechDebugConsole';
import { ConversionFunnel } from './components/ConversionFunnel';
import type {
  S2SPostbackJob,
  StoredAttribution,
  TrackedEventRecord,
} from './types/adTech';
import {
  getAttributionSnapshot,
  getEventLogSnapshot,
  initAdTracker,
  simulatePaidAdClick,
  subscribeTracker,
  trackEvent,
} from './utils/adTracker';
import { getPostbackJobs, subscribePostbacks } from './utils/s2sPostback';

export default function App() {
  const [attribution, setAttribution] = useState<StoredAttribution | null>(() =>
    getAttributionSnapshot()
  );
  const [events, setEvents] = useState<TrackedEventRecord[]>(() =>
    getEventLogSnapshot()
  );
  const [postbacks, setPostbacks] = useState<S2SPostbackJob[]>(() =>
    getPostbackJobs()
  );
  const [consoleOpen, setConsoleOpen] = useState<boolean>(true);
  const [consoleTab, setConsoleTab] = useState<DebugTab>('attribution');

  useEffect(() => {
    const initial = initAdTracker(30);
    setAttribution(initial);
    trackEvent('page_view', {
      metadata: {
        path: window.location.pathname,
        click_id_source: initial.clickIdSource,
      },
    });
    setEvents(getEventLogSnapshot());

    const unsubTracker = subscribeTracker(() => {
      setAttribution(getAttributionSnapshot());
      setEvents([...getEventLogSnapshot()]);
    });
    const unsubPostbacks = subscribePostbacks(() => {
      setPostbacks([...getPostbackJobs()]);
    });

    return () => {
      unsubTracker();
      unsubPostbacks();
    };
  }, []);

  const handleOpenConsole = (tab?: DebugTab) => {
    if (tab) setConsoleTab(tab);
    setConsoleOpen(true);
  };

  const handleHeroSimulate = () => {
    simulatePaidAdClick('omnichannel');
    setConsoleTab('attribution');
    setConsoleOpen(true);
  };

  const hasPaidClick = Boolean(
    attribution &&
      (attribution.params.gclid ||
        attribution.params.fbclid ||
        attribution.params.gbraid ||
        attribution.params.wbraid)
  );

  return (
    <div className={`min-h-screen ${consoleOpen ? 'pb-80' : 'pb-20'}`}>
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-slate-950/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-emerald-400 text-slate-950 shadow-lg shadow-indigo-500/25">
              <Radio className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-extrabold tracking-tight text-white">
                  PulseTrack
                </span>
                <span className="rounded bg-indigo-500/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-indigo-300">
                  ADTECH STARTER
                </span>
              </div>
              <p className="hidden text-[11px] text-slate-400 sm:block">
                React 18 + Strict TypeScript + S2S Attribution Engine
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span
              className={`hidden items-center gap-1.5 rounded-full border px-3 py-1 font-mono text-[11px] md:inline-flex ${
                hasPaidClick
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                  : 'border-slate-700 bg-slate-900 text-slate-400'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  hasPaidClick ? 'animate-pulse bg-emerald-400' : 'bg-slate-500'
                }`}
              />
              {hasPaidClick
                ? `Click ID: ${attribution?.clickIdSource.toUpperCase()}`
                : 'Organic Session'}
            </span>

            <button
              type="button"
              onClick={handleHeroSimulate}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300 transition hover:bg-emerald-500/25"
            >
              <Zap className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Simulate Paid Ad Click</span>
              <span className="sm:hidden">Simulate Ad</span>
            </button>

            <a
              href="https://github.com/Aleks-Puzanov/react-ts-ad-tracking-starter"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-slate-500"
            >
              GitHub
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:py-12">
        {/* Hero Header */}
        <div className="mb-8 grid gap-6 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-8">
            <div className="inline-flex items-center gap-2 rounded-full border border-slate-800 bg-slate-900/90 px-3 py-1 text-xs font-medium text-slate-300">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
              Production Reference Architecture for Paid Acquisition Funnels
            </div>
            <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-white sm:text-4xl lg:text-5xl">
              Zero-Loss Conversion Tracking &amp;{' '}
              <span className="bg-gradient-to-r from-indigo-400 via-cyan-300 to-emerald-400 bg-clip-text text-transparent">
                S2S Postback Funnel
              </span>
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-400 sm:text-base">
              Built for high-spend performance marketing teams. Automatically captures{' '}
              <code className="text-indigo-300">UTM</code>,{' '}
              <code className="text-indigo-300">gclid</code>,{' '}
              <code className="text-indigo-300">gbraid</code>,{' '}
              <code className="text-indigo-300">wbraid</code>, and{' '}
              <code className="text-indigo-300">fbclid</code> with 30-day dual storage,
              dispatches typed GTM &amp; Meta Pixel events, and relays resilient S2S postbacks.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 lg:col-span-4">
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5">
              <Database className="h-4 w-4 text-indigo-400" />
              <div className="mt-2 font-mono text-lg font-bold text-white">9 IDs</div>
              <div className="text-[11px] text-slate-400">Dual Cookie + LS</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5">
              <Activity className="h-4 w-4 text-emerald-400" />
              <div className="mt-2 font-mono text-lg font-bold text-white">SHA-256</div>
              <div className="text-[11px] text-slate-400">Enhanced Conv.</div>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5">
              <Cpu className="h-4 w-4 text-cyan-400" />
              <div className="mt-2 font-mono text-lg font-bold text-white">3x Retry</div>
              <div className="text-[11px] text-slate-400">S2S Backoff Queue</div>
            </div>
          </div>
        </div>

        {/* Multi-Step Conversion Funnel */}
        <ConversionFunnel
          attribution={attribution}
          onOpenConsole={handleOpenConsole}
        />

        {/* Architecture Highlights */}
        <div className="mt-10 grid gap-4 md:grid-cols-3">
          <div className="rounded-2xl border border-slate-800/80 bg-slate-900/40 p-5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-400">
              <Layers className="h-5 w-5" />
            </div>
            <h3 className="mt-3 text-sm font-bold text-white">
              Persistent Attribution Storage
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              Captures all 9 click &amp; campaign parameters on landing, synchronizes to both{' '}
              <code className="text-slate-300">localStorage</code> and first-party cookies with a
              configurable 30-day TTL so attribution survives multi-session journeys.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-800/80 bg-slate-900/40 p-5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
              <Activity className="h-5 w-5" />
            </div>
            <h3 className="mt-3 text-sm font-bold text-white">
              GTM + Meta Pixel Deduplication
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              Every <code className="text-slate-300">trackEvent()</code> dispatch generates a
              unique <code className="text-slate-300">event_id</code> pushed simultaneously to{' '}
              <code className="text-slate-300">window.dataLayer</code> and{' '}
              <code className="text-slate-300">window.fbq</code> for lossless CAPI matching.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-800/80 bg-slate-900/40 p-5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-400">
              <Terminal className="h-5 w-5" />
            </div>
            <h3 className="mt-3 text-sm font-bold text-white">
              Built-In Live Debug Telemetry
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              Click <strong>Simulate Paid Ad Click</strong> in the docked console below to inject
              realistic click IDs without reloading, inspect live payloads, and test 503-to-200
              S2S postback retry recovery.
            </p>
          </div>
        </div>
      </main>

      {/* Interactive AdTech Debug Console */}
      <AdTechDebugConsole
        open={consoleOpen}
        onToggleOpen={() => setConsoleOpen((v) => !v)}
        activeTab={consoleTab}
        onChangeTab={setConsoleTab}
        attribution={attribution}
        events={events}
        postbacks={postbacks}
      />
    </div>
  );
}
