/* tslint:disable */
/* eslint-disable */

export function list_alpoge_toy_fixtures_wasm(): string;

export function list_order6_presets_wasm(): string;

export function run_compute_wasm(start_val_str: string, max_steps: number, beta: number, time_t: number, log_cb: Function): Promise<any>;

export function run_finite_theta_wasm(prime: number, extension_degree: number, dimensions_json: string, coupling: number, cm_prime: number, cm_order_a: number, params_k: number, params_m: number, params_t: number, siegel_d: number, siegel_box_n: number, siegel_h: number, siegel_max_p: number): string;

export function run_order6_positivity_wasm(a: bigint, b: bigint, u_z: bigint, v_z: bigint, ratio_b_over_a: number, c_over_a: number, b_sign: number, max_horizon: number, exact_limit: number): string;

export function run_path_quadric_wasm(fixture_id: string, extension_degree: number, k_max: number): string;

export function run_stepanov_sweep_wasm(fixture_id: string, extension_degree: number, degree_a: number, blocks_b: number, multiplicity_m: number): string;

export function run_zero_resonance_wasm(primorial_bound: number, t_min: number, t_max: number, steps: number, sigma: number): any;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly list_alpoge_toy_fixtures_wasm: () => [number, number, number, number];
    readonly list_order6_presets_wasm: () => [number, number, number, number];
    readonly run_compute_wasm: (a: number, b: number, c: number, d: number, e: number, f: any) => any;
    readonly run_finite_theta_wasm: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number, l: number, m: number, n: number) => [number, number, number, number];
    readonly run_order6_positivity_wasm: (a: bigint, b: bigint, c: bigint, d: bigint, e: number, f: number, g: number, h: number, i: number) => [number, number, number, number];
    readonly run_path_quadric_wasm: (a: number, b: number, c: number, d: number) => [number, number, number, number];
    readonly run_stepanov_sweep_wasm: (a: number, b: number, c: number, d: number, e: number, f: number) => [number, number, number, number];
    readonly run_zero_resonance_wasm: (a: number, b: number, c: number, d: number, e: number) => [number, number, number];
    readonly wasm_bindgen__convert__closures_____invoke__h6d88c33cb9854d57: (a: number, b: number, c: any) => [number, number];
    readonly wasm_bindgen__convert__closures_____invoke__h614e2c42420373d2: (a: number, b: number, c: any, d: any) => void;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_exn_store: (a: number) => void;
    readonly __externref_table_alloc: () => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_destroy_closure: (a: number, b: number) => void;
    readonly __externref_table_dealloc: (a: number) => void;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
