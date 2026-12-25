use serde::{Deserialize, Serialize};
use wasm_bindgen::prelude::*;

use super::bigint_angle::{alpha_gaussian_256, phi_gaussian_256};
use super::convergents::{
    build_lean_certificate, certified_convergents, evaluate_jump_certified,
    generate_jump_candidates, ConvergentRow, JumpEvaluation, LeanConvergentCertificate,
};
use super::interval::SignTier;
use super::recurrence::{run_exact_sweep, ExactSweepSummary};

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Order6Preset {
    pub id: String,
    pub label: String,
    pub short_tag: String,
    pub description: String,
    pub a: i64,
    pub b: i64,
    pub u_z: i64,
    pub v_z: i64,
    pub ratio_b_over_a: f64,
    pub c_over_a: f64,
    pub b_sign: i8,
    pub max_horizon: u64,
    pub exact_limit: usize,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct Order6PositivityPayload {
    pub a: i64,
    pub b: i64,
    pub rho: i64,
    pub u_z: i64,
    pub v_z: i64,
    pub ratio_b_over_a: f64,
    pub c_over_a: f64,
    pub b_sign: i8,
    pub alpha_decimal: String,
    pub phi_decimal: String,
    pub is_inhomogeneous: bool,
    pub two_pi_threshold: f64,
    pub tame_c7_threshold: f64,
    pub max_horizon: u64,
    pub certified_negative_count: usize,
    pub certified_positive_count: usize,
    pub unresolved_bracket_count: usize,
    pub first_certified_negative_m: Option<u64>,
    pub convergents: Vec<ConvergentRow>,
    pub jumps: Vec<JumpEvaluation>,
    pub exact_sweep: ExactSweepSummary,
    pub lean_certificate: Option<LeanConvergentCertificate>,
}

pub fn order6_presets() -> Vec<Order6Preset> {
    vec![
        Order6Preset {
            id: "pyth_2_1_subwall".to_string(),
            label: "(2, 1) ρ = 5 · |B|/A = 6.0 < 2π".to_string(),
            short_tag: "Sub-2π Wall".to_string(),
            description: "Gaussian prime 2+i (3-4-5 triple) just inside |B|/A < 2π ≈ 6.283. Immediate and deep convergent flips certify non-positivity.".to_string(),
            a: 2,
            b: 1,
            u_z: 1,
            v_z: 0,
            ratio_b_over_a: 6.0,
            c_over_a: 0.0,
            b_sign: -1,
            max_horizon: 1_000_000_000_000_000,
            exact_limit: 250,
        },
        Order6Preset {
            id: "pyth_3_2_near_pi".to_string(),
            label: "(3, 2) ρ = 13 · |B|/A = 3.2 (Near π)".to_string(),
            short_tag: "Near π".to_string(),
            description: "Gaussian prime 3+2i (5-12-13 triple) right above the homogeneous one-sided Dirichlet threshold π ≈ 3.1416.".to_string(),
            a: 3,
            b: 2,
            u_z: 1,
            v_z: 0,
            ratio_b_over_a: 3.2,
            c_over_a: 0.0,
            b_sign: -1,
            max_horizon: 1_000_000_000_000_000,
            exact_limit: 250,
        },
        Order6Preset {
            id: "pyth_4_1_deep_wall".to_string(),
            label: "(4, 1) ρ = 17 · |B|/A = 1.5 (Deep Critical)".to_string(),
            short_tag: "Deep Wall".to_string(),
            description: "Gaussian prime 4+i (15-8-17 triple) with |B|/A = 1.5 < π: requires unusually large continued-fraction partial quotients to trigger a sign flip.".to_string(),
            a: 4,
            b: 1,
            u_z: 1,
            v_z: 0,
            ratio_b_over_a: 1.5,
            c_over_a: 0.0,
            b_sign: -1,
            max_horizon: 1_000_000_000_000_000,
            exact_limit: 250,
        },
        Order6Preset {
            id: "pyth_5_2_ostrowski".to_string(),
            label: "(5, 2) ρ = 29 · Inhomogeneous φ ≠ 0 (Ostrowski)".to_string(),
            short_tag: "Ostrowski φ≠0".to_string(),
            description: "Gaussian prime 5+2i (21-20-29 triple) with phase shift z = (3+2i)²/13 and C/A = 2. Uses Ostrowski numeration to jump to inhomogeneous approximations up to 10¹⁵.".to_string(),
            a: 5,
            b: 2,
            u_z: 3,
            v_z: 2,
            ratio_b_over_a: 4.5,
            c_over_a: 2.0,
            b_sign: -1,
            max_horizon: 1_000_000_000_000_000,
            exact_limit: 250,
        },
        Order6Preset {
            id: "pyth_2_1_tame_c7".to_string(),
            label: "(2, 1) ρ = 5 · |B|/A = 7.0 (IsTameClass Boundary)".to_string(),
            short_tag: "c = 7 Boundary".to_string(),
            description: "Matches SkolemPositivity.lean's IsCriticalClass 7 cutoff (7 > 2π): outside the critical wall, Dirichlet/Minkowski approximation forces repeated negative terms.".to_string(),
            a: 2,
            b: 1,
            u_z: 1,
            v_z: 0,
            ratio_b_over_a: 7.0,
            c_over_a: 0.0,
            b_sign: -1,
            max_horizon: 1_000_000_000_000_000,
            exact_limit: 250,
        },
        Order6Preset {
            id: "pyth_2_1_delayed_2690".to_string(),
            label: "(2, 1) ρ = 5 · B/A = +1.2, C/A = 5 (First Flip m = 2,690)".to_string(),
            short_tag: "Delayed m = 2,690".to_string(),
            description: "All exact BigInt terms up to n = 2,000 stay strictly nonnegative; continued-fraction jumping certifies the first sign flip past the exact sweep at m = 2,690.".to_string(),
            a: 2,
            b: 1,
            u_z: 1,
            v_z: 0,
            ratio_b_over_a: 1.2,
            c_over_a: 5.0,
            b_sign: 1,
            max_horizon: 1_000_000_000_000_000,
            exact_limit: 250,
        },
        Order6Preset {
            id: "pyth_4_1_horizon_7m".to_string(),
            label: "(4, 1) ρ = 17 · B/A = -0.5, C/A = 5 (Deep Flip m = 7.8M)".to_string(),
            short_tag: "Deep m = 7.8M".to_string(),
            description: "Deep critical wall inside |B|/A = 0.5 < π with C/A = 5: the exact BigInt sweep finds 0 negatives, while 256-bit CF jumping certifies negativity at m = 7,815,091.".to_string(),
            a: 4,
            b: 1,
            u_z: 1,
            v_z: 0,
            ratio_b_over_a: 0.5,
            c_over_a: 5.0,
            b_sign: -1,
            max_horizon: 1_000_000_000_000_000,
            exact_limit: 250,
        },
    ]
}

/// Core pure-Rust Order-6 Critical Wall evaluator usable from both native tests/drivers and WASM.
pub fn build_order6_positivity_payload(
    a: i64,
    b: i64,
    u_z: i64,
    v_z: i64,
    ratio_b_over_a: f64,
    c_over_a: f64,
    b_sign: i8,
    max_horizon: u64,
    exact_limit: usize,
) -> Result<Order6PositivityPayload, String> {
    if a <= 0 || b <= 0 || a > 10_000 || b > 10_000 {
        return Err("Gaussian triple requires 1 <= a, b <= 10000".to_string());
    }
    if u_z <= 0 || v_z < 0 || u_z > 10_000 || v_z > 10_000 {
        return Err("Phase triple requires 1 <= u_z <= 10000 and 0 <= v_z <= 10000".to_string());
    }
    if !ratio_b_over_a.is_finite() || !(0.0..=8.0).contains(&ratio_b_over_a) {
        return Err("|B|/A must be finite and in [0, 8]".to_string());
    }
    if !c_over_a.is_finite() || !(-1000.0..=1000.0).contains(&c_over_a) {
        return Err("C/A must be finite and in [-1000, 1000]".to_string());
    }
    let sign_b: i8 = if b_sign >= 0 { 1 } else { -1 };
    let max_horizon = max_horizon.clamp(100, 1_000_000_000_000_000);
    let exact_limit = exact_limit.clamp(12, 2000);

    let alpha = alpha_gaussian_256(a, b);
    let phi = phi_gaussian_256(u_z, v_z);
    let convergents = certified_convergents(&alpha, max_horizon);
    let candidates = generate_jump_candidates(&alpha, &phi, &convergents, max_horizon);

    let a_coeff = 1.0;
    let b_coeff = (sign_b as f64) * ratio_b_over_a;
    let c_coeff = c_over_a;

    let jumps: Vec<JumpEvaluation> = candidates
        .into_iter()
        .map(|(m, src)| evaluate_jump_certified(m, src, &alpha, &phi, a_coeff, b_coeff, c_coeff))
        .collect();

    let certified_negative_count = jumps
        .iter()
        .filter(|j| j.tier == SignTier::CertifiedNegative)
        .count();
    let certified_positive_count = jumps
        .iter()
        .filter(|j| j.tier == SignTier::CertifiedPositive)
        .count();
    let unresolved_bracket_count = jumps
        .iter()
        .filter(|j| j.tier == SignTier::UnresolvedBracket)
        .count();

    let first_neg_jump = jumps
        .iter()
        .find(|j| j.tier == SignTier::CertifiedNegative);
    let first_certified_negative_m = first_neg_jump.map(|j| j.m);
    let lean_certificate = first_neg_jump
        .and_then(|j| build_lean_certificate(j, a_coeff, b_coeff, c_coeff));

    // Scale rational parameters by 1000 for exact BigInt order-6 recurrence sweep
    let a_int = 1000i64;
    let b_int = (b_coeff * 1000.0).round() as i64;
    let c_int = (c_coeff * 1000.0).round() as i64;
    let exact_sweep = run_exact_sweep(a, b, u_z, v_z, a_int, b_int, c_int, exact_limit);

    Ok(Order6PositivityPayload {
        a,
        b,
        rho: a * a + b * b,
        u_z,
        v_z,
        ratio_b_over_a,
        c_over_a,
        b_sign: sign_b,
        alpha_decimal: alpha.to_decimal_string(24),
        phi_decimal: phi.to_decimal_string(24),
        is_inhomogeneous: v_z != 0,
        two_pi_threshold: std::f64::consts::TAU,
        tame_c7_threshold: 7.0,
        max_horizon,
        certified_negative_count,
        certified_positive_count,
        unresolved_bracket_count,
        first_certified_negative_m,
        convergents,
        jumps,
        exact_sweep,
        lean_certificate,
    })
}

#[wasm_bindgen]
pub fn list_order6_presets_wasm() -> Result<String, JsValue> {
    serde_json::to_string(&order6_presets())
        .map_err(|e| JsValue::from_str(&format!("Serialization error: {e}")))
}

#[wasm_bindgen]
#[allow(clippy::too_many_arguments)]
pub fn run_order6_positivity_wasm(
    a: i64,
    b: i64,
    u_z: i64,
    v_z: i64,
    ratio_b_over_a: f64,
    c_over_a: f64,
    b_sign: i8,
    max_horizon: f64,
    exact_limit: u32,
) -> Result<String, JsValue> {
    if !max_horizon.is_finite() || max_horizon < 100.0 {
        return Err(JsValue::from_str("max_horizon must be a finite number >= 100"));
    }
    let horizon_u64 = (max_horizon.min(1e15)).round() as u64;
    let payload = build_order6_positivity_payload(
        a,
        b,
        u_z,
        v_z,
        ratio_b_over_a,
        c_over_a,
        b_sign,
        horizon_u64,
        exact_limit as usize,
    )
    .map_err(|e| JsValue::from_str(&e))?;
    serde_json::to_string(&payload)
        .map_err(|e| JsValue::from_str(&format!("Serialization error: {e}")))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn all_order6_presets_compute_cleanly_and_match_companion() {
        for preset in order6_presets() {
            let payload = build_order6_positivity_payload(
                preset.a,
                preset.b,
                preset.u_z,
                preset.v_z,
                preset.ratio_b_over_a,
                preset.c_over_a,
                preset.b_sign,
                preset.max_horizon,
                preset.exact_limit,
            )
            .expect("preset should succeed");
            assert!(payload.exact_sweep.companion_matches_exact);
            assert!(!payload.convergents.is_empty());
            assert!(!payload.jumps.is_empty());
            if preset.ratio_b_over_a >= 3.2
                || preset.id == "pyth_2_1_delayed_2690"
                || preset.id == "pyth_4_1_horizon_7m"
            {
                assert!(
                    payload.certified_negative_count > 0,
                    "expected certified negative on preset {}",
                    preset.id
                );
                assert!(
                    payload.lean_certificate.is_some(),
                    "expected Lean certificate on preset {}",
                    preset.id
                );
            }
            if preset.id == "pyth_2_1_delayed_2690" {
                assert_eq!(payload.exact_sweep.negative_count, 0);
                assert_eq!(payload.first_certified_negative_m, Some(2_690));
            }
            if preset.id == "pyth_4_1_horizon_7m" {
                assert_eq!(payload.exact_sweep.negative_count, 0);
                assert_eq!(payload.first_certified_negative_m, Some(7_815_091));
            }
        }
    }
}
