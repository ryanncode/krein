use num_complex::Complex;

use super::field::FqContext;
use super::{CurveFixture, CurveModel, CurveSpec, FiniteFieldElement};

/// Enumerated finite-field curve data over `F_{p^n}` (`q = p^n`).
#[derive(Clone, Debug)]
pub struct EnumeratedCurve {
    pub fixture: CurveFixture,
    pub field: FqContext,
    pub affine_points: u64,
    pub projective_points: u64,
    pub trace_m: i64,
    /// Per-element trace function indexed by `field.to_index(x)`:
    /// for Weierstrass elliptic curves `t(x) = chi_2(x^3 + a*x + b)`,
    /// for Artin-Schreier curves `t(x) = #{y : y^p - y = x^2 + c} - 1`.
    pub trace_values: Vec<i64>,
}

impl EnumeratedCurve {
    pub fn from_fixture(fixture: &CurveFixture, extension_degree: u32) -> Self {
        let mut adjusted = fixture.clone();
        adjusted.extension_degree = extension_degree;
        let field = FqContext::new(adjusted.prime, adjusted.extension_degree);
        let elems = field.all_elements();
        let q = field.q();

        match adjusted.curve {
            CurveSpec::EllipticWeierstrass { a, b } => {
                let fa = field.from_scalar(a);
                let fb = field.from_scalar(b);
                let mut trace_values = Vec::with_capacity(q as usize);
                let mut trace_m = 0i64;
                for &x in &elems {
                    let x2 = x.mul_mod(x);
                    let rhs = x2.mul_mod(x).add_mod(fa.mul_mod(x)).add_mod(fb);
                    let chi = field.quadratic_char(rhs);
                    trace_values.push(chi);
                    trace_m += chi;
                }
                let affine_points = (q as i64 + trace_m) as u64;
                let projective_points = affine_points + 1;
                Self {
                    fixture: adjusted,
                    field,
                    affine_points,
                    projective_points,
                    trace_m,
                    trace_values,
                }
            }
            CurveSpec::ArtinSchreierQuadratic { c } => {
                let fc = field.from_scalar(c);
                let mut trace_values = Vec::with_capacity(q as usize);
                let mut affine_points = 0u64;
                // y^p - y maps F_q onto the kernel of Tr_{F_q / F_p} with fiber size p.
                for &x in &elems {
                    let rhs = x.mul_mod(x).add_mod(fc);
                    let fiber = if field.trace_fp(rhs) == 0 {
                        field.prime as i64
                    } else {
                        0
                    };
                    affine_points += fiber as u64;
                    trace_values.push(fiber - 1);
                }
                let projective_points = affine_points + 1;
                let trace_m = affine_points as i64 - q as i64;
                Self {
                    fixture: adjusted,
                    field,
                    affine_points,
                    projective_points,
                    trace_m,
                    trace_values,
                }
            }
        }
    }

    /// Complex Frobenius eigenvalues `(alpha_1, alpha_2)` for a genus-1 elliptic curve over `F_p`
    /// satisfying `T^2 - a_p*T + p = 0` with `a_p = p + 1 - N_p = -M_1`.
    pub fn frobenius_eigenvalues_fp(prime: u64, trace_m1: i64) -> (Complex<f64>, Complex<f64>) {
        let ap = -(trace_m1 as f64);
        let p = prime as f64;
        let disc = ap * ap - 4.0 * p;
        if disc <= 0.0 {
            let im = (-disc).sqrt() / 2.0;
            (Complex::new(ap / 2.0, im), Complex::new(ap / 2.0, -im))
        } else {
            let sd = disc.sqrt();
            (
                Complex::new((ap + sd) / 2.0, 0.0),
                Complex::new((ap - sd) / 2.0, 0.0),
            )
        }
    }
}

impl CurveModel for EnumeratedCurve {
    fn fixture(&self) -> &CurveFixture {
        &self.fixture
    }

    fn projective_point_count(&self) -> u64 {
        self.projective_points
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::alpoge_toy::CANONICAL_FIXTURES;

    #[test]
    fn test_elliptic_tower_matches_frobenius_eigenvalues() {
        for fx in CANONICAL_FIXTURES.iter().take(4) {
            let base = EnumeratedCurve::from_fixture(fx, 1);
            assert!(base.weil_bound_slack() >= -1e-9);
            let (a1, a2) = EnumeratedCurve::frobenius_eigenvalues_fp(fx.prime, base.trace_m);
            assert!((a1.norm() - (fx.prime as f64).sqrt()).abs() < 1e-9);

            for n in 1..=2 {
                let ext = EnumeratedCurve::from_fixture(fx, n);
                let predicted_m = -(a1.powu(n) + a2.powu(n));
                assert!(
                    (predicted_m.re - ext.trace_m as f64).abs() < 1e-6,
                    "Eigenvalue mismatch on {} over F_p^{}",
                    fx.id,
                    n
                );
                assert!(predicted_m.im.abs() < 1e-6);
                assert!(ext.weil_bound_slack() >= -1e-9);
            }
        }
    }

    #[test]
    fn test_artin_schreier_counts_match_hasse_weil() {
        for fx in &CANONICAL_FIXTURES[4..] {
            for n in 1..=2 {
                let ext = EnumeratedCurve::from_fixture(fx, n);
                assert!(
                    ext.weil_bound_slack() >= -1e-9,
                    "Artin-Schreier Weil slack violated on {} n={}",
                    fx.id,
                    n
                );
            }
        }
    }
}
