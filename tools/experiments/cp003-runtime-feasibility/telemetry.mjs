/* global setTimeout, fetch, AbortSignal, process */
import { execFileSync } from 'node:child_process';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function collectCancellationTelemetry({ signal, abortRequestedAt, runnerPid, readSlots, readGpu, isProcessAlive, now = () => new Date().toISOString(), wait = sleep, samples = 10, intervalMs = 1000 }) {
  const report = { abortRequestedAt, runnerPid, runnerAlive: null, cleanupObservedAt: null, cleanupStatus: 'UNVERIFIED', samples: [] };
  if (!signal?.aborted || !abortRequestedAt || !runnerPid) return report;

  let consecutiveIdle = 0;
  let telemetryComplete = true;
  for (let index = 0; index < samples; index += 1) {
    const [slotsResult, gpuResult, aliveResult] = await Promise.allSettled([readSlots(), readGpu(), isProcessAlive(runnerPid)]);
    const slots = slotsResult.status === 'fulfilled' && Number.isInteger(slotsResult.value.activeSlots) ? slotsResult.value : null;
    const gpu = gpuResult.status === 'fulfilled' && Number.isFinite(gpuResult.value.utilizationPct) && Number.isFinite(gpuResult.value.vramUsedMiB) ? gpuResult.value : null;
    const runnerAlive = aliveResult.status === 'fulfilled' && typeof aliveResult.value === 'boolean' ? aliveResult.value : null;
    if (!slots || !gpu || runnerAlive === null) telemetryComplete = false;
    report.runnerAlive = runnerAlive;
    const sampledAt = now();
    report.samples.push({ sampledAt, slots, gpu, runnerAlive });

    if (slots?.activeSlots === 0 && gpu?.utilizationPct === 0) consecutiveIdle += 1;
    else consecutiveIdle = 0;
    if (consecutiveIdle >= 2) {
      report.cleanupObservedAt = sampledAt;
      break;
    }
    if (index + 1 < samples) await wait(intervalMs);
  }
  report.cleanupStatus = !telemetryComplete ? 'UNVERIFIED' : report.cleanupObservedAt ? 'PASS' : 'FAIL';
  return report;
}

export function discoverOllamaRunner() {
  const lines = execFileSync('ps', ['-eo', 'pid=,args='], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).split('\n');
  for (const line of lines) {
    const match = line.match(/^\s*(\d+)\s+.*\bollama runner\b.*(?:--port\s+|--port=)(\d+)/);
    if (match) return { pid: Number(match[1]), port: Number(match[2]) };
  }
  throw new Error('Ollama runner process/port unavailable');
}

export async function readOllamaRunnerSlots(port, fetchImpl = fetch) {
  const response = await fetchImpl(`http://127.0.0.1:${port}/slots`, { signal: AbortSignal.timeout(1500) });
  if (!response.ok) throw new Error(`Ollama runner slots HTTP ${response.status}`);
  const slots = await response.json();
  if (!Array.isArray(slots) || slots.some((slot) => typeof slot.is_processing !== 'boolean')) throw new Error('Unsupported Ollama runner slots payload');
  return { activeSlots: slots.filter((slot) => slot.is_processing).length, totalSlots: slots.length };
}

export function readNvidiaGpu() {
  const line = execFileSync('nvidia-smi', ['--query-gpu=utilization.gpu,memory.used,memory.total', '--format=csv,noheader,nounits'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim().split('\n')[0];
  const values = line.split(',').map((value) => Number(value.trim()));
  if (values.length !== 3 || values.some((value) => !Number.isFinite(value))) throw new Error('NVIDIA GPU telemetry unavailable');
  return { utilizationPct: values[0], vramUsedMiB: values[1], vramTotalMiB: values[2] };
}

export function isProcessAlive(pid) {
  try { process.kill(pid, 0); return true; } catch (error) { if (error.code === 'ESRCH') return false; throw error; }
}
