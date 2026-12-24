import { run_compute_wasm, run_zero_resonance_wasm } from '../wasm/krein.js';
import { ensureWasmReady } from '../alpoge_toy/wasmClient';
import type { GUEDataPoint, ZeroResonancePoint } from './types';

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
