use serde::{Deserialize, Serialize};

pub mod certificates;
pub mod curves;
pub mod field;
pub mod finite_theta;
pub mod multiplicity_solver;
pub mod path_quadric;
pub mod wasm_api;

/// Canonical engine options along the three orthogonal axes of the Alpoge toy setting
/// reconstruction (`remark.pdf` pp. 2-3, fn. 3).
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum MultiplicityEngineKind {
    PathQuadricParseval,
    HasseHyperderivative,
    FrobeniusWronskian,
    FiniteWeilTheta,
}

/// Family of finite-field curves used across Rust, Python, Lean, and Web UI fixtures.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum CurveSpec {
    /// Short Weierstrass elliptic curve `y^2 = x^3 + a*x + b` over `F_{p^n}` (genus 1).
    EllipticWeierstrass { a: i64, b: i64 },
    /// Artin-Schreier curve `y^p - y = x^2 + c` over `F_{p^n}` (genus `(p - 1) / 2` for odd `p`).
    ArtinSchreierQuadratic { c: i64 },
}

/// Shared benchmark fixture binding prime `p`, extension degree `n`, curve equation,
/// and expected reference metadata for cross-language verification.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct CurveFixture {
    pub id: &'static str,
    pub label: &'static str,
    pub prime: u64,
    pub extension_degree: u32,
    pub genus: u32,
    pub curve: CurveSpec,
    pub note: &'static str,
}

/// Tags identifying whether a proof/solver step relies on characteristic-`p` finite-field
/// artifacts (`x^p = x`, finite additive characters) vs. universal linear-algebra / Fourier facts.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum CharacteristicTag {
    UniversalLinearAlgebra,
    UniversalFourierParseval,
    CharPFrobeniusIdentity,
    CharPHasseBinomial,
    FiniteAdditiveCharacter,
}

/// Shared JSON witness schema emitted by `krein` and consumed by `tensor-sieve/AlpogeToy`.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct AlpogeToyCertificate {
    pub fixture_id: String,
    pub prime: u64,
    pub extension_degree: u32,
    pub engine: MultiplicityEngineKind,
    pub affine_points: usize,
    pub projective_points: usize,
    pub trace_m: i64,
    pub multiplicity_m: usize,
    pub degree_a: usize,
    pub bound_n_q: Option<f64>,
    pub characteristic_tags: Vec<CharacteristicTag>,
}

impl AlpogeToyCertificate {
    pub fn to_json_pretty(&self) -> Result<String, serde_json::Error> {
        serde_json::to_string_pretty(self)
    }

    pub fn from_json_str(raw: &str) -> Result<Self, serde_json::Error> {
        serde_json::from_str(raw)
    }
}

/// Abstract arithmetic interface for prime fields `F_p` and extensions `F_{p^n}`.
pub trait FiniteFieldElement: Clone + Copy + PartialEq + Eq + std::fmt::Debug {
    fn prime(&self) -> u64;
    fn extension_degree(&self) -> u32;
    fn zero(p: u64, n: u32) -> Self;
    fn one(p: u64, n: u32) -> Self;
    fn add_mod(self, rhs: Self) -> Self;
    fn sub_mod(self, rhs: Self) -> Self;
    fn mul_mod(self, rhs: Self) -> Self;
    fn inv_mod(self) -> Option<Self>;
    fn frobenius(self) -> Self;
}

/// Abstract curve model supplying point enumeration and trace functions.
pub trait CurveModel {
    fn fixture(&self) -> &CurveFixture;
    fn q(&self) -> u64 {
        self.fixture().prime.pow(self.fixture().extension_degree)
    }
    fn projective_point_count(&self) -> u64;
    fn weil_bound_slack(&self) -> f64 {
        let q = self.q() as f64;
        let expected = q + 1.0;
        let bound = 2.0 * (self.fixture().genus as f64) * q.sqrt();
        bound - (self.projective_point_count() as f64 - expected).abs()
    }
}

/// Swappable zero-multiplicity and spectral closure engine interface.
pub trait ZeroMultiplicityEngine {
    fn kind(&self) -> MultiplicityEngineKind;
    fn required_tags(&self) -> &'static [CharacteristicTag];
}

/// Swappable Fourier and finite-theta coupling interface.
pub trait SpectralCoupler {
    fn parseval_scale(&self, q: u64) -> f64 {
        (q as f64).sqrt()
    }
}

/// Check that a short Weierstrass curve `y^2 = x^3 + ax + b` is nonsingular mod prime `p >= 5`,
/// i.e., `4a^3 + 27b^2 != 0 (mod p)`.
pub fn is_elliptic_nonsingular(p: u64, a: i64, b: i64) -> bool {
    if p < 5 {
        return false;
    }
    let mut d = 2u64;
    while d <= p / d {
        if p.is_multiple_of(d) {
            return false;
        }
        d += 1;
    }
    let pm = p as i128;
    let a_mod = (a as i128).rem_euclid(pm);
    let b_mod = (b as i128).rem_euclid(pm);
    let a3 = (((a_mod * a_mod) % pm) * a_mod) % pm;
    let b2 = (b_mod * b_mod) % pm;
    let disc = (4 * a3 + 27 * b2).rem_euclid(pm);
    disc != 0
}

/// Canonical finite-field curve testbed shared with Python and Lean (`AlpogeToy`).
pub const CANONICAL_FIXTURES: [CurveFixture; 8] = [
    CurveFixture {
        id: "ec_p13",
        label: "y^2 = x^3 + x + 1 (F_13)",
        prime: 13,
        extension_degree: 1,
        genus: 1,
        curve: CurveSpec::EllipticWeierstrass { a: 1, b: 1 },
        note: "Baseline ordinary curve with M = 4, N_13 = 18",
    },
    CurveFixture {
        id: "ec_p17_cm",
        label: "y^2 = x^3 - x (F_17)",
        prime: 17,
        extension_degree: 1,
        genus: 1,
        curve: CurveSpec::EllipticWeierstrass { a: -1, b: 0 },
        note: "CM curve by Z[i] (ordinary at p = 17 = 1 mod 4), M = -2, N_17 = 16",
    },
    CurveFixture {
        id: "ec_p19_large_m",
        label: "y^2 = x^3 + 2x + 1 (F_19)",
        prime: 19,
        extension_degree: 1,
        genus: 1,
        curve: CurveSpec::EllipticWeierstrass { a: 2, b: 1 },
        note: "Single-field sign trap: |M| = 7 > sqrt(19) requires F_{q^n} tower argument",
    },
    CurveFixture {
        id: "ec_p29",
        label: "y^2 = x^3 + x + 1 (F_29)",
        prime: 29,
        extension_degree: 1,
        genus: 1,
        curve: CurveSpec::EllipticWeierstrass { a: 1, b: 1 },
        note: "Clean k-sweep benchmark where q*N_k and M^k already take opposite signs for k >= 4",
    },
    CurveFixture {
        id: "ec_p5_ext2",
        label: "y^2 = x^3 + x + 1 (F_25)",
        prime: 5,
        extension_degree: 2,
        genus: 1,
        curve: CurveSpec::EllipticWeierstrass { a: 1, b: 1 },
        note: "Quadratic extension F_{5^2} where optimal Stepanov m = 7 crosses characteristic p = 5",
    },
    CurveFixture {
        id: "as_p5",
        label: "y^5 - y = x^2 + 1 (F_5)",
        prime: 5,
        extension_degree: 1,
        genus: 2,
        curve: CurveSpec::ArtinSchreierQuadratic { c: 1 },
        note: "Genus-2 Artin-Schreier testbed highlighting m >= p Hasse vs Wronskian divergence",
    },
    CurveFixture {
        id: "as_p7",
        label: "y^7 - y = x^2 + 1 (F_7)",
        prime: 7,
        extension_degree: 1,
        genus: 3,
        curve: CurveSpec::ArtinSchreierQuadratic { c: 1 },
        note: "Genus-3 Artin-Schreier curve over F_7",
    },
    CurveFixture {
        id: "as_p11",
        label: "y^11 - y = x^2 + 2 (F_11)",
        prime: 11,
        extension_degree: 1,
        genus: 5,
        curve: CurveSpec::ArtinSchreierQuadratic { c: 2 },
        note: "Higher-genus Artin-Schreier curve over F_11",
    },
];

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_canonical_fixtures_valid_and_nonsingular() {
        for fx in CANONICAL_FIXTURES {
            assert!(fx.prime >= 5);
            assert!(fx.extension_degree >= 1);
            match fx.curve {
                CurveSpec::EllipticWeierstrass { a, b } => {
                    assert_eq!(fx.genus, 1);
                    assert!(
                        is_elliptic_nonsingular(fx.prime, a, b),
                        "Elliptic fixture {} is singular!",
                        fx.id
                    );
                }
                CurveSpec::ArtinSchreierQuadratic { .. } => {
                    assert_eq!(fx.genus as u64, (fx.prime - 1) / 2);
                }
            }
        }
    }

    #[test]
    fn test_fixture_certificate_roundtrip_json() {
        let cert = AlpogeToyCertificate {
            fixture_id: CANONICAL_FIXTURES[0].id.to_string(),
            prime: 13,
            extension_degree: 1,
            engine: MultiplicityEngineKind::PathQuadricParseval,
            affine_points: 17,
            projective_points: 18,
            trace_m: 4,
            multiplicity_m: 3,
            degree_a: 4,
            bound_n_q: Some(21.21),
            characteristic_tags: vec![
                CharacteristicTag::FiniteAdditiveCharacter,
                CharacteristicTag::UniversalFourierParseval,
            ],
        };
        let json = cert.to_json_pretty().unwrap();
        let decoded = AlpogeToyCertificate::from_json_str(&json).unwrap();
        assert_eq!(cert, decoded);
        assert!(!is_elliptic_nonsingular(5, 0, 0));
    }
}
