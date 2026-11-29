import init, {
  list_alpoge_toy_fixtures_wasm,
  run_finite_theta_wasm,
  run_path_quadric_wasm,
  run_stepanov_sweep_wasm,
} from '../wasm/krein.js';
import wasmUrl from '../wasm/krein_bg.wasm?url';
import type {
  CurveFixture,
  FiniteThetaWasmPayload,
  PathQuadricWasmPayload,
  StepanovWasmPayload,
} from './types';

let wasmInitPromise: Promise<void> | null = null;
let fixturesCache: CurveFixture[] | null = null;
const pathQuadricCache = new Map<string, PathQuadricWasmPayload>();
const stepanovCache = new Map<string, StepanovWasmPayload>();
const thetaCache = new Map<string, FiniteThetaWasmPayload>();

export async function ensureWasmReady(): Promise<void> {
  if (!wasmInitPromise) {
    wasmInitPromise = (async () => {
      if (typeof init === 'function') {
        await init({ module_or_path: wasmUrl });
      }
    })().catch((err) => {
      wasmInitPromise = null;
      throw err;
    });
  }
  await wasmInitPromise;
}

export async function fetchToyFixtures(): Promise<CurveFixture[]> {
  if (fixturesCache) return fixturesCache;
  await ensureWasmReady();
  const raw = list_alpoge_toy_fixtures_wasm();
  fixturesCache = JSON.parse(raw) as CurveFixture[];
  return fixturesCache;
}

export function peekPathQuadric(
  fixtureId: string,
  extensionDegree: number,
  kMax: number
): PathQuadricWasmPayload | null {
  return pathQuadricCache.get(`${fixtureId}:${extensionDegree}:${kMax}`) ?? null;
}

export async function runPathQuadric(
  fixtureId: string,
  extensionDegree: number,
  kMax: number
): Promise<PathQuadricWasmPayload> {
  const key = `${fixtureId}:${extensionDegree}:${kMax}`;
  const cached = pathQuadricCache.get(key);
  if (cached) return cached;
  await ensureWasmReady();
  const raw = run_path_quadric_wasm(fixtureId, extensionDegree, kMax);
  const parsed = JSON.parse(raw) as PathQuadricWasmPayload;
  pathQuadricCache.set(key, parsed);
  return parsed;
}

export function peekStepanovSweep(
  fixtureId: string,
  extensionDegree: number,
  degreeA: number,
  blocksB: number,
  multiplicityM: number
): StepanovWasmPayload | null {
  return (
    stepanovCache.get(`${fixtureId}:${extensionDegree}:${degreeA}:${blocksB}:${multiplicityM}`) ??
    null
  );
}

export async function runStepanovSweep(
  fixtureId: string,
  extensionDegree: number,
  degreeA: number,
  blocksB: number,
  multiplicityM: number
): Promise<StepanovWasmPayload> {
  const key = `${fixtureId}:${extensionDegree}:${degreeA}:${blocksB}:${multiplicityM}`;
  const cached = stepanovCache.get(key);
  if (cached) return cached;
  await ensureWasmReady();
  const raw = run_stepanov_sweep_wasm(
    fixtureId,
    extensionDegree,
    degreeA,
    blocksB,
    multiplicityM
  );
  const parsed = JSON.parse(raw) as StepanovWasmPayload;
  stepanovCache.set(key, parsed);
  return parsed;
}

export function peekFiniteTheta(params: {
  prime: number;
  extensionDegree: number;
  dimensions: number[];
  coupling: number;
  cmPrime: number;
  cmOrderA: number;
  paramsK: number;
  paramsM: number;
  paramsT: number;
  siegelD: number;
  siegelBoxN: number;
  siegelH: number;
  siegelMaxP: number;
}): FiniteThetaWasmPayload | null {
  return thetaCache.get(JSON.stringify(params)) ?? null;
}

export async function runFiniteTheta(params: {
  prime: number;
  extensionDegree: number;
  dimensions: number[];
  coupling: number;
  cmPrime: number;
  cmOrderA: number;
  paramsK: number;
  paramsM: number;
  paramsT: number;
  siegelD: number;
  siegelBoxN: number;
  siegelH: number;
  siegelMaxP: number;
}): Promise<FiniteThetaWasmPayload> {
  const key = JSON.stringify(params);
  const cached = thetaCache.get(key);
  if (cached) return cached;
  await ensureWasmReady();
  const raw = run_finite_theta_wasm(
    params.prime,
    params.extensionDegree,
    JSON.stringify(params.dimensions),
    params.coupling,
    params.cmPrime,
    params.cmOrderA,
    params.paramsK,
    params.paramsM,
    params.paramsT,
    params.siegelD,
    params.siegelBoxN,
    params.siegelH,
    params.siegelMaxP
  );
  const parsed = JSON.parse(raw) as FiniteThetaWasmPayload;
  thetaCache.set(key, parsed);
  return parsed;
}
