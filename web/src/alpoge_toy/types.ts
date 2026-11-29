export type MultiplicityEngineKind =
  | 'path_quadric_parseval'
  | 'hasse_hyperderivative'
  | 'frobenius_wronskian'
  | 'finite_weil_theta';

export type CurveSpec =
  | { kind: 'elliptic_weierstrass'; a: number; b: number }
  | { kind: 'artin_schreier_quadratic'; c: number };

export interface CurveFixture {
  id: string;
  label: string;
  prime: number;
  extension_degree: number;
  genus: number;
  curve: CurveSpec;
  note: string;
}

export type CharacteristicTag =
  | 'universal_linear_algebra'
  | 'universal_fourier_parseval'
  | 'char_p_frobenius_identity'
  | 'char_p_hasse_binomial'
  | 'finite_additive_character';

export interface AlpogeToyCertificate {
  fixture_id: string;
  prime: number;
  extension_degree: number;
  engine: MultiplicityEngineKind;
  affine_points: number;
  projective_points: number;
  trace_m: number;
  multiplicity_m: number;
  degree_a: number;
  bound_n_q: number;
  characteristic_tags: CharacteristicTag[];
}

export interface ExtensionTowerPoint {
  extension_n: number;
  q_n: number;
  m_n: number;
  projective_points: number;
  sqrt_q_n: number;
  weil_bound_2sqrt_qn: number;
  normalized_abs_m: number;
  overshoots_single_sqrt: boolean;
}

export interface TransferStepTelemetry {
  step_j: number;
  norm_after_fourier: number;
  norm_after_weight: number;
  theoretical_norm_bound: number;
  pairing_abs_th: number;
  pairing_bound: number;
}

export interface PathQuadricPointDto {
  k: number;
  m_pow_k: string;
  n_quadric_direct: string;
  q_times_n: string;
  m_pow_k_f64: number;
  q_times_n_f64: number;
  r_remainder: number;
  identity_residual: number;
  parseval_bound: number;
  parseval_ratio: number;
  r_kth_root: number;
  parseval_kth_root: number;
  target_sqrt_q: number;
  asymptotic_exponent: number;
  numerical_signs_opposite: boolean;
}

export interface EigenvalueSummary {
  alpha1_re: number;
  alpha1_im: number;
  alpha2_re: number;
  alpha2_im: number;
  norm: number;
  target_sqrt_p: number;
}

export interface CompleteGraphComparison {
  k: number;
  q: number;
  n_path: number;
  n_complete: number;
  q_times_n_path: number;
  q_times_n_complete: number;
  r_path: number;
  r_complete: number;
  parseval_ratio_path: number;
  parseval_ratio_complete: number;
  eval_ops_path: number;
  eval_ops_complete: number;
  gauss_order: number;
  normalized_gauss_abs: number;
}

export interface PathQuadricWasmPayload {
  fixture: CurveFixture;
  q: number;
  projective_points: number;
  trace_m: number;
  eigenvalues: EigenvalueSummary | null;
  extension_tower: ExtensionTowerPoint[];
  transfer_h_label: string;
  transfer_steps: TransferStepTelemetry[];
  points: PathQuadricPointDto[];
  complete_vs_path: CompleteGraphComparison[];
  weil_1d_fourier_residual: number;
  dp_skipped_reason: string | null;
}

export interface MultiplicitySolveReport {
  fixture_id: string;
  prime: number;
  extension_degree: number;
  field_size: number;
  genus: number;
  engine: MultiplicityEngineKind;
  target_subset_size: number;
  projective_points: number;
  trivial_bound_n_q: number;
  hasse_upper_n_q: number;
  multiplicity_m: number;
  degree_a: number;
  blocks_b: number;
  poly_degree: number;
  unknowns: number;
  equations: number;
  matrix_rank: number;
  nullspace_dim: number;
  bound_n_q: number | null;
  slack_to_true_n_q: number | null;
  beats_trivial: boolean;
  crossed_characteristic_p: boolean;
  classical_factorial_valid: boolean;
  phi_nonzero_verified: boolean;
  vanishing_verified: boolean;
  characteristic_tags: CharacteristicTag[];
}

export interface ZeroMultiplicityCertificate {
  fixture_id: string;
  prime: number;
  extension_degree: number;
  field_size: number;
  genus: number;
  engine: MultiplicityEngineKind;
  subset_size: number;
  projective_points: number;
  multiplicity_m: number;
  degree_a: number;
  blocks_b: number;
  poly_degree: number;
  branch_degree: number;
  deduced_upper_bound: number;
  trivial_bound_n_q: number;
  hasse_upper_n_q: number;
  bound_n_q: number | null;
  crossed_characteristic_p: boolean;
  classical_factorial_valid: boolean;
  phi_nonzero_verified: boolean;
  vanishing_verified: boolean;
  characteristic_tags: CharacteristicTag[];
}

export interface FeasibilityWedgePoint {
  degree_a: number;
  multiplicity_m: number;
  blocks_b: number;
  unknowns: number;
  equations: number;
  is_feasible: boolean;
  poly_degree_estimate: number | null;
  bound_n_q: number | null;
  slack_to_true_n_q: number | null;
  beats_trivial: boolean;
  crossed_characteristic_p: boolean;
}

export interface FeasibilityWedgeSweep {
  fixture_id: string;
  prime: number;
  extension_degree: number;
  field_size: number;
  true_n_q: number;
  trivial_n_q: number;
  hasse_upper_n_q: number;
  optimal_degree_a: number;
  optimal_multiplicity_m: number;
  optimal_blocks_b: number;
  optimal_bound_n_q: number | null;
  points: FeasibilityWedgePoint[];
}

export interface BinomialComparisonRow {
  n_binom: number;
  k: number;
  lucas_mod_p: number;
  classical_factorial_mod_p: number | null;
  factorial_defined: boolean;
}

export interface StepanovRootCostReport {
  field_size_q: number;
  curve_subset_size: number;
  curve_multiplicity_m: number;
  poly_degree: number;
  curve_product_m_s: number;
  local_ring_max_order_e: number;
  local_ring_inequality_holds: boolean;
}

export interface StepanovWasmPayload {
  fixture: CurveFixture;
  q: number;
  hasse_report: MultiplicitySolveReport;
  wronskian_report: MultiplicitySolveReport;
  certificate: ZeroMultiplicityCertificate | null;
  wedge_sweep: FeasibilityWedgeSweep;
  classical_vs_lucas: BinomialComparisonRow[];
  siegel_baseline: SiegelDeterminantContrastReport;
  stepanov_root_cost: StepanovRootCostReport;
}

export interface ThetaStepSpectrum {
  step_index: number;
  target_dim: number;
  rows: number;
  cols: number;
  top_singular_value: number;
  bottom_singular_value: number;
  effective_rank: number;
  seesaw_adjoint_error: number;
}

export interface ThetaLiftChainReport {
  prime: number;
  extension_degree: number;
  field_size: number;
  chain_length: number;
  steps: ThetaStepSpectrum[];
  composite_top_singular_value: number;
  composite_effective_rank: number;
  composite_seesaw_error: number;
  weil_unitarity_residual: number;
}

export interface CmInertPrimeDiagnostic {
  prime: number;
  derivative_order_a: number;
  katz_frobenius_vanishes: boolean;
  exact_discrete_exponent: number;
  series_asymptotic_estimate: number;
  log_correction_bound: number;
  structural_breaks_from_fq: string[];
}

export interface CmOrderProgressionRow {
  derivative_order_a: number;
  exact_discrete_exponent: number;
  asymptotic_series: number;
}

export interface RanksParamsSnapshot {
  k: number;
  m: number;
  t: number;
  r: number;
  n_v: number;
  r_s: number;
  sig_y0: [number, number];
  n_at_m: number;
  rank_x_prime: number;
  invariants_hold: boolean;
}

export interface SiegelDeterminantContrastReport {
  fundamental_discriminant_d: number;
  conductor_q: number;
  admissible_primes_checked: number[];
  frobenius_congruence_verified: boolean;
  box_n: number;
  columns_m: number;
  weight_h: number;
  weight_ratio_s2_over_s1: number;
  contradiction_limit_ratio: number;
  beats_one_contradiction_threshold: boolean;
}

export interface FiniteOrthogonalDualPairReport {
  prime: number;
  o_v_order: number;
  space_cardinality: number;
  o_v_equivariance_residual: number;
  gram_hermitian_residual: number;
  gram_rank: number;
  gram_min_nonzero_eig: number;
  gram_max_eig: number;
  gram_nonzero_det: number;
  forces_curve_multiplicity_two: boolean;
  mathematical_boundary_note: string;
}

export interface WindowPositivityReport {
  grid_t: number;
  scale_x: number;
  window_points: number;
  weighted_average_bound: number;
  witness_u: number;
  witness_sub_val: number;
  target_exp_neg_t: number;
  witness_found: boolean;
}

export interface FiniteThetaWasmPayload {
  theta_chain: ThetaLiftChainReport;
  cm_inert: CmInertPrimeDiagnostic;
  cm_progression: CmOrderProgressionRow[];
  ranks_params: RanksParamsSnapshot;
  siegel_contrast: SiegelDeterminantContrastReport;
  orthogonal_dual_pair: FiniteOrthogonalDualPairReport;
  window_positivity: WindowPositivityReport;
}

export interface LeanTheoremEntry {
  modulePath: string;
  theoremName: string;
  signature: string;
  axioms: string[];
  tag: string;
  summary: string;
}

export interface LeanWitnessEntry {
  theoremName: string;
  fixtureId: string;
  equationLabel: string;
  prime: number;
  extensionDegree: number;
  multiplicityM: number;
  polyDegree: number;
  deducedUpperBound: number;
  trueProjectivePoints: number;
  crossedCharacteristicP: boolean;
}

export type ToySubTab = 'path_quadric' | 'stepanov' | 'finite_theta' | 'lean_manifest';

export interface ToyPreset {
  id: string;
  label: string;
  shortTag: string;
  hookTitle: string;
  description: string;
  whatToWatch: string;
  subTab: ToySubTab;
  fixtureId: string;
  extensionDegree: number;
  kMax?: number;
  degreeA?: number;
  blocksB?: number;
  multiplicityM?: number;
  thetaConfig?: {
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
  };
}
