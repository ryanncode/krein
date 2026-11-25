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

export async function ensureWasmReady(): Promise<void> {
  if (!wasmInitPromise) {
    wasmInitPromise = (async () => {
      if (typeof init === 'function') {
        await init({ module_or_path: wasmUrl });
      }
    })();
  }
  await wasmInitPromise;
}

export async function fetchToyFixtures(): Promise<CurveFixture[]> {
  await ensureWasmReady();
  const raw = list_alpoge_toy_fixtures_wasm();
  return JSON.parse(raw) as CurveFixture[];
}

export async function runPathQuadric(
  fixtureId: string,
  extensionDegree: number,
  kMax: number
): Promise<PathQuadricWasmPayload> {
  await ensureWasmReady();
  const raw = run_path_quadric_wasm(fixtureId, extensionDegree, kMax);
  return JSON.parse(raw) as PathQuadricWasmPayload;
}

export async function runStepanovSweep(
  fixtureId: string,
  extensionDegree: number,
  degreeA: number,
  blocksB: number,
  multiplicityM: number
): Promise<StepanovWasmPayload> {
  await ensureWasmReady();
  const raw = run_stepanov_sweep_wasm(
    fixtureId,
    extensionDegree,
    degreeA,
    blocksB,
    multiplicityM
  );
  return JSON.parse(raw) as StepanovWasmPayload;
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
  return JSON.parse(raw) as FiniteThetaWasmPayload;
}
