use std::env;
use std::io::{self, BufRead, Write};

use krein::alpoge_toy::certificates::{nat_vanishes_to_order_on_list, ZeroMultiplicityCertificate};
use krein::alpoge_toy::curves::EnumeratedCurve;
use krein::alpoge_toy::path_quadric::{compute_n_quadric_direct, compute_n_quadric_from_traces};
use krein::alpoge_toy::{
    is_elliptic_nonsingular, CurveSpec, MultiplicityEngineKind, CANONICAL_FIXTURES,
};
use krein::skolem_positivity::recurrence::{exact_gaussian_critical_terms, order6_coeffs_bigint};
use krein::skolem_positivity::wasm_api::build_order6_positivity_payload;
use num_bigint::BigInt;
use krein::{
    build_slice_matrices, count_factors, cross_branch_amplitude, distinct_prime_factors,
    emission_spectrum_down, next_slice, p_adic_valuation, valuation_divergence,
};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

#[derive(Deserialize)]
struct WitnessInput {
    fixture_id: String,
    prime: u64,
    extension_degree: u32,
    field_size: u64,
    genus: usize,
    engine: String,
    subset_size: usize,
    projective_points: usize,
    multiplicity_m: usize,
    degree_a: usize,
    blocks_b: usize,
    poly_degree: usize,
    branch_degree: usize,
    deduced_upper_bound: usize,
    crossed_characteristic_p: bool,
    phi_nonzero_verified: bool,
    vanishing_verified: bool,
}

#[derive(Serialize)]
struct FixtureJson<'a> {
    id: &'a str,
    prime: u64,
    extension_degree: u32,
    genus: u32,
    curve: Value,
}

fn parse_engine(s: &str) -> MultiplicityEngineKind {
    match s {
        "path_quadric_parseval" => MultiplicityEngineKind::PathQuadricParseval,
        "hasse_hyperderivative" => MultiplicityEngineKind::HasseHyperderivative,
        "frobenius_wronskian" => MultiplicityEngineKind::FrobeniusWronskian,
        "finite_weil_theta" => MultiplicityEngineKind::FiniteWeilTheta,
        _ => MultiplicityEngineKind::HasseHyperderivative,
    }
}

fn handle_request(req: &Value, mutation: Option<&str>) -> Value {
    let op = req.get("op").and_then(Value::as_str).unwrap_or("");
    match op {
        "echo" => json!({ "ok": true, "payload": req.get("payload").cloned().unwrap_or(Value::Null) }),
        "canonical_fixtures" => {
            let rows: Vec<FixtureJson<'_>> = CANONICAL_FIXTURES
                .iter()
                .map(|fx| {
                    let curve = match fx.curve {
                        CurveSpec::EllipticWeierstrass { a, b } => {
                            json!({ "kind": "elliptic_weierstrass", "a": a, "b": b })
                        }
                        CurveSpec::ArtinSchreierQuadratic { c } => {
                            json!({ "kind": "artin_schreier_quadratic", "c": c })
                        }
                    };
                    FixtureJson {
                        id: fx.id,
                        prime: fx.prime,
                        extension_degree: fx.extension_degree,
                        genus: fx.genus,
                        curve,
                    }
                })
                .collect();
            json!({ "ok": true, "value": rows })
        }
        "distinct_prime_factors" => {
            let n = req["n"].as_u64().unwrap_or(0);
            let mut res = distinct_prime_factors(n);
            if mutation == Some("reverse_factors") {
                res.reverse();
            }
            json!({ "ok": true, "value": res })
        }
        "count_factors" => {
            let n = req["n"].as_u64().unwrap_or(0);
            json!({ "ok": true, "value": count_factors(n) })
        }
        "valuation_divergence" => {
            let a = req["a"].as_u64().unwrap_or(0);
            let b = req["b"].as_u64().unwrap_or(0);
            json!({ "ok": true, "value": valuation_divergence(a, b) })
        }
        "next_slice" => {
            let slice: Vec<u64> = req["slice"]
                .as_array()
                .map(|arr| arr.iter().filter_map(Value::as_u64).collect())
                .unwrap_or_default();
            json!({ "ok": true, "value": next_slice(&slice) })
        }
        "parity_sign" => {
            let a = req["a"].as_u64().unwrap_or(0);
            let sign: i64 = if count_factors(a).is_multiple_of(2) {
                1
            } else {
                -1
            };
            json!({ "ok": true, "value": sign })
        }
        "cross_branch_amplitude" => {
            let a = req["a"].as_u64().unwrap_or(0);
            let b = req["b"].as_u64().unwrap_or(0);
            let amp = cross_branch_amplitude(a, b);
            let im = if mutation == Some("flip_krein_imag") {
                -amp.im
            } else {
                amp.im
            };
            json!({ "ok": true, "value": [amp.re.round() as i64, im.round() as i64] })
        }
        "trace_hamiltonian" => {
            let slice: Vec<u64> = req["slice"]
                .as_array()
                .map(|arr| arr.iter().filter_map(Value::as_u64).collect())
                .unwrap_or_default();
            let (_j, h_mat, _c) = build_slice_matrices(&slice, 0.5);
            let mut tr_re = 0i64;
            let mut tr_im = 0i64;
            for i in 0..slice.len() {
                tr_re += h_mat[(i, i)].re.round() as i64;
                tr_im += h_mat[(i, i)].im.round() as i64;
            }
            json!({ "ok": true, "value": [tr_re, tr_im] })
        }
        "slice_krein_matrix" => {
            let slice: Vec<u64> = req["slice"]
                .as_array()
                .map(|arr| arr.iter().filter_map(Value::as_u64).collect())
                .unwrap_or_default();
            let (_j, _h, c_mat) = build_slice_matrices(&slice, 0.5);
            let rows: Vec<Vec<[i64; 2]>> = (0..slice.len())
                .map(|i| {
                    (0..slice.len())
                        .map(|j| {
                            let c = c_mat[(i, j)];
                            let im = if mutation == Some("flip_krein_imag") {
                                -c.im
                            } else {
                                c.im
                            };
                            [c.re.round() as i64, im.round() as i64]
                        })
                        .collect()
                })
                .collect();
            json!({ "ok": true, "value": rows })
        }
        "is_elliptic_nonsingular" => {
            let p = req["p"].as_u64().unwrap_or(0);
            let a = req["a"].as_i64().unwrap_or(0);
            let b = req["b"].as_i64().unwrap_or(0);
            let val = if mutation == Some("skip_prime_check") {
                if p < 5 {
                    false
                } else {
                    let pm = p as i128;
                    let a_mod = (a as i128).rem_euclid(pm);
                    let b_mod = (b as i128).rem_euclid(pm);
                    let disc = (4 * a_mod * a_mod * a_mod + 27 * b_mod * b_mod).rem_euclid(pm);
                    disc != 0
                }
            } else {
                is_elliptic_nonsingular(p, a, b)
            };
            json!({ "ok": true, "value": val })
        }
        "validate_witness" => {
            let parsed: Result<WitnessInput, _> = serde_json::from_value(req["witness"].clone());
            match parsed {
                Ok(w) => {
                    let cert = ZeroMultiplicityCertificate {
                        fixture_id: w.fixture_id,
                        prime: w.prime,
                        extension_degree: w.extension_degree,
                        field_size: w.field_size,
                        genus: w.genus,
                        engine: parse_engine(&w.engine),
                        subset_size: w.subset_size,
                        projective_points: w.projective_points,
                        multiplicity_m: w.multiplicity_m,
                        degree_a: w.degree_a,
                        blocks_b: w.blocks_b,
                        poly_degree: w.poly_degree,
                        branch_degree: w.branch_degree,
                        deduced_upper_bound: w.deduced_upper_bound,
                        trivial_bound_n_q: 0.0,
                        hasse_upper_n_q: 0.0,
                        bound_n_q: None,
                        crossed_characteristic_p: w.crossed_characteristic_p,
                        classical_factorial_valid: !w.crossed_characteristic_p,
                        phi_nonzero_verified: w.phi_nonzero_verified,
                        vanishing_verified: w.vanishing_verified,
                        characteristic_tags: Vec::new(),
                    };
                    json!({ "ok": true, "value": cert.validate_invariants().is_ok() })
                }
                Err(err) => json!({ "ok": false, "error": err.to_string() }),
            }
        }
        "p_adic_valuation" => {
            let n = req["n"].as_u64().unwrap_or(0);
            let p = req["p"].as_u64().unwrap_or(0);
            let val = if mutation == Some("broken_padic_zero") && n == 0 {
                1
            } else {
                p_adic_valuation(n, p)
            };
            json!({ "ok": true, "value": val })
        }
        "nat_vanishes_to_order" => {
            let p = req["p"].as_u64().unwrap_or(0);
            let m = req["m"].as_u64().unwrap_or(0) as usize;
            let cs: Vec<u64> = req["cs"]
                .as_array()
                .map(|arr| arr.iter().filter_map(Value::as_u64).collect())
                .unwrap_or_default();
            let pts: Vec<u64> = req["pts"]
                .as_array()
                .map(|arr| arr.iter().filter_map(Value::as_u64).collect())
                .unwrap_or_default();
            json!({ "ok": true, "value": nat_vanishes_to_order_on_list(p, &cs, &pts, m) })
        }
        "emission_spectrum_down" => {
            let start = req["start"].as_u64().unwrap_or(0);
            let steps = req["steps"].as_u64().unwrap_or(0) as usize;
            let rows: Vec<[u64; 3]> = emission_spectrum_down(start, steps)
                .into_iter()
                .map(|(w, x, deg)| [w as u64, x, deg as u64])
                .collect();
            json!({ "ok": true, "value": rows })
        }
        "compute_n_quadric_direct" => {
            let k = req["k"].as_u64().unwrap_or(0) as usize;
            let k_vars = if mutation == Some("off_by_one_quadric_k") {
                k + 2
            } else {
                k + 1
            };
            if let Some(fixture_id) = req.get("fixture_id").and_then(Value::as_str) {
                if let Some(fx) = CANONICAL_FIXTURES.iter().find(|fx| fx.id == fixture_id) {
                    let curve = EnumeratedCurve::from_fixture(fx, 1);
                    let val = if k_vars >= 2 {
                        compute_n_quadric_direct(&curve, k_vars)
                    } else {
                        compute_n_quadric_from_traces(fx.prime, &curve.trace_values, k_vars)
                    };
                    json!({ "ok": true, "value": val.to_string() })
                } else {
                    json!({ "ok": false, "error": format!("unknown fixture_id: {fixture_id}") })
                }
            } else {
                let n_mod = req["n"].as_u64().unwrap_or(0);
                let traces: Vec<i64> = req["traces"]
                    .as_array()
                    .map(|arr| arr.iter().filter_map(Value::as_i64).collect())
                    .unwrap_or_default();
                let val = compute_n_quadric_from_traces(n_mod, &traces, k_vars);
                json!({ "ok": true, "value": val.to_string() })
            }
        }
        "order6_coeffs" => {
            let a = req["a"].as_i64().unwrap_or(0);
            let b = req["b"].as_i64().unwrap_or(0);
            let mut coeffs = order6_coeffs_bigint(a, b);
            if mutation == Some("wrong_order6_c3") {
                let ba = BigInt::from(a);
                let bb = BigInt::from(b);
                let rho = &ba * &ba + &bb * &bb;
                let tau = BigInt::from(2i64) * (&ba * &ba - &bb * &bb);
                let rho2 = &rho * &rho;
                let tau2 = &tau * &tau;
                // Reintroduce the exact 3*rho^2 / 2*tau*rho^2 typo Lean caught in Phase 14
                coeffs[3] = BigInt::from(2i64) * &rho * (&tau2 + BigInt::from(3i64) * &rho2)
                    + BigInt::from(2i64) * &tau * &rho2;
            }
            let strs: Vec<String> = coeffs.into_iter().map(|c| c.to_string()).collect();
            json!({ "ok": true, "value": strs })
        }
        "gaussian_critical_seq" => {
            let a = req["a"].as_i64().unwrap_or(0);
            let b = req["b"].as_i64().unwrap_or(0);
            let a_coeff = req["A"].as_i64().unwrap_or(0);
            let b_coeff = req["B"].as_i64().unwrap_or(0);
            let c_coeff = req["C"].as_i64().unwrap_or(0);
            let m = req["m"].as_u64().unwrap_or(0) as usize;
            let terms = exact_gaussian_critical_terms(a, b, 1, 0, a_coeff, b_coeff, c_coeff, m);
            json!({ "ok": true, "value": terms[m].to_string() })
        }
        "order6_scan" => {
            let a = req["a"].as_i64().unwrap_or(2);
            let b = req["b"].as_i64().unwrap_or(1);
            let u_z = req["u_z"].as_i64().unwrap_or(1);
            let v_z = req["v_z"].as_i64().unwrap_or(0);
            let ratio = req["ratio_b_over_a"].as_f64().unwrap_or(6.0);
            let c_over_a = req["c_over_a"].as_f64().unwrap_or(0.0);
            let b_sign = req["b_sign"].as_i64().unwrap_or(-1) as i8;
            let max_horizon = req["max_horizon"].as_u64().unwrap_or(1_000_000_000_000_000);
            let exact_limit = req["exact_limit"].as_u64().unwrap_or(250) as usize;
            match build_order6_positivity_payload(
                a,
                b,
                u_z,
                v_z,
                ratio,
                c_over_a,
                b_sign,
                max_horizon,
                exact_limit,
            ) {
                Ok(payload) => json!({ "ok": true, "value": payload }),
                Err(err) => json!({ "ok": false, "error": err }),
            }
        }
        _ => json!({ "ok": false, "error": format!("unknown op: {op}") }),
    }
}

fn main() {
    let args: Vec<String> = env::args().collect();
    let mut mutation: Option<String> = None;
    let mut idx = 1;
    while idx < args.len() {
        if args[idx] == "--mutate" && idx + 1 < args.len() {
            mutation = Some(args[idx + 1].clone());
            idx += 2;
        } else {
            idx += 1;
        }
    }

    let stdin = io::stdin();
    let stdout = io::stdout();
    let mut out = io::BufWriter::new(stdout.lock());
    for line_res in stdin.lock().lines() {
        let line = match line_res {
            Ok(l) => l,
            Err(_) => break,
        };
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }
        let resp = match serde_json::from_str::<Value>(trimmed) {
            Ok(req) => handle_request(&req, mutation.as_deref()),
            Err(err) => json!({ "ok": false, "error": format!("parse error: {err}") }),
        };
        if serde_json::to_writer(&mut out, &resp).is_err() || writeln!(&mut out).is_err() {
            break;
        }
        if out.flush().is_err() {
            break;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_driver_roundtrip_and_core_ops() {
        let echo = handle_request(&json!({"op": "echo", "payload": {"k": [1, 2, 3]}}), None);
        assert_eq!(echo["payload"], json!({"k": [1, 2, 3]}));

        let dpf = handle_request(&json!({"op": "distinct_prime_factors", "n": 252}), None);
        assert_eq!(dpf["value"], json!([2, 3, 7]));

        let mut_dpf = handle_request(
            &json!({"op": "distinct_prime_factors", "n": 252}),
            Some("reverse_factors"),
        );
        assert_eq!(mut_dpf["value"], json!([7, 3, 2]));

        let ns = handle_request(&json!({"op": "is_elliptic_nonsingular", "p": 6, "a": -1, "b": 0}), None);
        assert_eq!(ns["value"], json!(false));

        let amp = handle_request(&json!({"op": "cross_branch_amplitude", "a": 12, "b": 6}), None);
        assert_eq!(amp["value"], json!([1, 1]));

        let mut_amp = handle_request(
            &json!({"op": "cross_branch_amplitude", "a": 12, "b": 6}),
            Some("flip_krein_imag"),
        );
        assert_eq!(mut_amp["value"], json!([1, -1]));

        let pv = handle_request(&json!({"op": "p_adic_valuation", "n": 360, "p": 2}), None);
        assert_eq!(pv["value"], json!(3));

        let mut_pv = handle_request(
            &json!({"op": "p_adic_valuation", "n": 0, "p": 2}),
            Some("broken_padic_zero"),
        );
        assert_eq!(mut_pv["value"], json!(1));

        let van = handle_request(
            &json!({"op": "nat_vanishes_to_order", "p": 29, "cs": [2, 27, 20, 1], "pts": [3], "m": 3}),
            None,
        );
        assert_eq!(van["value"], json!(true));

        let em = handle_request(
            &json!({"op": "emission_spectrum_down", "start": 6, "steps": 3}),
            None,
        );
        assert_eq!(em["value"], json!([[2, 6, 2], [1, 3, 1], [1, 2, 1]]));

        let pq = handle_request(
            &json!({"op": "compute_n_quadric_direct", "fixture_id": "ec_p29", "k": 7}),
            None,
        );
        assert_eq!(pq["value"], json!("-158463"));
    }
}
