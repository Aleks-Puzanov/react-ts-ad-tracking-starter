import type { S2SPostbackJob, S2SPostbackPayload } from '../types/adTech';
import { generateEventId, trackEvent } from './adTracker';

const DEFAULT_SIMULATION_ENDPOINT = 'https://postback.pulsetrack.demo/v1/s2s/conversion';
const MAX_RETRIES = 3;

type PostbackListener = () => void;

const listeners = new Set<PostbackListener>();
let jobs: S2SPostbackJob[] = [];
let simulationMode = true;
let endpointBase = DEFAULT_SIMULATION_ENDPOINT;

function notify(): void {
  listeners.forEach((l) => l());
}

export function subscribePostbacks(listener: PostbackListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getPostbackJobs(): S2SPostbackJob[] {
  return jobs;
}

export function getPostbackConfig(): { simulationMode: boolean; endpointBase: string } {
  return { simulationMode, endpointBase };
}

export function setPostbackConfig(next: {
  simulationMode?: boolean;
  endpointBase?: string;
}): void {
  if (typeof next.simulationMode === 'boolean') {
    simulationMode = next.simulationMode;
  }
  if (typeof next.endpointBase === 'string' && next.endpointBase.trim()) {
    endpointBase = next.endpointBase.trim();
  }
  notify();
}

export function buildPostbackUrl(base: string, payload: S2SPostbackPayload): string {
  const safeBase = base.trim() || DEFAULT_SIMULATION_ENDPOINT;
  const query = new URLSearchParams({
    click_id: payload.click_id,
    payout: payload.payout.toFixed(2),
    currency: payload.currency,
    status: payload.status,
    event_name: payload.event_name,
    transaction_id: payload.transaction_id,
    utm_source: payload.utm_source || 'direct',
    utm_campaign: payload.utm_campaign || 'none',
    ts: payload.timestamp,
  });
  const separator = safeBase.includes('?') ? '&' : '?';
  return `${safeBase}${separator}${query.toString()}`;
}

function updateJob(id: string, patch: Partial<S2SPostbackJob>): S2SPostbackJob | undefined {
  let updated: S2SPostbackJob | undefined;
  jobs = jobs.map((job) => {
    if (job.id !== id) return job;
    updated = { ...job, ...patch, updatedAt: new Date().toISOString() };
    return updated;
  });
  notify();
  return updated;
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function executeJobWithRetry(jobId: string, forceSimulatedRetry = false): Promise<S2SPostbackJob> {
  const initial = jobs.find((j) => j.id === jobId);
  if (!initial) {
    throw new Error(`Postback job ${jobId} not found`);
  }

  for (let attempt = 1; attempt <= initial.maxRetries; attempt += 1) {
    const start = performance.now();
    updateJob(jobId, {
      attempts: attempt,
      status: attempt === 1 ? 'pending' : 'retrying',
    });

    if (initial.simulated) {
      // Simulate realistic S2S gateway latency
      const latency = 110 + Math.round(Math.random() * 140);
      await sleep(latency);

      if (forceSimulatedRetry && attempt === 1) {
        updateJob(jobId, {
          httpStatus: 503,
          latencyMs: latency,
          responseBody: JSON.stringify({
            ok: false,
            error: 'UPSTREAM_RATE_LIMIT',
            retry_in_ms: 450,
          }),
          status: 'retrying',
        });
        await sleep(450);
        continue;
      }

      const delivered = updateJob(jobId, {
        status: 'delivered',
        httpStatus: 200,
        latencyMs: latency,
        responseBody: JSON.stringify({
          ok: true,
          mode: 'simulation',
          accepted: true,
          click_id: initial.payload.click_id,
          payout: initial.payload.payout,
          status: initial.payload.status,
          event_name: initial.payload.event_name,
          transaction_id: initial.payload.transaction_id,
        }),
      })!;

      trackEvent('s2s_postback_delivered', {
        value: initial.payload.payout,
        currency: initial.payload.currency,
        transactionId: initial.payload.transaction_id,
        metadata: {
          attempts: attempt,
          simulated: true,
          http_status: 200,
        },
      });
      return delivered;
    }

    // Live HTTP mode with exponential backoff retry queue
    try {
      const response = await fetch(initial.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(initial.payload),
      });
      const latency = Math.round(performance.now() - start);
      const text = await response.text().catch(() => '');

      if (response.ok) {
        const delivered = updateJob(jobId, {
          status: 'delivered',
          httpStatus: response.status,
          latencyMs: latency,
          responseBody: text || '{"ok":true}',
        })!;
        trackEvent('s2s_postback_delivered', {
          value: initial.payload.payout,
          currency: initial.payload.currency,
          transactionId: initial.payload.transaction_id,
          metadata: {
            attempts: attempt,
            simulated: false,
            http_status: response.status,
          },
        });
        return delivered;
      }

      updateJob(jobId, {
        httpStatus: response.status,
        latencyMs: latency,
        responseBody: text || `HTTP ${response.status}`,
      });
    } catch (err) {
      const latency = Math.round(performance.now() - start);
      updateJob(jobId, {
        httpStatus: 0,
        latencyMs: latency,
        responseBody: err instanceof Error ? err.message : 'Network error (CORS or offline)',
      });
    }

    if (attempt < initial.maxRetries) {
      const backoffMs = 400 * Math.pow(2, attempt - 1);
      await sleep(backoffMs);
    }
  }

  const failed = updateJob(jobId, { status: 'failed' })!;
  trackEvent('s2s_postback_failed', {
    transactionId: initial.payload.transaction_id,
    metadata: {
      attempts: initial.maxRetries,
      simulated: initial.simulated,
    },
  });
  return failed;
}

export async function dispatchS2SPostback(
  payload: S2SPostbackPayload,
  options: { forceSimulatedRetry?: boolean } = {}
): Promise<S2SPostbackJob> {
  const id = generateEventId('pb');
  const now = new Date().toISOString();
  const url = buildPostbackUrl(endpointBase, payload);

  const job: S2SPostbackJob = {
    id,
    endpointBase,
    url,
    payload,
    status: 'pending',
    attempts: 0,
    maxRetries: MAX_RETRIES,
    simulated: simulationMode,
    createdAt: now,
    updatedAt: now,
  };

  jobs = [job, ...jobs].slice(0, 30);
  notify();

  trackEvent('s2s_postback_queued', {
    value: payload.payout,
    currency: payload.currency,
    transactionId: payload.transaction_id,
    metadata: {
      postback_id: id,
      simulated: simulationMode,
      status: payload.status,
    },
  });

  return executeJobWithRetry(id, options.forceSimulatedRetry);
}

export function clearPostbackJobs(): void {
  jobs = [];
  notify();
}
