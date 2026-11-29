use serde::{Deserialize, Serialize};

use super::curves::EnumeratedCurve;
use super::field::{inv_mod_prime, FqContext, FqElem};
use super::{
    CharacteristicTag, CurveFixture, CurveSpec, FiniteFieldElement, MultiplicityEngineKind,
    ZeroMultiplicityEngine,
};

/// Exact characteristic-p binomial coefficient C(n, k) mod p via Lucas's theorem.
/// Remains well-defined for arbitrarily large k >= p without dividing by k!.
pub fn lucas_binom_mod_p(mut n: u64, mut k: u64, p: u64) -> u64 {
    if k > n {
        return 0;
    }
    let mut res = 1u64;
    while n > 0 || k > 0 {
        let ni = n % p;
        let ki = k % p;
        if ki > ni {
            return 0;
        }
        let mut num = 1u64;
        let mut den = 1u64;
        for j in 0..ki {
            num = (num * (ni - j)) % p;
            den = (den * (j + 1)) % p;
        }
        let inv_den = inv_mod_prime(den, p).expect("ki < p ensures nonzero denominator");
        res = (res * ((num * inv_den) % p)) % p;
        n /= p;
        k /= p;
    }
    res
}

/// Classical falling-factorial binomial coefficient `n(n-1)...(n-k+1) / k! mod p`,
/// matching ordinary `k`-th derivative division `(1/k!) d^k/dx^k (x^n)`.
/// Returns `None` once `k >= p` causes `k! === 0 (mod p)`.
pub fn classical_binom_factorial_mod_p(n: u64, k: u64, p: u64) -> Option<u64> {
    if p < 2 || k >= p {
        return None;
    }
    if k > n {
        return Some(0);
    }
    let pm = p as u128;
    let mut num = 1u128;
    let mut fact_k = 1u128;
    for j in 0..k {
        let factor = ((n - j) % p) as u128;
        num = (num * factor) % pm;
        fact_k = (fact_k * ((j + 1) as u128)) % pm;
    }
    let inv_k = inv_mod_prime(fact_k as u64, p)? as u128;
    Some(((num * inv_k) % pm) as u64)
}

#[inline]
fn fq_zero(ctx: &FqContext) -> FqElem {
    ctx.from_scalar(0)
}

#[inline]
fn fq_one(ctx: &FqContext) -> FqElem {
    ctx.from_scalar(1)
}

fn trim_poly(mut p: Vec<FqElem>, ctx: &FqContext) -> Vec<FqElem> {
    let zero = fq_zero(ctx);
    while p.len() > 1 && p.last() == Some(&zero) {
        p.pop();
    }
    if p.is_empty() {
        p.push(zero);
    }
    p
}

fn is_zero_poly(p: &[FqElem], ctx: &FqContext) -> bool {
    let zero = fq_zero(ctx);
    p.iter().all(|&c| c == zero)
}

fn poly_degree(p: &[FqElem], ctx: &FqContext) -> usize {
    let zero = fq_zero(ctx);
    for i in (0..p.len()).rev() {
        if p[i] != zero {
            return i;
        }
    }
    0
}

pub fn poly_add(a: &[FqElem], b: &[FqElem], ctx: &FqContext) -> Vec<FqElem> {
    let n = a.len().max(b.len());
    let zero = fq_zero(ctx);
    let mut out = Vec::with_capacity(n);
    for i in 0..n {
        let ca = if i < a.len() { a[i] } else { zero };
        let cb = if i < b.len() { b[i] } else { zero };
        out.push(ca.add_mod(cb));
    }
    trim_poly(out, ctx)
}

pub fn poly_mul(a: &[FqElem], b: &[FqElem], ctx: &FqContext) -> Vec<FqElem> {
    if is_zero_poly(a, ctx) || is_zero_poly(b, ctx) {
        return vec![fq_zero(ctx)];
    }
    let mut out = vec![fq_zero(ctx); a.len() + b.len() - 1];
    for (i, &ca) in a.iter().enumerate() {
        if ca.is_zero() {
            continue;
        }
        for (j, &cb) in b.iter().enumerate() {
            if !cb.is_zero() {
                out[i + j] = out[i + j].add_mod(ca.mul_mod(cb));
            }
        }
    }
    trim_poly(out, ctx)
}

fn poly_div_exact(num: &[FqElem], den: &[FqElem], ctx: &FqContext) -> Vec<FqElem> {
    let den_t = trim_poly(den.to_vec(), ctx);
    let den_deg = poly_degree(&den_t, ctx);
    let mut rem = trim_poly(num.to_vec(), ctx);
    if rem.len() < den_t.len() {
        assert!(is_zero_poly(&rem, ctx), "non-exact polynomial division");
        return vec![fq_zero(ctx)];
    }
    let inv_lc = den_t[den_deg]
        .inv_mod()
        .expect("divisor leading coefficient must be invertible");
    let mut q_poly = vec![fq_zero(ctx); rem.len() - den_deg];
    for deg_idx in (den_deg..rem.len()).rev() {
        let c = rem[deg_idx].mul_mod(inv_lc);
        if !c.is_zero() {
            let shift = deg_idx - den_deg;
            q_poly[shift] = c;
            for j in 0..=den_deg {
                let prod = c.mul_mod(den_t[j]);
                rem[shift + j] = rem[shift + j].sub_mod(prod);
            }
        }
    }
    assert!(is_zero_poly(&rem, ctx), "polynomial division had nonzero remainder");
    trim_poly(q_poly, ctx)
}

pub fn poly_hasse_deriv(poly: &[FqElem], k: usize, ctx: &FqContext) -> Vec<FqElem> {
    if k >= poly.len() {
        return vec![fq_zero(ctx)];
    }
    let p = ctx.prime;
    let mut out = Vec::with_capacity(poly.len() - k);
    for n in 0..(poly.len() - k) {
        let c_mod = lucas_binom_mod_p((n + k) as u64, k as u64, p);
        if c_mod == 0 {
            out.push(fq_zero(ctx));
        } else {
            let scale = ctx.from_scalar(c_mod as i64);
            out.push(scale.mul_mod(poly[n + k]));
        }
    }
    trim_poly(out, ctx)
}

pub fn poly_eval(poly: &[FqElem], x: FqElem, ctx: &FqContext) -> FqElem {
    let mut acc = fq_zero(ctx);
    for &c in poly.iter().rev() {
        acc = acc.mul_mod(x).add_mod(c);
    }
    acc
}

/// Reduced row echelon form over `F_q`, returning `(rank, nullspace_basis)`.
pub fn rref_rank_and_nullspace(
    rows: &[Vec<FqElem>],
    num_cols: usize,
    ctx: &FqContext,
) -> (usize, Vec<Vec<FqElem>>) {
    let mut mat: Vec<Vec<FqElem>> = rows.to_vec();
    let num_rows = mat.len();
    let mut pivots: Vec<usize> = Vec::new();
    let mut r = 0usize;

    for c in 0..num_cols {
        if r >= num_rows {
            break;
        }
        let mut piv = None;
        for (i, row) in mat.iter().enumerate().skip(r) {
            if !row[c].is_zero() {
                piv = Some(i);
                break;
            }
        }
        let Some(p_idx) = piv else {
            continue;
        };
        mat.swap(r, p_idx);
        let inv = mat[r][c].inv_mod().expect("nonzero pivot must be invertible");
        for val in &mut mat[r] {
            *val = val.mul_mod(inv);
        }
        let pivot_row = mat[r].clone();
        for (i, row) in mat.iter_mut().enumerate() {
            if i != r && !row[c].is_zero() {
                let factor = row[c];
                for (j, cell) in row.iter_mut().enumerate() {
                    *cell = cell.sub_mod(factor.mul_mod(pivot_row[j]));
                }
            }
        }
        pivots.push(c);
        r += 1;
    }

    let mut is_pivot = vec![false; num_cols];
    for &pc in &pivots {
        is_pivot[pc] = true;
    }
    let mut basis = Vec::new();
    for fc in 0..num_cols {
        if is_pivot[fc] {
            continue;
        }
        let mut vec = vec![fq_zero(ctx); num_cols];
        vec[fc] = fq_one(ctx);
        for (row_idx, &pc) in pivots.iter().enumerate() {
            vec[pc] = mat[row_idx][fc].neg_mod();
        }
        basis.push(vec);
    }
    (pivots.len(), basis)
}

/// Output summary of running one zero-multiplicity engine at parameters `(degree_a, blocks_b, multiplicity_m)`.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct MultiplicitySolveReport {
    pub fixture_id: String,
    pub prime: u64,
    pub extension_degree: u32,
    pub field_size: u64,
    pub genus: usize,
    pub engine: MultiplicityEngineKind,
    pub target_subset_size: usize,
    pub projective_points: usize,
    pub trivial_bound_n_q: f64,
    pub hasse_upper_n_q: f64,
    pub multiplicity_m: usize,
    pub degree_a: usize,
    pub blocks_b: usize,
    pub poly_degree: usize,
    pub unknowns: usize,
    pub equations: usize,
    pub matrix_rank: usize,
    pub nullspace_dim: usize,
    pub bound_n_q: Option<f64>,
    pub slack_to_true_n_q: Option<f64>,
    pub beats_trivial: bool,
    pub crossed_characteristic_p: bool,
    pub classical_factorial_valid: bool,
    pub phi_nonzero_verified: bool,
    pub vanishing_verified: bool,
    pub characteristic_tags: Vec<CharacteristicTag>,
}

/// One cell in the 2D `(A, m)` feasibility wedge sweep.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct FeasibilityWedgePoint {
    pub degree_a: usize,
    pub multiplicity_m: usize,
    pub blocks_b: usize,
    pub unknowns: usize,
    pub equations: usize,
    pub is_feasible: bool,
    pub poly_degree_estimate: Option<usize>,
    pub bound_n_q: Option<f64>,
    pub slack_to_true_n_q: Option<f64>,
    pub beats_trivial: bool,
    pub crossed_characteristic_p: bool,
}

/// Full 2D `(A, m)` feasibility wedge sweep around a fixture.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct FeasibilityWedgeSweep {
    pub fixture_id: String,
    pub prime: u64,
    pub extension_degree: u32,
    pub field_size: u64,
    pub true_n_q: usize,
    pub trivial_n_q: f64,
    pub hasse_upper_n_q: f64,
    pub optimal_degree_a: usize,
    pub optimal_multiplicity_m: usize,
    pub optimal_blocks_b: usize,
    pub optimal_bound_n_q: Option<f64>,
    pub points: Vec<FeasibilityWedgePoint>,
}

pub struct HasseHyperderivativeEngine;

pub struct FrobeniusWronskianEngine;

impl ZeroMultiplicityEngine for HasseHyperderivativeEngine {
    fn kind(&self) -> MultiplicityEngineKind {
        MultiplicityEngineKind::HasseHyperderivative
    }

    fn required_tags(&self) -> &'static [CharacteristicTag] {
        &[
            CharacteristicTag::UniversalLinearAlgebra,
            CharacteristicTag::CharPFrobeniusIdentity,
            CharacteristicTag::CharPHasseBinomial,
        ]
    }
}

impl ZeroMultiplicityEngine for FrobeniusWronskianEngine {
    fn kind(&self) -> MultiplicityEngineKind {
        MultiplicityEngineKind::FrobeniusWronskian
    }

    fn required_tags(&self) -> &'static [CharacteristicTag] {
        &[
            CharacteristicTag::UniversalLinearAlgebra,
            CharacteristicTag::CharPFrobeniusIdentity,
        ]
    }
}

fn target_subset_elements(curve: &EnumeratedCurve) -> (Vec<FqElem>, usize) {
    let elems = curve.field.all_elements();
    let mut s_target = Vec::new();
    let mut s_zero = 0usize;
    match curve.fixture.curve {
        CurveSpec::EllipticWeierstrass { .. } => {
            for (idx, &t) in curve.trace_values.iter().enumerate() {
                if t == 1 {
                    s_target.push(elems[idx]);
                } else if t == 0 {
                    s_zero += 1;
                }
            }
        }
        CurveSpec::ArtinSchreierQuadratic { .. } => {
            for (idx, &t) in curve.trace_values.iter().enumerate() {
                if t > 0 {
                    s_target.push(elems[idx]);
                }
            }
        }
    }
    (s_target, s_zero)
}

fn elliptic_rhs_poly(a: i64, b: i64, ctx: &FqContext) -> Vec<FqElem> {
    vec![
        ctx.from_scalar(b),
        ctx.from_scalar(a),
        fq_zero(ctx),
        fq_one(ctx),
    ]
}

fn build_monomial(deg: usize, coeff: FqElem, ctx: &FqContext) -> Vec<FqElem> {
    if coeff.is_zero() {
        return vec![fq_zero(ctx)];
    }
    let mut out = vec![fq_zero(ctx); deg + 1];
    out[deg] = coeff;
    out
}

fn poly_powers(base: &[FqElem], max_exp: usize, ctx: &FqContext) -> Vec<Vec<FqElem>> {
    let mut out = Vec::with_capacity(max_exp + 1);
    out.push(vec![fq_one(ctx)]);
    for _ in 0..max_exp {
        let next = poly_mul(out.last().expect("nonempty"), base, ctx);
        out.push(next);
    }
    out
}

fn select_nontrivial_phi_elliptic(
    nullspace: &[Vec<FqElem>],
    g: &[FqElem],
    degree_a: usize,
    blocks_b: usize,
    q: usize,
    ctx: &FqContext,
) -> Option<Vec<FqElem>> {
    let ab = degree_a * blocks_b;
    let mut best: Option<(usize, Vec<FqElem>)> = None;

    for vec in nullspace {
        let max_pow = degree_a - 1 + q * (blocks_b - 1);
        let mut u_poly = vec![fq_zero(ctx); max_pow + 1];
        let mut v_poly = vec![fq_zero(ctx); max_pow + 1];
        for a in 0..degree_a {
            for b in 0..blocks_b {
                let deg = a + q * b;
                let cu = vec[a * blocks_b + b];
                if !cu.is_zero() {
                    u_poly[deg] = u_poly[deg].add_mod(cu);
                }
                let cv = vec[ab + a * blocks_b + b];
                if !cv.is_zero() {
                    v_poly[deg] = v_poly[deg].add_mod(cv);
                }
            }
        }
        let u_t = trim_poly(u_poly, ctx);
        let v_t = trim_poly(v_poly, ctx);
        let gv = poly_mul(g, &v_t, ctx);
        let phi = poly_add(&u_t, &gv, ctx);
        if !is_zero_poly(&phi, ctx) {
            let deg = poly_degree(&phi, ctx);
            if best.as_ref().is_none_or(|(best_d, _)| deg < *best_d) {
                best = Some((deg, phi));
            }
        }
    }
    best.map(|(_, p)| p)
}

fn verify_vanishing_on_subset(
    phi: &[FqElem],
    subset: &[FqElem],
    multiplicity_m: usize,
    ctx: &FqContext,
) -> bool {
    for k in 0..multiplicity_m {
        let dk = poly_hasse_deriv(phi, k, ctx);
        for &x0 in subset {
            if !poly_eval(&dk, x0, ctx).is_zero() {
                return false;
            }
        }
    }
    true
}

impl HasseHyperderivativeEngine {
    /// Solve the algebraic Stepanov-Hasse hyperderivative system at `(degree_a, blocks_b, multiplicity_m)`.
    ///
    /// For Weierstrass curves `y^2 = f(x)` over `F_q`, constructs
    /// `Phi(x) = sum u_{a,b} x^{a + q b} + f(x)^{(q-1)/2} sum v_{a,b} x^{a + q b}`
    /// and enforces `f(x)^k D^{(k)} Phi(x) |_{x^q -> x, f^{(q-1)/2} -> 1} == 0` for `k < m`
    /// using Lucas's theorem (`lucas_binom_mod_p`) without factorial division.
    ///
    /// For Artin-Schreier curves `y^p - y = x^2 + c`, solves on the vanishing trace locus
    /// `Tr(x^2 + c) = 0` via exact Hasse hyperderivative constraints.
    pub fn solve(
        curve: &EnumeratedCurve,
        degree_a: usize,
        blocks_b: usize,
        multiplicity_m: usize,
    ) -> MultiplicitySolveReport {
        assert!(degree_a >= 1 && blocks_b >= 1 && multiplicity_m >= 1);
        let ctx = &curve.field;
        let q = ctx.q() as usize;
        let p = ctx.prime;
        let (s_target, s_zero) = target_subset_elements(curve);
        let trivial_bound_n_q = match curve.fixture.curve {
            CurveSpec::EllipticWeierstrass { .. } => 2.0 * (q as f64) + 1.0,
            CurveSpec::ArtinSchreierQuadratic { .. } => (p as f64) * (q as f64) + 1.0,
        };
        let hasse_upper_n_q =
            (q as f64) + 1.0 + 2.0 * (curve.fixture.genus as f64) * (q as f64).sqrt();

        let (num_cols, rows, phi_opt): (usize, (usize, usize, usize), Option<Vec<FqElem>>) =
            match curve.fixture.curve {
                CurveSpec::EllipticWeierstrass { a, b } => {
                    let n_exp = (q - 1) / 2;
                    assert!(multiplicity_m <= n_exp + 1 && multiplicity_m < q);
                    let f = elliptic_rhs_poly(a, b, ctx);
                    let f_pows = poly_powers(&f, n_exp.max(multiplicity_m), ctx);
                    let g = &f_pows[n_exp];

                    let mut p_polys = Vec::with_capacity(multiplicity_m);
                    for r in 0..multiplicity_m {
                        let dg = poly_hasse_deriv(g, r, ctx);
                        let num = poly_mul(&f_pows[r], &dg, ctx);
                        p_polys.push(poly_div_exact(&num, g, ctx));
                    }

                    let ab = degree_a * blocks_b;
                    let cols = 2 * ab;
                    let mut all_rows: Vec<Vec<FqElem>> = Vec::new();
                    for k in 0..multiplicity_m {
                        let row_dim = (degree_a - 1) + 2 * k + (blocks_b - 1) + 1;
                        let mut k_rows = vec![vec![fq_zero(ctx); cols]; row_dim];
                        for deg_a in 0..degree_a {
                            let ck = lucas_binom_mod_p(deg_a as u64, k as u64, p);
                            if ck != 0 && deg_a >= k {
                                let mon =
                                    build_monomial(deg_a - k, ctx.from_scalar(ck as i64), ctx);
                                let poly_u = poly_mul(&mon, &f_pows[k], ctx);
                                for blk in 0..blocks_b {
                                    let col = deg_a * blocks_b + blk;
                                    for (d, &coeff) in poly_u.iter().enumerate() {
                                        if !coeff.is_zero() {
                                            k_rows[d + blk][col] =
                                                k_rows[d + blk][col].add_mod(coeff);
                                        }
                                    }
                                }
                            }

                            let mut poly_v = vec![fq_zero(ctx)];
                            for l in 0..=k.min(deg_a) {
                                let cl = lucas_binom_mod_p(deg_a as u64, l as u64, p);
                                if cl != 0 {
                                    let mon =
                                        build_monomial(deg_a - l, ctx.from_scalar(cl as i64), ctx);
                                    let term = poly_mul(&mon, &f_pows[l], ctx);
                                    let term = poly_mul(&term, &p_polys[k - l], ctx);
                                    poly_v = poly_add(&poly_v, &term, ctx);
                                }
                            }
                            for blk in 0..blocks_b {
                                let col = ab + deg_a * blocks_b + blk;
                                for (d, &coeff) in poly_v.iter().enumerate() {
                                    if !coeff.is_zero() {
                                        k_rows[d + blk][col] =
                                            k_rows[d + blk][col].add_mod(coeff);
                                    }
                                }
                            }
                        }
                        all_rows.extend(k_rows);
                    }
                    let (rank, nullspace) = rref_rank_and_nullspace(&all_rows, cols, ctx);
                    let phi =
                        select_nontrivial_phi_elliptic(&nullspace, g, degree_a, blocks_b, q, ctx);
                    (cols, (all_rows.len(), rank, nullspace.len()), phi)
                }
                CurveSpec::ArtinSchreierQuadratic { .. } => {
                    let cols = degree_a * blocks_b;
                    let mut all_rows = Vec::with_capacity(multiplicity_m * s_target.len());
                    for &x0 in &s_target {
                        for k in 0..multiplicity_m {
                            let mut row = vec![fq_zero(ctx); cols];
                            for deg_a in 0..degree_a {
                                let ck = lucas_binom_mod_p(deg_a as u64, k as u64, p);
                                if ck == 0 || deg_a < k {
                                    continue;
                                }
                                let d_val = ctx
                                    .from_scalar(ck as i64)
                                    .mul_mod(x0.pow_u64((deg_a - k) as u64));
                                for blk in 0..blocks_b {
                                    let x_q_b = x0.pow_u64(blk as u64);
                                    row[deg_a * blocks_b + blk] = d_val.mul_mod(x_q_b);
                                }
                            }
                            all_rows.push(row);
                        }
                    }
                    let (rank, nullspace) = rref_rank_and_nullspace(&all_rows, cols, ctx);
                    let mut best: Option<(usize, Vec<FqElem>)> = None;
                    for vec in &nullspace {
                        let mut phi = vec![fq_zero(ctx); (degree_a - 1) + q * (blocks_b - 1) + 1];
                        for deg_a in 0..degree_a {
                            for blk in 0..blocks_b {
                                let c = vec[deg_a * blocks_b + blk];
                                if !c.is_zero() {
                                    phi[deg_a + q * blk] = phi[deg_a + q * blk].add_mod(c);
                                }
                            }
                        }
                        let phi_t = trim_poly(phi, ctx);
                        if !is_zero_poly(&phi_t, ctx) {
                            let deg = poly_degree(&phi_t, ctx);
                            if best.as_ref().is_none_or(|(bd, _)| deg < *bd) {
                                best = Some((deg, phi_t));
                            }
                        }
                    }
                    (
                        cols,
                        (all_rows.len(), rank, nullspace.len()),
                        best.map(|x| x.1),
                    )
                }
            };

        let (equations, matrix_rank, nullspace_dim) = rows;
        let (poly_degree, phi_nonzero_verified, vanishing_verified) = match phi_opt {
            Some(ref phi) => (
                poly_degree(phi, ctx),
                true,
                verify_vanishing_on_subset(phi, &s_target, multiplicity_m, ctx),
            ),
            None => (0, false, false),
        };

        let bound_n_q = if phi_nonzero_verified {
            let subset_bound = (poly_degree as f64) / (multiplicity_m as f64);
            Some(match curve.fixture.curve {
                CurveSpec::EllipticWeierstrass { .. } => 1.0 + 2.0 * subset_bound + (s_zero as f64),
                CurveSpec::ArtinSchreierQuadratic { .. } => 1.0 + (p as f64) * subset_bound,
            })
        } else {
            None
        };

        let n_proj = curve.projective_points as usize;
        let slack_to_true_n_q = bound_n_q.map(|b| b - (n_proj as f64));
        let beats_trivial = bound_n_q.is_some_and(|b| b < trivial_bound_n_q);
        MultiplicitySolveReport {
            fixture_id: curve.fixture.id.to_string(),
            prime: p,
            extension_degree: curve.fixture.extension_degree,
            field_size: q as u64,
            genus: curve.fixture.genus as usize,
            engine: MultiplicityEngineKind::HasseHyperderivative,
            target_subset_size: s_target.len(),
            projective_points: n_proj,
            trivial_bound_n_q,
            hasse_upper_n_q,
            multiplicity_m,
            degree_a,
            blocks_b,
            poly_degree,
            unknowns: num_cols,
            equations,
            matrix_rank,
            nullspace_dim,
            bound_n_q,
            slack_to_true_n_q,
            beats_trivial,
            crossed_characteristic_p: (multiplicity_m as u64) >= p,
            classical_factorial_valid: (multiplicity_m as u64) <= p,
            phi_nonzero_verified,
            vanishing_verified,
            characteristic_tags: HasseHyperderivativeEngine.required_tags().to_vec(),
        }
    }
}

impl FrobeniusWronskianEngine {
    /// Rank-nullity Frobenius-Wronskian solver over `{x^{a + q b} * y^eps}` evaluated at the
    /// rational subset `S_+` (or `S_{Tr=0}`), triggering a guaranteed kernel element whenever
    /// column count exceeds `m * |S|`.
    pub fn solve(
        curve: &EnumeratedCurve,
        degree_a: usize,
        blocks_b: usize,
        multiplicity_m: usize,
    ) -> MultiplicitySolveReport {
        assert!(degree_a >= 1 && blocks_b >= 1 && multiplicity_m >= 1);
        let ctx = &curve.field;
        let q = ctx.q() as usize;
        let p = ctx.prime;
        let (s_target, s_zero) = target_subset_elements(curve);
        let trivial_bound_n_q = match curve.fixture.curve {
            CurveSpec::EllipticWeierstrass { .. } => 2.0 * (q as f64) + 1.0,
            CurveSpec::ArtinSchreierQuadratic { .. } => (p as f64) * (q as f64) + 1.0,
        };
        let hasse_upper_n_q =
            (q as f64) + 1.0 + 2.0 * (curve.fixture.genus as f64) * (q as f64).sqrt();

        let (num_cols, equations, matrix_rank, nullspace_dim, phi_opt): (
            usize,
            usize,
            usize,
            usize,
            Option<Vec<FqElem>>,
        ) = match curve.fixture.curve {
            CurveSpec::EllipticWeierstrass { a, b } => {
                let n_exp = (q - 1) / 2;
                let f = elliptic_rhs_poly(a, b, ctx);
                let f_pows = poly_powers(&f, n_exp, ctx);
                let g = &f_pows[n_exp];

                let ab = degree_a * blocks_b;
                let cols = 2 * ab;
                let mut rows = Vec::with_capacity(multiplicity_m * s_target.len());

                let mut dg_list = Vec::with_capacity(multiplicity_m);
                for r in 0..multiplicity_m {
                    dg_list.push(poly_hasse_deriv(g, r, ctx));
                }

                for &x0 in &s_target {
                    let g_evals: Vec<FqElem> =
                        dg_list.iter().map(|dg| poly_eval(dg, x0, ctx)).collect();
                    let x0_pows: Vec<FqElem> = (0..degree_a.max(blocks_b))
                        .map(|e| x0.pow_u64(e as u64))
                        .collect();

                    for k in 0..multiplicity_m {
                        let mut row = vec![fq_zero(ctx); cols];
                        for deg_a in 0..degree_a {
                            let ck = lucas_binom_mod_p(deg_a as u64, k as u64, p);
                            if ck != 0 && deg_a >= k {
                                let base_u =
                                    ctx.from_scalar(ck as i64).mul_mod(x0_pows[deg_a - k]);
                                for blk in 0..blocks_b {
                                    row[deg_a * blocks_b + blk] = base_u.mul_mod(x0_pows[blk]);
                                }
                            }

                            let mut base_v = fq_zero(ctx);
                            for l in 0..=k.min(deg_a) {
                                let cl = lucas_binom_mod_p(deg_a as u64, l as u64, p);
                                if cl != 0 {
                                    let term = ctx
                                        .from_scalar(cl as i64)
                                        .mul_mod(x0_pows[deg_a - l])
                                        .mul_mod(g_evals[k - l]);
                                    base_v = base_v.add_mod(term);
                                }
                            }
                            for blk in 0..blocks_b {
                                row[ab + deg_a * blocks_b + blk] = base_v.mul_mod(x0_pows[blk]);
                            }
                        }
                        rows.push(row);
                    }
                }
                let (rank, nullspace) = rref_rank_and_nullspace(&rows, cols, ctx);
                let phi =
                    select_nontrivial_phi_elliptic(&nullspace, g, degree_a, blocks_b, q, ctx);
                (cols, rows.len(), rank, nullspace.len(), phi)
            }
            CurveSpec::ArtinSchreierQuadratic { .. } => {
                let rep = HasseHyperderivativeEngine::solve(curve, degree_a, blocks_b, multiplicity_m);
                return MultiplicitySolveReport {
                    engine: MultiplicityEngineKind::FrobeniusWronskian,
                    characteristic_tags: FrobeniusWronskianEngine.required_tags().to_vec(),
                    ..rep
                };
            }
        };

        let (poly_degree, phi_nonzero_verified, vanishing_verified) = match phi_opt {
            Some(ref phi) => (
                poly_degree(phi, ctx),
                true,
                verify_vanishing_on_subset(phi, &s_target, multiplicity_m, ctx),
            ),
            None => (0, false, false),
        };
        let bound_n_q = if phi_nonzero_verified {
            Some(1.0 + 2.0 * ((poly_degree as f64) / (multiplicity_m as f64)) + (s_zero as f64))
        } else {
            None
        };
        let n_proj = curve.projective_points as usize;
        let slack_to_true_n_q = bound_n_q.map(|b| b - (n_proj as f64));
        let beats_trivial = bound_n_q.is_some_and(|b| b < trivial_bound_n_q);
        MultiplicitySolveReport {
            fixture_id: curve.fixture.id.to_string(),
            prime: p,
            extension_degree: curve.fixture.extension_degree,
            field_size: q as u64,
            genus: curve.fixture.genus as usize,
            engine: MultiplicityEngineKind::FrobeniusWronskian,
            target_subset_size: s_target.len(),
            projective_points: n_proj,
            trivial_bound_n_q,
            hasse_upper_n_q,
            multiplicity_m,
            degree_a,
            blocks_b,
            poly_degree,
            unknowns: num_cols,
            equations,
            matrix_rank,
            nullspace_dim,
            bound_n_q,
            slack_to_true_n_q,
            beats_trivial,
            crossed_characteristic_p: (multiplicity_m as u64) >= p,
            classical_factorial_valid: (multiplicity_m as u64) <= p,
            phi_nonzero_verified,
            vanishing_verified,
            characteristic_tags: FrobeniusWronskianEngine.required_tags().to_vec(),
        }
    }
}

/// Sweep the 2D `(A, m)` feasibility wedge using the symbolic Hasse-Stepanov degree equations
/// for elliptic curves `y^2 = x^3 + a x + b` (and Artin-Schreier trace systems) over `F_q`.
pub fn sweep_feasibility_wedge(
    fixture: &CurveFixture,
    extension_degree: u32,
    max_m: Option<usize>,
) -> FeasibilityWedgeSweep {
    let curve = EnumeratedCurve::from_fixture(fixture, extension_degree);
    let q = curve.field.q() as usize;
    let p = curve.field.prime;
    let n_proj = curve.projective_points as usize;
    let (s_target, s_zero) = target_subset_elements(&curve);
    let hasse_upper_n_q = (q as f64) + 1.0 + 2.0 * (fixture.genus as f64) * (q as f64).sqrt();
    let trivial_n_q = match fixture.curve {
        CurveSpec::EllipticWeierstrass { .. } => 2.0 * (q as f64) + 1.0,
        CurveSpec::ArtinSchreierQuadratic { .. } => (p as f64) * (q as f64) + 1.0,
    };

    let m_limit = max_m.unwrap_or_else(|| (q - 1).min(24));
    let mut points = Vec::new();
    let mut best: Option<(f64, usize, usize, usize)> = None;

    for m in 1..=m_limit {
        for a in 1..q {
            match fixture.curve {
                CurveSpec::EllipticWeierstrass { .. } => {
                    let feasible = 2 * a > m;
                    let b = if feasible {
                        (m * (a + m.saturating_sub(2))) / (2 * a - m) + 1
                    } else {
                        0
                    };
                    let unknowns = 2 * a * b;
                    let equations = if feasible {
                        m * (a + b + m.saturating_sub(2))
                    } else {
                        m * (a + m.saturating_sub(1))
                    };
                    let deg_est = if feasible {
                        let u_deg = (a - 1) + q * (b - 1);
                        let v_deg = 3 * (q - 1) / 2 + (a - 1) + q * (b - 1);
                        Some(u_deg.max(v_deg))
                    } else {
                        None
                    };
                    let bound_n_q = deg_est.map(|d| 1.0 + 2.0 * ((d as f64) / (m as f64)) + (s_zero as f64));
                    let beats = bound_n_q.is_some_and(|bnd| bnd < trivial_n_q);
                    if let Some(bnd) = bound_n_q {
                        if best.as_ref().is_none_or(|b_tup| bnd < b_tup.0) {
                            best = Some((bnd, a, m, b));
                        }
                    }
                    points.push(FeasibilityWedgePoint {
                        degree_a: a,
                        multiplicity_m: m,
                        blocks_b: b,
                        unknowns,
                        equations,
                        is_feasible: feasible,
                        poly_degree_estimate: deg_est,
                        bound_n_q,
                        slack_to_true_n_q: bound_n_q.map(|bnd| bnd - (n_proj as f64)),
                        beats_trivial: beats,
                        crossed_characteristic_p: (m as u64) >= p,
                    });
                }
                CurveSpec::ArtinSchreierQuadratic { .. } => {
                    let equations = m * s_target.len();
                    let b = equations / a + 1;
                    let unknowns = a * b;
                    let deg_est = (a - 1) + q * (b - 1);
                    let bound_val = 1.0 + (p as f64) * ((deg_est as f64) / (m as f64));
                    let beats = bound_val < trivial_n_q;
                    if best.as_ref().is_none_or(|b_tup| bound_val < b_tup.0) {
                        best = Some((bound_val, a, m, b));
                    }
                    points.push(FeasibilityWedgePoint {
                        degree_a: a,
                        multiplicity_m: m,
                        blocks_b: b,
                        unknowns,
                        equations,
                        is_feasible: true,
                        poly_degree_estimate: Some(deg_est),
                        bound_n_q: Some(bound_val),
                        slack_to_true_n_q: Some(bound_val - (n_proj as f64)),
                        beats_trivial: beats,
                        crossed_characteristic_p: (m as u64) >= p,
                    });
                }
            }
        }
    }

    let (opt_bound, opt_a, opt_m, opt_b) = match best {
        Some((bnd, a, m, b)) => (Some(bnd), a, m, b),
        None => (None, 1, 1, 1),
    };
    FeasibilityWedgeSweep {
        fixture_id: fixture.id.to_string(),
        prime: p,
        extension_degree,
        field_size: q as u64,
        true_n_q: n_proj,
        trivial_n_q,
        hasse_upper_n_q,
        optimal_degree_a: opt_a,
        optimal_multiplicity_m: opt_m,
        optimal_blocks_b: opt_b,
        optimal_bound_n_q: opt_bound,
        points,
    }
}

/// Bridge comparing our finite-field curve Hasse solver against the local-ring univariate
/// `stepanov_count` formulation (`E * |ResidueField W| <= deg(Phi)`) used inside
/// `New/UpperBound/ElementaryDivisors/RootLemma.lean`.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct StepanovRootCostReport {
    pub field_size_q: u64,
    pub curve_subset_size: usize,
    pub curve_multiplicity_m: usize,
    pub poly_degree: usize,
    pub curve_product_m_s: usize,
    pub local_ring_max_order_e: usize,
    pub local_ring_inequality_holds: bool,
}

pub fn compute_stepanov_root_cost(report: &MultiplicitySolveReport) -> StepanovRootCostReport {
    let q = report.field_size.max(1);
    let max_e = report.poly_degree / (q as usize);
    let holds = max_e * (q as usize) <= report.poly_degree
        && report.multiplicity_m * report.target_subset_size <= report.poly_degree;
    StepanovRootCostReport {
        field_size_q: q,
        curve_subset_size: report.target_subset_size,
        curve_multiplicity_m: report.multiplicity_m,
        poly_degree: report.poly_degree,
        curve_product_m_s: report.multiplicity_m * report.target_subset_size,
        local_ring_max_order_e: max_e,
        local_ring_inequality_holds: holds,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::alpoge_toy::CANONICAL_FIXTURES;

    fn find_fixture(id: &str) -> &'static CurveFixture {
        CANONICAL_FIXTURES
            .iter()
            .find(|f| f.id == id)
            .expect("canonical fixture")
    }

    #[test]
    fn lucas_vs_classical_breaks_at_characteristic_p() {
        let p = 5u64;
        for n in 0..p {
            for k in 0..=n {
                assert_eq!(
                    classical_binom_factorial_mod_p(n, k, p),
                    Some(lucas_binom_mod_p(n, k, p))
                );
            }
        }
        assert_eq!(lucas_binom_mod_p(p, p, p), 1);
        assert_eq!(classical_binom_factorial_mod_p(p, p, p), None);
        assert_eq!(lucas_binom_mod_p(7, 5, 5), 1);
    }

    #[test]
    fn dual_engines_verify_ec_p29_nontrivial_bound() {
        let fx = find_fixture("ec_p29");
        let curve = EnumeratedCurve::from_fixture(fx, 1);
        let rep_hasse = HasseHyperderivativeEngine::solve(&curve, 25, 4, 6);
        let rep_frob = FrobeniusWronskianEngine::solve(&curve, 25, 4, 6);

        assert!(rep_hasse.phi_nonzero_verified);
        assert!(rep_hasse.vanishing_verified);
        assert!(
            rep_hasse.beats_trivial,
            "bound={:?} trivial={}",
            rep_hasse.bound_n_q, rep_hasse.trivial_bound_n_q
        );
        assert!(rep_hasse.bound_n_q.unwrap() >= curve.projective_points as f64);

        assert!(rep_frob.phi_nonzero_verified);
        assert!(rep_frob.vanishing_verified);
        assert!(rep_frob.unknowns > rep_frob.equations);
        assert!(rep_frob.bound_n_q.unwrap() >= curve.projective_points as f64);
    }

    #[test]
    fn prime_square_extension_crosses_characteristic_p_with_lucas_intact() {
        let fx = find_fixture("ec_p5_ext2");
        let curve = EnumeratedCurve::from_fixture(fx, 2);
        let rep = HasseHyperderivativeEngine::solve(&curve, 24, 5, 7);
        assert!(rep.crossed_characteristic_p);
        assert!(!rep.classical_factorial_valid);
        assert!(rep.phi_nonzero_verified);
        assert!(rep.vanishing_verified);
        assert_eq!(curve.projective_points, 27);
        assert_eq!(rep.target_subset_size, 13);
        assert_eq!(rep.poly_degree, 143);
        assert!(rep.bound_n_q.unwrap() >= curve.projective_points as f64);
    }

    #[test]
    fn feasibility_wedge_finds_sqrt_q_ridge_across_primes() {
        for id in ["ec_p13", "ec_p19_large_m", "ec_p29"] {
            let fx = find_fixture(id);
            let sweep = sweep_feasibility_wedge(fx, 1, None);
            assert!(sweep.optimal_bound_n_q.unwrap() >= sweep.true_n_q as f64);
            assert!(!sweep.points.is_empty());
        }
        let fx29 = find_fixture("ec_p29");
        let sweep29 = sweep_feasibility_wedge(fx29, 1, None);
        assert!(sweep29.optimal_bound_n_q.unwrap() < sweep29.trivial_n_q);
    }
}
