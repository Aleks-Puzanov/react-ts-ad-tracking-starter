import { useState } from 'react';
import {
  Activity,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Database,
  Play,
  Radio,
  RotateCcw,
  Terminal,
  Trash2,
  Zap,
} from 'lucide-react';
import type {
  S2SPostbackJob,
  StoredAttribution,
  TrackedEventRecord,
} from '../types/adTech';
import {
  AD_PARAM_KEYS,
  clearAttribution,
  clearEventLog,
  generateEventId,
  simulatePaidAdClick,
  type SimulationPreset,
} from '../utils/adTracker';
import {
  clearPostbackJobs,
  dispatchS2SPostback,
  getPostbackConfig,
  setPostbackConfig,
} from '../utils/s2sPostback';

export type DebugTab = 'attribution' | 'events' | 'postbacks';

interface AdTechDebugConsoleProps {
  open: boolean;
  onToggleOpen: () => void;
  activeTab: DebugTab;
  onChangeTab: (tab: DebugTab) => void;
  attribution: StoredAttribution | null;
  events: TrackedEventRecord[];
  postbacks: S2SPostbackJob[];
}

export function AdTechDebugConsole({
  open,
  onToggleOpen,
  activeTab,
  onChangeTab,
  attribution,
  events,
  postbacks,
}: AdTechDebugConsoleProps) {
  const [preset, setPreset] = useState<SimulationPreset>('omnichannel');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const config = getPostbackConfig();
  const [endpointInput, setEndpointInput] = useState(config.endpointBase);
  const [firingRetryTest, setFiringRetryTest] = useState(false);

  const capturedCount = attribution ? Object.keys(attribution.params).length : 0;
  const activeEvent =
    events.find((e) => e.id === selectedEventId) ?? events[0] ?? null;

  const copyText = (id: string, text: string) => {
    void navigator.clipboard?.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1500);
  };

  const handleSimulateClick = () => {
    simulatePaidAdClick(preset);
    onChangeTab('attribution');
    if (!open) onToggleOpen();
  };

  const handleFireTestPostback = async (forceRetry: boolean) => {
    setFiringRetryTest(true);
    try {
      await dispatchS2SPostback(
        {
          click_id: attribution?.clickId ?? 'sim_click_demo',
          payout: 245.5,
          currency: 'USD',
          status: 'approved',
          event_name: forceRetry ? 'retry_queue_test' : 'manual_s2s_ping',
          transaction_id: generateEventId('tx'),
          utm_source: attribution?.params.utm_source ?? 'google',
          utm_campaign: attribution?.params.utm_campaign ?? 'manual_debug_test',
          timestamp: new Date().toISOString(),
        },
        { forceSimulatedRetry: forceRetry }
      );
      onChangeTab('postbacks');
    } finally {
      setFiringRetryTest(false);
    }
  };

  return (
    <section className="fixed inset-x-0 bottom-0 z-50 border-t border-indigo-500/40 bg-slate-950/95 shadow-2xl shadow-black/80 backdrop-blur-xl">
      {/* Console Bar Header */}
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2.5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onToggleOpen}
            className="inline-flex items-center gap-2 rounded-lg border border-indigo-500/40 bg-indigo-500/15 px-3 py-1.5 text-xs font-bold text-indigo-200 transition hover:bg-indigo-500/25"
          >
            <Terminal className="h-3.5 w-3.5 text-indigo-400" />
            <span>AdTech Debug Console</span>
            {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
          </button>

          <div className="hidden items-center gap-2 text-[11px] sm:flex">
            <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-2 py-1 font-mono text-slate-300">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              Params: {capturedCount}/9
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-2 py-1 font-mono text-slate-300">
              dataLayer: {events.length}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-2 py-1 font-mono text-slate-300">
              S2S Jobs: {postbacks.length}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <select
            aria-label="Ad click simulation preset"
            value={preset}
            onChange={(e) => setPreset(e.target.value as SimulationPreset)}
            className="hidden rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none md:block"
          >
            <option value="omnichannel">Full Mix (GCLID + GBRAID + FBCLID)</option>
            <option value="google_ads">Google Ads (GCLID + GBRAID + WBRAID)</option>
            <option value="meta_paid">Meta Paid Social (FBCLID)</option>
          </select>

          <button
            type="button"
            onClick={handleSimulateClick}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 shadow-sm shadow-emerald-500/30 transition hover:bg-emerald-400"
          >
            <Zap className="h-3.5 w-3.5" />
            Simulate Paid Ad Click
          </button>
        </div>
      </div>

      {/* Expandable Drawer Body */}
      {open && (
        <div className="border-t border-slate-800/90 bg-slate-950">
          <div className="mx-auto max-w-7xl px-4 py-3">
            {/* Tabs */}
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => onChangeTab('attribution')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    activeTab === 'attribution'
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-900 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Database className="h-3.5 w-3.5" />
                  Attribution ({capturedCount})
                </button>
                <button
                  type="button"
                  onClick={() => onChangeTab('events')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    activeTab === 'events'
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-900 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Activity className="h-3.5 w-3.5" />
                  dataLayer &amp; fbq ({events.length})
                </button>
                <button
                  type="button"
                  onClick={() => onChangeTab('postbacks')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    activeTab === 'postbacks'
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-900 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Radio className="h-3.5 w-3.5" />
                  S2S Postback ({postbacks.length})
                </button>
              </div>

              <div className="flex items-center gap-2">
                {activeTab === 'attribution' && (
                  <button
                    type="button"
                    onClick={() => clearAttribution()}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-400 hover:border-rose-500/40 hover:text-rose-300"
                  >
                    <Trash2 className="h-3 w-3" />
                    Reset Storage &amp; Cookie
                  </button>
                )}
                {activeTab === 'events' && (
                  <button
                    type="button"
                    onClick={() => clearEventLog()}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-400 hover:text-slate-200"
                  >
                    <Trash2 className="h-3 w-3" />
                    Clear Log
                  </button>
                )}
                {activeTab === 'postbacks' && (
                  <button
                    type="button"
                    onClick={() => clearPostbackJobs()}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-400 hover:text-slate-200"
                  >
                    <Trash2 className="h-3 w-3" />
                    Clear Queue
                  </button>
                )}
              </div>
            </div>

            {/* Tab 1: Attribution */}
            {activeTab === 'attribution' && (
              <div className="grid max-h-64 gap-4 overflow-y-auto custom-scrollbar lg:grid-cols-3">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 lg:col-span-2">
                  {AD_PARAM_KEYS.map((key) => {
                    const value = attribution?.params[key];
                    return (
                      <div
                        key={key}
                        className={`rounded-lg border px-3 py-2 ${
                          value
                            ? 'border-emerald-500/30 bg-emerald-500/5'
                            : 'border-slate-800/80 bg-slate-900/50'
                        }`}
                      >
                        <div className="font-mono text-[10px] uppercase text-slate-400">{key}</div>
                        <div
                          className={`mt-0.5 truncate font-mono text-xs ${
                            value ? 'font-semibold text-emerald-300' : 'text-slate-600'
                          }`}
                          title={value ?? 'not captured'}
                        >
                          {value ?? 'not set'}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-3 text-xs">
                  <div className="font-semibold text-slate-200">Persistence &amp; TTL Status</div>
                  <dl className="mt-2.5 space-y-1.5 font-mono text-[11px]">
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-400">Active Click ID:</dt>
                      <dd className="truncate text-indigo-300">
                        {attribution?.clickId ?? 'none'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-400">ID Source:</dt>
                      <dd className="text-emerald-300">
                        {attribution?.clickIdSource ?? 'generated'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-400">localStorage:</dt>
                      <dd className="text-emerald-400">
                        {attribution?.persistedInLocalStorage ? 'ACTIVE' : 'OFF'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-400">Cookie (pt_ad_attr):</dt>
                      <dd className="text-emerald-400">
                        {attribution?.persistedInCookie ? 'ACTIVE' : 'FALLBACK'}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-400">TTL Expires:</dt>
                      <dd className="text-slate-300">
                        {attribution
                          ? new Date(attribution.expiresAt).toLocaleDateString()
                          : '-'}
                      </dd>
                    </div>
                  </dl>
                </div>
              </div>
            )}

            {/* Tab 2: Events */}
            {activeTab === 'events' && (
              <div className="grid max-h-64 gap-3 lg:grid-cols-12">
                <div className="max-h-60 space-y-1.5 overflow-y-auto pr-1 custom-scrollbar lg:col-span-5">
                  {events.length === 0 ? (
                    <div className="rounded-lg border border-slate-800 bg-slate-900/40 p-4 text-center text-xs text-slate-500">
                      Interact with the funnel to inspect live dataLayer and Meta Pixel events.
                    </div>
                  ) : (
                    events.map((ev) => {
                      const isSelected = activeEvent?.id === ev.id;
                      return (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => setSelectedEventId(ev.id)}
                          className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition ${
                            isSelected
                              ? 'border-indigo-500/60 bg-indigo-500/15'
                              : 'border-slate-800 bg-slate-900/50 hover:border-slate-700'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="truncate font-mono text-xs font-semibold text-white">
                              {ev.event}
                            </div>
                            <div className="truncate font-mono text-[10px] text-cyan-300">
                              fbq.{ev.metaEvent}
                            </div>
                          </div>
                          <span className="shrink-0 font-mono text-[10px] text-slate-400">
                            {new Date(ev.timestamp).toLocaleTimeString()}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>

                <div className="flex max-h-60 flex-col rounded-lg border border-slate-800 bg-slate-900/80 lg:col-span-7">
                  <div className="flex items-center justify-between border-b border-slate-800 px-3 py-1.5">
                    <span className="font-mono text-[11px] font-semibold text-indigo-300">
                      window.dataLayer Payload (JSON)
                    </span>
                    {activeEvent && (
                      <button
                        type="button"
                        onClick={() =>
                          copyText(
                            activeEvent.id,
                            JSON.stringify(activeEvent.dataLayerPayload, null, 2)
                          )
                        }
                        className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-white"
                      >
                        {copiedId === activeEvent.id ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-400" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            Copy JSON
                          </>
                        )}
                      </button>
                    )}
                  </div>
                  <pre className="flex-1 overflow-auto p-3 font-mono text-[11px] leading-relaxed text-emerald-200 custom-scrollbar">
                    {activeEvent
                      ? JSON.stringify(activeEvent.dataLayerPayload, null, 2)
                      : '// No event selected'}
                  </pre>
                </div>
              </div>
            )}

            {/* Tab 3: S2S Postbacks */}
            {activeTab === 'postbacks' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/60 p-2.5">
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-300">
                    <input
                      type="checkbox"
                      checked={config.simulationMode}
                      onChange={(e) =>
                        setPostbackConfig({ simulationMode: e.target.checked })
                      }
                      className="h-3.5 w-3.5 rounded border-slate-600 bg-slate-950 text-indigo-500"
                    />
                    Safe Simulation Mode
                  </label>

                  <input
                    type="url"
                    value={endpointInput}
                    onChange={(e) => {
                      setEndpointInput(e.target.value);
                      setPostbackConfig({ endpointBase: e.target.value });
                    }}
                    placeholder="https://tracker.example.com/postback"
                    className="min-w-[220px] flex-1 rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1 font-mono text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
                  />

                  <button
                    type="button"
                    disabled={firingRetryTest}
                    onClick={() => void handleFireTestPostback(false)}
                    className="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
                  >
                    <Play className="h-3 w-3" />
                    Test S2S Ping
                  </button>

                  <button
                    type="button"
                    disabled={firingRetryTest}
                    onClick={() => void handleFireTestPostback(true)}
                    className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-xs font-semibold text-amber-300 hover:bg-amber-500/20 disabled:opacity-50"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Test Retry Queue (503 -&gt; 200)
                  </button>
                </div>

                <div className="max-h-44 space-y-2 overflow-y-auto custom-scrollbar">
                  {postbacks.length === 0 ? (
                    <div className="rounded-lg border border-slate-800 bg-slate-900/40 p-4 text-center text-xs text-slate-500">
                      Complete the funnel or click &ldquo;Test S2S Ping&rdquo; to inspect generated
                      postback URLs and retry telemetry.
                    </div>
                  ) : (
                    postbacks.map((job) => (
                      <div
                        key={job.id}
                        className="rounded-lg border border-slate-800 bg-slate-900/80 p-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                                job.status === 'delivered'
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : job.status === 'retrying'
                                  ? 'bg-amber-500/20 text-amber-300'
                                  : job.status === 'failed'
                                  ? 'bg-rose-500/20 text-rose-300'
                                  : 'bg-indigo-500/20 text-indigo-300'
                              }`}
                            >
                              {job.status}
                            </span>
                            <span className="font-mono text-xs font-semibold text-white">
                              {job.payload.event_name}
                            </span>
                            <span className="font-mono text-xs text-emerald-400">
                              ${job.payload.payout.toFixed(2)}
                            </span>
                            <span className="font-mono text-[11px] text-slate-400">
                              attempts: {job.attempts}/{job.maxRetries}
                              {job.latencyMs ? ` | ${job.latencyMs}ms` : ''}
                              {job.httpStatus ? ` | HTTP ${job.httpStatus}` : ''}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => copyText(job.id, job.url)}
                            className="inline-flex items-center gap-1 rounded border border-slate-700 px-2 py-0.5 text-[11px] text-slate-300 hover:border-indigo-500 hover:text-white"
                          >
                            {copiedId === job.id ? (
                              <>
                                <Check className="h-3 w-3 text-emerald-400" />
                                Copied URL
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" />
                                Copy Postback URL
                              </>
                            )}
                          </button>
                        </div>

                        <div className="mt-2 break-all rounded bg-slate-950 px-2.5 py-1.5 font-mono text-[11px] text-cyan-300">
                          {job.url}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
