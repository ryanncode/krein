import {
  list_order6_presets_wasm,
  run_compute_wasm,
  run_order6_positivity_wasm,
  run_zero_resonance_wasm,
} from '../wasm/krein.js';
import { ensureWasmReady } from '../alpoge_toy/wasmClient';
import type { Order6PositivityPayload, Order6Preset } from './order6Types';
import type { GUEDataPoint, ZeroResonancePoint } from './types';

let order6PresetsCache: Order6Preset[] | null = null;

export async function runSliceTraversal(
  startVal: string,
  maxSteps: number,
  beta: number,
  timeT: number,
  onLog: (msg: string) => void
): Promise<GUEDataPoint[]> {
  await ensureWasmReady();
  const res = await run_compute_wasm(startVal, maxSteps, beta, timeT, onLog);
  return res as GUEDataPoint[];
}

export async function runZeroResonance(
  primeCutoff: number,
  tStart = 12.0,
  tEnd = 52.0,
  steps = 400,
  sigma = 0.15
): Promise<ZeroResonancePoint[]> {
  await ensureWasmReady();
  const data = run_zero_resonance_wasm(primeCutoff, tStart, tEnd, steps, sigma);
  return data as ZeroResonancePoint[];
}

export async function fetchOrder6Presets(): Promise<Order6Preset[]> {
  if (order6PresetsCache) return order6PresetsCache;
  await ensureWasmReady();
  const raw = list_order6_presets_wasm();
  order6PresetsCache = JSON.parse(raw) as Order6Preset[];
  return order6PresetsCache;
}

export async function runOrder6Positivity(params: {
  a: number;
  b: number;
  uZ: number;
  vZ: number;
  ratioBOverA: number;
  cOverA: number;
  bSign: number;
  maxHorizon: number;
  exactLimit: number;
}): Promise<Order6PositivityPayload> {
  await ensureWasmReady();
  const raw = run_order6_positivity_wasm(
    BigInt(Math.round(params.a)),
    BigInt(Math.round(params.b)),
    BigInt(Math.round(params.uZ)),
    BigInt(Math.round(params.vZ)),
    params.ratioBOverA,
    params.cOverA,
    params.bSign >= 0 ? 1 : -1,
    params.maxHorizon,
    Math.round(params.exactLimit)
  );
  return JSON.parse(raw) as Order6PositivityPayload;
}
