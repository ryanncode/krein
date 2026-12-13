use serde::{Deserialize, Serialize};
use wasm_bindgen::prelude::*;

use super::certificates::ZeroMultiplicityCertificate;
use super::curves::EnumeratedCurve;
use super::finite_theta::{
    analyze_finite_orthogonal_dual_pair, compute_cm_inert_diagnostic,
    compute_siegel_determinant_contrast, evaluate_discrete_positivity_window,
    simulate_iterated_theta_chain, CmInertPrimeDiagnostic, FiniteOrthogonalDualPairReport,
    RanksParamsSnapshot, SiegelDeterminantContrastReport, ThetaLiftChainReport,
    WindowPositivityReport,
};
use super::multiplicity_solver::{
    classical_binom_factorial_mod_p, compute_stepanov_root_cost, lucas_binom_mod_p,
    sweep_feasibility_wedge, FeasibilityWedgeSweep, FrobeniusWronskianEngine,
    HasseHyperderivativeEngine, MultiplicitySolveReport, StepanovRootCostReport,
};
use super::path_quadric::{
    apply_scaled_fourier_step, compare_complete_vs_path_quadric, evaluate_path_quadric_sweep,
    fourier_step_matches_1d_weil_operator, CompleteGraphComparison,
};
use super::{CurveFixture, CurveSpec, FiniteFieldElement, CANONICAL_FIXTURES};

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct ExtensionTowerPoint {
    pub extension_n: u32,
    pub q_n: f64,
    pub m_n: f64,
    pub projective_points: f64,
    pub sqrt_q_n: f64,
    pub weil_bound_2sqrt_qn: f64,
    pub normalized_abs_m: f64,
    pub overshoots_single_sqrt: bool,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct TransferStepTelemetry {
    pub step_j: usize,
    pub norm_after_fourier: f64,
    pub norm_after_weight: f64,
    pub theoretical_norm_bound: f64,
    pub pairing_abs_th: f64,
    pub pairing_bound: f64,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct PathQuadricPointDto {
    pub k: usize,
    pub m_pow_k: String,
    pub n_quadric_direct: String,
    pub q_times_n: String,
    pub m_pow_k_f64: f64,
    pub q_times_n_f64: f64,
    pub r_remainder: f64,
    pub identity_residual: f64,
    pub parseval_bound: f64,
    pub parseval_ratio: f64,
    pub r_kth_root: f64,
    pub parseval_kth_root: f64,
    pub target_sqrt_q: f64,
    pub asymptotic_exponent: f64,
    pub numerical_signs_opposite: bool,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct EigenvalueSummary {
    pub alpha1_re: f64,
    pub alpha1_im: f64,
    pub alpha2_re: f64,
    pub alpha2_im: f64,
    pub norm: f64,
    pub target_sqrt_p: f64,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct PathQuadricWasmPayload {
    pub fixture: CurveFixturePayload,
    pub q: u64,
    pub projective_points: u64,
    pub trace_m: i64,
    pub eigenvalues: Option<EigenvalueSummary>,
    pub extension_tower: Vec<ExtensionTowerPoint>,
    pub transfer_h_label: String,
    pub transfer_steps: Vec<TransferStepTelemetry>,
    pub points: Vec<PathQuadricPointDto>,
    pub complete_vs_path: Vec<CompleteGraphComparison>,
    pub weil_1d_fourier_residual: f64,
    pub dp_skipped_reason: Option<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct CurveFixturePayload {
    pub id: String,
    pub label: String,
    pub prime: u64,
    pub extension_degree: u32,
    pub genus: u32,
    pub curve: CurveSpec,
    pub note: String,
}

impl From<&CurveFixture> for CurveFixturePayload {
    fn from(fx: &CurveFixture) -> Self {
        Self {
            id: fx.id.to_string(),
            label: fx.label.to_string(),
            prime: fx.prime,
            extension_degree: fx.extension_degree,
            genus: fx.genus,
            curve: fx.curve,
            note: fx.note.to_string(),
        }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct BinomialComparisonRow {
    pub n_binom: u64,
    pub k: u64,
    pub lucas_mod_p: u64,
    pub classical_factorial_mod_p: Option<u64>,
    pub factorial_defined: bool,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct StepanovWasmPayload {
    pub fixture: CurveFixturePayload,
    pub q: u64,
    pub hasse_report: MultiplicitySolveReport,
    pub wronskian_report: MultiplicitySolveReport,
    pub certificate: Option<ZeroMultiplicityCertificate>,
    pub wedge_sweep: FeasibilityWedgeSweep,
    pub classical_vs_lucas: Vec<BinomialComparisonRow>,
    pub siegel_baseline: SiegelDeterminantContrastReport,
    pub stepanov_root_cost: StepanovRootCostReport,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct CmOrderProgressionRow {
    pub derivative_order_a: u64,
    pub exact_discrete_exponent: u64,
    pub asymptotic_series: f64,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct FiniteThetaWasmPayload {
    pub theta_chain: ThetaLiftChainReport,
    pub cm_inert: CmInertPrimeDiagnostic,
    pub cm_progression: Vec<CmOrderProgressionRow>,
    pub ranks_params: RanksParamsSnapshot,
    pub siegel_contrast: SiegelDeterminantContrastReport,
    pub orthogonal_dual_pair: FiniteOrthogonalDualPairReport,
    pub window_positivity: WindowPositivityReport,
}

fn is_prime_u64(n: u64) -> bool {
    if n < 2 {
        return false;
    }
    let mut d = 2u64;
    while d <= n / d {
        if n.is_multiple_of(d) {
            return false;
        }
        d += 1;
    }
    true
}

fn is_perfect_square_i64(d: i64) -> bool {
    if d < 0 {
        return false;
    }
    let u = d as u64;
    let r = (u as f64).sqrt() as u64;
    for cand in r.saturating_sub(1)..=r.saturating_add(1) {
        if cand.checked_mul(cand) == Some(u) {
            return true;
        }
    }
    false
}

pub fn all_ui_fixtures() -> Vec<CurveFixturePayload> {
    CANONICAL_FIXTURES.iter().map(CurveFixturePayload::from).collect()
}

fn resolve_fixture(fixture_id: &str) -> Result<CurveFixture, String> {
    CANONICAL_FIXTURES
        .iter()
        .find(|f| f.id == fixture_id)
        .cloned()
        .ok_or_else(|| format!("Unknown finite-field fixture '{}'", fixture_id))
}

fn compute_transfer_telemetry(curve: &EnumeratedCurve, k_max: usize) -> (String, Vec<TransferStepTelemetry>) {
    let ctx = &curve.field;
    let q = ctx.q() as usize;
    let qf = q as f64;
    let elems = ctx.all_elements();
    let char_table: Vec<_> = elems.iter().map(|&e| ctx.additive_char(e)).collect();
    let mut mul_idx = vec![0usize; q * q];
    for (ia, &ea) in elems.iter().enumerate() {
        for (ib, &eb) in elems.iter().enumerate() {
            mul_idx[ia * q + ib] = ctx.to_index(ea.mul_mod(eb));
        }
    }

    let h_idx = 1.min(q - 1);
    let h_elem = elems[h_idx];
    let mut state: Vec<num_complex::Complex<f64>> = curve
        .trace_values
        .iter()
        .map(|&v| num_complex::Complex::new(v as f64, 0.0))
        .collect();

    let l2_norm = |v: &[num_complex::Complex<f64>]| -> f64 {
        v.iter().map(|z| z.norm_sqr()).sum::<f64>().sqrt()
    };
    let t_inf = curve
        .trace_values
        .iter()
        .map(|&v| v.unsigned_abs() as f64)
        .fold(0.0f64, f64::max);
    let t_l2 = l2_norm(&state);

    let mut rows = Vec::with_capacity(k_max - 1);
    for k in 2..=k_max {
        let next_fft = apply_scaled_fourier_step(ctx, h_elem, &state, &char_table, &mul_idx);
        let norm_after_fourier = l2_norm(&next_fft);
        for (y, val) in state.iter_mut().enumerate() {
            *val = next_fft[y] * (curve.trace_values[y] as f64);
        }
        let norm_after_weight = l2_norm(&state);
        let pairing: num_complex::Complex<f64> = state.iter().copied().sum();
        let theoretical_norm_bound =
            qf.powf(((k - 1) as f64) / 2.0) * t_inf.powi((k - 1) as i32) * t_l2;
        let pairing_bound =
            qf.powf((k as f64) / 2.0) * t_inf.powi((k - 1) as i32) * t_l2;

        rows.push(TransferStepTelemetry {
            step_j: k - 1,
            norm_after_fourier,
            norm_after_weight,
            theoretical_norm_bound,
            pairing_abs_th: pairing.norm(),
            pairing_bound,
        });
    }

    let h_label = if ctx.degree == 1 {
        format!("h = {} mod {}", h_elem.coeffs[0], ctx.prime)
    } else {
        format!("h = index {} in F_{{{}^{}}}", h_idx, ctx.prime, ctx.degree)
    };
    (h_label, rows)
}

pub fn build_path_quadric_payload(
    fixture_id: &str,
    extension_degree: u32,
    k_max: usize,
) -> Result<PathQuadricWasmPayload, String> {
    if !(1..=3).contains(&extension_degree) {
        return Err("extension_degree must be 1, 2, or 3".into());
    }
    if !(2..=10).contains(&k_max) {
        return Err("k_max must be between 2 and 10".into());
    }
    let fx = resolve_fixture(fixture_id)?;
    let q = fx
        .prime
        .checked_pow(extension_degree)
        .ok_or_else(|| "q overflowed u64".to_string())?;

    let base_curve = EnumeratedCurve::from_fixture(&fx, 1);
    let weil_1d_fourier_residual = fourier_step_matches_1d_weil_operator(fx.prime);
    let eigenvalues = if matches!(fx.curve, CurveSpec::EllipticWeierstrass { .. }) {
        let (a1, a2) = EnumeratedCurve::frobenius_eigenvalues_fp(fx.prime, base_curve.trace_m);
        Some(EigenvalueSummary {
            alpha1_re: a1.re,
            alpha1_im: a1.im,
            alpha2_re: a2.re,
            alpha2_im: a2.im,
            norm: a1.norm(),
            target_sqrt_p: (fx.prime as f64).sqrt(),
        })
    } else {
        None
    };

    let mut extension_tower = Vec::new();
    for n in 1..=6u32 {
        let q_n = (fx.prime as f64).powi(n as i32);
        let sqrt_q_n = q_n.sqrt();
        let m_n = if matches!(fx.curve, CurveSpec::EllipticWeierstrass { .. }) {
            let (a1, a2) = EnumeratedCurve::frobenius_eigenvalues_fp(fx.prime, base_curve.trace_m);
            -(a1.powu(n) + a2.powu(n)).re.round()
        } else if n <= 2 && fx.prime.pow(n) <= 49 {
            EnumeratedCurve::from_fixture(&fx, n).trace_m as f64
        } else {
            break;
        };
        let proj = q_n + 1.0 + m_n;
        let weil_bound = 2.0 * (fx.genus as f64) * sqrt_q_n;
        extension_tower.push(ExtensionTowerPoint {
            extension_n: n,
            q_n,
            m_n,
            projective_points: proj,
            sqrt_q_n,
            weil_bound_2sqrt_qn: weil_bound,
            normalized_abs_m: m_n.abs() / sqrt_q_n,
            overshoots_single_sqrt: m_n.abs() > sqrt_q_n,
        });
    }

    let mut adjusted_fx = fx.clone();
    adjusted_fx.extension_degree = extension_degree;
    let fx_payload = CurveFixturePayload::from(&adjusted_fx);

    if q > 49 {
        return Ok(PathQuadricWasmPayload {
            fixture: fx_payload,
            q,
            projective_points: extension_tower
                .iter()
                .find(|row| row.extension_n == extension_degree)
                .map(|row| row.projective_points.round() as u64)
                .unwrap_or(0),
            trace_m: extension_tower
                .iter()
                .find(|row| row.extension_n == extension_degree)
                .map(|row| row.m_n.round() as i64)
                .unwrap_or(0),
            eigenvalues,
            extension_tower,
            transfer_h_label: format!("skipped DP/FFT at q = {} (> 49)", q),
            transfer_steps: Vec::new(),
            points: Vec::new(),
            complete_vs_path: Vec::new(),
            weil_1d_fourier_residual,
            dp_skipped_reason: Some(format!(
                "Direct O(k q^3) hypersurface DP is skipped in interactive WASM for q = {} > 49; multi-n Frobenius eigenvalue tower above remains exact.",
                q
            )),
        });
    }

    let curve = EnumeratedCurve::from_fixture(&fx, extension_degree);
    let sweep = evaluate_path_quadric_sweep(&curve, k_max);
    let points = sweep
        .into_iter()
        .map(|pt| PathQuadricPointDto {
            k: pt.k,
            m_pow_k: pt.m_pow_k.to_string(),
            n_quadric_direct: pt.n_quadric_direct.to_string(),
            q_times_n: pt.q_times_n.to_string(),
            m_pow_k_f64: pt.m_pow_k as f64,
            q_times_n_f64: pt.q_times_n as f64,
            r_remainder: pt.r_remainder,
            identity_residual: pt.identity_residual,
            parseval_bound: pt.parseval_bound,
            parseval_ratio: pt.parseval_ratio,
            r_kth_root: pt.r_kth_root,
            parseval_kth_root: pt.parseval_kth_root,
            target_sqrt_q: pt.target_sqrt_q,
            asymptotic_exponent: pt.asymptotic_exponent,
            numerical_signs_opposite: pt.numerical_signs_opposite,
        })
        .collect();
    let (transfer_h_label, transfer_steps) = compute_transfer_telemetry(&curve, k_max);
    let mut complete_vs_path = Vec::new();
    for k_cmp in 2..=k_max.min(4) {
        if let Some(cmp) = compare_complete_vs_path_quadric(&curve, k_cmp) {
            complete_vs_path.push(cmp);
        }
    }

    Ok(PathQuadricWasmPayload {
        fixture: fx_payload,
        q,
        projective_points: curve.projective_points,
        trace_m: curve.trace_m,
        eigenvalues,
        extension_tower,
        transfer_h_label,
        transfer_steps,
        points,
        complete_vs_path,
        weil_1d_fourier_residual,
        dp_skipped_reason: None,
    })
}

pub fn build_stepanov_sweep_payload(
    fixture_id: &str,
    extension_degree: u32,
    degree_a: usize,
    blocks_b: usize,
    multiplicity_m: usize,
) -> Result<StepanovWasmPayload, String> {
    if !(1..=3).contains(&extension_degree) {
        return Err("extension_degree must be 1, 2, or 3".into());
    }
    if degree_a == 0 || blocks_b == 0 || multiplicity_m == 0 {
        return Err("x-degree A, Frobenius blocks B, and multiplicity m must all be >= 1".into());
    }
    if degree_a > 40 || blocks_b > 12 {
        return Err("x-degree A <= 40 and Frobenius blocks B <= 12 required for responsive WASM Gaussian elimination".into());
    }
    let fx = resolve_fixture(fixture_id)?;
    let q = fx
        .prime
        .checked_pow(extension_degree)
        .ok_or_else(|| "q overflowed u64".to_string())?;
    if q > 49 {
        return Err(format!("q = {} exceeds interactive linear-system limit (q <= 49)", q));
    }
    if degree_a >= q as usize {
        return Err(format!(
            "x-degree A ({}) must be under {} (q = {}) so x^A and x^(q·B) remain carry-free",
            degree_a, q, q
        ));
    }
    match fx.curve {
        CurveSpec::EllipticWeierstrass { .. } => {
            let max_ell_m = ((q as usize - 1) / 2 + 1).min(q as usize - 1);
            if multiplicity_m > max_ell_m {
                return Err(format!(
                    "for elliptic curves over F_{}, multiplicity m ({}) must satisfy 1 <= m <= {}",
                    q, multiplicity_m, max_ell_m
                ));
            }
        }
        CurveSpec::ArtinSchreierQuadratic { .. } => {
            let max_as_m = (q as usize - 1).min(16);
            if multiplicity_m > max_as_m {
                return Err(format!(
                    "for Artin-Schreier curves over F_{}, multiplicity m ({}) must satisfy 1 <= m <= {}",
                    q, multiplicity_m, max_as_m
                ));
            }
        }
    }

    let curve = EnumeratedCurve::from_fixture(&fx, extension_degree);
    let hasse_report = HasseHyperderivativeEngine::solve(&curve, degree_a, blocks_b, multiplicity_m);
    let wronskian_report = FrobeniusWronskianEngine::solve(&curve, degree_a, blocks_b, multiplicity_m);

    let certificate = if hasse_report.phi_nonzero_verified {
        let cert = ZeroMultiplicityCertificate::from_report(&hasse_report);
        if cert.validate_invariants().is_ok() {
            Some(cert)
        } else {
            None
        }
    } else {
        None
    };

    let max_m_sweep = if matches!(fx.curve, CurveSpec::EllipticWeierstrass { .. }) {
        ((q as usize - 1) / 2 + 1).min(q as usize - 1).min(18)
    } else {
        (q as usize - 1).min(16)
    };
    let wedge_sweep = sweep_feasibility_wedge(&fx, extension_degree, Some(max_m_sweep));

    let p = fx.prime;
    let n_sample = p.max(multiplicity_m as u64);
    let max_k_binom = (p + 3).min(12).min(n_sample);
    let mut classical_vs_lucas = Vec::with_capacity(max_k_binom as usize);
    for k in 1..=max_k_binom {
        let luc = lucas_binom_mod_p(n_sample, k, p);
        let cls = classical_binom_factorial_mod_p(n_sample, k, p);
        classical_vs_lucas.push(BinomialComparisonRow {
            n_binom: n_sample,
            k,
            lucas_mod_p: luc,
            classical_factorial_mod_p: cls,
            factorial_defined: cls.is_some(),
        });
    }

    let siegel_baseline = compute_siegel_determinant_contrast(-7, 20, 12, 61);
    let stepanov_root_cost = compute_stepanov_root_cost(&hasse_report);
    let mut adjusted_fx = fx;
    adjusted_fx.extension_degree = extension_degree;

    Ok(StepanovWasmPayload {
        fixture: CurveFixturePayload::from(&adjusted_fx),
        q,
        hasse_report,
        wronskian_report,
        certificate,
        wedge_sweep,
        classical_vs_lucas,
        siegel_baseline,
        stepanov_root_cost,
    })
}

pub fn build_finite_theta_payload(
    prime: u64,
    extension_degree: u32,
    dimensions: &[usize],
    coupling: i64,
    cm_prime: u64,
    cm_order_a: u64,
    params_k: usize,
    params_m: usize,
    params_t: usize,
    siegel_d: i64,
    siegel_box_n: usize,
    siegel_h: usize,
    siegel_max_p: u64,
) -> Result<FiniteThetaWasmPayload, String> {
    if !is_prime_u64(prime) || prime < 3 {
        return Err("theta chain prime must be an odd prime >= 3".into());
    }
    if !(1..=2).contains(&extension_degree) {
        return Err("theta chain extension_degree must be 1 or 2".into());
    }
    if dimensions.len() < 2 || dimensions.len() > 5 {
        return Err("dimensions chain must contain 2 to 5 quadratic spaces".into());
    }
    let q = prime
        .checked_pow(extension_degree)
        .ok_or_else(|| "q overflowed u64".to_string())?;
    for &dim in dimensions {
        if !(1..=3).contains(&dim) {
            return Err("each quadratic space dimension must be in 1..=3".into());
        }
        let state_dim = (q as u128).pow(dim as u32);
        if state_dim > 64 {
            return Err(format!(
                "q^dim = {}^{} = {} exceeds browser SVD cap (<= 64)",
                q, dim, state_dim
            ));
        }
    }
    if !is_prime_u64(cm_prime) || cm_prime < 3 {
        return Err("cm_prime must be an odd prime >= 3".into());
    }
    if cm_order_a == 0 || cm_order_a > 50_000 {
        return Err("cm_order_a must satisfy 1 <= a <= 50000".into());
    }
    if params_m < 2 || params_k > 10_000 || params_m > 10_000 || params_t > 10_000 {
        return Err("params require m >= 2 and k, m, t <= 10000".into());
    }
    if siegel_d == 0 || siegel_d == 1 || siegel_d == 2 || is_perfect_square_i64(siegel_d) {
        return Err("siegel_d must be a non-square discriminant != 0, 1, 2".into());
    }
    if siegel_h < 12 || siegel_box_n < siegel_h || siegel_box_n > 200 || siegel_max_p <= siegel_h as u64 || siegel_max_p > 500 {
        return Err("Siegel parameters require 12 <= h <= box_n <= 200 and h < max_p <= 500".into());
    }

    let theta_chain = simulate_iterated_theta_chain(prime, extension_degree, dimensions, coupling);
    let cm_inert = compute_cm_inert_diagnostic(cm_prime, cm_order_a);

    let step = (cm_order_a / 12).max(1);
    let mut orders: Vec<u64> = (1..=12).map(|i| (i * step).min(cm_order_a)).collect();
    if !orders.contains(&cm_prime) && cm_prime <= cm_order_a {
        orders.push(cm_prime);
    }
    orders.push(cm_order_a);
    orders.sort_unstable();
    orders.dedup();
    let cm_progression = orders
        .into_iter()
        .map(|a| {
            let d = compute_cm_inert_diagnostic(cm_prime, a);
            CmOrderProgressionRow {
                derivative_order_a: a,
                exact_discrete_exponent: d.exact_discrete_exponent,
                asymptotic_series: d.series_asymptotic_estimate,
            }
        })
        .collect();

    let ranks_params = RanksParamsSnapshot::from_kmt(params_k, params_m, params_t);
    let siegel_contrast =
        compute_siegel_determinant_contrast(siegel_d, siegel_box_n, siegel_h, siegel_max_p);
    let orth_p = if prime <= 7 { prime } else { 5 };
    let orthogonal_dual_pair = analyze_finite_orthogonal_dual_pair(orth_p);
    let window_positivity = evaluate_discrete_positivity_window(3.5, 4.0);

    Ok(FiniteThetaWasmPayload {
        theta_chain,
        cm_inert,
        cm_progression,
        ranks_params,
        siegel_contrast,
        orthogonal_dual_pair,
        window_positivity,
    })
}

fn to_json_string<T: Serialize>(value: &T) -> Result<String, JsValue> {
    serde_json::to_string(value)
        .map_err(|err| JsValue::from_str(&format!("JSON serialization error: {}", err)))
}

#[wasm_bindgen]
pub fn list_alpoge_toy_fixtures_wasm() -> Result<String, JsValue> {
    console_error_panic_hook::set_once();
    to_json_string(&all_ui_fixtures())
}

#[wasm_bindgen]
pub fn run_path_quadric_wasm(
    fixture_id: String,
    extension_degree: u32,
    k_max: usize,
) -> Result<String, JsValue> {
    console_error_panic_hook::set_once();
    let payload = build_path_quadric_payload(&fixture_id, extension_degree, k_max)
        .map_err(|err| JsValue::from_str(&err))?;
    to_json_string(&payload)
}

#[wasm_bindgen]
pub fn run_stepanov_sweep_wasm(
    fixture_id: String,
    extension_degree: u32,
    degree_a: usize,
    blocks_b: usize,
    multiplicity_m: usize,
) -> Result<String, JsValue> {
    console_error_panic_hook::set_once();
    let payload = build_stepanov_sweep_payload(
        &fixture_id,
        extension_degree,
        degree_a,
        blocks_b,
        multiplicity_m,
    )
    .map_err(|err| JsValue::from_str(&err))?;
    to_json_string(&payload)
}

#[wasm_bindgen]
pub fn run_finite_theta_wasm(
    prime: u32,
    extension_degree: u32,
    dimensions_json: String,
    coupling: i32,
    cm_prime: u32,
    cm_order_a: u32,
    params_k: usize,
    params_m: usize,
    params_t: usize,
    siegel_d: i32,
    siegel_box_n: usize,
    siegel_h: usize,
    siegel_max_p: u32,
) -> Result<String, JsValue> {
    console_error_panic_hook::set_once();
    let dimensions: Vec<usize> = serde_json::from_str(&dimensions_json)
        .map_err(|err| JsValue::from_str(&format!("Invalid dimensions JSON: {}", err)))?;
    let payload = build_finite_theta_payload(
        prime as u64,
        extension_degree,
        &dimensions,
        coupling as i64,
        cm_prime as u64,
        cm_order_a as u64,
        params_k,
        params_m,
        params_t,
        siegel_d as i64,
        siegel_box_n,
        siegel_h,
        siegel_max_p as u64,
    )
    .map_err(|err| JsValue::from_str(&err))?;
    to_json_string(&payload)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn wasm_path_quadric_payload_matches_ec_p19_and_p29() {
        let p19 = build_path_quadric_payload("ec_p19_large_m", 1, 8).expect("p19 payload");
        assert_eq!(p19.trace_m, 7);
        assert!(p19.dp_skipped_reason.is_none());
        assert_eq!(p19.points.len(), 7);
        assert_eq!(p19.points.last().unwrap().q_times_n, "7653219");
        assert_eq!(p19.points.last().unwrap().m_pow_k, "5764801");
        assert!(p19.extension_tower[0].overshoots_single_sqrt);
        assert_eq!(p19.transfer_steps.len(), 7);
        assert!(!p19.complete_vs_path.is_empty());
        assert!(p19.weil_1d_fourier_residual < 1e-11);

        let p29 = build_path_quadric_payload("ec_p29", 1, 8).expect("p29 payload");
        assert_eq!(p29.points.last().unwrap().q_times_n, "-4595427");
        assert!(p29.points.last().unwrap().numerical_signs_opposite);

        let ext_skip = build_path_quadric_payload("ec_p19_large_m", 2, 6).expect("graceful skip");
        assert!(ext_skip.dp_skipped_reason.is_some());
        assert_eq!(ext_skip.extension_tower.len(), 6);
    }

    #[test]
    fn wasm_stepanov_payload_covers_p29_and_f25_crossing() {
        let p29 = build_stepanov_sweep_payload("ec_p29", 1, 25, 4, 6).expect("ec_p29");
        assert!(p29.hasse_report.phi_nonzero_verified);
        assert!(p29.hasse_report.vanishing_verified);
        assert_eq!(p29.hasse_report.matrix_rank, 174);
        assert!(p29.certificate.is_some());
        assert!(p29.siegel_baseline.frobenius_congruence_verified);
        assert!(p29.stepanov_root_cost.local_ring_inequality_holds);

        let ext2 = build_stepanov_sweep_payload("ec_p5_ext2", 2, 24, 5, 7).expect("ec_p5_ext2");
        assert!(ext2.hasse_report.crossed_characteristic_p);
        assert!(!ext2.hasse_report.classical_factorial_valid);
        assert!(ext2.certificate.is_some());
        assert!(ext2.classical_vs_lucas.iter().any(|r| r.k == 5 && !r.factorial_defined && r.lucas_mod_p == 1));
        assert!(
            ext2.wedge_sweep.optimal_bound_n_q.unwrap() > ext2.hasse_report.bound_n_q.unwrap()
                && ext2.hasse_report.bound_n_q.unwrap() > ext2.wronskian_report.bound_n_q.unwrap()
        );

        let p19_default = build_stepanov_sweep_payload("ec_p19_large_m", 1, 10, 2, 3).expect("ec_p19 stepanov preset");
        assert!(p19_default.hasse_report.phi_nonzero_verified);
        assert!(build_stepanov_sweep_payload("ec_p13", 1, 10, 2, 3).is_ok());
        assert!(build_stepanov_sweep_payload("ec_p17_cm", 1, 10, 2, 3).is_ok());

        let err = build_stepanov_sweep_payload("ec_p19_large_m", 1, 25, 4, 6).unwrap_err();
        assert!(err.contains("x-degree A (25) must be under 19"), "unexpected error: {}", err);
    }

    #[test]
    fn wasm_finite_theta_payload_validates_bounds_and_computes_all_sections() {
        let payload = build_finite_theta_payload(
            5,
            1,
            &[2, 1, 2],
            1,
            7,
            100,
            10,
            4,
            21,
            -7,
            20,
            12,
            61,
        )
        .expect("finite theta payload");
        assert!(payload.theta_chain.weil_unitarity_residual < 1e-11);
        assert!(payload.theta_chain.composite_seesaw_error < 1e-11);
        assert_eq!(payload.cm_inert.exact_discrete_exponent, 14);
        assert_eq!(payload.ranks_params.n_at_m, 98);
        assert_eq!(payload.ranks_params.rank_x_prime, 97);
        assert!(payload.siegel_contrast.frobenius_congruence_verified);
        assert_eq!(payload.orthogonal_dual_pair.o_v_order, 8);
        assert!(payload.orthogonal_dual_pair.o_v_equivariance_residual < 1e-11);
        assert!(payload.window_positivity.witness_found);

        assert!(build_finite_theta_payload(5, 1, &[3, 1], 1, 7, 100, 10, 4, 21, -7, 20, 12, 61).is_err());
        assert!(build_finite_theta_payload(4, 1, &[2, 1], 1, 7, 100, 10, 4, 21, -7, 20, 12, 61).is_err());
    }
}
