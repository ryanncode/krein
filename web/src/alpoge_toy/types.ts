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
