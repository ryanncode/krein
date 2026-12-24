use serde::{Deserialize, Serialize};

use super::multiplicity_solver::MultiplicitySolveReport;
use super::{AlpogeToyCertificate, CharacteristicTag, MultiplicityEngineKind};

/// Cross-language JSON certificate schema matching `tensor-sieve/AlpogeToy/Certificates/CertificateSchema.lean`.
#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct ZeroMultiplicityCertificate {
    pub fixture_id: String,
    pub prime: u64,
    pub extension_degree: u32,
    pub field_size: u64,
    pub genus: usize,
    pub engine: MultiplicityEngineKind,
    pub subset_size: usize,
    pub projective_points: usize,
    pub multiplicity_m: usize,
    pub degree_a: usize,
    pub blocks_b: usize,
    pub poly_degree: usize,
    pub branch_degree: usize,
    pub deduced_upper_bound: usize,
    pub trivial_bound_n_q: f64,
    pub hasse_upper_n_q: f64,
    pub bound_n_q: Option<f64>,
    pub crossed_characteristic_p: bool,
    pub classical_factorial_valid: bool,
    pub phi_nonzero_verified: bool,
    pub vanishing_verified: bool,
    pub characteristic_tags: Vec<CharacteristicTag>,
}

fn expected_branch_degree(genus: usize) -> usize {
    if genus == 1 {
        3
    } else {
        genus
    }
}

fn expected_deduced_upper_bound(
    genus: usize,
    prime: u64,
    multiplicity_m: usize,
    poly_degree: usize,
    branch_degree: usize,
) -> usize {
    if multiplicity_m == 0 {
        return 0;
    }
    let subset_bound = poly_degree / multiplicity_m;
    if genus == 1 {
        1 + 2 * subset_bound + branch_degree
    } else {
        1 + (prime as usize).saturating_mul(subset_bound)
    }
}

fn is_prime_nat(p: u64) -> bool {
    if p < 2 {
        return false;
    }
    let mut d = 2u64;
    while d <= p / d {
        if p.is_multiple_of(d) {
            return false;
        }
        d += 1;
    }
    true
}

fn mod_nat_u128(x: u128, p: u128) -> u128 {
    if p == 0 {
        x
    } else {
        x % p
    }
}

fn nat_taylor_shift_step(p: u128, c: u128, r: u128, ts: &[u128]) -> Vec<u128> {
    let mut out = Vec::with_capacity(ts.len() + 1);
    let mut prev = c;
    for &a in ts {
        out.push(mod_nat_u128(prev + r * a, p));
        prev = a;
    }
    out.push(mod_nat_u128(prev, p));
    out
}

/// Computes `[((hasseDeriv k) Φ).eval r mod p | k < m]` in exact integer arithmetic,
/// matching `AlpogeToy/Certificates/CertificateSchema.lean`'s `natTaylorTrunc`.
pub fn nat_taylor_trunc(p: u64, m: usize, r: u64, cs: &[u64]) -> Vec<u128> {
    let p128 = p as u128;
    let r128 = r as u128;
    let mut acc: Vec<u128> = Vec::new();
    for &c in cs.iter().rev() {
        let mut next = nat_taylor_shift_step(p128, c as u128, r128, &acc);
        next.truncate(m);
        acc = next;
    }
    acc
}

/// Exact integer check matching `AlpogeToy/Certificates/CertificateSchema.lean`'s
/// `natVanishesToOrderOnList`: returns `true` iff every Taylor coefficient `< m`
/// vanishes modulo `p` at every `r` in `pts`.
pub fn nat_vanishes_to_order_on_list(p: u64, cs: &[u64], pts: &[u64], m: usize) -> bool {
    let p128 = p as u128;
    pts.iter().all(|&r| {
        nat_taylor_trunc(p, m, r, cs)
            .into_iter()
            .all(|v| mod_nat_u128(v, p128) == 0)
    })
}

impl ZeroMultiplicityCertificate {
    /// Construct a machine-checkable certificate from a verified solver report.
    pub fn from_report(report: &MultiplicitySolveReport) -> Self {
        let branch_degree = expected_branch_degree(report.genus);
        let deduced_upper_bound = expected_deduced_upper_bound(
            report.genus,
            report.prime,
            report.multiplicity_m,
            report.poly_degree,
            branch_degree,
        );
        Self {
            fixture_id: report.fixture_id.clone(),
            prime: report.prime,
            extension_degree: report.extension_degree,
            field_size: report.field_size,
            genus: report.genus,
            engine: report.engine,
            subset_size: report.target_subset_size,
            projective_points: report.projective_points,
            multiplicity_m: report.multiplicity_m,
            degree_a: report.degree_a,
            blocks_b: report.blocks_b,
            poly_degree: report.poly_degree,
            branch_degree,
            deduced_upper_bound,
            trivial_bound_n_q: report.trivial_bound_n_q,
            hasse_upper_n_q: report.hasse_upper_n_q,
            bound_n_q: report.bound_n_q,
            crossed_characteristic_p: report.crossed_characteristic_p,
            classical_factorial_valid: report.classical_factorial_valid,
            phi_nonzero_verified: report.phi_nonzero_verified,
            vanishing_verified: report.vanishing_verified,
            characteristic_tags: report.characteristic_tags.clone(),
        }
    }

    /// Project onto the concise summary `AlpogeToyCertificate` shared with WASM/UI views.
    pub fn to_summary(&self) -> AlpogeToyCertificate {
        let trace_m = self.projective_points as i64 - (self.field_size as i64 + 1);
        AlpogeToyCertificate {
            fixture_id: self.fixture_id.clone(),
            prime: self.prime,
            extension_degree: self.extension_degree,
            engine: self.engine,
            affine_points: self.projective_points.saturating_sub(1),
            projective_points: self.projective_points,
            trace_m,
            multiplicity_m: self.multiplicity_m,
            degree_a: self.degree_a,
            bound_n_q: self.bound_n_q,
            characteristic_tags: self.characteristic_tags.clone(),
        }
    }

    /// Validate structural invariants expected by the Lean `MultiplicityWitness` contract.
    pub fn validate_invariants(&self) -> Result<(), String> {
        if !is_prime_nat(self.prime) {
            return Err(format!("prime {} must be prime", self.prime));
        }
        if self.extension_degree == 0 {
            return Err("extension_degree must be >= 1".into());
        }
        if self.multiplicity_m == 0 {
            return Err("multiplicity_m must be strictly positive".into());
        }
        if !self.phi_nonzero_verified {
            return Err("auxiliary polynomial nonvanishing flag must hold".into());
        }
        if !self.vanishing_verified {
            return Err("high-order vanishing on target subset must be verified".into());
        }
        if self.prime.checked_pow(self.extension_degree) != Some(self.field_size) {
            return Err(format!(
                "field_size {} does not match {}^{}",
                self.field_size, self.prime, self.extension_degree
            ));
        }
        let expected_branch = expected_branch_degree(self.genus);
        if self.branch_degree != expected_branch {
            return Err(format!(
                "branch_degree {} does not match expected {} for genus {}",
                self.branch_degree, expected_branch, self.genus
            ));
        }
        let Some(prod) = self.multiplicity_m.checked_mul(self.subset_size) else {
            return Err("multiplicity_m * subset_size overflowed".into());
        };
        if prod > self.poly_degree {
            return Err(format!(
                "vanishing bound violated: {} * {} > {}",
                self.multiplicity_m, self.subset_size, self.poly_degree
            ));
        }
        if self.projective_points > self.deduced_upper_bound {
            return Err(format!(
                "projective_points {} exceeds deduced bound {}",
                self.projective_points, self.deduced_upper_bound
            ));
        }
        let expected_bound = expected_deduced_upper_bound(
            self.genus,
            self.prime,
            self.multiplicity_m,
            self.poly_degree,
            self.branch_degree,
        );
        if self.deduced_upper_bound != expected_bound {
            return Err(format!(
                "deduced_upper_bound {} does not match expected bound {}",
                self.deduced_upper_bound, expected_bound
            ));
        }
        let expected_crossed = (self.multiplicity_m as u64) >= self.prime;
        if self.crossed_characteristic_p != expected_crossed {
            return Err(format!(
                "crossed_characteristic_p ({}) disagrees with multiplicity_m ({}) >= prime ({})",
                self.crossed_characteristic_p, self.multiplicity_m, self.prime
            ));
        }
        let q = self.field_size as i128;
        let g = self.genus as i128;
        let diff = (self.projective_points as i128) - (q + 1);
        if diff * diff > 4 * g * g * q {
            return Err(format!(
                "projective_points {} violates Hasse-Weil bound for q = {}, genus = {}",
                self.projective_points, self.field_size, self.genus
            ));
        }
        Ok(())
    }

    pub fn to_json_pretty(&self) -> Result<String, serde_json::Error> {
        serde_json::to_string_pretty(self)
    }

    pub fn from_json_str(s: &str) -> Result<Self, serde_json::Error> {
        serde_json::from_str(s)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::alpoge_toy::curves::EnumeratedCurve;
    use crate::alpoge_toy::multiplicity_solver::{
        FrobeniusWronskianEngine, HasseHyperderivativeEngine,
    };
    use crate::alpoge_toy::CANONICAL_FIXTURES;

    #[test]
    fn json_certificate_round_trip_and_invariants() {
        let fx = CANONICAL_FIXTURES
            .iter()
            .find(|f| f.id == "ec_p29")
            .expect("ec_p29");
        let curve = EnumeratedCurve::from_fixture(fx, 1);
        let rep = HasseHyperderivativeEngine::solve(&curve, 25, 4, 6);
        let cert = ZeroMultiplicityCertificate::from_report(&rep);
        cert.validate_invariants().expect("certificate invariants");

        let json = cert.to_json_pretty().expect("serialize");
        let parsed = ZeroMultiplicityCertificate::from_json_str(&json).expect("deserialize");
        assert_eq!(cert, parsed);
        assert!(parsed.deduced_upper_bound < 59);

        let frob_rep = FrobeniusWronskianEngine::solve(&curve, 25, 4, 6);
        let frob_cert = ZeroMultiplicityCertificate::from_report(&frob_rep);
        frob_cert.validate_invariants().expect("frob invariants");

        let mut bad_crossed = cert.clone();
        bad_crossed.crossed_characteristic_p = true;
        assert!(bad_crossed.validate_invariants().is_err());

        let mut bad_bound = cert.clone();
        bad_bound.deduced_upper_bound += 1;
        assert!(bad_bound.validate_invariants().is_err());

        let mut bad_hasse = cert.clone();
        bad_hasse.projective_points = 45;
        bad_hasse.poly_degree = 300;
        bad_hasse.deduced_upper_bound = 104;
        assert!(bad_hasse.validate_invariants().is_err());

        let mut bad_prime = cert.clone();
        bad_prime.prime = 6;
        bad_prime.field_size = 6;
        bad_prime.crossed_characteristic_p = true;
        assert!(bad_prime.validate_invariants().is_err());

        let mut bad_ext = cert.clone();
        bad_ext.extension_degree = 0;
        bad_ext.field_size = 1;
        assert!(bad_ext.validate_invariants().is_err());

        let mut bad_branch = cert.clone();
        bad_branch.branch_degree = 4;
        bad_branch.deduced_upper_bound += 1;
        assert!(bad_branch.validate_invariants().is_err());

        let fx25 = CANONICAL_FIXTURES
            .iter()
            .find(|f| f.id == "ec_p5_ext2")
            .expect("ec_p5_ext2");
        let curve25 = EnumeratedCurve::from_fixture(fx25, 2);
        let rep25 = HasseHyperderivativeEngine::solve(&curve25, 24, 5, 7);
        let cert25 = ZeroMultiplicityCertificate::from_report(&rep25);
        cert25.validate_invariants().expect("f25 invariants");
    }
}
