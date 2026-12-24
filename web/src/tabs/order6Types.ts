export type SignTier = 'certified_negative' | 'certified_positive' | 'unresolved_bracket';

export interface Order6Preset {
  id: string;
  label: string;
  short_tag: string;
  description: string;
  a: number;
  b: number;
  u_z: number;
  v_z: number;
  ratio_b_over_a: number;
  c_over_a: number;
  b_sign: number;
  max_horizon: number;
  exact_limit: number;
}

export interface ConvergentRow {
  k: number;
  partial_quotient: number;
  p: number;
  q: number;
  approx_error: number;
  lagrange_product: number;
}

export interface JumpEvaluation {
  m: number;
  log10_m: number;
  source: string;
  delta_lo: number;
  delta_hi: number;
  tan_lo: number;
  tan_hi: number;
  scaled_tan_lo: number;
  scaled_tan_hi: number;
  crit_lo: number;
  crit_hi: number;
  cos2_lo: number;
  tier: SignTier;
}

export interface ExactTermRow {
  n: number;
  sign: number;
  log10_abs: number;
  exact_preview: string;
}

export interface ExactSweepSummary {
  limit: number;
  rho: number;
  coeffs: string[];
  first_negative_n: number | null;
  negative_count: number;
  zero_count: number;
  positive_count: number;
  companion_verified_n: number;
  companion_matches_exact: boolean;
  sample_rows: ExactTermRow[];
}

export interface LeanConvergentCertificate {
  m: number;
  a_rat: string;
  b_rat: string;
  c_rat: string;
  u_lo_rat: string;
  u_hi_rat: string;
  cos2_lo_rat: string;
  lean_snippet: string;
}

export interface Order6PositivityPayload {
  a: number;
  b: number;
  rho: number;
  u_z: number;
  v_z: number;
  ratio_b_over_a: number;
  c_over_a: number;
  b_sign: number;
  alpha_decimal: string;
  phi_decimal: string;
  is_inhomogeneous: boolean;
  two_pi_threshold: number;
  tame_c7_threshold: number;
  max_horizon: number;
  certified_negative_count: number;
  certified_positive_count: number;
  unresolved_bracket_count: number;
  first_certified_negative_m: number | null;
  convergents: ConvergentRow[];
  jumps: JumpEvaluation[];
  exact_sweep: ExactSweepSummary;
  lean_certificate: LeanConvergentCertificate | null;
}
