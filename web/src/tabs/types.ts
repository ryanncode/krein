export type AppTabId = 'traversal' | 'resonance' | 'alpoge_toy' | 'order6_positivity' | 'theory';

export interface GUEDataPoint {
  level: number;
  x: string;
  amplitude: number;
  local_degree: number;
  jammed: number;
  eigenvalue_spacing: number;
  is_observable: boolean;
  complex_im: number;
  real_re: number;
  thermal_weight: number;
  loschmidt_re: number;
  loschmidt_im: number;
  spectral_integrality_deficit: number;
  is_classically_certified: boolean;
}

export interface ZeroResonancePoint {
  t: number;
  density: number;
  is_peak: boolean;
}

export interface SpacingStats {
  meanR: number;
  sampleCount: number;
  nearest: string;
}

export interface PeakComparisonRow {
  index: number;
  certified: number;
  detected: number;
  absError: number;
  relError: number;
  passed: boolean;
}
