/*!
 * <anduril-light> from https://github.com/kotaraka/anduril-webflasher (anduril-webflasher)
 *
 * MIT License
 *
 * Copyright (c) 2026 Thomas A.
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
function e(e) {
	let t = new Uint8Array(e.length / 2);
	for (let n = 0; n < t.length; n++) t[n] = parseInt(e.slice(2 * n, 2 * n + 2), 16);
	return t;
}
function t(e, t, n = 2) {
	let r = [];
	if (!t.length) return r;
	let i = t[0];
	e: for (let a = e.indexOf(i); a !== -1 && a + t.length <= e.length; a = e.indexOf(i, a + 1)) {
		for (let n = 1; n < t.length; n++) if (e[a + n] !== t[n]) continue e;
		if (r.push(a), r.length >= n) break;
	}
	return r;
}
function n(n, r) {
	if (r.length / 2 < 16) return { kind: "too-short" };
	let i = t(n, e(r));
	return i.length === 0 ? { kind: "none" } : i.length > 1 ? { kind: "several" } : {
		kind: "once",
		address: i[0]
	};
}
// src/lib/manifest.ts
function r(e) {
	return e.evidence ?? "identical";
}
// src/lib/version.ts
var i = "0-9a-z:;<=>?", a = "((?:\\+\\d+)?(?:#\\d+)?)(?!\\d)", o = RegExp(`(?<![${i}])([0-9][${i}]{3,7})\\.(\\d{4}-\\d{2}-\\d{2})${a}`, "g"), s = RegExp(`(?<![${i}])([0-9][${i}]{3,7})\\.0\\.([0-9a-f]{7,40})(?![0-9a-z])`, "g"), c = /(?<!\d)(\d{4})(\d{2})(\d{2})(\d{4})(?!\d)/g;
function l(e) {
	let t = e.indexOf(".");
	return t < 0 ? null : e.slice(t + 1);
}
var u = (e) => /^\d{4}-\d{2}-\d{2}$/.test(e);
function d(e, t, n) {
	let r = new Date(Date.UTC(e, t - 1, n));
	return r.getUTCFullYear() === e && r.getUTCMonth() === t - 1 && r.getUTCDate() === n;
}
var f = ":;<=>?";
function p(e) {
	let t = "";
	for (let n of e) {
		let e = f.indexOf(n);
		t += e >= 0 ? "abcdef"[e] : n;
	}
	return t;
}
function m(e) {
	let t = "", n = 32768;
	for (let r = 0; r < e.length; r += n) t += String.fromCharCode(...e.subarray(r, r + n));
	return t;
}
function h(e) {
	return e.every((e) => e === 255);
}
function g(e, t) {
	if (e.length > 0 && h(e)) return {
		status: "empty",
		candidates: []
	};
	let n = m(e), r = /* @__PURE__ */ new Map();
	for (let e of n.matchAll(o)) {
		let t = e[0];
		if (r.has(t)) continue;
		let n = {
			raw: t,
			modelNumber: p(e[1]),
			buildDate: e[2],
			isDevBuild: e[3] !== ""
		};
		e[3] && (n.devSuffix = e[3]), r.set(t, n);
	}
	for (let e of n.matchAll(s)) {
		let t = e[0];
		r.has(t) || r.set(t, {
			raw: t,
			modelNumber: p(e[1]),
			buildDate: `0.${e[2]}`,
			commit: e[2],
			isDevBuild: !1
		});
	}
	if (r.size === 0 && t) for (let e of n.matchAll(c)) {
		let [n, i, a, o, s] = e;
		!r.has(n) && d(+i, +a, +o) && t(s) && r.set(n, {
			raw: n,
			modelNumber: s,
			buildDate: `${i}-${a}-${o}`,
			isDevBuild: !1,
			legacy: !0
		});
	}
	let i = [...r.values()];
	return i.length === 0 ? {
		status: "none",
		candidates: []
	} : i.length === 1 ? {
		status: "found",
		version: i[0],
		candidates: i
	} : {
		status: "ambiguous",
		candidates: i
	};
}
function _(e) {
	let t = RegExp(`^([0-9][${i}]{3,7})\\.(\\d{4}-\\d{2}-\\d{2})${a}$`).exec(e);
	if (t) return {
		modelNumber: p(t[1]),
		buildDate: t[2]
	};
	let n = RegExp(`^([0-9][${i}]{3,7})\\.0\\.([0-9a-f]{7,40})$`).exec(e);
	if (n) return {
		modelNumber: p(n[1]),
		buildDate: `0.${n[2]}`
	};
	let r = /^(\d{4})(\d{2})(\d{2})(\d{4})$/.exec(e);
	return r && d(+r[1], +r[2], +r[3]) ? {
		modelNumber: r[4],
		buildDate: `${r[1]}-${r[2]}-${r[3]}`
	} : null;
}
// src/lib/build-match.ts
function v(e, t) {
	if (t.length > e.length) return !1;
	for (let n = 0; n < t.length; n++) if (e[n] !== t[n]) return !1;
	return !0;
}
function y(e, t) {
	return e.eepStart !== t.eepStart || e.size !== t.size || e.fields.length !== t.fields.length ? !1 : e.fields.every((e, n) => {
		let r = t.fields[n];
		return e.name === r.name && e.offset === r.offset && e.type === r.type && e.count === r.count;
	});
}
var b = (e) => Date.parse(`${e}T00:00:00Z`) / 864e5;
function x(e, t) {
	let n = u(t) ? b(t) : 1e400, r = (e) => e.manifest.releaseDate ? Math.abs(b(e.manifest.releaseDate) - n) : 1e400;
	return [...e].sort((e, t) => r(e) - r(t) || (t.manifest.releaseDate ?? "").localeCompare(e.manifest.releaseDate ?? ""))[0];
}
async function S(e, t) {
	if (!e.versionString) return {
		kind: "unknown",
		reason: "no-version"
	};
	let n = await t.index(), i = [], a = null;
	for (let o of n.releases) {
		let n = await t.manifest(o.manifest);
		i.push(n);
		for (let i of n.entries) if (i.embeddedVersion === e.versionString && v(e.flash, await t.hexImage(i, n))) {
			if (i.layout) {
				let e = await t.layout(n, i.layout);
				if (!e.combined) return {
					kind: "matched",
					evidence: r(e),
					entry: i,
					manifest: n,
					layout: e
				};
			}
			a ??= {
				entry: i,
				manifest: n
			};
		}
	}
	return await C(e, t, i) || (a ? {
		kind: "unknown",
		reason: "no-layout",
		...a
	} : {
		kind: "unknown",
		reason: "no-match"
	});
}
async function C(e, t, r) {
	let i = e.versionString ? _(e.versionString) : null;
	if (!i || !e.mcu) return null;
	let a = [...r];
	for (let e of (await t.layoutIndex()).releases) a.push(await t.manifest(e.manifest));
	let o = /* @__PURE__ */ new Map(), s = [];
	for (let r of a) for (let a of r.entries) {
		if (a.modelNumber !== i.modelNumber || a.mcu !== e.mcu || !a.layout) continue;
		let c = await t.layout(r, a.layout);
		if (c.combined) continue;
		let l = o.get(c.defaults);
		l === void 0 && o.set(c.defaults, l = n(e.flash, c.defaults).kind === "once"), l && s.push({
			entry: a,
			manifest: r,
			layout: c
		});
	}
	return s.length ? s.every((e) => y(e.layout, s[0].layout)) ? {
		kind: "matched",
		evidence: "defaults",
		...x(s, i.buildDate)
	} : {
		kind: "unknown",
		reason: "ambiguous"
	} : null;
}
// ../ext/anduril-webflasher/node_modules/fflate/esm/browser.js
var w = Uint8Array, T = Uint16Array, ee = Int32Array, te = new w([
	0,
	0,
	0,
	0,
	0,
	0,
	0,
	0,
	1,
	1,
	1,
	1,
	2,
	2,
	2,
	2,
	3,
	3,
	3,
	3,
	4,
	4,
	4,
	4,
	5,
	5,
	5,
	5,
	0,
	0,
	0,
	0
]), ne = new w([
	0,
	0,
	0,
	0,
	1,
	1,
	2,
	2,
	3,
	3,
	4,
	4,
	5,
	5,
	6,
	6,
	7,
	7,
	8,
	8,
	9,
	9,
	10,
	10,
	11,
	11,
	12,
	12,
	13,
	13,
	0,
	0
]), re = new w([
	16,
	17,
	18,
	0,
	8,
	7,
	9,
	6,
	10,
	5,
	11,
	4,
	12,
	3,
	13,
	2,
	14,
	1,
	15
]), E = function(e, t) {
	for (var n = new T(31), r = 0; r < 31; ++r) n[r] = t += 1 << e[r - 1];
	for (var i = new ee(n[30]), r = 1; r < 30; ++r) for (var a = n[r]; a < n[r + 1]; ++a) i[a] = a - n[r] << 5 | r;
	return {
		b: n,
		r: i
	};
}, D = E(te, 2), O = D.b, ie = D.r;
O[28] = 258, ie[258] = 28;
var k = E(ne, 0);
k.b;
for (var ae = k.r, A = new T(32768), j = 0; j < 32768; ++j) {
	var M = (j & 43690) >> 1 | (j & 21845) << 1;
	M = (M & 52428) >> 2 | (M & 13107) << 2, M = (M & 61680) >> 4 | (M & 3855) << 4, A[j] = ((M & 65280) >> 8 | (M & 255) << 8) >> 1;
}
for (var N = (function(e, t, n) {
	for (var r = e.length, i = 0, a = new T(t); i < r; ++i) e[i] && ++a[e[i] - 1];
	var o = new T(t);
	for (i = 1; i < t; ++i) o[i] = o[i - 1] + a[i - 1] << 1;
	var s;
	if (n) {
		s = new T(1 << t);
		var c = 15 - t;
		for (i = 0; i < r; ++i) if (e[i]) for (var l = i << 4 | e[i], u = t - e[i], d = o[e[i] - 1]++ << u, f = d | (1 << u) - 1; d <= f; ++d) s[A[d] >> c] = l;
	} else for (s = new T(r), i = 0; i < r; ++i) e[i] && (s[i] = A[o[e[i] - 1]++] >> 15 - e[i]);
	return s;
}), P = new w(288), j = 0; j < 144; ++j) P[j] = 8;
for (var j = 144; j < 256; ++j) P[j] = 9;
for (var j = 256; j < 280; ++j) P[j] = 7;
for (var j = 280; j < 288; ++j) P[j] = 8;
for (var F = new w(32), j = 0; j < 32; ++j) F[j] = 5;
var oe = /*#__PURE__*/ N(P, 9, 0), se = /*#__PURE__*/ N(F, 5, 0), ce = function(e) {
	return (e + 7) / 8 | 0;
}, le = function(e, t, n) {
	return (t == null || t < 0) && (t = 0), (n == null || n > e.length) && (n = e.length), new w(e.subarray(t, n));
}, I = [
	"unexpected EOF",
	"invalid block type",
	"invalid length/literal",
	"invalid distance",
	"stream finished",
	"no stream handler",
	,
	"no callback",
	"invalid UTF-8 data",
	"invalid extra field",
	"date not in range 1980-2099",
	"filename too long",
	"stream finishing",
	"invalid zip data",
	"comment too long"
], L = function(e, t, n) {
	var r = Error(t || I[e]);
	if (r.code = e, Error.captureStackTrace && Error.captureStackTrace(r, L), !n) throw r;
	return r;
}, R = function(e, t, n) {
	n <<= t & 7;
	var r = t / 8 | 0;
	e[r] |= n, e[r + 1] |= n >> 8;
}, ue = function(e, t, n) {
	n <<= t & 7;
	var r = t / 8 | 0;
	e[r] |= n, e[r + 1] |= n >> 8, e[r + 2] |= n >> 16;
}, z = function(e, t) {
	for (var n = [], r = 0; r < e.length; ++r) e[r] && n.push({
		s: r,
		f: e[r]
	});
	var i = n.length, a = n.slice();
	if (i <= 1) {
		var o = i && n[0].s, s = new w(o + 1);
		return s[o] = 1, {
			t: s,
			l: 1
		};
	}
	n.sort(function(e, t) {
		return e.f - t.f;
	}), n.push({
		s: -1,
		f: 25001
	});
	var c = n[0], l = n[1], u = 0, d = 1, f = 2;
	for (n[0] = {
		s: -1,
		f: c.f + l.f,
		l: c,
		r: l
	}; d != i - 1;) c = n[n[u].f < n[f].f ? u++ : f++], l = n[u != d && n[u].f < n[f].f ? u++ : f++], n[d++] = {
		s: -1,
		f: c.f + l.f,
		l: c,
		r: l
	};
	for (var p = a[0].s, r = 1; r < i; ++r) a[r].s > p && (p = a[r].s);
	var m = new T(p + 1), h = B(n[d - 1], m, 0);
	if (h > t) {
		var r = 0, g = 0, _ = h - t, v = 1 << _;
		for (a.sort(function(e, t) {
			return m[t.s] - m[e.s] || e.f - t.f;
		}); r < i; ++r) {
			var y = a[r].s;
			if (m[y] > t) g += v - (1 << h - m[y]), m[y] = t;
			else break;
		}
		for (g >>= _; g > 0;) {
			var b = a[r].s;
			m[b] < t ? g -= 1 << t - m[b]++ - 1 : ++r;
		}
		for (; r >= 0 && g; --r) {
			var x = a[r].s;
			m[x] == t && (--m[x], ++g);
		}
		h = t;
	}
	return {
		t: new w(m),
		l: h
	};
}, B = function(e, t, n) {
	return e.s == -1 ? Math.max(B(e.l, t, n + 1), B(e.r, t, n + 1)) : t[e.s] = n;
}, de = function(e) {
	for (var t = e.length; t && !e[--t];);
	for (var n = new T(++t), r = 0, i = e[0], a = 1, o = function(e) {
		n[r++] = e;
	}, s = 1; s <= t; ++s) if (e[s] == i && s != t) ++a;
	else {
		if (!i && a > 2) {
			for (; a > 138; a -= 138) o(32754);
			a > 2 && (o(a > 10 ? a - 11 << 5 | 28690 : a - 3 << 5 | 12305), a = 0);
		} else if (a > 3) {
			for (o(i), --a; a > 6; a -= 6) o(8304);
			a > 2 && (o(a - 3 << 5 | 8208), a = 0);
		}
		for (; a--;) o(i);
		a = 1, i = e[s];
	}
	return {
		c: n.subarray(0, r),
		n: t
	};
}, V = function(e, t) {
	for (var n = 0, r = 0; r < t.length; ++r) n += e[r] * t[r];
	return n;
}, fe = function(e, t, n) {
	var r = n.length, i = ce(t + 2);
	e[i] = r, e[i + 1] = r >> 8, e[i + 2] = e[i] ^ 255, e[i + 3] = e[i + 1] ^ 255;
	for (var a = 0; a < r; ++a) e[i + a + 4] = n[a];
	return (i + 4 + r) * 8;
}, H = function(e, t, n, r, i, a, o, s, c, l, u) {
	R(t, u++, n), ++i[256];
	for (var d = z(i, 15), f = d.t, p = d.l, m = z(a, 15), h = m.t, g = m.l, _ = de(f), v = _.c, y = _.n, b = de(h), x = b.c, S = b.n, C = new T(19), w = 0; w < v.length; ++w) ++C[v[w] & 31];
	for (var w = 0; w < x.length; ++w) ++C[x[w] & 31];
	for (var ee = z(C, 7), E = ee.t, D = ee.l, O = 19; O > 4 && !E[re[O - 1]]; --O);
	var ie = l + 5 << 3, k = V(i, P) + V(a, F) + o, ae = V(i, f) + V(a, h) + o + 14 + 3 * O + V(C, E) + 2 * C[16] + 3 * C[17] + 7 * C[18];
	if (c >= 0 && ie <= k && ie <= ae) return fe(t, u, e.subarray(c, c + l));
	var A, j, M, ce;
	if (R(t, u, 1 + (ae < k)), u += 2, ae < k) {
		A = N(f, p, 0), j = f, M = N(h, g, 0), ce = h;
		var le = N(E, D, 0);
		R(t, u, y - 257), R(t, u + 5, S - 1), R(t, u + 10, O - 4), u += 14;
		for (var w = 0; w < O; ++w) R(t, u + 3 * w, E[re[w]]);
		u += 3 * O;
		for (var I = [v, x], L = 0; L < 2; ++L) for (var B = I[L], w = 0; w < B.length; ++w) {
			var H = B[w] & 31;
			R(t, u, le[H]), u += E[H], H > 15 && (R(t, u, B[w] >> 5 & 127), u += B[w] >> 12);
		}
	} else A = oe, j = P, M = se, ce = F;
	for (var w = 0; w < s; ++w) {
		var U = r[w];
		if (U > 255) {
			var H = U >> 18 & 31;
			ue(t, u, A[H + 257]), u += j[H + 257], H > 7 && (R(t, u, U >> 23 & 31), u += te[H]);
			var pe = U & 31;
			ue(t, u, M[pe]), u += ce[pe], pe > 3 && (ue(t, u, U >> 5 & 8191), u += ne[pe]);
		} else ue(t, u, A[U]), u += j[U];
	}
	return ue(t, u, A[256]), u + j[256];
}, U = /*#__PURE__*/ new ee([
	65540,
	131080,
	131088,
	131104,
	262176,
	1048704,
	1048832,
	2114560,
	2117632
]), pe = /*#__PURE__*/ new w(0), me = function(e, t, n, r, i, a) {
	var o = a.z == null ? e.length : a.z, s = new w(r + o + 5 * (1 + Math.ceil(o / 7e3)) + i), c = s.subarray(r, s.length - i), l = a.l, u = (a.r || 0) & 7, d = a.w || 0;
	if (t) {
		u && (c[0] = a.r >> 3);
		for (var f = U[t - 1], p = f >> 13, m = f & 8191, h = (1 << n) - 1, g = a.p || new T(32768), _ = a.h || new T(h + 1), v = Math.ceil(n / 3), y = 2 * v, b = function(t) {
			return (e[t] ^ e[t + 1] << v ^ e[t + 2] << y) & h;
		}, x = new ee(25e3), S = new T(288), C = new T(32), re = 0, E = 0, D = a.i || 0, O = 0, k = d; D + 2 < o; ++D) {
			var A = b(D), j = D & 32767, M = _[A];
			if (g[j] = M, _[A] = j, d <= D) {
				var N = o - D;
				if ((re > 7e3 || O > 24576) && (N > 423 || !l)) {
					u = H(e, c, 0, x, S, C, E, O, k, D - k, u), O = re = E = 0, k = D;
					for (var P = 0; P < 286; ++P) S[P] = 0;
					for (var P = 0; P < 30; ++P) C[P] = 0;
				}
				var F = 2, oe = 0, se = m, I = j - M & 32767;
				if (N > 2 && A == b(D - I)) for (var L = Math.min(p, N) - 1, R = Math.min(32767, D), ue = Math.min(258, N); I <= R && --se && j != M;) {
					if (e[D + F] == e[D + F - I]) {
						for (var z = 0; z < ue && e[D + z] == e[D + z - I]; ++z);
						if (z > F) {
							if (F = z, oe = I, z > L) break;
							for (var B = Math.min(I, z - 2), de = 0, P = 0; P < B; ++P) {
								var V = D - I + P & 32767, pe = V - g[V] & 32767;
								pe > de && (de = pe, M = V);
							}
						}
					}
					j = M, M = g[j], I += j - M & 32767;
				}
				if (oe) {
					x[O++] = 268435456 | ie[F] << 18 | ae[oe];
					var me = ie[F] & 31, he = ae[oe] & 31;
					E += te[me] + ne[he], ++S[257 + me], ++C[he], d = D + F, ++re;
				} else x[O++] = e[D], ++S[e[D]];
			}
		}
		for (D = Math.max(D, d); D < o; ++D) x[O++] = e[D], ++S[e[D]];
		u = H(e, c, l, x, S, C, E, O, k, D - k, u), l || (a.r = u & 7 | c[u / 8 | 0] << 3, u -= 7, a.h = _, a.p = g, a.i = D);
	} else {
		for (var ge = Math.max(o, d + l), D = d; D < ge; D += 65535) {
			var _e = D + 65535;
			_e >= o && (c[u / 8 | 0] = l, _e = o), u = fe(c, u + 1, e.subarray(D, _e));
		}
		a.i = o;
	}
	return le(s, 0, r + ce(u) + i);
}, he = /*#__PURE__*/ (function() {
	for (var e = /* @__PURE__ */ new Int32Array(256), t = 0; t < 256; ++t) {
		for (var n = t, r = 9; --r;) n = (n & 1 && -306674912) ^ n >>> 1;
		e[t] = n;
	}
	return e;
})(), ge = function() {
	var e = -1;
	return {
		p: function(t) {
			for (var n = e, r = 0; r < t.length; ++r) n = he[n & 255 ^ t[r]] ^ n >>> 8;
			e = n;
		},
		d: function() {
			return ~e;
		}
	};
}, _e = function(e, t, n, r, i) {
	if (!i && (i = { l: 1 }, t.dictionary)) {
		var a = t.dictionary.subarray(-32768), o = new w(a.length + e.length);
		o.set(a), o.set(e, a.length), e = o, i.w = a.length;
	}
	return me(e, t.level == null ? 6 : t.level, t.mem == null ? i.l ? Math.ceil(Math.max(8, Math.min(13, Math.log(e.length))) * 1.5) : 20 : 12 + t.mem, n, r, i);
}, ve = function(e, t) {
	var n = {};
	for (var r in e) n[r] = e[r];
	for (var r in t) n[r] = t[r];
	return n;
}, W = function(e, t, n) {
	for (; n; ++t) e[t] = n, n >>>= 8;
}, G = function(e, t, n) {
	for (; n; ++t) n -= e[t] = n % 256, n /= 256;
};
function ye(e, t) {
	return _e(e, t || {}, 0, 0);
}
var be = function(e, t, n, r) {
	for (var i in e) {
		var a = e[i], o = t + i, s = r;
		Array.isArray(a) && (s = ve(r, a[1]), a = a[0]), ArrayBuffer.isView(a) ? n[o] = [a, s] : (n[o += "/"] = [new w(0), s], be(a, o, n, r));
	}
}, xe = typeof TextEncoder < "u" && /*#__PURE__*/ new TextEncoder(), Se = typeof TextDecoder < "u" && /*#__PURE__*/ new TextDecoder();
try {
	Se.decode(pe, { stream: !0 });
} catch {}
function Ce(e, t) {
	if (t) {
		for (var n = new w(e.length), r = 0; r < e.length; ++r) n[r] = e.charCodeAt(r);
		return n;
	}
	if (xe) return xe.encode(e);
	for (var i = e.length, a = new w(e.length + (e.length >> 1)), o = 0, s = function(e) {
		a[o++] = e;
	}, r = 0; r < i; ++r) {
		if (o + 5 > a.length) {
			var c = new w(o + 8 + (i - r << 1));
			c.set(a), a = c;
		}
		var l = e.charCodeAt(r);
		l < 128 || t ? s(l) : l < 2048 ? (s(192 | l >> 6), s(128 | l & 63)) : l > 55295 && l < 57344 ? (l = 65536 + ((l & 1023) << 10) | e.charCodeAt(++r) & 1023, s(240 | l >> 18), s(128 | l >> 12 & 63), s(128 | l >> 6 & 63), s(128 | l & 63)) : (s(224 | l >> 12), s(128 | l >> 6 & 63), s(128 | l & 63));
	}
	return le(a, 0, o);
}
var we = function(e) {
	var t = 0;
	if (e) for (var n in e) {
		var r = e[n].length;
		t += r + 4;
	}
	return t > 65535 && L(9), t;
}, Te = function(e, t, n) {
	return Math.max(e, t, n) > 0xffffffff ? n < 0 ? 20 : 28 : 0;
}, Ee = function(e, t, n, r, i, a, o, s) {
	var c = r.length, l = s && s.length, u = n.extra, d = n.size;
	u && u[1] && L(9), W(e, t, o >= 0 ? 33639248 : 67324752), t += 4, o >= 0 && (e[t++] = 20, e[t++] = n.os), e[t] = 20, t += 2, e[t++] = n.flag << 1 | (a < 0 && 8), e[t++] = i && 8, e[t++] = n.compression, e[t++] = n.compression >> 8;
	var f = new Date(n.mtime == null ? Date.now() : n.mtime), p = f.getFullYear() - 1980;
	if ((p < 0 || p > 119) && L(10), W(e, t, p << 25 | f.getMonth() + 1 << 21 | f.getDate() << 16 | f.getHours() << 11 | f.getMinutes() << 5 | f.getSeconds() >> 1), t += 4, a >= 0) {
		var m = Te(d, a, o);
		if (m) {
			var h = new w(m - 4);
			u = ve(u || {}, { 1: h }), G(h, 0, d), G(h, 8, a), o >= 0 && (G(h, 16, o), o = 0xffffffff), d = a = 0xffffffff;
		}
		W(e, t, n.crc), W(e, t + 4, a), W(e, t + 8, d);
	}
	for (var g in W(e, t + 12, c), W(e, t + 14, we(u)), t += 16, o >= 0 && (W(e, t, l), W(e, t + 6, n.attrs), W(e, t + 10, o), t += 14), e.set(r, t), t += c, u) {
		var _ = u[g], v = _.length;
		W(e, t, +g), W(e, t + 2, v), e.set(_, t + 4), t += 4 + v;
	}
	return l && (e.set(s, t), t += l), t;
}, De = function(e, t) {
	return e > 65535 || t > 0xffffffff ? 98 : 22;
}, Oe = function(e, t, n, r, i, a) {
	(r > 65535 || a > 0xffffffff) && (W(e, t, 0x6064b50), e[t + 4] = 44, e[t + 12] = e[t + 14] = 45, G(e, t + 24, r), G(e, t + 32, r), G(e, t + 40, i), G(e, t + 48, a), W(e, t + 56, 0x7064b50), G(e, t + 64, t + n), e[t + 72] = 1, r = 65535, i = a = 0xffffffff, t += 76), W(e, t, 0x6054b50), W(e, t + 8, r), W(e, t + 10, r), W(e, t + 12, i), W(e, t + 16, a);
};
function ke(e, t) {
	t ||= {};
	var n = Object.create(null), r = [];
	be(e, "", n, t);
	var i = 0, a = 0;
	for (var o in n) {
		var s = n[o], c = s[0], l = s[1], u = l.level == 0 ? 0 : 8, d = Ce(o), f = d.length, p = l.comment, m = p && Ce(p), h = m ? m.length : 0, g = we(l.extra);
		f > 65535 && L(11), h > 65535 && L(15);
		var _ = u ? ye(c, l) : c, v = _.length, y = ge();
		y.p(c), r.push(ve(l, {
			size: c.length,
			crc: y.d(),
			c: _,
			f: d,
			m,
			u: f != o.length || m && p.length != h,
			o: i,
			compression: u
		}));
		var b = 30 + f + g + Te(c.length, v, -1) + v;
		a += b + 46 + f + g + Te(c.length, v, i) + h, i += b;
	}
	for (var x = new w(a + De(r.length, i)), S = i, C = a - i, T = 0; T < r.length; ++T) {
		var d = r[T];
		x.set(d.c, Ee(x, d.o, d, d.f, d.u, d.c.length, -1)), i = Ee(x, i, d, d.f, d.u, d.c.length, d.o, d.m);
	}
	return Oe(x, i, 0, r.length, C, S), x;
}
// src/lib/hash.ts
async function Ae(e) {
	let t = typeof e == "string" ? new TextEncoder().encode(e) : e, n = globalThis.crypto?.subtle;
	return [...n ? new Uint8Array(await n.digest("SHA-256", t)) : Me(t)].map((e) => e.toString(16).padStart(2, "0")).join("");
}
var je = new Uint32Array([
	0x428a2f98,
	0x71374491,
	0xb5c0fbcf,
	0xe9b5dba5,
	961987163,
	0x59f111f1,
	0x923f82a4,
	0xab1c5ed5,
	0xd807aa98,
	310598401,
	607225278,
	0x550c7dc3,
	0x72be5d74,
	0x80deb1fe,
	0x9bdc06a7,
	0xc19bf174,
	0xe49b69c1,
	0xefbe4786,
	0xfc19dc6,
	604807628,
	770255983,
	0x4a7484aa,
	0x5cb0a9dc,
	0x76f988da,
	0x983e5152,
	0xa831c66d,
	0xb00327c8,
	0xbf597fc7,
	0xc6e00bf3,
	0xd5a79147,
	0x6ca6351,
	338241895,
	666307205,
	773529912,
	0x4d2c6dfc,
	0x53380d13,
	0x650a7354,
	0x766a0abb,
	0x81c2c92e,
	0x92722c85,
	0xa2bfe8a1,
	0xa81a664b,
	0xc24b8b70,
	0xc76c51a3,
	0xd192e819,
	0xd6990624,
	0xf40e3585,
	275423344,
	430227734,
	506948616,
	659060556,
	883997877,
	958139571,
	0x4ed8aa4a,
	0x5b9cca4f,
	0x682e6ff3,
	0x748f82ee,
	0x78a5636f,
	0x84c87814,
	0x8cc70208,
	0x90befffa,
	0xa4506ceb,
	0xbef9a3f7,
	0xc67178f2
]);
function Me(e) {
	let t = e.length, n = new Uint8Array(t + 9 + 63 >> 6 << 6);
	n.set(e), n[t] = 128;
	let r = new DataView(n.buffer);
	r.setUint32(n.length - 8, Math.floor(t / 536870912)), r.setUint32(n.length - 4, t << 3 >>> 0);
	let i = new Uint32Array([
		0x6a09e667,
		0xbb67ae85,
		0x3c6ef372,
		0xa54ff53a,
		0x510e527f,
		0x9b05688c,
		528734635,
		0x5be0cd19
	]), a = /* @__PURE__ */ new Uint32Array(64), o = (e, t) => e >>> t | e << 32 - t;
	for (let e = 0; e < n.length; e += 64) {
		for (let t = 0; t < 16; t++) a[t] = r.getUint32(e + t * 4);
		for (let e = 16; e < 64; e++) {
			let t = o(a[e - 15], 7) ^ o(a[e - 15], 18) ^ a[e - 15] >>> 3, n = o(a[e - 2], 17) ^ o(a[e - 2], 19) ^ a[e - 2] >>> 10;
			a[e] = a[e - 16] + t + a[e - 7] + n >>> 0;
		}
		let [t, n, s, c, l, u, d, f] = i;
		for (let e = 0; e < 64; e++) {
			let r = f + (o(l, 6) ^ o(l, 11) ^ o(l, 25)) + (l & u ^ ~l & d) + je[e] + a[e] >>> 0, i = (o(t, 2) ^ o(t, 13) ^ o(t, 22)) + (t & n ^ t & s ^ n & s) >>> 0;
			f = d, d = u, u = l, l = c + r >>> 0, c = s, s = n, n = t, t = r + i >>> 0;
		}
		i[0] += t, i[1] += n, i[2] += s, i[3] += c, i[4] += l, i[5] += u, i[6] += d, i[7] += f;
	}
	let s = /* @__PURE__ */ new Uint8Array(32), c = new DataView(s.buffer);
	return i.forEach((e, t) => c.setUint32(t * 4, e)), s;
}
// src/lib/ihex.ts
function Ne(e) {
	return e.toString(16).toUpperCase().padStart(2, "0");
}
function Pe(e, t, n) {
	let r = n.length + (t >> 8 & 255) + (t & 255) + e, i = "";
	for (let e = 0; e < n.length; e++) r += n[e], i += Ne(n[e]);
	let a = -r & 255;
	return `:${Ne(n.length)}${Ne(t >> 8 & 255)}${Ne(t & 255)}${Ne(e)}${i}${Ne(a)}`;
}
function Fe(e, t = 0, n = 16) {
	let r = [], i = 0, a = 0;
	for (; a < e.length;) {
		let o = t + a, s = o >>> 16;
		s !== i && (r.push(Pe(4, 0, [s >> 8 & 255, s & 255])), i = s);
		let c = 65536 - (o & 65535), l = Math.min(n, e.length - a, c);
		r.push(Pe(0, o & 65535, e.subarray(a, a + l))), a += l;
	}
	return r.push(":00000001FF"), r.join("\n") + "\n";
}
function Ie(e) {
	let t = /* @__PURE__ */ new Map(), n = 0, r = !1, i = e.split(/\r?\n/);
	for (let e = 0; e < i.length; e++) {
		let a = i[e].trim();
		if (a === "") continue;
		if (!a.startsWith(":") || a.length < 11 || a.length % 2 == 0) throw Error(`Invalid Intel HEX record on line ${e + 1}`);
		let o = [];
		for (let t = 1; t < a.length; t += 2) {
			let n = parseInt(a.slice(t, t + 2), 16);
			if (Number.isNaN(n)) throw Error(`Invalid hex digits on line ${e + 1}`);
			o.push(n);
		}
		let s = o[0];
		if (o.length !== s + 5) throw Error(`Wrong record length on line ${e + 1}`);
		if (o.reduce((e, t) => e + t, 0) & 255) throw Error(`Bad checksum on line ${e + 1}`);
		let c = o[1] << 8 | o[2], l = o[3], u = o.slice(4, 4 + s);
		if (l === 0) for (let e = 0; e < s; e++) t.set(n + c + e, u[e]);
		else if (l === 1) {
			r = !0;
			break;
		} else l === 2 ? n = (u[0] << 8 | u[1]) << 4 : l === 4 && (n = (u[0] << 8 | u[1]) * 65536);
	}
	if (!r) throw Error("Intel HEX file has no end-of-file record");
	return t;
}
function Le(e) {
	let t = Ie(e);
	if (t.size === 0) return {
		address: 0,
		data: /* @__PURE__ */ new Uint8Array()
	};
	let n = 1e400, r = -1e400;
	for (let e of t.keys()) e < n && (n = e), e > r && (r = e);
	let i = new Uint8Array(r - n + 1).fill(255);
	for (let [e, r] of t) i[e - n] = r;
	return {
		address: n,
		data: i
	};
}
// src/lib/backup.ts
var Re = [
	"flash",
	"eeprom",
	"fuses",
	"userrow",
	"lock"
], ze = "anduril-webflasher";
function Be(e) {
	return Re.filter((t) => e[t] !== void 0);
}
var Ve = (e) => String(e).padStart(2, "0");
function He(e) {
	return `${e.getFullYear()}${Ve(e.getMonth() + 1)}${Ve(e.getDate())}-${Ve(e.getHours())}${Ve(e.getMinutes())}${Ve(e.getSeconds())}`;
}
var Ue = (e) => e.trim().replace(/[^0-9A-Za-z.-]+/g, "_");
function We(e, t) {
	return `${Ue(e.chipName?.trim() ? e.chipName : e.modelNumber ?? (e.flashEmpty ? "empty" : "unknown"))}_${Ue(e.mcu)}_${He(t)}`;
}
function Ge(e, t = {}) {
	return `${We({
		...e,
		chipName: t.chipName
	}, t.lastSeen ?? e.createdAt)}.zip`;
}
function Ke(e, t = {}) {
	return {
		tool: ze,
		format: 2,
		createdAt: e.createdAt.toISOString(),
		firstSeen: (t.firstSeen ?? e.createdAt).toISOString(),
		lastSeen: (t.lastSeen ?? e.createdAt).toISOString(),
		mcu: e.mcu,
		signature: e.signature,
		serial: e.serial,
		chipName: t.chipName?.trim() || null,
		modelNumber: e.modelNumber,
		versionString: e.versionString,
		flashEmpty: e.flashEmpty,
		...t.contentId ? { contentId: t.contentId } : {},
		sections: Object.fromEntries(Be(e.sections).map((t) => [t, {
			file: `${t}.hex`,
			deviceAddress: `0x${e.sections[t].address.toString(16)}`,
			size: e.sections[t].data.length,
			sha256: e.sections[t].sha256
		}]))
	};
}
function qe(e, t = {}, n = "") {
	let r = {};
	for (let t of Be(e.sections)) r[`${n}${t}.hex`] = Ce(Fe(e.sections[t].data, 0));
	return r[`${n}backup.json`] = Ce(JSON.stringify(Ke(e, t), null, 2) + "\n"), r;
}
function Je(e, t = {}) {
	let n = t.lastSeen ?? e.createdAt;
	return {
		name: Ge(e, t),
		bytes: ke(qe(e, t), { mtime: n })
	};
}
// src/lib/settings.ts
var Ye = {
	u8: [0, 255],
	i8: [-128, 127],
	u16: [0, 65535]
}, Xe = {
	u8: 1,
	i8: 1,
	u16: 2
};
function Ze(e) {
	return Ye[e];
}
function Qe(e, t) {
	return e.count === 1 ? e.name : `${e.name}[${t}]`;
}
function $e(e) {
	let t = new Uint8Array(e.size);
	for (let n = 0; n < e.size; n++) t[n] = parseInt(e.defaults.slice(n * 2, n * 2 + 2), 16);
	return t;
}
function et(e, t, n) {
	return n === "u16" ? e[t] | e[t + 1] << 8 : n === "i8" && e[t] >= 128 ? e[t] - 256 : e[t];
}
function tt(e, t, n, r) {
	n === "u16" ? (e[t] = r & 255, e[t + 1] = r >> 8 & 255) : e[t] = r & 255;
}
function nt(e, t) {
	return e.fields.map((e) => Array.from({ length: e.count }, (n, r) => et(t, e.offset + r * Xe[e.type], e.type)));
}
function rt(e, t) {
	let n = new Uint8Array(e.size);
	return e.fields.forEach((e, r) => {
		for (let i = 0; i < e.count; i++) tt(n, e.offset + i * Xe[e.type], e.type, t[r][i]);
	}), n;
}
function it(e, t) {
	return t[e.eepStart] === e.marker;
}
function at(e, t) {
	let n = it(e, t);
	return {
		saved: n,
		values: nt(e, n ? t.subarray(e.eepStart + 1, e.eepStart + 1 + e.size) : $e(e))
	};
}
function ot(e, t, n) {
	let r = [];
	return e.fields.forEach((e, i) => {
		for (let a = 0; a < e.count; a++) t[i][a] !== n[i][a] && r.push({
			field: e,
			index: a,
			label: Qe(e, a),
			old: t[i][a],
			new: n[i][a]
		});
	}), r;
}
function st(e, t, n) {
	let r = [], i = 0;
	for (; i < t.length;) {
		let a = e + i, o = n - a % n, s = Math.min(o, t.length - i);
		r.push({
			offset: a,
			bytes: t.slice(i, i + s)
		}), i += s;
	}
	return r;
}
function ct(e, t, n, r) {
	if (e.combined) throw Error("the combined settings layout is never written to a light");
	let i = rt(e, n), a = new Uint8Array(e.size + 1);
	a[0] = e.marker, a.set(i, 1);
	let o = e.eepStart + 1, { saved: s, values: c } = at(e, t);
	if (ot(e, c, n).length === 0) return {
		image: a,
		steps: []
	};
	if (!s) return {
		image: a,
		steps: [...st(o, i, r), {
			offset: e.eepStart,
			bytes: Uint8Array.of(e.marker)
		}]
	};
	let l = [], u = 0;
	for (; u < e.size;) {
		if (i[u] === t[o + u]) {
			u++;
			continue;
		}
		let n = u;
		for (; n < e.size && i[n] !== t[o + n];) n++;
		l.push(...st(o + u, i.slice(u, n), r)), u = n;
	}
	return {
		image: a,
		steps: l
	};
}
function lt(e, t, n) {
	let r = n.subarray(e.eepStart, e.eepStart + t.length);
	if (r[0] !== t[0]) return "marker";
	for (let n = 1; n < t.length; n++) {
		if (r[n] === t[n]) continue;
		let i = n - 1;
		for (let t of e.fields) {
			let e = Xe[t.type];
			if (i >= t.offset && i < t.offset + e * t.count) return Qe(t, Math.floor((i - t.offset) / e));
		}
		return `byte ${i}`;
	}
	return null;
}
// src/lib/semantics.ts
var ut = (...e) => ({
	kind: "choice",
	options: e.map(([e, t, n]) => ({
		value: e,
		key: t,
		label: n
	}))
}), dt = [
	"smooth ramp",
	"stepped ramp",
	"Simple UI ramp"
], ft = ut([
	0,
	"ceiling",
	"ceiling only, no turbo"
], [
	1,
	"turbo",
	"turbo (Anduril 1 style)"
], [
	2,
	"ceiling_then_turbo",
	"ceiling, turbo from ceiling (Anduril 2 style)"
]), pt = " Only used when “Aux LEDs while on” turns them on; it also sets how bright the voltage shows after turning off. On the light you click N for “at N and above”.", mt = "Main LED level above which the aux LEDs light at low while on." + pt, ht = "Main LED level above which the aux LEDs light at high while on." + pt, gt = {
	ramp_style: {
		label: "Ramp style",
		group: "ramp",
		help: "Whether holding the button ramps smoothly or in steps.",
		kind: ut([
			0,
			"smooth",
			"smooth"
		], [
			1,
			"stepped",
			"stepped"
		])
	},
	ramp_floors: {
		label: "Floor",
		group: "ramp",
		help: "The lowest level of each ramp.",
		kind: { kind: "level" },
		elements: dt.map((e) => ({ label: e }))
	},
	ramp_ceils: {
		label: "Ceiling",
		group: "ramp",
		help: "The highest level of each ramp.",
		kind: { kind: "level" },
		elements: dt.map((e) => ({ label: e }))
	},
	ramp_stepss: {
		label: "Steps",
		group: "ramp",
		help: "Ramp speed of the smooth ramp, number of steps of the stepped ramps. With 1 step the stepped ramp sits halfway between floor and ceiling; up to 150 steps.",
		kind: {
			kind: "number",
			min: 1,
			max: "ramp",
			unit: "steps"
		},
		elements: [
			{
				label: "smooth ramp speed",
				kind: {
					kind: "number",
					min: 1,
					max: 255,
					specials: { 1: "full speed" },
					segments: !1
				},
				help: "1 is full speed (about 2.5 s from floor to ceiling), 2 half speed (about 5 s), and so on."
			},
			{ label: "stepped ramp" },
			{ label: "Simple UI ramp" }
		]
	},
	ramp_2c_style: {
		label: "Turbo style",
		group: "ramp",
		help: "Where 2C goes while on; momentary turbo (2H from off) uses it too.",
		kind: ft
	},
	dont_ramp_after_moon: {
		label: "Hold from off",
		group: "ramp",
		help: "Whether holding from off keeps ramping up after the floor.",
		kind: ut([
			0,
			"ramp_up",
			"ramps up after floor"
		], [
			1,
			"stay_at_moon",
			"stays at floor"
		])
	},
	manual_memory: {
		label: "Manual memory",
		group: "ramp",
		help: "The level the light turns on at; off means it uses the last level.",
		kind: {
			kind: "level",
			specials: { 0: "off (last level)" }
		}
	},
	manual_memory_timer: {
		label: "Manual memory timer",
		group: "ramp",
		help: "Only used when manual memory is on: 0 means always the manual memory level; N means the last level if the light was off for less than N minutes, else the manual memory level. Keep it at 36 minutes or less: above that the firmware’s count overflows and the timer fires far too early.",
		kind: {
			kind: "number",
			min: 0,
			max: 255,
			unit: "min",
			specials: { 0: "always" }
		},
		inactiveWhen: {
			field: "manual_memory",
			values: [0]
		}
	},
	smooth_steps_style: {
		label: "Smooth steps",
		group: "ramp",
		help: "Whether level changes fade instead of jumping.",
		kind: ut([
			0,
			"off",
			"off"
		], [
			1,
			"on",
			"on"
		])
	},
	jump_start_level: {
		label: "Jump start level",
		group: "ramp",
		help: "Level pulsed briefly when turning on at a lower level, to wake the driver. Usually 20 to 50; set on the light with 9H from off.",
		kind: {
			kind: "level",
			specials: { 0: "off" }
		},
		portable: !1
	},
	simple_ui_active: {
		label: "Interface",
		group: "simple",
		help: "Which interface is active. 10C from off switches to the Simple UI, 10H from off back to the full UI; a factory reset turns the Simple UI on.",
		kind: ut([
			0,
			"full",
			"full UI"
		], [
			1,
			"simple",
			"Simple UI"
		])
	},
	ramp_2c_style_simple: {
		label: "Turbo style in Simple UI",
		group: "simple",
		help: "Where 2C goes while on in the Simple UI; momentary turbo (2H from off) uses it too.",
		kind: ft
	},
	therm_ceil: {
		label: "Temperature limit",
		group: "thermal",
		help: "The light steps down above this temperature. Default 45 °C, at most 70 °C; on the light: temperature check, 7H, item 2.",
		kind: {
			kind: "number",
			min: 30,
			max: 70,
			unit: "°C"
		}
	},
	therm_cal_offset: {
		label: "Temperature calibration",
		group: "thermal",
		help: "Added to the sensor reading to get the real temperature. On the light: temperature check, 7H, item 1, then click the room temperature in °C. A factory reset at room temperature also calibrates it.",
		kind: {
			kind: "number",
			min: -128,
			max: 127,
			unit: "°C"
		},
		portable: !1
	},
	voltage_correction: {
		label: "Voltage correction",
		group: "voltage",
		help: "Corrects the battery voltage the light measures, in 0.01 V steps; 20 clicks means no correction. On the light: battery check, 7H, item 1.",
		kind: {
			kind: "number",
			min: 1,
			max: 40,
			unit: "V",
			display: {
				offset: 20,
				step: .01,
				digits: 2,
				signed: !0
			}
		},
		portable: !1
	},
	auxrgb_off_mode: {
		label: "RGB aux LEDs while off",
		group: "aux",
		help: "Pattern and colour of the aux LEDs when the light is off.",
		kind: {
			kind: "auxPacked",
			hi: {
				label: "pattern",
				fact: "auxPatterns"
			},
			lo: {
				label: "colour",
				fact: "auxColours"
			},
			offKey: "aux_off",
			format: "rgb"
		}
	},
	auxrgb_lockout_mode: {
		label: "RGB aux LEDs in lockout",
		group: "aux",
		help: "Pattern and colour of the aux LEDs when the light is locked.",
		kind: {
			kind: "auxPacked",
			hi: {
				label: "pattern",
				fact: "auxPatterns"
			},
			lo: {
				label: "colour",
				fact: "auxColours"
			},
			offKey: "aux_off",
			format: "rgb"
		}
	},
	aux1_mode: {
		label: "Single-colour aux LED",
		group: "aux",
		help: "Pattern of the single-colour aux LED (for example in the button) when off and in lockout.",
		kind: {
			kind: "auxPacked",
			hi: {
				label: "lockout",
				fact: "auxPatterns"
			},
			lo: {
				label: "off",
				fact: "auxPatterns"
			},
			format: "aux1"
		}
	},
	aux_while_on: {
		label: "Aux LEDs while on",
		group: "aux",
		help: "Whether the aux LEDs stay on while the main LEDs are on.",
		kind: ut([
			0,
			"none",
			"off"
		], [
			1,
			"aux1",
			"single-colour aux on"
		], [
			2,
			"rgb",
			"RGB aux on"
		], [
			3,
			"both",
			"all aux on"
		])
	},
	aux_low_ramp_level: {
		label: "Aux low while on",
		group: "aux",
		help: mt,
		kind: {
			kind: "level",
			min: 0,
			above: !0,
			specials: { 255: "never" }
		},
		inactiveWhen: {
			field: "aux_while_on",
			values: [0]
		}
	},
	aux_high_ramp_level: {
		label: "Aux high while on",
		group: "aux",
		help: ht,
		kind: {
			kind: "level",
			min: 0,
			above: !0,
			specials: { 255: "never" }
		},
		inactiveWhen: {
			field: "aux_while_on",
			values: [0]
		}
	},
	button_led_low_ramp_level: {
		label: "Aux low while on",
		group: "aux",
		help: mt,
		kind: {
			kind: "level",
			min: 0,
			above: !0,
			specials: { 255: "never" }
		},
		inactiveWhen: {
			field: "aux_while_on",
			values: [0]
		}
	},
	button_led_high_ramp_level: {
		label: "Aux high while on",
		group: "aux",
		help: ht,
		kind: {
			kind: "level",
			min: 0,
			above: !0,
			specials: { 255: "never" }
		},
		inactiveWhen: {
			field: "aux_while_on",
			values: [0]
		}
	},
	post_off_voltage: {
		label: "Voltage after off",
		group: "aux",
		help: "How long the aux LEDs show the battery voltage after turning off. Default 4 s; 0 turns it off.",
		kind: {
			kind: "number",
			min: 0,
			max: 255,
			unit: "s",
			specials: { 0: "off" }
		}
	},
	aw2016_level_lo: {
		label: "Aux low brightness",
		group: "aux",
		help: "Brightness of the aux “low” pattern. On the light: set that pattern while off, then 8H.",
		kind: { kind: "raw" },
		portable: !1
	},
	aw2016_level_hi: {
		label: "Aux high brightness",
		group: "aux",
		help: "Brightness of the aux “high” pattern. On the light: set that pattern while off, then 8H.",
		kind: { kind: "raw" },
		portable: !1
	},
	aw2016_level_on: {
		label: "Aux brightness as channel",
		group: "aux",
		help: "Brightness of the aux LEDs when they are the light source; set with 8H in an aux channel mode.",
		kind: { kind: "raw" },
		portable: !1
	},
	aw2016_level_povd: {
		label: "Aux brightness for voltage",
		group: "aux",
		help: "Brightness of the aux LEDs while they show the voltage after turning off.",
		kind: { kind: "raw" },
		portable: !1
	},
	rgb_led_off_mode: {
		label: "RGB aux LEDs while off",
		group: "aux",
		help: "Pattern × 16 + colour. Patterns: 0 off, 1 low, 2 high, 3 blinking. Colours: 0 red, 1 yellow, 2 green, 3 cyan, 4 blue, 5 purple, 6 white, 7 disco, 8 rainbow, 9 voltage.",
		kind: { kind: "raw" },
		portable: !1
	},
	rgb_led_lockout_mode: {
		label: "RGB aux LEDs in lockout",
		group: "aux",
		help: "Pattern × 16 + colour. Patterns: 0 off, 1 low, 2 high, 3 blinking. Colours: 0 red, 1 yellow, 2 green, 3 cyan, 4 blue, 5 purple, 6 white, 7 disco, 8 rainbow, 9 voltage.",
		kind: { kind: "raw" },
		portable: !1
	},
	indicator_led_mode: {
		label: "Single-colour aux LED",
		group: "aux",
		help: "Lockout mode × 4 + off mode. Modes: 0 off, 1 low, 2 high, 3 blinking.",
		kind: { kind: "raw" },
		portable: !1
	},
	channel_mode: {
		label: "Channel mode",
		group: "channels",
		help: "The channel mode the light uses now.",
		kind: {
			kind: "buildChoice",
			fact: "channelModes"
		}
	},
	channel_modes_enabled: {
		label: "Channel modes in rotation",
		group: "channels",
		help: "Which channel modes 3C cycles through. On the light: 9H while on, one blink per mode.",
		kind: { kind: "channelMask" }
	},
	manual_memory_channel_mode: {
		label: "Manual memory channel mode",
		group: "channels",
		help: "The channel mode restored with the manual memory level.",
		kind: {
			kind: "buildChoice",
			fact: "channelModes"
		}
	},
	blink_channel: {
		label: "Number blinks channel",
		group: "channels",
		help: "The channel mode used to blink out numbers; chosen with 3C in battery check.",
		kind: {
			kind: "buildChoice",
			fact: "channelModes"
		}
	},
	channel_mode_args: {
		label: "Tint",
		group: "channels",
		help: "Extra value per channel mode, such as the tint of a blend mode.",
		kind: {
			kind: "number",
			min: 0,
			max: 255
		},
		elementsFrom: "channelModes"
	},
	manual_memory_channel_args: {
		label: "Manual memory tint",
		group: "channels",
		help: "The tint each channel mode returns to with manual memory; 10C in ramp mode saves it together with the level and the channel mode.",
		kind: {
			kind: "number",
			min: 0,
			max: 255
		},
		elementsFrom: "channelModes"
	},
	tint_ramp_style: {
		label: "Tint ramp",
		group: "channels",
		help: "Whether tint ramps smoothly or in this many steps; 2 means only one channel at a time. Set on the light with 9H from off.",
		kind: {
			kind: "number",
			min: 0,
			max: 255,
			unit: "steps",
			specials: {
				0: "smooth",
				1: "middle only"
			}
		}
	},
	strobe_type: {
		label: "Strobe mode",
		group: "strobes",
		help: "The strobe mode 3H from off goes to: the one used last. Tactical slots set to a strobe use it too.",
		kind: {
			kind: "buildChoice",
			fact: "strobeModes"
		}
	},
	strobe_channels: {
		label: "Channel",
		group: "strobes",
		help: "The channel mode each strobe mode uses; chosen with 3C inside that strobe mode.",
		kind: {
			kind: "buildChoice",
			fact: "channelModes"
		},
		elementsFrom: "strobeModes"
	},
	strobe_delays: {
		label: "Strobe speed",
		group: "strobes",
		help: "Time between flashes; lower is faster.",
		kind: {
			kind: "number",
			min: 8,
			max: 254,
			unit: "ms"
		},
		elements: [{ label: "party strobe" }, { label: "tactical strobe" }]
	},
	bike_flasher_brightness: {
		label: "Bike flasher level",
		group: "strobes",
		help: "Brightness of the bike flasher.",
		kind: {
			kind: "level",
			min: 2,
			max: 120
		}
	},
	beacon_seconds: {
		label: "Beacon interval",
		group: "strobes",
		help: "Time between beacon flashes. On the light: hold 1H in beacon mode for that many seconds.",
		kind: {
			kind: "number",
			min: 1,
			max: 255,
			unit: "s"
		}
	},
	autolock_time: {
		label: "Auto lock",
		group: "lockout",
		help: "The light locks itself after this long off. On the light: 10H in lockout.",
		kind: {
			kind: "number",
			min: 0,
			max: 255,
			unit: "min",
			specials: { 0: "off" }
		}
	},
	tactical_levels: {
		label: "Tactical slot",
		group: "tactical",
		help: "What 1H, 2H or 3H turn on in tactical mode, only while held. Set on the light with 7H in tactical mode.",
		kind: { kind: "tacticalSlot" },
		elements: [
			{ label: "1H" },
			{ label: "2H" },
			{ label: "3H" }
		]
	}
};
function _t(e) {
	return Object.prototype.hasOwnProperty.call(gt, e) ? gt[e] : void 0;
}
function vt(e) {
	return e.replace(/_e$/, "").toLowerCase();
}
var yt = [
	"cm_aux",
	"cm_",
	"aux_rgb_",
	"aux_aw2016_",
	"aux_"
], bt = {
	cm_ch1: "channel 1",
	cm_ch2: "channel 2",
	cm_ch3: "channel 3",
	cm_both: "both channels",
	cm_all: "all channels",
	cm_hsv: "HSV",
	cm_auxred: "aux red",
	cm_auxyel: "aux yellow",
	cm_auxgrn: "aux green",
	cm_auxcyn: "aux cyan",
	cm_auxblu: "aux blue",
	cm_auxprp: "aux purple",
	cm_auxwht: "aux white",
	police_color_strobe: "police colour strobe",
	candle_mode: "candle",
	aux_rgb_voltage_again: "voltage (again)",
	aux_aw2016_breathing: "breathing",
	aux_aw2016_breathing_fast: "breathing fast",
	aux_aw2016_breathing_heavy: "breathing heavy"
};
function xt(e) {
	if (bt[e]) return bt[e];
	let t = e;
	for (let e of yt) if (t.startsWith(e) && t.length > e.length) {
		t = e === "cm_aux" ? `aux ${t.slice(e.length)}` : t.slice(e.length);
		break;
	}
	return t.replace(/_/g, " ").trim();
}
function K(e, t) {
	return (e?.[t])?.map((e) => ({
		value: e.value,
		key: vt(e.name),
		label: xt(vt(e.name))
	}));
}
// src/lib/settings-model.ts
var St = "not named by this build";
function Ct(e) {
	switch (e.kind) {
		case "buildChoice": return [e.fact];
		case "auxPacked": return [e.hi.fact, e.lo.fact];
		case "channelMask": return ["channelModes"];
		case "tacticalSlot": return ["strobeModes"];
		default: return [];
	}
}
function wt(e) {
	return Object.entries(e ?? {}).map(([e, t]) => ({
		value: Number(e),
		key: t,
		label: t
	}));
}
function Tt(e, t, n) {
	let r = Qe(t, n), i = _t(t.name), a = {
		name: r,
		label: r,
		group: "other",
		kind: { kind: "raw" },
		known: !1
	};
	if (!i || !e.facts) return a;
	let o = i.elements?.[n], s = o?.kind ?? i.kind;
	if (Ct(s).some((t) => !e.facts[t]?.length)) return a;
	let c = o?.label;
	return !c && i.elementsFrom && (c = K(e.facts, i.elementsFrom)?.find((e) => e.value === n)?.label ?? `#${n}`), {
		name: r,
		label: t.count > 1 && c ? `${i.label}, ${c}` : i.label,
		group: i.group,
		help: o?.help ?? i.help,
		kind: s,
		known: !0
	};
}
function Et(e, t) {
	return t.kind === "choice" ? t.options : t.kind === "buildChoice" ? K(e.facts, t.fact) ?? [] : [];
}
function Dt(e, t) {
	let n = e.find((e) => e.value === t);
	return n ? {
		key: n.key,
		label: n.label
	} : { unnamed: t };
}
function Ot(e, t) {
	if (e.display) {
		let n = (t - e.display.offset) * e.display.step, r = n.toFixed(e.display.digits);
		return `${e.display.signed && n >= 0 ? "+" : ""}${r}${e.unit ? ` ${e.unit}` : ""}`;
	}
	return e.unit ? `${t} ${e.unit}` : String(t);
}
function kt(e) {
	return e.facts?.rampSize ?? 0;
}
function At(e, t, n) {
	let r = t.kind, i = kt(e);
	switch (r.kind) {
		case "level": {
			let e = r.specials?.[n];
			if (e !== void 0) return {
				kind: "special",
				n,
				label: e
			};
			let t = r.min ?? 1, a = r.max ?? i;
			return n >= t && n <= a ? {
				kind: "level",
				level: n,
				of: i,
				...r.above ? { above: !0 } : {}
			} : {
				kind: "unnamed",
				n
			};
		}
		case "tacticalSlot": {
			if (n === 0) return { kind: "lastStrobe" };
			if (n >= 1 && n <= i) return {
				kind: "level",
				level: n,
				of: i
			};
			let t = K(e.facts, "strobeModes") ?? [], r = n > i && n - i - 1 < t.length ? t.find((e) => e.value === n - i - 1) : void 0;
			return r ? {
				kind: "strobe",
				key: r.key,
				label: r.label
			} : {
				kind: "unnamed",
				n
			};
		}
		case "choice":
		case "buildChoice": {
			let t = Et(e, r).find((e) => e.value === n);
			return t ? {
				kind: "choice",
				key: t.key,
				label: t.label
			} : {
				kind: "unnamed",
				n
			};
		}
		case "auxPacked": {
			let t = K(e.facts, r.hi.fact) ?? [], i = K(e.facts, r.lo.fact) ?? [];
			return {
				kind: "packed",
				hi: Dt(t, n >> 4),
				lo: Dt(i, n & 15),
				format: r.format,
				hiLabel: r.hi.label,
				loLabel: r.lo.label,
				...r.offKey ? { offKey: r.offKey } : {}
			};
		}
		case "channelMask": {
			let t = K(e.facts, "channelModes") ?? [];
			return {
				kind: "modes",
				on: t.filter((e) => n >> e.value & 1).map((e) => ({
					key: e.key,
					label: e.label
				})),
				otherBits: n & ~t.reduce((e, t) => e | 1 << t.value, 0)
			};
		}
		case "number": {
			let e = r.specials?.[n];
			return e === void 0 ? {
				kind: "number",
				n,
				text: Ot(r, n)
			} : {
				kind: "special",
				n,
				label: e
			};
		}
		case "raw": return {
			kind: "raw",
			n
		};
	}
}
function jt(e) {
	return "key" in e ? e.label : `${e.unnamed} (${St})`;
}
function Mt(e, t = !0) {
	switch (e.kind) {
		case "level": return `${e.above ? "above " : ""}level ${e.level}${t ? ` of ${e.of}` : ""}`;
		case "special":
		case "choice":
		case "strobe": return e.label;
		case "lastStrobe": return "last used strobe";
		case "packed": return e.format === "aux1" ? `off: ${jt(e.lo)}, lockout: ${jt(e.hi)}` : "key" in e.hi && e.hi.key === e.offKey ? jt(e.hi) : `${jt(e.hi)}, ${jt(e.lo)}`;
		case "modes": {
			let t = e.on.map((e) => e.label);
			return e.otherBits && t.push(`other bits 0x${e.otherBits.toString(16)}`), t.length ? t.join(", ") : "none";
		}
		case "number": return e.text;
		case "unnamed": return `${e.n} (${St})`;
		case "raw": return String(e.n);
	}
}
function Nt(e, t, n) {
	let r = Tt(e, t, n).kind, i = kt(e);
	switch (r.kind) {
		case "level": return {
			kind: "numeric",
			lo: r.min ?? 1,
			hi: r.max ?? i,
			specials: wt(r.specials)
		};
		case "number": return {
			kind: "numeric",
			lo: r.min,
			hi: r.max === "ramp" ? i : r.max,
			specials: wt(r.specials)
		};
		case "choice":
		case "buildChoice": return {
			kind: "choices",
			options: Et(e, r)
		};
		case "auxPacked": return {
			kind: "packed",
			hi: K(e.facts, r.hi.fact) ?? [],
			lo: K(e.facts, r.lo.fact) ?? []
		};
		case "channelMask": return {
			kind: "mask",
			options: K(e.facts, "channelModes") ?? [],
			width: t.type === "u16" ? 16 : 8
		};
		case "tacticalSlot": return {
			kind: "tactical",
			rampSize: i,
			strobes: K(e.facts, "strobeModes") ?? []
		};
		case "raw": {
			let [e, n] = Ze(t.type);
			return {
				kind: "numeric",
				lo: e,
				hi: n,
				specials: []
			};
		}
	}
}
function Pt(e) {
	switch (e.kind) {
		case "numeric": {
			let t = e.specials.filter((t) => t.value < e.lo || t.value > e.hi).map((e) => `${e.value} = ${e.label}`);
			return `${e.lo} to ${e.hi}${t.length ? `, or ${t.join(", ")}` : ""}`;
		}
		case "choices": return `one of ${e.options.map((e) => e.value).join(", ")}`;
		case "packed": return "a pattern and colour this build names";
		case "mask": return "channel modes this build has";
		case "tactical": return `0 to ${e.rampSize + e.strobes.length}`;
	}
}
function Ft(e, t, n) {
	switch (e.kind) {
		case "numeric": return t >= e.lo && t <= e.hi || e.specials.some((e) => e.value === t);
		case "choices": return e.options.some((e) => e.value === t);
		case "packed": {
			if (t < 0 || t > 255) return !1;
			let r = (e, t, n) => e.some((e) => e.value === t) || t === n;
			return r(e.hi, t >> 4, n === void 0 ? void 0 : n >> 4) && r(e.lo, t & 15, n === void 0 ? void 0 : n & 15);
		}
		case "mask": {
			let r = e.options.reduce((e, t) => e | 1 << t.value, 0);
			return t >= 0 && t < 2 ** e.width && (t & ~(r | (n ?? 0))) === 0;
		}
		case "tactical": return t >= 0 && t <= e.rampSize + e.strobes.length;
	}
}
function It(e, t, n, r, i) {
	let a = r.trim(), o = Nt(e, t, n);
	if (!/^-?\d+$/.test(a)) return { error: Pt(o) };
	let s = Number(a), [c, l] = Ze(t.type);
	return s === i && s >= c && s <= l ? { value: s } : s < c || s > l || !Ft(o, s, i) ? { error: Pt(o) } : { value: s };
}
function Lt(e, t) {
	let n = Tt(e, t.field, t.index);
	return {
		label: n.label,
		name: n.name,
		from: Mt(At(e, n, t.old), !1),
		to: Mt(At(e, n, t.new), !1)
	};
}
// src/lib/layout-agree.ts
var Rt = [
	{
		key: "channelModes",
		label: "channel modes"
	},
	{
		key: "strobeModes",
		label: "strobe modes"
	},
	{
		key: "auxPatterns",
		label: "aux patterns"
	},
	{
		key: "auxColours",
		label: "aux colours"
	}
], zt = (e) => e ? e.map((e) => `${e.name}=${e.value}`).join(", ") || "(none)" : "(not listed)";
function Bt(e, t) {
	let n = (e, t, n) => t === n ? null : {
		what: e,
		image: String(t),
		light: String(n)
	}, r = n("EEPROM start", e.eepStart, t.eepStart) ?? n("marker", e.marker, t.marker) ?? n("settings size", e.size, t.size);
	if (r) return r;
	let i = Math.max(e.fields.length, t.fields.length);
	for (let n = 0; n < i; n++) {
		let r = e.fields[n], i = t.fields[n], a = (e) => e ? `${e.name} at ${e.offset}, ${e.type}×${e.count}` : "(none)";
		if (!r || !i || r.name !== i.name || r.offset !== i.offset || r.type !== i.type || r.count !== i.count) return {
			what: `field ${(r ?? i).name}`,
			image: a(r),
			light: a(i)
		};
	}
	let a = e.facts, o = t.facts;
	if (!a || !o) return {
		what: "build facts",
		image: a ? "listed" : "(not listed)",
		light: o ? "listed" : "(not listed)"
	};
	let s = n("ramp size", a.rampSize, o.rampSize);
	if (s) return s;
	for (let { key: e, label: t } of Rt) {
		let n = zt(a[e]), r = zt(o[e]);
		if (n !== r) return {
			what: t,
			image: n,
			light: r
		};
	}
	return null;
}
// src/lib/image-check.ts
var Vt = (e) => `0x${e.toString(16).toUpperCase().padStart(2, "0")}`;
function Ht(e) {
	if (e instanceof Uint8Array) return e;
	let t = Le(e);
	if (t.address !== 0 && t.data.length > 0) throw Error(`the Intel HEX starts at address ${t.address}, not 0`);
	return t.data;
}
function Ut(e, t, n) {
	let r;
	try {
		r = Ht(t);
	} catch (e) {
		return {
			ok: !1,
			problems: [`not a usable image: ${e.message}`]
		};
	}
	let i = e.eepStart + 1 + e.size;
	if (r.length < i) return {
		ok: !1,
		problems: [`the image has ${r.length} bytes; the settings block of this build needs ${i}`]
	};
	let a = [], o = r[e.eepStart];
	o !== e.marker && a.push(`no settings marker: EEPROM address ${e.eepStart} holds ${Vt(o)}, not ${Vt(e.marker)}`);
	let s = nt(e, r.subarray(e.eepStart + 1, i));
	return e.fields.forEach((t, r) => {
		for (let i = 0; i < t.count; i++) {
			let o = It(e, t, i, String(s[r][i]), n?.[r]?.[i]);
			"error" in o && a.push(`${Tt(e, t, i).label} = ${s[r][i]} is out of range (${o.error})`);
		}
	}), a.length ? {
		ok: !1,
		problems: a
	} : {
		ok: !0,
		values: s
	};
}
function Wt(e, t) {
	let n;
	if (e instanceof Uint8Array) n = new Map([...e].map((e, t) => [t, e]));
	else if (typeof e == "string") try {
		n = Ie(e);
	} catch (e) {
		return {
			ok: !1,
			problems: [`not a usable image: ${e.message}`]
		};
	}
	else return {
		ok: !1,
		problems: ["not a usable image: neither Intel HEX text nor bytes"]
	};
	let r = 0;
	for (let e of n.keys()) r = Math.max(r, e + 1);
	return r > t ? {
		ok: !1,
		problems: [`the image reaches EEPROM address ${r - 1} (${r} bytes); the light's EEPROM has ${t} bytes`]
	} : {
		ok: !0,
		bytes: n
	};
}
// src/lib/write-check.ts
function Gt(e, t, n = r(e)) {
	if (n === "identical") return { writable: !0 };
	if (t[e.eepStart] !== e.marker) return t.every((e) => e === 255) ? { writable: !0 } : {
		writable: !1,
		reason: "marker"
	};
	let { values: i } = at(e, t), a = [];
	return e.fields.forEach((t, n) => {
		i[n].some((n, r) => "error" in It(e, t, r, String(n))) && a.push(t.name);
	}), a.length ? {
		writable: !1,
		reason: "range",
		fields: a
	} : { writable: !0 };
}
function Kt(e) {
	return e.reason === "marker" ? "The settings are not where this layout puts them: the EEPROM holds data, but not the Anduril marker at the layout's start." : `Saved values are outside the range this build allows: ${e.fields.join(", ")}.`;
}
// vendor/webupdi/devices.ts
var qt = {
	atmega1608: {
		device_id: 2004007,
		eeprom_address: 5120,
		eeprom_size: 256,
		eeprom_page_size: 32,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 16384,
		flash_size: 16384,
		flash_page_size: 64,
		flash_read_size: 2,
		flash_write_size: 64,
		user_row_address: 4864,
		user_row_size: 32,
		user_row_page_size: 1,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	atmega1609: {
		device_id: 2004006,
		eeprom_address: 5120,
		eeprom_size: 256,
		eeprom_page_size: 32,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 16384,
		flash_size: 16384,
		flash_page_size: 64,
		flash_read_size: 2,
		flash_write_size: 64,
		user_row_address: 4864,
		user_row_size: 32,
		user_row_page_size: 1,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	atmega3208: {
		device_id: 2004272,
		eeprom_address: 5120,
		eeprom_size: 256,
		eeprom_page_size: 64,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 16384,
		flash_size: 32768,
		flash_page_size: 128,
		flash_read_size: 2,
		flash_write_size: 128,
		user_row_address: 4864,
		user_row_size: 64,
		user_row_page_size: 1,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	atmega3209: {
		device_id: 2004273,
		eeprom_address: 5120,
		eeprom_size: 256,
		eeprom_page_size: 64,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 16384,
		flash_size: 32768,
		flash_page_size: 128,
		flash_read_size: 2,
		flash_write_size: 128,
		user_row_address: 4864,
		user_row_size: 64,
		user_row_page_size: 1,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	atmega4808: {
		device_id: 2004560,
		eeprom_address: 5120,
		eeprom_size: 256,
		eeprom_page_size: 64,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 16384,
		flash_size: 49152,
		flash_page_size: 128,
		flash_read_size: 2,
		flash_write_size: 128,
		user_row_address: 4864,
		user_row_size: 64,
		user_row_page_size: 1,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	atmega4809: {
		device_id: 2004561,
		eeprom_address: 5120,
		eeprom_size: 256,
		eeprom_page_size: 64,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 16384,
		flash_size: 49152,
		flash_page_size: 128,
		flash_read_size: 2,
		flash_write_size: 128,
		user_row_address: 4864,
		user_row_size: 64,
		user_row_page_size: 1,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	atmega808: {
		device_id: 2003750,
		eeprom_address: 5120,
		eeprom_size: 256,
		eeprom_page_size: 32,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 16384,
		flash_size: 8192,
		flash_page_size: 64,
		flash_read_size: 2,
		flash_write_size: 64,
		user_row_address: 4864,
		user_row_size: 32,
		user_row_page_size: 1,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	atmega809: {
		device_id: 2003754,
		eeprom_address: 5120,
		eeprom_size: 256,
		eeprom_page_size: 32,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 16384,
		flash_size: 8192,
		flash_page_size: 64,
		flash_read_size: 2,
		flash_write_size: 64,
		user_row_address: 4864,
		user_row_size: 32,
		user_row_page_size: 1,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	attiny1604: {
		device_id: 2004005,
		eeprom_address: 5120,
		eeprom_size: 256,
		eeprom_page_size: 32,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 32768,
		flash_size: 16384,
		flash_page_size: 64,
		flash_read_size: 2,
		flash_write_size: 64,
		user_row_address: 4864,
		user_row_size: 32,
		user_row_page_size: 1,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	attiny1606: {
		device_id: 2004004,
		eeprom_address: 5120,
		eeprom_size: 256,
		eeprom_page_size: 32,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 32768,
		flash_size: 16384,
		flash_page_size: 64,
		flash_read_size: 2,
		flash_write_size: 64,
		user_row_address: 4864,
		user_row_size: 32,
		user_row_page_size: 1,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	attiny1607: {
		device_id: 2004003,
		eeprom_address: 5120,
		eeprom_size: 256,
		eeprom_page_size: 32,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 32768,
		flash_size: 16384,
		flash_page_size: 64,
		flash_read_size: 2,
		flash_write_size: 64,
		user_row_address: 4864,
		user_row_size: 32,
		user_row_page_size: 1,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	attiny1614: {
		device_id: 2004002,
		eeprom_address: 5120,
		eeprom_size: 256,
		eeprom_page_size: 32,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 32768,
		flash_size: 16384,
		flash_page_size: 64,
		flash_read_size: 2,
		flash_write_size: 64,
		user_row_address: 4864,
		user_row_size: 32,
		user_row_page_size: 1,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	attiny1616: {
		device_id: 2004001,
		eeprom_address: 5120,
		eeprom_size: 256,
		eeprom_page_size: 32,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 32768,
		flash_size: 16384,
		flash_page_size: 64,
		flash_read_size: 2,
		flash_write_size: 64,
		user_row_address: 4864,
		user_row_size: 32,
		user_row_page_size: 1,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	attiny1617: {
		device_id: 2004e3,
		eeprom_address: 5120,
		eeprom_size: 256,
		eeprom_page_size: 32,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 32768,
		flash_size: 16384,
		flash_page_size: 64,
		flash_read_size: 2,
		flash_write_size: 64,
		user_row_address: 4864,
		user_row_size: 32,
		user_row_page_size: 1,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	attiny1624: {
		device_id: 2004010,
		eeprom_address: 5120,
		eeprom_size: 256,
		eeprom_page_size: 32,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 32768,
		flash_size: 16384,
		flash_page_size: 64,
		flash_read_size: 2,
		flash_write_size: 64,
		user_row_address: 4864,
		user_row_size: 32,
		user_row_page_size: 1,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	attiny1626: {
		device_id: 2004009,
		eeprom_address: 5120,
		eeprom_size: 256,
		eeprom_page_size: 32,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 32768,
		flash_size: 16384,
		flash_page_size: 64,
		flash_read_size: 2,
		flash_write_size: 64,
		user_row_address: 4864,
		user_row_size: 32,
		user_row_page_size: 1,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	attiny1627: {
		device_id: 2004008,
		eeprom_address: 5120,
		eeprom_size: 256,
		eeprom_page_size: 32,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 32768,
		flash_size: 16384,
		flash_page_size: 64,
		flash_read_size: 2,
		flash_write_size: 64,
		user_row_address: 4864,
		user_row_size: 32,
		user_row_page_size: 1,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	attiny202: {
		device_id: 2003235,
		eeprom_address: 5120,
		eeprom_size: 64,
		eeprom_page_size: 32,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 32768,
		flash_size: 2048,
		flash_page_size: 64,
		flash_read_size: 2,
		flash_write_size: 64,
		user_row_address: 4864,
		user_row_size: 32,
		user_row_page_size: 1,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	attiny204: {
		device_id: 2003234,
		eeprom_address: 5120,
		eeprom_size: 64,
		eeprom_page_size: 32,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 32768,
		flash_size: 2048,
		flash_page_size: 64,
		flash_read_size: 2,
		flash_write_size: 64,
		user_row_address: 4864,
		user_row_size: 32,
		user_row_page_size: 1,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	attiny212: {
		device_id: 2003233,
		eeprom_address: 5120,
		eeprom_size: 64,
		eeprom_page_size: 32,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 32768,
		flash_size: 2048,
		flash_page_size: 64,
		flash_read_size: 2,
		flash_write_size: 64,
		user_row_address: 4864,
		user_row_size: 32,
		user_row_page_size: 1,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	attiny214: {
		device_id: 2003232,
		eeprom_address: 5120,
		eeprom_size: 64,
		eeprom_page_size: 32,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 32768,
		flash_size: 2048,
		flash_page_size: 64,
		flash_read_size: 2,
		flash_write_size: 64,
		user_row_address: 4864,
		user_row_size: 32,
		user_row_page_size: 1,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	attiny3216: {
		device_id: 2004257,
		eeprom_address: 5120,
		eeprom_size: 256,
		eeprom_page_size: 64,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 32768,
		flash_size: 32768,
		flash_page_size: 128,
		flash_read_size: 2,
		flash_write_size: 128,
		user_row_address: 4864,
		user_row_size: 32,
		user_row_page_size: 1,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	attiny3217: {
		device_id: 2004258,
		eeprom_address: 5120,
		eeprom_size: 256,
		eeprom_page_size: 64,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 32768,
		flash_size: 32768,
		flash_page_size: 128,
		flash_read_size: 2,
		flash_write_size: 128,
		user_row_address: 4864,
		user_row_size: 32,
		user_row_page_size: 1,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	attiny3224: {
		device_id: 2004264,
		eeprom_address: 5120,
		eeprom_size: 256,
		eeprom_page_size: 64,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 32768,
		flash_size: 32768,
		flash_page_size: 128,
		flash_read_size: 2,
		flash_write_size: 128,
		user_row_address: 4864,
		user_row_size: 32,
		user_row_page_size: 1,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	attiny3226: {
		device_id: 2004263,
		eeprom_address: 5120,
		eeprom_size: 256,
		eeprom_page_size: 64,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 32768,
		flash_size: 32768,
		flash_page_size: 128,
		flash_read_size: 2,
		flash_write_size: 128,
		user_row_address: 4864,
		user_row_size: 32,
		user_row_page_size: 1,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	attiny3227: {
		device_id: 2004262,
		eeprom_address: 5120,
		eeprom_size: 256,
		eeprom_page_size: 64,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 32768,
		flash_size: 32768,
		flash_page_size: 128,
		flash_read_size: 2,
		flash_write_size: 128,
		user_row_address: 4864,
		user_row_size: 32,
		user_row_page_size: 1,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	attiny402: {
		device_id: 2003495,
		eeprom_address: 5120,
		eeprom_size: 128,
		eeprom_page_size: 32,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 32768,
		flash_size: 4096,
		flash_page_size: 64,
		flash_read_size: 2,
		flash_write_size: 64,
		user_row_address: 4864,
		user_row_size: 32,
		user_row_page_size: 1,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	attiny404: {
		device_id: 2003494,
		eeprom_address: 5120,
		eeprom_size: 128,
		eeprom_page_size: 32,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 32768,
		flash_size: 4096,
		flash_page_size: 64,
		flash_read_size: 2,
		flash_write_size: 64,
		user_row_address: 4864,
		user_row_size: 32,
		user_row_page_size: 1,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	attiny406: {
		device_id: 2003493,
		eeprom_address: 5120,
		eeprom_size: 128,
		eeprom_page_size: 32,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 32768,
		flash_size: 4096,
		flash_page_size: 64,
		flash_read_size: 2,
		flash_write_size: 64,
		user_row_address: 4864,
		user_row_size: 32,
		user_row_page_size: 1,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	attiny412: {
		device_id: 2003491,
		eeprom_address: 5120,
		eeprom_size: 128,
		eeprom_page_size: 32,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 32768,
		flash_size: 4096,
		flash_page_size: 64,
		flash_read_size: 2,
		flash_write_size: 64,
		user_row_address: 4864,
		user_row_size: 32,
		user_row_page_size: 1,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	attiny414: {
		device_id: 2003490,
		eeprom_address: 5120,
		eeprom_size: 128,
		eeprom_page_size: 32,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 32768,
		flash_size: 4096,
		flash_page_size: 64,
		flash_read_size: 2,
		flash_write_size: 64,
		user_row_address: 4864,
		user_row_size: 32,
		user_row_page_size: 1,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	attiny416: {
		device_id: 2003489,
		eeprom_address: 5120,
		eeprom_size: 128,
		eeprom_page_size: 32,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 32768,
		flash_size: 4096,
		flash_page_size: 64,
		flash_read_size: 2,
		flash_write_size: 64,
		user_row_address: 4864,
		user_row_size: 32,
		user_row_page_size: 1,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	attiny417: {
		device_id: 2003488,
		eeprom_address: 5120,
		eeprom_size: 128,
		eeprom_page_size: 32,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 32768,
		flash_size: 4096,
		flash_page_size: 64,
		flash_read_size: 2,
		flash_write_size: 64,
		user_row_address: 4864,
		user_row_size: 32,
		user_row_page_size: 1,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	attiny424: {
		device_id: 2003500,
		eeprom_address: 5120,
		eeprom_size: 128,
		eeprom_page_size: 32,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 32768,
		flash_size: 4096,
		flash_page_size: 64,
		flash_read_size: 2,
		flash_write_size: 64,
		user_row_address: 4864,
		user_row_size: 32,
		user_row_page_size: 1,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	attiny426: {
		device_id: 2003499,
		eeprom_address: 5120,
		eeprom_size: 128,
		eeprom_page_size: 32,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 32768,
		flash_size: 4096,
		flash_page_size: 64,
		flash_read_size: 2,
		flash_write_size: 64,
		user_row_address: 4864,
		user_row_size: 32,
		user_row_page_size: 1,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	attiny427: {
		device_id: 2003498,
		eeprom_address: 5120,
		eeprom_size: 128,
		eeprom_page_size: 32,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 32768,
		flash_size: 4096,
		flash_page_size: 64,
		flash_read_size: 2,
		flash_write_size: 64,
		user_row_address: 4864,
		user_row_size: 32,
		user_row_page_size: 1,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	attiny804: {
		device_id: 2003749,
		eeprom_address: 5120,
		eeprom_size: 128,
		eeprom_page_size: 32,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 32768,
		flash_size: 8192,
		flash_page_size: 64,
		flash_read_size: 2,
		flash_write_size: 64,
		user_row_address: 4864,
		user_row_size: 32,
		user_row_page_size: 1,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	attiny806: {
		device_id: 2003748,
		eeprom_address: 5120,
		eeprom_size: 128,
		eeprom_page_size: 32,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 32768,
		flash_size: 8192,
		flash_page_size: 64,
		flash_read_size: 2,
		flash_write_size: 64,
		user_row_address: 4864,
		user_row_size: 32,
		user_row_page_size: 1,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	attiny807: {
		device_id: 2003747,
		eeprom_address: 5120,
		eeprom_size: 128,
		eeprom_page_size: 32,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 32768,
		flash_size: 8192,
		flash_page_size: 64,
		flash_read_size: 2,
		flash_write_size: 64,
		user_row_address: 4864,
		user_row_size: 32,
		user_row_page_size: 1,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	attiny814: {
		device_id: 2003746,
		eeprom_address: 5120,
		eeprom_size: 128,
		eeprom_page_size: 32,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 32768,
		flash_size: 8192,
		flash_page_size: 64,
		flash_read_size: 2,
		flash_write_size: 64,
		user_row_address: 4864,
		user_row_size: 32,
		user_row_page_size: 1,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	attiny816: {
		device_id: 2003745,
		eeprom_address: 5120,
		eeprom_size: 128,
		eeprom_page_size: 32,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 32768,
		flash_size: 8192,
		flash_page_size: 64,
		flash_read_size: 2,
		flash_write_size: 64,
		user_row_address: 4864,
		user_row_size: 32,
		user_row_page_size: 1,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	attiny817: {
		device_id: 2003744,
		eeprom_address: 5120,
		eeprom_size: 128,
		eeprom_page_size: 32,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 32768,
		flash_size: 8192,
		flash_page_size: 64,
		flash_read_size: 2,
		flash_write_size: 64,
		user_row_address: 4864,
		user_row_size: 32,
		user_row_page_size: 1,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	attiny824: {
		device_id: 2003753,
		eeprom_address: 5120,
		eeprom_size: 128,
		eeprom_page_size: 32,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 32768,
		flash_size: 8192,
		flash_page_size: 64,
		flash_read_size: 2,
		flash_write_size: 64,
		user_row_address: 4864,
		user_row_size: 32,
		user_row_page_size: 1,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	attiny826: {
		device_id: 2003752,
		eeprom_address: 5120,
		eeprom_size: 128,
		eeprom_page_size: 32,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 32768,
		flash_size: 8192,
		flash_page_size: 64,
		flash_read_size: 2,
		flash_write_size: 64,
		user_row_address: 4864,
		user_row_size: 32,
		user_row_page_size: 1,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	attiny827: {
		device_id: 2003751,
		eeprom_address: 5120,
		eeprom_size: 128,
		eeprom_page_size: 32,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 32768,
		flash_size: 8192,
		flash_page_size: 64,
		flash_read_size: 2,
		flash_write_size: 64,
		user_row_address: 4864,
		user_row_size: 32,
		user_row_page_size: 1,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	avr128da28: {
		device_id: 2004746,
		eeprom_address: 5120,
		eeprom_size: 512,
		eeprom_page_size: 1,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 8388608,
		flash_size: 131072,
		flash_page_size: 512,
		flash_read_size: 2,
		flash_write_size: 2,
		user_row_address: 4224,
		user_row_size: 32,
		user_row_page_size: 32,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	avr128da32: {
		device_id: 2004745,
		eeprom_address: 5120,
		eeprom_size: 512,
		eeprom_page_size: 1,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 8388608,
		flash_size: 131072,
		flash_page_size: 512,
		flash_read_size: 2,
		flash_write_size: 2,
		user_row_address: 4224,
		user_row_size: 32,
		user_row_page_size: 32,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	avr128da48: {
		device_id: 2004744,
		eeprom_address: 5120,
		eeprom_size: 512,
		eeprom_page_size: 1,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 8388608,
		flash_size: 131072,
		flash_page_size: 512,
		flash_read_size: 2,
		flash_write_size: 2,
		user_row_address: 4224,
		user_row_size: 32,
		user_row_page_size: 32,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	avr128da64: {
		device_id: 2004743,
		eeprom_address: 5120,
		eeprom_size: 512,
		eeprom_page_size: 1,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 8388608,
		flash_size: 131072,
		flash_page_size: 512,
		flash_read_size: 2,
		flash_write_size: 2,
		user_row_address: 4224,
		user_row_size: 32,
		user_row_page_size: 32,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	avr128db28: {
		device_id: 2004750,
		eeprom_address: 5120,
		eeprom_size: 512,
		eeprom_page_size: 1,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 8388608,
		flash_size: 131072,
		flash_page_size: 512,
		flash_read_size: 2,
		flash_write_size: 2,
		user_row_address: 4224,
		user_row_size: 32,
		user_row_page_size: 32,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	avr128db32: {
		device_id: 2004749,
		eeprom_address: 5120,
		eeprom_size: 512,
		eeprom_page_size: 1,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 8388608,
		flash_size: 131072,
		flash_page_size: 512,
		flash_read_size: 2,
		flash_write_size: 2,
		user_row_address: 4224,
		user_row_size: 32,
		user_row_page_size: 32,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	avr128db48: {
		device_id: 2004748,
		eeprom_address: 5120,
		eeprom_size: 512,
		eeprom_page_size: 1,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 8388608,
		flash_size: 131072,
		flash_page_size: 512,
		flash_read_size: 2,
		flash_write_size: 2,
		user_row_address: 4224,
		user_row_size: 32,
		user_row_page_size: 32,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	avr128db64: {
		device_id: 2004747,
		eeprom_address: 5120,
		eeprom_size: 512,
		eeprom_page_size: 1,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 8388608,
		flash_size: 131072,
		flash_page_size: 512,
		flash_read_size: 2,
		flash_write_size: 2,
		user_row_address: 4224,
		user_row_size: 32,
		user_row_page_size: 32,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	avr16dd14: {
		device_id: 2004020,
		eeprom_address: 5120,
		eeprom_size: 256,
		eeprom_page_size: 1,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 8388608,
		flash_size: 16384,
		flash_page_size: 512,
		flash_read_size: 2,
		flash_write_size: 512,
		user_row_address: 4224,
		user_row_size: 32,
		user_row_page_size: 32,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	avr16dd20: {
		device_id: 2004019,
		eeprom_address: 5120,
		eeprom_size: 256,
		eeprom_page_size: 1,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 8388608,
		flash_size: 16384,
		flash_page_size: 512,
		flash_read_size: 2,
		flash_write_size: 512,
		user_row_address: 4224,
		user_row_size: 32,
		user_row_page_size: 32,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	avr16dd28: {
		device_id: 2004018,
		eeprom_address: 5120,
		eeprom_size: 256,
		eeprom_page_size: 1,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 8388608,
		flash_size: 16384,
		flash_page_size: 512,
		flash_read_size: 2,
		flash_write_size: 512,
		user_row_address: 4224,
		user_row_size: 32,
		user_row_page_size: 32,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	avr16dd32: {
		device_id: 2004017,
		eeprom_address: 5120,
		eeprom_size: 256,
		eeprom_page_size: 1,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 8388608,
		flash_size: 16384,
		flash_page_size: 512,
		flash_read_size: 2,
		flash_write_size: 512,
		user_row_address: 4224,
		user_row_size: 32,
		user_row_page_size: 32,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	avr16eb14: {
		device_id: 2004041,
		eeprom_address: 5120,
		eeprom_size: 512,
		eeprom_page_size: 8,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 8388608,
		flash_size: 16384,
		flash_page_size: 64,
		flash_read_size: 2,
		flash_write_size: 64,
		user_row_address: 4608,
		user_row_size: 64,
		user_row_page_size: 64,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	avr16eb20: {
		device_id: 2004032,
		eeprom_address: 5120,
		eeprom_size: 512,
		eeprom_page_size: 8,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 8388608,
		flash_size: 16384,
		flash_page_size: 64,
		flash_read_size: 2,
		flash_write_size: 64,
		user_row_address: 4608,
		user_row_size: 64,
		user_row_page_size: 64,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	avr16eb28: {
		device_id: 2004031,
		eeprom_address: 5120,
		eeprom_size: 512,
		eeprom_page_size: 8,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 8388608,
		flash_size: 16384,
		flash_page_size: 64,
		flash_read_size: 2,
		flash_write_size: 64,
		user_row_address: 4608,
		user_row_size: 64,
		user_row_page_size: 64,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	avr16eb32: {
		device_id: 2004030,
		eeprom_address: 5120,
		eeprom_size: 512,
		eeprom_page_size: 8,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 8388608,
		flash_size: 16384,
		flash_page_size: 64,
		flash_read_size: 2,
		flash_write_size: 64,
		user_row_address: 4608,
		user_row_size: 64,
		user_row_page_size: 64,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	avr32da28: {
		device_id: 2004276,
		eeprom_address: 5120,
		eeprom_size: 512,
		eeprom_page_size: 1,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 8388608,
		flash_size: 32768,
		flash_page_size: 512,
		flash_read_size: 2,
		flash_write_size: 2,
		user_row_address: 4224,
		user_row_size: 32,
		user_row_page_size: 32,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	avr32da32: {
		device_id: 2004275,
		eeprom_address: 5120,
		eeprom_size: 512,
		eeprom_page_size: 1,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 8388608,
		flash_size: 32768,
		flash_page_size: 512,
		flash_read_size: 2,
		flash_write_size: 2,
		user_row_address: 4224,
		user_row_size: 32,
		user_row_page_size: 32,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	avr32da48: {
		device_id: 2004274,
		eeprom_address: 5120,
		eeprom_size: 512,
		eeprom_page_size: 1,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 8388608,
		flash_size: 32768,
		flash_page_size: 512,
		flash_read_size: 2,
		flash_write_size: 2,
		user_row_address: 4224,
		user_row_size: 32,
		user_row_page_size: 32,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	avr32db28: {
		device_id: 2004279,
		eeprom_address: 5120,
		eeprom_size: 512,
		eeprom_page_size: 1,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 8388608,
		flash_size: 32768,
		flash_page_size: 512,
		flash_read_size: 2,
		flash_write_size: 2,
		user_row_address: 4224,
		user_row_size: 32,
		user_row_page_size: 32,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	avr32db32: {
		device_id: 2004278,
		eeprom_address: 5120,
		eeprom_size: 512,
		eeprom_page_size: 1,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 8388608,
		flash_size: 32768,
		flash_page_size: 512,
		flash_read_size: 2,
		flash_write_size: 2,
		user_row_address: 4224,
		user_row_size: 32,
		user_row_page_size: 32,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	avr32db48: {
		device_id: 2004277,
		eeprom_address: 5120,
		eeprom_size: 512,
		eeprom_page_size: 1,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 8388608,
		flash_size: 32768,
		flash_page_size: 512,
		flash_read_size: 2,
		flash_write_size: 2,
		user_row_address: 4224,
		user_row_size: 32,
		user_row_page_size: 32,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	avr32dd14: {
		device_id: 2004283,
		eeprom_address: 5120,
		eeprom_size: 256,
		eeprom_page_size: 1,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 8388608,
		flash_size: 32768,
		flash_page_size: 512,
		flash_read_size: 2,
		flash_write_size: 512,
		user_row_address: 4224,
		user_row_size: 32,
		user_row_page_size: 32,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	avr32dd20: {
		device_id: 2004282,
		eeprom_address: 5120,
		eeprom_size: 256,
		eeprom_page_size: 1,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 8388608,
		flash_size: 32768,
		flash_page_size: 512,
		flash_read_size: 2,
		flash_write_size: 512,
		user_row_address: 4224,
		user_row_size: 32,
		user_row_page_size: 32,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	avr32dd28: {
		device_id: 2004281,
		eeprom_address: 5120,
		eeprom_size: 256,
		eeprom_page_size: 1,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 8388608,
		flash_size: 32768,
		flash_page_size: 512,
		flash_read_size: 2,
		flash_write_size: 512,
		user_row_address: 4224,
		user_row_size: 32,
		user_row_page_size: 32,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	avr32dd32: {
		device_id: 2004280,
		eeprom_address: 5120,
		eeprom_size: 256,
		eeprom_page_size: 1,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 8388608,
		flash_size: 32768,
		flash_page_size: 512,
		flash_read_size: 2,
		flash_write_size: 512,
		user_row_address: 4224,
		user_row_size: 32,
		user_row_page_size: 32,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	avr32la28: {
		device_id: 2004313,
		eeprom_address: 5120,
		eeprom_size: 512,
		eeprom_page_size: 8,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 8388608,
		flash_size: 32768,
		flash_page_size: 64,
		flash_read_size: 2,
		flash_write_size: 64,
		user_row_address: 4608,
		user_row_size: 64,
		user_row_page_size: 64,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	avr32la32: {
		device_id: 2004312,
		eeprom_address: 5120,
		eeprom_size: 512,
		eeprom_page_size: 8,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 8388608,
		flash_size: 32768,
		flash_page_size: 64,
		flash_read_size: 2,
		flash_write_size: 64,
		user_row_address: 4608,
		user_row_size: 64,
		user_row_page_size: 64,
		user_row_read_size: 1,
		user_row_write_size: 64
	},
	avr32sd28: {
		device_id: 2004307,
		eeprom_address: 5120,
		eeprom_size: 256,
		eeprom_page_size: 1,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 8388608,
		flash_size: 32768,
		flash_page_size: 512,
		flash_read_size: 2,
		flash_write_size: 512,
		user_row_address: 4608,
		user_row_size: 512,
		user_row_page_size: 512,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	avr32sd32: {
		device_id: 2004306,
		eeprom_address: 5120,
		eeprom_size: 256,
		eeprom_page_size: 1,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 8388608,
		flash_size: 32768,
		flash_page_size: 512,
		flash_read_size: 2,
		flash_write_size: 512,
		user_row_address: 4608,
		user_row_size: 512,
		user_row_page_size: 512,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	avr64da28: {
		device_id: 2004501,
		eeprom_address: 5120,
		eeprom_size: 512,
		eeprom_page_size: 1,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 8388608,
		flash_size: 65536,
		flash_page_size: 512,
		flash_read_size: 2,
		flash_write_size: 2,
		user_row_address: 4224,
		user_row_size: 32,
		user_row_page_size: 32,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	avr64da32: {
		device_id: 2004500,
		eeprom_address: 5120,
		eeprom_size: 512,
		eeprom_page_size: 1,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 8388608,
		flash_size: 65536,
		flash_page_size: 512,
		flash_read_size: 2,
		flash_write_size: 2,
		user_row_address: 4224,
		user_row_size: 32,
		user_row_page_size: 32,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	avr64da48: {
		device_id: 2004499,
		eeprom_address: 5120,
		eeprom_size: 512,
		eeprom_page_size: 1,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 8388608,
		flash_size: 65536,
		flash_page_size: 512,
		flash_read_size: 2,
		flash_write_size: 2,
		user_row_address: 4224,
		user_row_size: 32,
		user_row_page_size: 32,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	avr64da64: {
		device_id: 2004498,
		eeprom_address: 5120,
		eeprom_size: 512,
		eeprom_page_size: 1,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 8388608,
		flash_size: 65536,
		flash_page_size: 512,
		flash_read_size: 2,
		flash_write_size: 2,
		user_row_address: 4224,
		user_row_size: 32,
		user_row_page_size: 32,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	avr64db28: {
		device_id: 2004505,
		eeprom_address: 5120,
		eeprom_size: 512,
		eeprom_page_size: 1,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 8388608,
		flash_size: 65536,
		flash_page_size: 512,
		flash_read_size: 2,
		flash_write_size: 2,
		user_row_address: 4224,
		user_row_size: 32,
		user_row_page_size: 32,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	avr64db32: {
		device_id: 2004504,
		eeprom_address: 5120,
		eeprom_size: 512,
		eeprom_page_size: 1,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 8388608,
		flash_size: 65536,
		flash_page_size: 512,
		flash_read_size: 2,
		flash_write_size: 2,
		user_row_address: 4224,
		user_row_size: 32,
		user_row_page_size: 32,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	avr64db48: {
		device_id: 2004503,
		eeprom_address: 5120,
		eeprom_size: 512,
		eeprom_page_size: 1,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 8388608,
		flash_size: 65536,
		flash_page_size: 512,
		flash_read_size: 2,
		flash_write_size: 2,
		user_row_address: 4224,
		user_row_size: 32,
		user_row_page_size: 32,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	avr64db64: {
		device_id: 2004502,
		eeprom_address: 5120,
		eeprom_size: 512,
		eeprom_page_size: 1,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 8388608,
		flash_size: 65536,
		flash_page_size: 512,
		flash_read_size: 2,
		flash_write_size: 2,
		user_row_address: 4224,
		user_row_size: 32,
		user_row_page_size: 32,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	avr64dd14: {
		device_id: 2004509,
		eeprom_address: 5120,
		eeprom_size: 256,
		eeprom_page_size: 1,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 8388608,
		flash_size: 65536,
		flash_page_size: 512,
		flash_read_size: 2,
		flash_write_size: 512,
		user_row_address: 4224,
		user_row_size: 32,
		user_row_page_size: 32,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	avr64dd20: {
		device_id: 2004508,
		eeprom_address: 5120,
		eeprom_size: 256,
		eeprom_page_size: 1,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 8388608,
		flash_size: 65536,
		flash_page_size: 512,
		flash_read_size: 2,
		flash_write_size: 512,
		user_row_address: 4224,
		user_row_size: 32,
		user_row_page_size: 32,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	avr64dd28: {
		device_id: 2004507,
		eeprom_address: 5120,
		eeprom_size: 256,
		eeprom_page_size: 1,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 8388608,
		flash_size: 65536,
		flash_page_size: 512,
		flash_read_size: 2,
		flash_write_size: 512,
		user_row_address: 4224,
		user_row_size: 32,
		user_row_page_size: 32,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	avr64dd32: {
		device_id: 2004506,
		eeprom_address: 5120,
		eeprom_size: 256,
		eeprom_page_size: 1,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 8388608,
		flash_size: 65536,
		flash_page_size: 512,
		flash_read_size: 2,
		flash_write_size: 512,
		user_row_address: 4224,
		user_row_size: 32,
		user_row_page_size: 32,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	avr64du28: {
		device_id: 2004514,
		eeprom_address: 5120,
		eeprom_size: 256,
		eeprom_page_size: 1,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 8388608,
		flash_size: 65536,
		flash_page_size: 512,
		flash_read_size: 2,
		flash_write_size: 512,
		user_row_address: 4608,
		user_row_size: 512,
		user_row_page_size: 512,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	avr64du32: {
		device_id: 2004513,
		eeprom_address: 5120,
		eeprom_size: 256,
		eeprom_page_size: 1,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 8388608,
		flash_size: 65536,
		flash_page_size: 512,
		flash_read_size: 2,
		flash_write_size: 512,
		user_row_address: 4608,
		user_row_size: 512,
		user_row_page_size: 512,
		user_row_read_size: 1,
		user_row_write_size: 1
	},
	avr64ea28: {
		device_id: 2004512,
		eeprom_address: 5120,
		eeprom_size: 512,
		eeprom_page_size: 8,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 8388608,
		flash_size: 65536,
		flash_page_size: 128,
		flash_read_size: 2,
		flash_write_size: 128,
		user_row_address: 4224,
		user_row_size: 64,
		user_row_page_size: 64,
		user_row_read_size: 1,
		user_row_write_size: 64
	},
	avr64ea32: {
		device_id: 2004511,
		eeprom_address: 5120,
		eeprom_size: 512,
		eeprom_page_size: 8,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 8388608,
		flash_size: 65536,
		flash_page_size: 128,
		flash_read_size: 2,
		flash_write_size: 128,
		user_row_address: 4224,
		user_row_size: 64,
		user_row_page_size: 64,
		user_row_read_size: 1,
		user_row_write_size: 64
	},
	avr64ea48: {
		device_id: 2004510,
		eeprom_address: 5120,
		eeprom_size: 512,
		eeprom_page_size: 8,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 8388608,
		flash_size: 65536,
		flash_page_size: 128,
		flash_read_size: 2,
		flash_write_size: 128,
		user_row_address: 4224,
		user_row_size: 64,
		user_row_page_size: 64,
		user_row_read_size: 1,
		user_row_write_size: 64
	},
	avr64ec28: {
		device_id: 2004522,
		eeprom_address: 5120,
		eeprom_size: 512,
		eeprom_page_size: 1,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 8388608,
		flash_size: 65536,
		flash_page_size: 128,
		flash_read_size: 2,
		flash_write_size: 128,
		user_row_address: 4608,
		user_row_size: 64,
		user_row_page_size: 64,
		user_row_read_size: 1,
		user_row_write_size: 64
	},
	avr64ec48: {
		device_id: 2004520,
		eeprom_address: 5120,
		eeprom_size: 512,
		eeprom_page_size: 1,
		eeprom_read_size: 1,
		eeprom_write_size: 1,
		flash_address: 8388608,
		flash_size: 65536,
		flash_page_size: 128,
		flash_read_size: 2,
		flash_write_size: 128,
		user_row_address: 4608,
		user_row_size: 64,
		user_row_page_size: 64,
		user_row_read_size: 1,
		user_row_write_size: 64
	}
}, Jt = 4352, Yt = {
	attiny1616: {
		address: 4736,
		size: 10
	},
	avr32dd20: {
		address: 4176,
		size: 16
	}
}, Xt = {
	attiny1616: {
		address: 4355,
		size: 10
	},
	avr32dd20: {
		address: 4368,
		size: 16
	}
};
function Zt(e) {
	let t = qt[e];
	if (!t?.device_id || t.flash_address === void 0 || !t.flash_size || !t.flash_page_size || t.eeprom_address === void 0 || !t.eeprom_size || !t.eeprom_page_size || t.user_row_address === void 0 || !t.user_row_size) throw Error(`Incomplete device data for ${e}`);
	return {
		mcu: e,
		protocol: "updi",
		deviceId: t.device_id,
		flashPageSize: t.flash_page_size,
		eepromPageSize: t.eeprom_page_size,
		sections: [
			"flash",
			"eeprom",
			"fuses",
			"userrow"
		],
		regions: {
			flash: {
				address: t.flash_address,
				size: t.flash_size
			},
			eeprom: {
				address: t.eeprom_address,
				size: t.eeprom_size
			},
			fuses: Yt[e],
			userrow: {
				address: t.user_row_address,
				size: t.user_row_size
			}
		},
		serial: Xt[e]
	};
}
function Qt(e, t, n, r, i) {
	return {
		mcu: e,
		protocol: "isp",
		deviceId: t,
		flashPageSize: r,
		eepromPageSize: 4,
		sections: [
			"flash",
			"eeprom",
			"fuses",
			"lock"
		],
		regions: {
			flash: {
				address: 0,
				size: n
			},
			eeprom: {
				address: 0,
				size: i
			},
			fuses: {
				address: 0,
				size: 3
			},
			lock: {
				address: 0,
				size: 1
			}
		}
	};
}
var q = {
	attiny1616: Zt("attiny1616"),
	avr32dd20: Zt("avr32dd20"),
	attiny85: Qt("attiny85", 2003723, 8192, 64, 512),
	attiny1634: Qt("attiny1634", 2003986, 16384, 32, 256)
};
function $t(e, t) {
	let n = e.regions[t];
	if (!n) throw Error(`${e.mcu} has no ${t} section`);
	return n;
}
function en(e) {
	return e[0] << 16 | e[1] << 8 | e[2];
}
function tn(e) {
	return [...e.subarray(0, 3)].map((e) => e.toString(16).toUpperCase().padStart(2, "0")).join(" ");
}
function nn(e) {
	return e.length === 0 || e.every((e) => e === 255) || e.every((e) => e === 0) ? null : [...e].map((e) => e.toString(16).toUpperCase().padStart(2, "0")).join("");
}
function rn(e) {
	let t = en(e);
	for (let e of Object.values(q)) if (e.deviceId === t) return e.mcu;
	return null;
}
function an(e, t, n) {
	let r = [], i = 0;
	for (; i < t.length;) {
		let a = e + i, o = Math.min(n - a % n, t.length - i);
		r.push({
			offset: a,
			bytes: t.slice(i, i + o)
		}), i += o;
	}
	return r;
}
// src/workflow/programmer.ts
var on = class extends Error {
	constructor(e = "No UPDI device answered") {
		super(e), this.name = "NoDeviceError";
	}
}, J = class extends Error {
	level;
	constructor(e, t = "fault") {
		super(e), this.level = t, this.name = "AdapterError";
	}
};
// src/core/settings-write.ts
async function sn(e, t, n, r, i, a) {
	let o = q[t], s = ct(n, r, i, o.eepromPageSize), c = s.steps.reduce((e, t) => e + t.bytes.length, 0), l = 0;
	for (let n of s.steps) a?.("write", l, c), await e.writeEeprom(t, n.offset, n.bytes), l += n.bytes.length;
	a?.("verify", 0, o.regions.eeprom.size);
	let u = await e.readSection("eeprom", t, 0, o.regions.eeprom.size);
	a?.("verify", u.length, u.length);
	let d = lt(n, s.image, u);
	return d ? {
		ok: !1,
		plan: s,
		readBack: u,
		field: d
	} : {
		ok: !0,
		plan: s,
		readBack: u
	};
}
function cn(e, t) {
	return [...t].filter(([t, n]) => e[t] !== n).sort(([e], [t]) => e - t).map(([t, n]) => ({
		offset: t,
		old: e[t],
		new: n
	}));
}
var ln = (e) => `0x${e.toString(16).toUpperCase().padStart(2, "0")}`;
function un(e, t) {
	let n = [], r = [], i = () => {
		r.length && n.push({
			offset: r[0].offset,
			bytes: Uint8Array.from(r, (e) => e.new)
		}), r = [];
	};
	return e.forEach((e, n) => {
		let a = r.at(-1);
		a && (e.offset !== a.offset + 1 || Math.floor(e.offset / t) !== Math.floor(a.offset / t)) && i(), r.push(e), n === 0 && i();
	}), i(), n.reverse();
}
async function dn(e, t, n, r, i) {
	let a = q[t], o = cn(n, r), s = un(o, a.eepromPageSize), c = 0;
	for (let n of s) i?.("write", c, o.length), await e.writeEeprom(t, n.offset, n.bytes), c += n.bytes.length;
	i?.("verify", 0, a.regions.eeprom.size);
	let l = await e.readSection("eeprom", t, 0, a.regions.eeprom.size);
	i?.("verify", l.length, l.length);
	let u = n.slice();
	for (let e of o) u[e.offset] = e.new;
	let d = u.findIndex((e, t) => l[t] !== e);
	return d < 0 && l.length === u.length ? {
		ok: !0,
		changes: o,
		readBack: l
	} : {
		ok: !1,
		changes: o,
		readBack: l,
		offset: Math.max(d, 0)
	};
}
// src/core/session.ts
var fn = [
	"cancelled",
	"busy",
	"unsupported-browser",
	"no-adapter",
	"no-light",
	"locked",
	"unknown-build",
	"mismatch",
	"invalid-image",
	"connection",
	"verify",
	"light-changed",
	"catalog",
	"invalid-options"
], Y = class extends Error {
	code;
	detail;
	constructor(e, t, n) {
		super(t), this.code = e, this.detail = n, this.name = "AndurilLightError";
	}
}, pn = 500, mn = 256, hn = () => new Y("cancelled", "The write was cancelled. Nothing was written."), gn = () => new Y("light-changed", "Refused: the light's settings changed since it was read, so another light may be on the adapter. Nothing was written; the next read or write reads a new backup."), _n = class extends Y {
	why;
	constructor(e) {
		super("catalog", `Refused: the flasher's firmware list could not be loaded (${e}), so the light's firmware and the settings cannot be checked. Check the connection and try again. Nothing was written.`), this.why = e;
	}
}, vn = (e) => new _n(e), yn = (e) => `the flasher's firmware list could not be loaded (${e})`, bn = "the flasher has no settings layout for this firmware", xn = () => new Y("busy", "The light is busy with another operation. Wait until it has finished."), Sn = () => ({
	phase: { name: "idle" },
	adapter: null,
	device: null,
	backup: null,
	match: null,
	eeprom: null,
	keep: null,
	zipSaved: !1,
	notice: null,
	written: null,
	writtenBytes: !1,
	catalogError: null
});
function Cn(e) {
	return e.entry.embeddedVersion && l(e.entry.embeddedVersion) || e.manifest.tag;
}
function wn(e) {
	return e.status === "found" ? {
		model: e.version.modelNumber,
		build: e.version.buildDate,
		raw: e.version.raw
	} : {
		model: null,
		build: null,
		raw: null
	};
}
var Tn = class {
	deps;
	s = Sn();
	prog = null;
	listeners = /* @__PURE__ */ new Set();
	backupListeners = /* @__PURE__ */ new Set();
	running = !1;
	closing = !1;
	current = null;
	decision = null;
	keepBackup = null;
	constructor(e) {
		this.deps = e;
	}
	get state() {
		return this.s;
	}
	get busy() {
		return this.running || this.closing;
	}
	subscribe(e) {
		return this.listeners.add(e), e(this.s), () => this.listeners.delete(e);
	}
	onBackup(e) {
		return this.backupListeners.add(e), () => this.backupListeners.delete(e);
	}
	set(e) {
		this.s = {
			...this.s,
			...e
		};
		for (let e of this.listeners) try {
			e(this.s);
		} catch {}
	}
	read(e = {}) {
		return this.run(async () => {
			await this.ensureBackup(e.require);
			let t = this.s, n = t.match, r = wn(g(t.backup.sections.flash.data));
			return this.set({ phase: { name: "ready" } }), {
				model: n.kind === "matched" ? n.entry.modelNumber : r.model,
				build: r.build,
				mcu: t.device.mcu,
				name: n.kind === "matched" ? n.entry.name : null,
				serial: t.device.serial,
				eeprom: t.eeprom.slice(),
				layout: n.kind === "matched" ? n.layout : null,
				evidence: n.kind === "matched" ? n.evidence : null,
				backup: t.backup,
				catalogError: t.catalogError
			};
		});
	}
	write(e) {
		return this.run(async () => {
			let { made: t, target: n } = await this.writeFront(e, "enforce"), r = this.s.match;
			if (r.kind !== "matched") throw new Y("unknown-build", `Refused: the build on this light is not in the catalog with a settings layout${r.entry ? ` (${r.entry.modelNumber} ${r.entry.name})` : ""}, so its settings cannot be written.`);
			let i = Gt(r.layout, this.s.eeprom, r.evidence);
			if (!i.writable) throw new Y("unknown-build", `Refused: this light's build was matched by its default values (${r.entry.modelNumber} ${r.entry.name}, release ${r.manifest.tag}), and its settings cannot be written safely. ${Kt(i)} Nothing was written.`);
			let a;
			try {
				a = await n;
			} catch (e) {
				let n = this.s.backup.versionString ? _(this.s.backup.versionString) : null, i = r.evidence === "defaults" && n?.modelNumber === t.model.trim() && n.buildDate === t.build.trim();
				if (!(e instanceof Y && e.code === "unknown-build" && i)) throw e;
				a = { layout: r.layout };
			}
			let o = Bt(a.layout, r.layout);
			if (o) throw new Y("mismatch", `Refused: the image was made for ${t.model} ${t.build}, whose settings differ from this light's build (${r.entry.modelNumber} ${Cn(r)}) in ${o.what}: ${o.image} against ${o.light}.`, {
				field: o.what,
				expected: o.image,
				found: o.light
			});
			let s = at(r.layout, this.s.eeprom), c = Ut(r.layout, e.eeprom, s.values);
			if (!c.ok) throw new Y("invalid-image", `Refused: the image cannot be written: ${c.problems.join("; ")}.`, { problems: c.problems });
			let l = ot(r.layout, s.values, c.values);
			if (l.length === 0) return this.set({
				phase: { name: "ready" },
				notice: {
					level: "info",
					text: "The image holds the settings the light has already. Nothing was written."
				}
			}), {
				changes: [],
				eeprom: this.s.eeprom.slice()
			};
			let u = l.map((e) => ({
				...e,
				text: Lt(r.layout, e)
			}));
			await this.confirmation({
				name: "confirming",
				changes: u
			});
			let { plan: d, ...f } = await this.writeConfirmed(r.layout, c.values, u);
			return f;
		});
	}
	writeEeprom(e) {
		return this.run(async () => {
			let t = Nn(e), { made: n, target: r } = await this.writeFront(t, t.layoutMode), i = this.versionCheck(n);
			t.version === "strict" && Pn(i);
			let a = Wt(t.eeprom, this.s.eeprom.length);
			if (!a.ok) throw An(a.problems);
			let o = (e) => this.writeBytes(a.bytes, i, t.note, t.layoutMode, e);
			if (t.layoutMode === "skip") return o([]);
			if (this.s.match.kind !== "matched") {
				if (t.layoutMode === "enforce") throw new Y("unknown-build", `Refused: the flasher does not know where the firmware on this light (${kn(this.identified())}) keeps its settings, and this page writes only settings the flasher can check (layout mode enforce). Nothing was written.`);
				return o([this.s.catalogError ? yn(this.s.catalogError) : bn]);
			}
			let s = t.layoutMode === "advise" ? [] : null, c = await this.knownChecks(a.bytes, n, r, s);
			return c ? this.writeKnown(c, i, t.note) : o(s);
		});
	}
	confirm() {
		let e = this.decision;
		this.s.phase.name === "confirming" && e && (this.decision = null, e.resolve());
	}
	cancel() {
		let e = this.decision;
		this.s.phase.name === "confirming" && e && (this.decision = null, e.reject(hn()));
	}
	async startOver() {
		if (!this.closing) {
			this.closing = !0;
			try {
				this.cancel(), await this.current?.catch(() => void 0), await this.drop(), this.set({ ...Sn() });
			} finally {
				this.closing = !1, this.set({});
			}
		}
	}
	markZipSaved() {
		this.s.backup && this.set({ zipSaved: !0 });
	}
	handover() {
		let e = this.s.backup;
		return e ? {
			backup: e,
			zipName: Je(e).name,
			zip: () => Je(e).bytes
		} : null;
	}
	async writeFront(e, t) {
		let n = e?.madeFor;
		if (typeof n?.model != "string" || typeof n?.build != "string" || !n.model.trim() || !n.build.trim()) throw new Y("invalid-image", "Refused: the image does not name the model and build it was made for.");
		if (!(typeof e.eeprom == "string" || e.eeprom instanceof Uint8Array)) throw new Y("invalid-image", "Refused: no EEPROM image was given (Intel HEX text or bytes).");
		let r = t === "skip" ? null : this.resolveBuild(n.model.trim(), n.build.trim());
		if (r?.catch(() => void 0), await this.ensureBackup(e.require), this.s.catalogError && t !== "skip" && (this.set({ phase: {
			name: "reading",
			section: "catalog",
			progress: {
				done: 1,
				total: 1
			}
		} }), this.set(await this.matchLight(this.s.backup)), this.s.catalogError && t === "enforce")) throw vn(this.s.catalogError);
		return {
			made: n,
			target: r
		};
	}
	versionCheck(e) {
		let t = {
			model: e.model.trim(),
			build: e.build.trim()
		}, n = this.s.backup.versionString, r = n ? _(n) : null;
		if (!r) return {
			outcome: "missing",
			madeFor: t,
			light: null
		};
		let i = {
			model: r.modelNumber,
			build: r.buildDate
		};
		return {
			outcome: i.model === t.model && i.build === t.build ? "match" : "differs",
			madeFor: t,
			light: i
		};
	}
	async knownChecks(e, t, n, r) {
		let i = (e, t) => {
			if (!r) throw e;
			r.push(t);
		}, a = this.s.match, o = `${a.entry.modelNumber} ${a.entry.name}, release ${a.manifest.tag}`, s = Gt(a.layout, this.s.eeprom, a.evidence);
		s.writable || i(new Y("unknown-build", `Refused: this light's build was matched by its default values (${o}), and its settings cannot be written safely. ${Kt(s)} Nothing was written.`), `this light was recognised only by its default values (${o}), and its saved settings do not fit that firmware: ${Kt(s)}`);
		let c = null;
		try {
			c = await n;
		} catch (e) {
			if (e instanceof Y && e.code === "unknown-build") c = { layout: a.layout };
			else if (e instanceof _n) i(e, `${yn(e.why)}, so the layout of ${t.model} ${t.build} was not compared with the light's`);
			else throw e;
		}
		let l = c && Bt(c.layout, a.layout);
		l && i(new Y("mismatch", `Refused: the image was made for ${t.model} ${t.build}, whose settings differ from this light's build (${a.entry.modelNumber} ${Cn(a)}) in ${l.what}: ${l.image} against ${l.light}. Nothing was written.`, {
			field: l.what,
			expected: l.image,
			found: l.light
		}), `these settings were made for firmware ${t.model} ${t.build}, which stores ${l.what} differently from this light's firmware, so they may come out wrong`);
		let u = this.s.eeprom, d = u.slice();
		for (let [t, n] of e) d[t] = n;
		let f = a.layout.eepStart + 1 + a.layout.size, p = cn(u, e).filter((e) => e.offset < a.layout.eepStart || e.offset >= f);
		if (p.length) {
			let e = p.map((e) => ln(e.offset)).join(", "), t = `${p.length} ${p.length === 1 ? "byte" : "bytes"}`;
			i(new Y("invalid-image", `Refused: the image also changes ${t} outside the firmware's settings (at ${e}), which the flasher cannot check. Nothing was written.`, { problems: [`changes outside the settings at ${e}`] }), `the image also changes ${t} outside the firmware's settings (at ${e}), which the flasher cannot check`);
		}
		let m = at(a.layout, u), h = Ut(a.layout, d, m.values);
		if (!h.ok) {
			if (!r) throw An(h.problems);
			for (let e of h.problems) r.push(e);
		}
		return r?.length || !h.ok ? null : {
			layout: a.layout,
			values: h.values,
			changes: ot(a.layout, m.values, h.values)
		};
	}
	async writeKnown(e, t, n) {
		let { layout: r, values: i, changes: a } = e;
		if (a.length === 0) return this.set({
			phase: { name: "ready" },
			notice: {
				level: "info",
				text: "The image holds the settings the light has already. Nothing was written."
			}
		}), {
			bytes: [],
			changes: [],
			layoutChecked: !0,
			versionCheck: t.outcome,
			layoutWarnings: [],
			eeprom: this.s.eeprom.slice()
		};
		let o = a.map((e) => ({
			...e,
			text: Lt(r, e)
		})), s = this.s.eeprom.slice();
		await this.confirmation({
			name: "confirming",
			changes: o,
			version: t,
			note: n
		});
		let { plan: c, ...l } = await this.writeConfirmed(r, i, o), u = [];
		return c.image.forEach((e, t) => {
			let n = r.eepStart + t;
			s[n] !== e && u.push({
				offset: n,
				old: s[n],
				new: e
			});
		}), {
			bytes: u,
			changes: l.changes,
			layoutChecked: !0,
			versionCheck: t.outcome,
			layoutWarnings: [],
			eeprom: l.eeprom
		};
	}
	async writeBytes(e, t, n, r, i) {
		let a = this.s.eeprom.slice(), o = cn(a, e);
		if (o.length === 0) return this.set({
			phase: { name: "ready" },
			notice: {
				level: "info",
				text: "The image holds the bytes the light has already. Nothing was written."
			}
		}), {
			bytes: [],
			changes: [],
			layoutChecked: !1,
			versionCheck: t.outcome,
			layoutWarnings: i,
			eeprom: a
		};
		await this.confirmation({
			name: "confirming",
			changes: [],
			version: t,
			bytes: {
				madeFor: t.madeFor,
				identified: this.identified(),
				note: n,
				layoutMode: r,
				warnings: i,
				bytes: o
			}
		});
		let s = this.prog, c = this.s.device.mcu, l;
		try {
			await this.recheck(a), l = await dn(s, c, a, e, (e, t, n) => this.set({ phase: e === "write" ? {
				name: "writing",
				progress: {
					done: t,
					total: n
				}
			} : {
				name: "verifying",
				progress: {
					done: t,
					total: n
				}
			} }));
		} catch (e) {
			throw e instanceof Y ? e : (await this.lose(), new Y("connection", `The connection was lost while writing the EEPROM (${e.message}). Reconnect the light; the EEPROM from before the write is in the backup taken before it.`));
		}
		if (this.set({ eeprom: l.readBack.slice() }), !l.ok) {
			let e = ln(l.offset);
			throw new Y("verify", `The EEPROM read back differs from what was written, first at ${e}. The EEPROM from before the write is in the backup taken before it.`, { field: e });
		}
		let u = l.changes.length;
		return this.set({
			phase: { name: "ready" },
			written: u,
			writtenBytes: !0,
			notice: {
				level: "info",
				text: `${u} ${u === 1 ? "byte" : "bytes"} written and verified. The light starts with them after it is disconnected.`
			}
		}), {
			bytes: l.changes,
			changes: [],
			layoutChecked: !1,
			versionCheck: t.outcome,
			layoutWarnings: i,
			eeprom: l.readBack.slice()
		};
	}
	identified() {
		let e = this.s.match;
		if (e.kind === "matched") return {
			kind: "known",
			model: e.entry.modelNumber,
			name: e.entry.name,
			release: e.manifest.tag
		};
		if (e.kind === "unknown" && e.reason === "no-layout" && e.entry) return {
			kind: "no-layout",
			model: e.entry.modelNumber,
			name: e.entry.name,
			release: e.manifest?.tag ?? ""
		};
		let t = this.s.backup.versionString;
		return t ? {
			kind: "version-only",
			versionString: t
		} : { kind: "no-version" };
	}
	async recheck(e) {
		this.set({ phase: {
			name: "writing",
			progress: {
				done: 0,
				total: 1
			}
		} });
		let t = await this.prog.readSection("eeprom", this.s.device.mcu, 0, e.length);
		if (t.length !== e.length || t.some((t, n) => t !== e[n])) throw this.set({
			backup: null,
			match: null,
			eeprom: null,
			keep: null,
			zipSaved: !1,
			catalogError: null
		}), gn();
	}
	async run(e) {
		if (this.running || this.closing) {
			let e = xn();
			throw this.set({ notice: {
				level: "fault",
				text: e.message,
				code: e.code
			} }), e;
		}
		this.running = !0, this.set({
			notice: null,
			written: null,
			writtenBytes: !1
		});
		let t = (async () => {
			try {
				let t = await e();
				return this.s.notice?.code === "busy" && this.set({ notice: null }), t;
			} catch (e) {
				let t = e instanceof Y ? e : new Y("connection", `The connection to the light was lost (${e.message}).`), n = t.code === "verify" || t.code === "connection" ? {
					name: "failed",
					code: t.code,
					message: t.message
				} : this.prog ? { name: "ready" } : { name: "idle" };
				throw this.set({
					phase: n,
					notice: {
						level: t.code === "cancelled" ? "info" : "fault",
						text: t.message,
						code: t.code
					}
				}), t;
			} finally {
				this.running = !1, this.decision = null, this.current = null, this.set({});
			}
		})();
		return this.current = t, t;
	}
	async drop() {
		let e = this.prog;
		this.prog = null, e && await e.disconnect().catch(() => void 0);
	}
	async lose() {
		await this.drop();
	}
	async ensureBackup(e) {
		if (this.prog && this.s.device && await this.sameLight()) {
			if (!this.s.backup) return this.readBackup(e);
			let t = wn(g(this.s.backup.sections.flash.data));
			On(e, {
				model: t.model,
				mcu: this.s.device.mcu,
				build: t.build,
				serial: this.s.device.serial
			});
		} else await this.drop(), this.set({
			device: null,
			backup: null,
			match: null,
			eeprom: null,
			keep: null,
			zipSaved: !1,
			catalogError: null
		}), await this.connect(e), await this.readBackup(e);
	}
	async sameLight() {
		let e = this.prog, t = this.s.device;
		try {
			return tn(await e.readSignature()) === t.signature && await En(e, t.mcu) === t.serial;
		} catch {
			return !1;
		}
	}
	async connect(e) {
		this.set({ phase: { name: "connecting" } });
		let t;
		try {
			t = await this.deps.open();
		} catch (e) {
			throw e instanceof Y ? e : e.name === "NotFoundError" ? new Y("no-adapter", "No adapter was chosen.") : e instanceof J ? new Y("no-adapter", e.message) : new Y("no-adapter", `The adapter could not be opened (${e.message}).`);
		}
		this.set({ adapter: t.protocol });
		try {
			let n = await t.connect();
			if (n.locked || !n.signature) throw await t.disconnect().catch(() => void 0), new Y("locked", "The light is locked: its lock bits prevent reading memory, so no backup can be made. Nothing was erased or written; unlocking needs the full page.");
			let r = rn(n.signature), i = tn(n.signature);
			if (!r) throw await t.disconnect().catch(() => void 0), new Y("no-light", `The chip on the adapter (signature ${i}) is not an MCU of any light in the catalog. Nothing will be written.`);
			let a = await En(t, r);
			On(e, {
				model: null,
				mcu: r,
				build: null,
				serial: a
			}, ["mcu", "serial"]), this.prog = t, this.set({ device: {
				mcu: r,
				protocol: n.protocol,
				signature: i,
				serial: a,
				flashBytes: q[r].regions.flash.size
			} });
		} catch (e) {
			throw e instanceof Y ? (this.prog !== t && await t.disconnect().catch(() => void 0), e) : (await t.disconnect().catch(() => void 0), new Y("no-light", e instanceof on || e instanceof J ? e.message : `No light answered (${e.message}).`));
		}
	}
	async readBackup(e) {
		let t = this.prog, n = this.s.device, r = q[n.mcu], i = (this.deps.now ?? (() => /* @__PURE__ */ new Date()))(), a = {}, o = r.sections.reduce((e, t) => e + $t(r, t).size, 0), s = 0, c = null;
		try {
			for (let i of r.sections) {
				let l = $t(r, i), u = new Uint8Array(l.size);
				for (let e = 0; e < l.size; e += mn) {
					this.set({ phase: {
						name: "reading",
						section: i,
						progress: {
							done: s,
							total: o
						}
					} });
					let r = Math.min(mn, l.size - e), a = await t.readSection(i, n.mcu, e, r);
					if (a.length !== r) throw Error(`short read in ${i} at offset 0x${e.toString(16)}`);
					u.set(a, e), s += r;
				}
				if (a[i] = {
					address: l.address,
					data: u,
					sha256: await Ae(u)
				}, i === "flash") {
					c = g(u);
					let t = wn(c);
					On(e, {
						model: t.model,
						mcu: n.mcu,
						build: t.build,
						serial: n.serial
					});
				}
			}
		} catch (e) {
			throw e instanceof Y ? e : (await this.lose(), new Y("connection", `The connection was lost while reading the light (${e.message}). No backup was made; reconnect the light and try again.`));
		}
		this.set({ phase: {
			name: "reading",
			section: "catalog",
			progress: {
				done: s,
				total: o
			}
		} });
		let l = wn(c), u = {
			mcu: n.mcu,
			signature: n.signature,
			serial: n.serial,
			createdAt: i,
			modelNumber: l.model,
			versionString: l.raw,
			flashEmpty: c.status === "empty",
			sections: a
		}, { match: d, catalogError: f } = await this.matchLight(u);
		this.set({
			backup: u,
			match: d,
			eeprom: a.eeprom.data.slice(),
			zipSaved: !1,
			keep: null,
			catalogError: f
		}), await this.handOver();
	}
	async matchLight(e) {
		if (e.flashEmpty || !e.versionString) return {
			match: {
				kind: "unknown",
				reason: "no-version"
			},
			catalogError: null
		};
		try {
			return {
				match: await S({
					flash: e.sections.flash.data,
					versionString: e.versionString,
					mcu: e.mcu
				}, this.deps.catalog),
				catalogError: null
			};
		} catch (e) {
			return {
				match: {
					kind: "unknown",
					reason: "no-match"
				},
				catalogError: e?.message || String(e)
			};
		}
	}
	async handOver() {
		let e = this.handover();
		for (let t of this.backupListeners) try {
			t(e);
		} catch {}
		let t = this.keepBackup;
		if (t) try {
			let n = await t(e);
			this.set({ keep: {
				kind: "kept",
				word: typeof n == "string" && n.trim() ? n.trim() : "kept by the page"
			} });
		} catch (e) {
			this.set({ keep: {
				kind: "fault",
				message: e?.message || String(e)
			} });
		}
	}
	async resolveBuild(e, t) {
		let n = () => new Y("unknown-build", `Refused: the catalog has no build ${e} ${t} with a settings layout, so the image cannot be read.`), r = (e) => e?.message || String(e), i;
		try {
			i = await this.deps.catalog.index();
		} catch (e) {
			throw vn(r(e));
		}
		let a = null;
		for (let n of i.releases) {
			let i;
			try {
				i = await this.deps.catalog.manifest(n.manifest);
			} catch (e) {
				a ??= r(e);
				continue;
			}
			for (let n of i.entries) {
				if (n.modelNumber !== e || n.embeddedVersion !== `${e}.${t}` || !n.layout) continue;
				let o;
				try {
					o = await this.deps.catalog.layout(i, n.layout);
				} catch (e) {
					a ??= r(e);
					continue;
				}
				if (!o.combined) return {
					entry: n,
					manifest: i,
					layout: o
				};
			}
		}
		throw a ? vn(a) : n();
	}
	confirmation(e) {
		return new Promise((t, n) => {
			this.decision = {
				resolve: t,
				reject: n
			}, this.set({ phase: e });
		});
	}
	async writeConfirmed(e, t, n) {
		let r = this.prog, i = this.s.device.mcu, a = this.s.eeprom, o;
		try {
			await this.recheck(a), o = await sn(r, i, e, a, t, (e, t, n) => this.set({ phase: e === "write" ? {
				name: "writing",
				progress: {
					done: t,
					total: n
				}
			} : {
				name: "verifying",
				progress: {
					done: t,
					total: n
				}
			} }));
		} catch (e) {
			throw e instanceof Y ? e : (await this.lose(), new Y("connection", `The connection was lost while writing settings (${e.message}). Reconnect the light; the settings from before the write are in the backup taken before it.`));
		}
		if (this.set({ eeprom: o.readBack.slice() }), !o.ok) throw new Y("verify", `The settings read back differ from what was written, first at ${o.field}. The settings from before the write are in the backup taken before it.`, { field: o.field });
		let s = n.length;
		return this.set({
			phase: { name: "ready" },
			written: s,
			notice: {
				level: "info",
				text: `Settings written and verified (${s} ${s === 1 ? "change" : "changes"}). The light starts with them after it is disconnected.`
			}
		}), {
			changes: n.map((e) => ({
				label: e.text.label,
				name: e.text.name,
				from: e.text.from,
				to: e.text.to,
				field: e.label,
				old: e.old,
				new: e.new
			})),
			eeprom: o.readBack.slice(),
			plan: o.plan
		};
	}
};
async function En(e, t) {
	try {
		let n = await e.readSerial(t);
		return n ? nn(n) : null;
	} catch {
		return null;
	}
}
var Dn = {
	model: "model",
	mcu: "MCU",
	build: "build",
	serial: "serial number"
};
function On(e, t, n) {
	if (e) for (let r of n ?? [
		"model",
		"mcu",
		"build",
		"serial"
	]) {
		let n = e[r];
		if (n == null || n === "") continue;
		let i = t[r];
		if (!(r === "serial" ? i?.toUpperCase() === String(n).replace(/\s+/g, "").toUpperCase() : i === String(n))) throw new Y("mismatch", `Refused: the page requires ${Dn[r]} ${n}, but the light has ${i ?? "none"}.`, {
			field: r,
			expected: String(n),
			found: i ?? "none"
		});
	}
}
function kn(e) {
	switch (e.kind) {
		case "known":
		case "no-layout": return `${e.model} ${e.name}${e.release ? `, release ${e.release}` : ""}`;
		case "version-only": return `version string ${e.versionString}`;
		case "no-version": return "no version string";
	}
}
function An(e) {
	return new Y("invalid-image", `Refused: the settings from this page cannot be written: ${e.join("; ")}. Nothing was written.`, { problems: e });
}
function X(e) {
	return new Y("invalid-options", `Refused: this page called the flasher with options it does not support (${e}). Nothing was written; tell the page's owner.`);
}
var jn = /^[0-9A-Za-z][0-9A-Za-z=._-]{0,15}$/, Mn = /^(\d{4}-\d{2}-\d{2}|0\.[0-9a-f]{7,40})$/;
function Nn(e) {
	if (!e || typeof e != "object") throw X("no options object");
	let t = e;
	if (t.layout !== void 0) throw X("\"layout\" is not an option; the layout mode is \"layoutMode\"");
	let n = t.madeFor, r = n?.model, i = n?.build;
	if (typeof r != "string" || typeof i != "string") throw X("madeFor needs a model and a build");
	if (!jn.test(r.trim())) throw X("madeFor.model must be a model number such as 0631");
	if (/^[0-9a-f]{7,40}$/.test(i.trim())) throw X(`madeFor.build "${i.trim()}" is a bare commit; a build without a date is written "0.${i.trim()}"`);
	if (!Mn.test(i.trim())) throw X("madeFor.build must be a build date YYYY-MM-DD or 0.<commit> for a build without release tags");
	let a = t.eeprom;
	if (!(typeof a == "string" || a instanceof Uint8Array)) throw new Y("invalid-image", "Refused: no EEPROM image was given (Intel HEX text or bytes). Nothing was written.");
	let o = t.version ?? "strict";
	if (o !== "strict" && o !== "warn") throw X(`the version mode ${JSON.stringify(String(o))} is not strict or warn`);
	let s = t.layoutMode ?? "advise";
	if (s !== "enforce" && s !== "advise" && s !== "skip") throw X(`the layout mode ${JSON.stringify(String(s))} is not enforce, advise or skip`);
	let c = t.note ?? null;
	if (c !== null && (typeof c != "string" || c.length > pn)) throw X(`the note must be text of at most ${pn} characters`);
	let l = t.require ? { ...t.require } : void 0;
	return {
		eeprom: typeof a == "string" ? a : a.slice(),
		madeFor: {
			model: r.trim(),
			build: i.trim()
		},
		version: o,
		layoutMode: s,
		note: typeof c == "string" && c.trim() ? c : null,
		require: l,
		adapter: t.adapter
	};
}
function Pn(e) {
	let t = `${e.madeFor.model} ${e.madeFor.build}`;
	if (!e.light) throw new Y("mismatch", `Refused: these settings are for firmware ${t}, but the light does not report its firmware version, so the flasher cannot tell whether they fit. Nothing was written.`, {
		field: "version",
		expected: `${e.madeFor.model}.${e.madeFor.build}`,
		found: "none"
	});
	let n = e.light.model === e.madeFor.model ? e.light.build === e.madeFor.build ? null : "build" : "model";
	if (n) throw new Y("mismatch", `Refused: these settings are for firmware ${t}, but the light runs ${e.light.model} ${e.light.build} (the ${Dn[n]} differs). Nothing was written. Settings made for ${e.light.model} ${e.light.build} are needed.`, {
		field: n,
		expected: e.madeFor[n],
		found: e.light[n]
	});
}
function Fn(e, t) {
	return e.endsWith("/") ? `${e}${t}` : `${e}/${t}`;
}
async function In(e) {
	let t = await fetch(e, { cache: "no-cache" });
	if (!t.ok) throw Error(`${e}: HTTP ${t.status}`);
	return await t.json();
}
var Ln = (e) => e.split("/").map(encodeURIComponent).join("/"), Rn = (e) => `releases/${encodeURIComponent(e.tag)}`, zn = (e, t, n = "./") => Fn(n, `${Rn(e)}/hex/${encodeURIComponent(t)}`), Bn = (e = "./") => In(Fn(e, "releases.json"));
async function Vn(e = "./") {
	let t = Fn(e, "layout-releases.json"), n = await fetch(t, { cache: "no-cache" });
	if (n.status === 404) return {
		schema: 1,
		releases: []
	};
	if (!n.ok) throw Error(`${t}: HTTP ${n.status}`);
	return await n.json();
}
async function Hn(e = "./") {
	let t = Fn(e, "fingerprints.json"), n = await fetch(t, { cache: "no-cache" });
	if (n.status === 404) return null;
	if (!n.ok) throw Error(`${t}: HTTP ${n.status}`);
	return await n.json();
}
var Un = (e, t = "./") => In(Fn(t, e));
async function Wn(e, t, n = "./") {
	let r = await fetch(zn(t, e.file, n));
	if (!r.ok) throw Error(`${e.file}: HTTP ${r.status}`);
	let i = new Uint8Array(await r.arrayBuffer());
	if (await Ae(i) !== e.sha256) throw Error(`${e.file} does not match the catalog checksum; not flashing.`);
	let a = Le(new TextDecoder().decode(i));
	if (a.address !== 0) throw Error(`${e.file} does not start at address 0.`);
	return a.data;
}
var Gn = (e, t, n = "./") => In(Fn(n, `${Rn(e)}/${Ln(t)}`));
function Kn(e) {
	let t = /* @__PURE__ */ new Map();
	return {
		index: () => Bn(e),
		layoutIndex: () => Vn(e),
		manifest: (n) => {
			let r = t.get(n);
			return r || t.set(n, r = Un(n, e)), r;
		},
		hexImage: (t, n) => Wn(t, n, e),
		layout: (t, n) => Gn(t, n, e),
		fingerprints: () => Hn(e)
	};
}
var qn = "NVMProg ", Jn = "NVMErase", Yn = "NVMUs&te", Xn = class {
	LDCS_RESPONSE_BYTES = 1;
	updiPhy = null;
	setPhysical(e) {
		this.updiPhy = e;
	}
	async initSessionParameters() {
		await this.stcs(3, 8), await this.enableAck();
	}
	async disableAck() {
		await this.stcs(2, 136);
	}
	async enableAck() {
		await this.stcs(2, 128);
	}
	async initDatalink() {
		if (await this.initSessionParameters(), !await this.checkDatalink() && (this.updiPhy && await this.updiPhy.sendDoubleBreak(), await this.initSessionParameters(), !await this.checkDatalink())) throw Error("UPDI initialisation failed");
	}
	async checkDatalink() {
		try {
			if (await this.ldcs(0) !== 0) return !0;
		} catch {
			return !1;
		}
		return !1;
	}
	async ldcs(e) {
		if (!this.updiPhy) throw Error("Physical layer not initialized");
		await this.updiPhy.send(new Uint8Array([85, 128 | e & 15]));
		let t = await this.updiPhy.receive(this.LDCS_RESPONSE_BYTES);
		if (t.length !== this.LDCS_RESPONSE_BYTES) throw Error(`Unexpected number of bytes in response: ${t.length} byte(s), expected ${this.LDCS_RESPONSE_BYTES} byte(s)`);
		return t[0];
	}
	async stcs(e, t) {
		if (!this.updiPhy) throw Error("Physical layer not initialized");
		await this.updiPhy.send(new Uint8Array([
			85,
			192 | e & 15,
			t
		]));
	}
	async ldPtrInc(e) {
		if (!this.updiPhy) throw Error("Physical layer not initialized");
		return await this.updiPhy.send(new Uint8Array([85, 36])), await this.updiPhy.receive(e);
	}
	async ldPtrInc16(e) {
		if (!this.updiPhy) throw Error("Physical layer not initialized");
		return await this.updiPhy.send(new Uint8Array([85, 37])), await this.updiPhy.receive(e << 1);
	}
	async stPtrInc(e) {
		if (!this.updiPhy) throw Error("Physical layer not initialized");
		await this.updiPhy.send(new Uint8Array([
			85,
			100,
			e[0]
		]));
		let t = await this.updiPhy.receive(1);
		if (t.length !== 1 || t[0] !== 64) throw Error("ACK error with st_ptr_inc");
		let n = 1;
		for (; n < e.length;) {
			await this.updiPhy.send(new Uint8Array([e[n]]));
			let t = await this.updiPhy.receive(1);
			if (t.length !== 1 || t[0] !== 64) throw Error("Error with st_ptr_inc");
			n += 1;
		}
	}
	async stPtrInc16(e) {
		if (!this.updiPhy) throw Error("Physical layer not initialized");
		if (e.length === 2) {
			await this.updiPhy.send(new Uint8Array([
				85,
				101,
				e[0],
				e[1]
			]));
			let t = await this.updiPhy.receive(1);
			if (t.length !== 1 || t[0] !== 64) throw Error("ACK error with st_ptr_inc16");
		} else await this.disableAck(), await this.updiPhy.send(new Uint8Array([85, 101])), await this.updiPhy.send(new Uint8Array(e)), await this.enableAck();
	}
	async repeat(e) {
		if (e - 1 > 256) throw Error("Invalid repeat count!");
		if (--e, !this.updiPhy) throw Error("Physical layer not initialized");
		await this.updiPhy.send(new Uint8Array([
			85,
			160,
			e & 255
		]));
	}
	async readSib() {
		if (!this.updiPhy) throw Error("Physical layer not initialized");
		let e = await this.updiPhy.sib();
		return Array.from(e).map((e) => String.fromCharCode(e)).join("");
	}
	async key(e, t) {
		if (!this.updiPhy) throw Error("Physical layer not initialized");
		let n = typeof t == "string" ? t.split("").map((e) => e.charCodeAt(0)) : t;
		if (n.length !== 8 << e) throw Error("Invalid KEY length!");
		await this.updiPhy.send(new Uint8Array([85, 224 | e])), await this.updiPhy.send(new Uint8Array(n.reverse()));
	}
	async ld(e) {
		throw Error("ld() must be implemented in subclass");
	}
	async ld16(e) {
		throw Error("ld16() must be implemented in subclass");
	}
	async st(e, t) {
		throw Error("st() must be implemented in subclass");
	}
	async st16(e, t) {
		throw Error("st16() must be implemented in subclass");
	}
	async stPtr(e) {
		throw Error("stPtr() must be implemented in subclass");
	}
	async stDataPhase(e) {
		if (!this.updiPhy) throw Error("Physical layer not initialized");
		let t = await this.updiPhy.receive(1);
		if (t.length !== 1 || t[0] !== 64) throw Error("Error with st");
		await this.updiPhy.send(new Uint8Array(e));
		let n = await this.updiPhy.receive(1);
		if (n.length !== 1 || n[0] !== 64) throw Error("Error with st");
	}
}, Zn = class extends Xn {
	async ld(e) {
		if (!this.updiPhy) throw Error("Physical layer not initialized");
		return await this.updiPhy.send(new Uint8Array([
			85,
			4,
			e & 255,
			e >> 8 & 255
		])), (await this.updiPhy.receive(1))[0];
	}
	async ld16(e) {
		if (!this.updiPhy) throw Error("Physical layer not initialized");
		return await this.updiPhy.send(new Uint8Array([
			85,
			5,
			e & 255,
			e >> 8 & 255
		])), await this.updiPhy.receive(2);
	}
	async st(e, t) {
		if (!this.updiPhy) throw Error("Physical layer not initialized");
		await this.updiPhy.send(new Uint8Array([
			85,
			68,
			e & 255,
			e >> 8 & 255
		])), await this.stDataPhase(new Uint8Array([t & 255]));
	}
	async st16(e, t) {
		if (!this.updiPhy) throw Error("Physical layer not initialized");
		await this.updiPhy.send(new Uint8Array([
			85,
			69,
			e & 255,
			e >> 8 & 255
		])), await this.stDataPhase(new Uint8Array([t & 255, t >> 8 & 255]));
	}
	async stPtr(e) {
		if (!this.updiPhy) throw Error("Physical layer not initialized");
		await this.updiPhy.send(new Uint8Array([
			85,
			105,
			e & 255,
			e >> 8 & 255
		]));
		let t = await this.updiPhy.receive(1);
		if (t.length !== 1 || t[0] !== 64) throw Error("Error with st_ptr");
	}
}, Qn = class extends Xn {
	async ld(e) {
		if (!this.updiPhy) throw Error("Physical layer not initialized");
		return await this.updiPhy.send(new Uint8Array([
			85,
			8,
			e & 255,
			e >> 8 & 255,
			e >> 16 & 255
		])), (await this.updiPhy.receive(1))[0];
	}
	async ld16(e) {
		if (!this.updiPhy) throw Error("Physical layer not initialized");
		return await this.updiPhy.send(new Uint8Array([
			85,
			9,
			e & 255,
			e >> 8 & 255,
			e >> 16 & 255
		])), await this.updiPhy.receive(2);
	}
	async st(e, t) {
		if (!this.updiPhy) throw Error("Physical layer not initialized");
		await this.updiPhy.send(new Uint8Array([
			85,
			72,
			e & 255,
			e >> 8 & 255,
			e >> 16 & 255
		])), await this.stDataPhase(new Uint8Array([t & 255]));
	}
	async st16(e, t) {
		if (!this.updiPhy) throw Error("Physical layer not initialized");
		await this.updiPhy.send(new Uint8Array([
			85,
			73,
			e & 255,
			e >> 8 & 255,
			e >> 16 & 255
		])), await this.stDataPhase(new Uint8Array([t & 255, t >> 8 & 255]));
	}
	async stPtr(e) {
		if (!this.updiPhy) throw Error("Physical layer not initialized");
		await this.updiPhy.send(new Uint8Array([
			85,
			106,
			e & 255,
			e >> 8 & 255,
			e >> 16 & 255
		]));
		let t = await this.updiPhy.receive(1);
		if (t.length !== 1 || t[0] !== 64) throw Error("Error with st_ptr");
	}
}, $n = 115200, er = class {
	ibdly = 1e-4;
	port;
	baud;
	timeout;
	ser = null;
	initPromise;
	constructor(e, t, n) {
		this.port = e, this.baud = t ?? $n, this.timeout = n ?? 1e3, this.initPromise = this.initializePort();
	}
	async waitForInit() {
		await this.initPromise;
	}
	async initializePort() {
		try {
			await this.initialiseSerial(), await this.sendBreak();
		} catch (e) {
			throw e;
		}
	}
	async initialiseSerial() {
		try {
			await this.port.open({
				baudRate: this.baud,
				parity: "even",
				stopBits: 2
			});
		} catch (e) {
			throw e;
		}
	}
	async readWithTimeout(e) {
		let t = this.port.readable.getReader({ mode: "byob" });
		try {
			let n = new Uint8Array(e), r = 0;
			for (; r < e;) {
				let i = new ArrayBuffer(e - r), a = new Uint8Array(i), o = await Promise.race([t.read(a), new Promise((e, t) => setTimeout(() => t(/* @__PURE__ */ Error("Read timeout")), this.timeout))]);
				if (o.done) break;
				o.value && o.value.byteLength > 0 && (n.set(o.value, r), r += o.value.byteLength);
			}
			return n.subarray(0, r);
		} finally {
			t.releaseLock();
		}
	}
	async send(e) {
		if (!this.port.writable) throw Error("Serial port writable stream is not available");
		let t = this.port.writable.getWriter();
		try {
			await t.write(e);
			try {
				await this.readWithTimeout(e.length);
			} catch (e) {
				throw Error("No echo received for UPDI command: " + e);
			}
		} finally {
			t.releaseLock();
		}
	}
	async receive(e) {
		return await this.readWithTimeout(e);
	}
	async sib() {
		return await this.send(new Uint8Array([85, 230])), await this.receive(32);
	}
	async sendBreak() {
		this.port.setSignals({ break: !0 }), await this.sleep(25), this.port.setSignals({ break: !1 }), await this.sleep(1);
		try {
			await this.readWithTimeout(1);
		} catch {}
	}
	async sendDoubleBreak() {
		for (let e = 0; e < 2; e++) this.sendBreak();
	}
	async destroy() {
		if (this.port && this.port.readable) try {
			await this.port.readable.cancel();
		} catch {}
		if (this.port && this.port.writable) try {
			await this.port.writable.abort();
		} catch {}
		if (this.port) try {
			await this.port.close();
		} catch {}
	}
	sleep(e) {
		return new Promise((t) => setTimeout(t, e));
	}
}, tr = class {
	datalink;
	constructor(e) {
		this.datalink = e;
	}
	async readCs(e) {
		return await this.datalink.ldcs(e);
	}
	async writeCs(e, t) {
		await this.datalink.stcs(e, t);
	}
	async writeKey(e, t) {
		await this.datalink.key(e, t);
	}
	async readSib() {
		return await this.datalink.readSib();
	}
	async readByte(e) {
		return await this.datalink.ld(e);
	}
	async writeByte(e, t) {
		await this.datalink.st(e, t);
	}
	async readData(e, t) {
		if (t > 256) throw Error(`UPDI cannot read ${t} bytes in one go`);
		return await this.datalink.stPtr(e), t > 1 && await this.datalink.repeat(t), await this.datalink.ldPtrInc(t);
	}
	async readDataWords(e, t) {
		if (t > 128) throw Error(`UPDI cannot read ${t} words in one go`);
		return await this.datalink.stPtr(e), t > 1 && await this.datalink.repeat(t), await this.datalink.ldPtrInc16(t);
	}
	async writeDataWords(e, t) {
		let n = t.length;
		if (n === 2) {
			let n = t[0] + (t[1] << 8);
			await this.datalink.st16(e, n);
		} else {
			if (n > 512) throw Error(`UPDI cannot write ${n} bytes in one go`);
			await this.datalink.stPtr(e), await this.datalink.repeat(n >> 1), await this.datalink.stPtrInc16(t);
		}
	}
	async writeData(e, t) {
		let n = t.length;
		if (n === 1) {
			await this.datalink.st(e, t[0]);
			return;
		}
		if (n === 2) {
			await this.datalink.st(e, t[0]), await this.datalink.st(e + 1, t[1]);
			return;
		}
		let r = 0;
		for (; n;) {
			let i;
			i = n > 256 ? 256 : n, await this.datalink.stPtr(e), await this.datalink.repeat(i), await this.datalink.stPtrInc(t.slice(r, r + i)), r += i, e += i, n -= i;
		}
	}
}, nr = class {
	readwrite;
	device;
	constructor(e, t) {
		this.readwrite = e, this.device = t;
	}
	async chipErase() {
		throw Error("Not implemented");
	}
	async eraseFlashPage(e) {
		throw Error("Not implemented");
	}
	async eraseEeprom() {
		throw Error("Not implemented");
	}
	async eraseUserRow(e, t) {
		throw Error("Not implemented");
	}
	async writeFlash(e, t) {
		throw Error("Not implemented");
	}
	async writeUserRow(e, t) {
		throw Error("Not implemented");
	}
	async writeEeprom(e, t) {
		throw Error("Not implemented");
	}
	async writeFuse(e, t) {
		throw Error("Not implemented");
	}
}, rr = class {
	timeoutMs;
	startTime;
	constructor(e) {
		this.timeoutMs = e, this.startTime = Date.now();
	}
	expired() {
		return Date.now() - this.startTime > this.timeoutMs;
	}
}, ir = class e extends nr {
	static NVMCTRL_CTRLA = 0;
	static NVMCTRL_CTRLB = 1;
	static NVMCTRL_STATUS = 2;
	static NVMCTRL_INTCTRL = 3;
	static NVMCTRL_INTFLAGS = 4;
	static NVMCTRL_DATA = 6;
	static NVMCTRL_ADDR = 8;
	static NVMCMD_NOP = 0;
	static NVMCMD_WRITE_PAGE = 1;
	static NVMCMD_ERASE_PAGE = 2;
	static NVMCMD_ERASE_WRITE_PAGE = 3;
	static NVMCMD_PAGE_BUFFER_CLR = 4;
	static NVMCMD_CHIP_ERASE = 5;
	static NVMCMD_ERASE_EEPROM = 6;
	static NVMCMD_WRITE_FUSE = 7;
	static STATUS_WRITE_ERROR_bp = 2;
	static STATUS_EEPROM_BUSY_bp = 1;
	static STATUS_FLASH_BUSY_bp = 0;
	constructor(e, t) {
		super(e, t);
	}
	async chipErase() {
		if (!await this.waitNvmReady()) throw Error("Timeout waiting for NVM controller to be ready before chip erase");
		if (await this.executeNvmCommand(e.NVMCMD_CHIP_ERASE), !await this.waitNvmReady()) throw Error("Timeout waiting for NVM controller to be ready after chip erase");
	}
	async eraseFlashPage(t) {
		if (!await this.waitNvmReady()) throw Error("Timeout waiting for NVM controller to be ready before flash page erase");
		if (await this.readwrite.writeData(t, new Uint8Array([255])), await this.executeNvmCommand(e.NVMCMD_ERASE_PAGE), !await this.waitNvmReady()) throw Error("Timeout waiting for NVM controller to be ready after flash page erase");
	}
	async eraseEeprom() {
		if (!await this.waitNvmReady()) throw Error("Timeout waiting for NVM controller to be ready before EEPROM erase");
		if (await this.executeNvmCommand(e.NVMCMD_ERASE_EEPROM), !await this.waitNvmReady()) throw Error("Timeout waiting for NVM controller to be ready after EEPROM erase");
	}
	async eraseUserRow(t, n) {
		if (!await this.waitNvmReady()) throw Error("Timeout waiting for NVM controller to be ready before user row erase");
		for (let e = 0; e < n; e++) await this.readwrite.writeData(t + e, new Uint8Array([255]));
		if (await this.executeNvmCommand(e.NVMCMD_ERASE_PAGE), !await this.waitNvmReady()) throw Error("Timeout waiting for NVM controller to be ready after user row erase");
	}
	async writeFlash(e, t) {
		await this.writeNvm(e, t, !0);
	}
	async writeUserRow(e, t) {
		await this.writeEeprom(e, t);
	}
	async writeEeprom(t, n) {
		await this.writeNvm(t, n, !1, e.NVMCMD_ERASE_WRITE_PAGE);
	}
	async writeFuse(t, n) {
		if (!await this.waitNvmReady()) throw Error("Timeout waiting for NVM controller to be ready before fuse write");
		if (await this.readwrite.writeByte(this.device.nvmctrlAddress + e.NVMCTRL_ADDR, t & 255), await this.readwrite.writeByte(this.device.nvmctrlAddress + e.NVMCTRL_ADDR + 1, t >> 8 & 255), await this.readwrite.writeByte(this.device.nvmctrlAddress + e.NVMCTRL_DATA, n[0] & 255), await this.executeNvmCommand(e.NVMCMD_WRITE_FUSE), !await this.waitNvmReady()) throw Error("Timeout waiting for NVM controller to be ready after fuse write");
	}
	async writeNvm(t, n, r, i = e.NVMCMD_WRITE_PAGE) {
		if (!await this.waitNvmReady()) throw Error("Timeout waiting for NVM controller to be ready before page buffer clear");
		if (await this.executeNvmCommand(e.NVMCMD_PAGE_BUFFER_CLR), !await this.waitNvmReady()) throw Error("Timeout waiting for NVM controller to be ready after page buffer clear");
		if (r ? await this.readwrite.writeDataWords(t, n) : await this.readwrite.writeData(t, n), await this.executeNvmCommand(i), !await this.waitNvmReady()) throw Error("Timeout waiting for NVM controller to be ready after page write");
	}
	async waitNvmReady(t = 100) {
		let n = new rr(t);
		for (; !n.expired();) {
			let t = await this.readwrite.readByte(this.device.nvmctrlAddress + e.NVMCTRL_STATUS);
			if (t & 1 << e.STATUS_WRITE_ERROR_bp) throw Error("NVM error");
			if (!(t & (1 << e.STATUS_EEPROM_BUSY_bp | 1 << e.STATUS_FLASH_BUSY_bp))) return !0;
		}
		return !1;
	}
	async executeNvmCommand(t) {
		await this.readwrite.writeByte(this.device.nvmctrlAddress + e.NVMCTRL_CTRLA, t);
	}
}, ar = class e extends nr {
	static NVMCTRL_CTRLA = 0;
	static NVMCTRL_CTRLB = 1;
	static NVMCTRL_STATUS = 2;
	static NVMCTRL_INTCTRL = 3;
	static NVMCTRL_INTFLAGS = 4;
	static NVMCTRL_DATA = 6;
	static NVMCTRL_ADDR = 8;
	static NVMCMD_NOCMD = 0;
	static NVMCMD_NOOP = 1;
	static NVMCMD_FLASH_WRITE = 2;
	static NVMCMD_FLASH_PAGE_ERASE = 8;
	static NVMCMD_EEPROM_WRITE = 18;
	static NVMCMD_EEPROM_ERASE_WRITE = 19;
	static NVMCMD_EEPROM_BYTE_ERASE = 24;
	static NVMCMD_CHIP_ERASE = 32;
	static NVMCMD_EEPROM_ERASE = 48;
	static STATUS_WRITE_ERROR_bm = 48;
	static STATUS_WRITE_ERROR_bp = 4;
	static STATUS_EEPROM_BUSY_bp = 1;
	static STATUS_FLASH_BUSY_bp = 0;
	constructor(e, t) {
		super(e, t);
	}
	async chipErase() {
		if (!await this.waitNvmReady()) throw Error("Timeout waiting for NVM controller to be ready before chip erase");
		await this.executeNvmCommand(e.NVMCMD_CHIP_ERASE);
		let t = await this.waitNvmReady();
		if (await this.executeNvmCommand(e.NVMCMD_NOCMD), !t) throw Error("Timeout waiting for NVM controller to be ready after chip erase");
	}
	async eraseFlashPage(t) {
		if (!await this.waitNvmReady()) throw Error("Timeout waiting for NVM controller to be ready before flash page erase");
		await this.executeNvmCommand(e.NVMCMD_FLASH_PAGE_ERASE), await this.readwrite.writeData(t, new Uint8Array([255]));
		let n = await this.waitNvmReady();
		if (await this.executeNvmCommand(e.NVMCMD_NOCMD), !n) throw Error("Timeout waiting for NVM controller to be ready after flash page erase");
	}
	async eraseEeprom() {
		if (!await this.waitNvmReady()) throw Error("Timeout waiting for NVM controller to be ready before EEPROM erase");
		await this.executeNvmCommand(e.NVMCMD_EEPROM_ERASE);
		let t = await this.waitNvmReady();
		if (await this.executeNvmCommand(e.NVMCMD_NOCMD), !t) throw Error("Timeout waiting for NVM controller to be ready after EEPROM erase");
	}
	async eraseUserRow(e, t) {
		await this.eraseFlashPage(e);
	}
	async writeFlash(e, t) {
		await this.writeNvm(e, t, !0);
	}
	async writeUserRow(e, t) {
		await this.writeNvm(e, t, !1);
	}
	async writeEeprom(t, n) {
		let r = e.NVMCMD_EEPROM_ERASE_WRITE;
		if (!await this.waitNvmReady()) throw Error("Timeout waiting for NVM ready before command write");
		await this.executeNvmCommand(r), await this.readwrite.writeData(t, n);
		let i = await this.waitNvmReady();
		if (await this.executeNvmCommand(e.NVMCMD_NOCMD), !i) throw Error("Timeout waiting for NVM ready after data write");
	}
	async writeFuse(e, t) {
		await this.writeEeprom(e, t);
	}
	async writeNvm(t, n, r) {
		let i = e.NVMCMD_FLASH_WRITE;
		if (!await this.waitNvmReady()) throw Error("Timeout waiting for NVM controller to be ready before page buffer clear");
		await this.executeNvmCommand(i), r ? await this.readwrite.writeDataWords(t, n) : await this.readwrite.writeData(t, n);
		let a = await this.waitNvmReady();
		if (await this.executeNvmCommand(e.NVMCMD_NOCMD), !a) throw Error("Timeout waiting for NVM controller to be ready after data write");
	}
	async waitNvmReady(t = 100) {
		let n = new rr(t);
		for (; !n.expired();) {
			let t = await this.readwrite.readByte(this.device.nvmctrlAddress + e.NVMCTRL_STATUS);
			if (t & e.STATUS_WRITE_ERROR_bm) throw Error(`NVM error (${t >> e.STATUS_WRITE_ERROR_bp})`);
			if (!(t & (1 << e.STATUS_EEPROM_BUSY_bp | 1 << e.STATUS_FLASH_BUSY_bp))) return !0;
		}
		return !1;
	}
	async executeNvmCommand(t) {
		await this.readwrite.writeByte(this.device.nvmctrlAddress + e.NVMCTRL_CTRLA, t);
	}
}, or = class e extends nr {
	static NVMCTRL_CTRLA = 0;
	static NVMCTRL_CTRLB = 1;
	static NVMCTRL_INTCTRL = 4;
	static NVMCTRL_INTFLAGS = 5;
	static NVMCTRL_STATUS = 6;
	static NVMCTRL_DATA = 8;
	static NVMCTRL_ADDR = 12;
	static NVMCMD_NOCMD = 0;
	static NVMCMD_NOOP = 1;
	static NVMCMD_FLASH_PAGE_WRITE = 4;
	static NVMCMD_FLASH_PAGE_ERASE_WRITE = 5;
	static NVMCMD_FLASH_PAGE_ERASE = 8;
	static NVMCMD_FLASH_PAGE_BUFFER_CLEAR = 15;
	static NVMCMD_EEPROM_PAGE_WRITE = 20;
	static NVMCMD_EEPROM_PAGE_ERASE_WRITE = 21;
	static NVMCMD_EEPROM_PAGE_ERASE = 23;
	static NVMCMD_EEPROM_PAGE_BUFFER_CLEAR = 31;
	static NVMCMD_CHIP_ERASE = 32;
	static NVMCMD_EEPROM_ERASE = 48;
	static STATUS_WRITE_ERROR_bm = 112;
	static STATUS_WRITE_ERROR_bp = 4;
	static STATUS_EEPROM_BUSY_bp = 0;
	static STATUS_FLASH_BUSY_bp = 1;
	constructor(e, t) {
		super(e, t);
	}
	async chipErase() {
		if (!await this.waitNvmReady()) throw Error("Timeout waiting for NVM controller to be ready before chip erase");
		await this.executeNvmCommand(e.NVMCMD_CHIP_ERASE);
		let t = await this.waitNvmReady();
		if (await this.executeNvmCommand(e.NVMCMD_NOCMD), !t) throw Error("Timeout waiting for NVM controller to be ready after chip erase");
	}
	async eraseFlashPage(t) {
		if (!await this.waitNvmReady()) throw Error("Timeout waiting for NVM controller to be ready before flash page erase");
		await this.readwrite.writeData(t, new Uint8Array([255])), await this.executeNvmCommand(e.NVMCMD_FLASH_PAGE_ERASE);
		let n = await this.waitNvmReady();
		if (await this.executeNvmCommand(e.NVMCMD_NOCMD), !n) throw Error("Timeout waiting for NVM controller to be ready after flash page erase");
	}
	async eraseEeprom() {
		if (!await this.waitNvmReady()) throw Error("Timeout waiting for NVM controller to be ready before EEPROM erase");
		await this.executeNvmCommand(e.NVMCMD_EEPROM_ERASE);
		let t = await this.waitNvmReady();
		if (await this.executeNvmCommand(e.NVMCMD_NOCMD), !t) throw Error("Timeout waiting for NVM controller to be ready after EEPROM erase");
	}
	async eraseUserRow(e, t) {
		await this.eraseFlashPage(e);
	}
	async writeFlash(t, n) {
		await this.writeNvm(t, n, !0, e.NVMCMD_FLASH_PAGE_WRITE, e.NVMCMD_FLASH_PAGE_BUFFER_CLEAR);
	}
	async writeUserRow(t, n) {
		await this.writeNvm(t, n, !0, e.NVMCMD_FLASH_PAGE_WRITE, e.NVMCMD_FLASH_PAGE_BUFFER_CLEAR);
	}
	async writeEeprom(t, n) {
		await this.writeNvm(t, n, !1, e.NVMCMD_EEPROM_PAGE_ERASE_WRITE, e.NVMCMD_EEPROM_PAGE_BUFFER_CLEAR);
	}
	async writeFuse(e, t) {
		await this.writeEeprom(e, t);
	}
	async writeNvm(t, n, r, i = e.NVMCMD_FLASH_PAGE_WRITE, a = e.NVMCMD_FLASH_PAGE_BUFFER_CLEAR) {
		if (!await this.waitNvmReady()) throw Error("Timeout waiting for NVM controller to be ready before page buffer clear");
		if (await this.executeNvmCommand(a), !await this.waitNvmReady()) throw Error("Timeout waiting for NVM controller to be ready after page buffer clear");
		if (r ? await this.readwrite.writeDataWords(t, n) : await this.readwrite.writeData(t, n), await this.executeNvmCommand(i), !await this.waitNvmReady()) throw Error("Timeout waiting for NVM controller to be ready after page write");
		await this.executeNvmCommand(e.NVMCMD_NOCMD);
	}
	async waitNvmReady(t = 100) {
		let n = new rr(t);
		for (; !n.expired();) {
			let t = await this.readwrite.readByte(this.device.nvmctrlAddress + e.NVMCTRL_STATUS);
			if (t & e.STATUS_WRITE_ERROR_bm) throw Error(`NVM error (${t >> e.STATUS_WRITE_ERROR_bp})`);
			if (!(t & (1 << e.STATUS_EEPROM_BUSY_bp | 1 << e.STATUS_FLASH_BUSY_bp))) return !0;
		}
		return !1;
	}
	async executeNvmCommand(t) {
		await this.readwrite.writeByte(this.device.nvmctrlAddress + e.NVMCTRL_CTRLA, t);
	}
}, sr = class e extends nr {
	static NVMCTRL_CTRLA = 0;
	static NVMCTRL_CTRLB = 1;
	static NVMCTRL_CTRLC = 2;
	static NVMCTRL_INTCTRL = 4;
	static NVMCTRL_INTFLAGS = 5;
	static NVMCTRL_STATUS = 6;
	static NVMCTRL_DATA = 8;
	static NVMCTRL_ADDR = 12;
	static NVMCMD_NOCMD = 0;
	static NVMCMD_NOOP = 1;
	static NVMCMD_FLASH_WRITE = 2;
	static NVMCMD_FLASH_PAGE_ERASE = 8;
	static NVMCMD_EEPROM_WRITE = 18;
	static NVMCMD_EEPROM_ERASE_WRITE = 19;
	static NVMCMD_EEPROM_BYTE_ERASE = 24;
	static NVMCMD_CHIP_ERASE = 32;
	static NVMCMD_EEPROM_ERASE = 48;
	static STATUS_WRITE_ERROR_bm = 112;
	static STATUS_WRITE_ERROR_bp = 4;
	static STATUS_EEPROM_BUSY_bp = 0;
	static STATUS_FLASH_BUSY_bp = 1;
	constructor(e, t) {
		super(e, t);
	}
	async chipErase() {
		if (!await this.waitNvmReady()) throw Error("Timeout waiting for NVM controller to be ready before chip erase");
		await this.executeNvmCommand(e.NVMCMD_CHIP_ERASE);
		let t = await this.waitNvmReady();
		if (await this.executeNvmCommand(e.NVMCMD_NOCMD), !t) throw Error("Timeout waiting for NVM controller to be ready after chip erase");
	}
	async eraseFlashPage(t) {
		if (!await this.waitNvmReady()) throw Error("Timeout waiting for NVM controller to be ready before flash page erase");
		await this.executeNvmCommand(e.NVMCMD_FLASH_PAGE_ERASE), await this.readwrite.writeData(t, new Uint8Array([255]));
		let n = await this.waitNvmReady();
		if (await this.executeNvmCommand(e.NVMCMD_NOCMD), !n) throw Error("Timeout waiting for NVM controller to be ready after flash page erase");
	}
	async eraseEeprom() {
		if (!await this.waitNvmReady()) throw Error("Timeout waiting for NVM controller to be ready before EEPROM erase");
		await this.executeNvmCommand(e.NVMCMD_EEPROM_ERASE);
		let t = await this.waitNvmReady();
		if (await this.executeNvmCommand(e.NVMCMD_NOCMD), !t) throw Error("Timeout waiting for NVM controller to be ready after EEPROM erase");
	}
	async eraseUserRow(e, t) {
		await this.eraseFlashPage(e);
	}
	async writeFlash(e, t) {
		await this.writeNvm(e, t, !0);
	}
	async writeUserRow(e, t) {
		await this.writeNvm(e, t, !1);
	}
	async writeEeprom(t, n) {
		let r = e.NVMCMD_EEPROM_ERASE_WRITE;
		if (!await this.waitNvmReady()) throw Error("Timeout waiting for NVM ready before command write");
		await this.executeNvmCommand(r), await this.readwrite.writeData(t, n);
		let i = await this.waitNvmReady();
		if (await this.executeNvmCommand(e.NVMCMD_NOCMD), !i) throw Error("Timeout waiting for NVM ready after data write");
	}
	async writeFuse(e, t) {
		await this.writeEeprom(e, t);
	}
	async writeNvm(t, n, r) {
		let i = e.NVMCMD_FLASH_WRITE;
		if (!await this.waitNvmReady()) throw Error("Timeout waiting for NVM controller to be ready before page buffer clear");
		await this.executeNvmCommand(i), r ? await this.readwrite.writeDataWords(t, n) : await this.readwrite.writeData(t, n);
		let a = await this.waitNvmReady();
		if (await this.executeNvmCommand(e.NVMCMD_NOCMD), !a) throw Error("Timeout waiting for NVM controller to be ready after data write");
	}
	async waitNvmReady(t = 100) {
		let n = new rr(t);
		for (; !n.expired();) {
			let t = await this.readwrite.readByte(this.device.nvmctrlAddress + e.NVMCTRL_STATUS);
			if (t & e.STATUS_WRITE_ERROR_bm) throw Error(`NVM error (${t >> e.STATUS_WRITE_ERROR_bp})`);
			if (!(t & (1 << e.STATUS_EEPROM_BUSY_bp | 1 << e.STATUS_FLASH_BUSY_bp))) return !0;
		}
		return !1;
	}
	async executeNvmCommand(t) {
		await this.readwrite.writeByte(this.device.nvmctrlAddress + e.NVMCTRL_CTRLA, t);
	}
}, cr = class e extends nr {
	static NVMCTRL_CTRLA = 0;
	static NVMCTRL_CTRLB = 1;
	static NVMCTRL_CTRLC = 2;
	static NVMCTRL_INTCTRL = 4;
	static NVMCTRL_INTFLAGS = 5;
	static NVMCTRL_STATUS = 6;
	static NVMCTRL_DATA = 8;
	static NVMCTRL_ADDR = 12;
	static NVMCMD_NOCMD = 0;
	static NVMCMD_NOOP = 1;
	static NVMCMD_FLASH_PAGE_WRITE = 4;
	static NVMCMD_FLASH_PAGE_ERASE_WRITE = 5;
	static NVMCMD_FLASH_PAGE_ERASE = 8;
	static NVMCMD_FLASH_PAGE_BUFFER_CLEAR = 15;
	static NVMCMD_EEPROM_PAGE_WRITE = 20;
	static NVMCMD_EEPROM_PAGE_ERASE_WRITE = 21;
	static NVMCMD_EEPROM_PAGE_ERASE = 23;
	static NVMCMD_EEPROM_PAGE_BUFFER_CLEAR = 31;
	static NVMCMD_CHIP_ERASE = 32;
	static NVMCMD_EEPROM_ERASE = 48;
	static STATUS_WRITE_ERROR_bm = 112;
	static STATUS_WRITE_ERROR_bp = 4;
	static STATUS_EEPROM_BUSY_bp = 0;
	static STATUS_FLASH_BUSY_bp = 1;
	constructor(e, t) {
		super(e, t);
	}
	async chipErase() {
		if (!await this.waitNvmReady()) throw Error("Timeout waiting for NVM controller to be ready before chip erase");
		await this.executeNvmCommand(e.NVMCMD_CHIP_ERASE);
		let t = await this.waitNvmReady();
		if (await this.executeNvmCommand(e.NVMCMD_NOCMD), !t) throw Error("Timeout waiting for NVM controller to be ready after chip erase");
	}
	async eraseFlashPage(t) {
		if (!await this.waitNvmReady()) throw Error("Timeout waiting for NVM controller to be ready before flash page erase");
		await this.readwrite.writeData(t, new Uint8Array([255])), await this.executeNvmCommand(e.NVMCMD_FLASH_PAGE_ERASE);
		let n = await this.waitNvmReady();
		if (await this.executeNvmCommand(e.NVMCMD_NOCMD), !n) throw Error("Timeout waiting for NVM controller to be ready after flash page erase");
	}
	async eraseEeprom() {
		if (!await this.waitNvmReady()) throw Error("Timeout waiting for NVM controller to be ready before EEPROM erase");
		await this.executeNvmCommand(e.NVMCMD_EEPROM_ERASE);
		let t = await this.waitNvmReady();
		if (await this.executeNvmCommand(e.NVMCMD_NOCMD), !t) throw Error("Timeout waiting for NVM controller to be ready after EEPROM erase");
	}
	async eraseUserRow(e, t) {
		await this.eraseFlashPage(e);
	}
	async writeFlash(t, n) {
		await this.writeNvm(t, n, !0, e.NVMCMD_FLASH_PAGE_WRITE, e.NVMCMD_FLASH_PAGE_BUFFER_CLEAR);
	}
	async writeUserRow(t, n) {
		await this.writeNvm(t, n, !0, e.NVMCMD_FLASH_PAGE_WRITE, e.NVMCMD_FLASH_PAGE_BUFFER_CLEAR);
	}
	async writeEeprom(t, n) {
		await this.writeNvm(t, n, !1, e.NVMCMD_EEPROM_PAGE_ERASE_WRITE, e.NVMCMD_EEPROM_PAGE_BUFFER_CLEAR);
	}
	async writeFuse(e, t) {
		await this.writeEeprom(e, t);
	}
	async writeNvm(t, n, r, i = e.NVMCMD_FLASH_PAGE_WRITE, a = e.NVMCMD_FLASH_PAGE_BUFFER_CLEAR) {
		if (!await this.waitNvmReady()) throw Error("Timeout waiting for NVM controller to be ready before page buffer clear");
		if (await this.executeNvmCommand(a), !await this.waitNvmReady()) throw Error("Timeout waiting for NVM controller to be ready after page buffer clear");
		if (r ? await this.readwrite.writeDataWords(t, n) : await this.readwrite.writeData(t, n), await this.executeNvmCommand(i), !await this.waitNvmReady()) throw Error("Timeout waiting for NVM controller to be ready after page write");
		await this.executeNvmCommand(e.NVMCMD_NOCMD);
	}
	async waitNvmReady(t = 100) {
		let n = new rr(t);
		for (; !n.expired();) {
			let t = await this.readwrite.readByte(this.device.nvmctrlAddress + e.NVMCTRL_STATUS);
			if (t & e.STATUS_WRITE_ERROR_bm) throw Error(`NVM error (${t >> e.STATUS_WRITE_ERROR_bp})`);
			if (!(t & (1 << e.STATUS_EEPROM_BUSY_bp | 1 << e.STATUS_FLASH_BUSY_bp))) return !0;
		}
		return !1;
	}
	async executeNvmCommand(t) {
		await this.readwrite.writeByte(this.device.nvmctrlAddress + e.NVMCTRL_CTRLA, t);
	}
};
// vendor/webupdi/serialupdi/application.ts
function lr(e) {
	return e.length < 19 ? null : {
		family: e.substring(0, 7).trim(),
		NVM: e.substring(8, 11).trim().split(":")[1],
		OCD: e.substring(11, 14).trim().split(":")[1],
		OSC: e.substring(15, 19).trim(),
		extra: e.substring(19).trim()
	};
}
var ur = class {
	phy;
	readwrite = null;
	nvm = null;
	device;
	constructor(e, t, n, r) {
		this.device = n, this.phy = new er(e, t, r);
	}
	async init() {
		await this.phy.waitForInit();
		let e = new Qn();
		e.setPhysical(this.phy), await e.initDatalink(), this.readwrite = new tr(e), this.nvm = new nr(this.readwrite, this.device);
	}
	async readDeviceInfo() {
		let e = lr(await this.readwrite.readSib());
		if (e === null && (await this.phy.sendDoubleBreak(), e = lr(await this.readwrite.readSib()), e === null)) throw Error("Failed to read device info.");
		if (e.NVM === "0") {
			let e = new Zn();
			e.setPhysical(this.phy), await e.initDatalink(), this.readwrite = new tr(e), this.nvm = new ir(this.readwrite, this.device);
		} else if (e.NVM === "2") this.nvm = new ar(this.readwrite, this.device);
		else if (e.NVM === "3") this.nvm = new or(this.readwrite, this.device);
		else if (e.NVM === "4") this.nvm = new sr(this.readwrite, this.device);
		else if (e.NVM === "5") this.nvm = new cr(this.readwrite, this.device);
		else throw Error("Unsupported NVM revision");
		return await this.inProgMode() && this.device !== null && (await this.readData(this.device.sigrowAddress, 3), await this.readData(this.device.syscfgAddress + 1, 1)), e;
	}
	async readData(e, t) {
		return await this.readwrite.readData(e, t);
	}
	async readDataWords(e, t) {
		return await this.readwrite.readDataWords(e, t);
	}
	async writeDataWords(e, t) {
		await this.readwrite.writeDataWords(e, t);
	}
	async writeData(e, t) {
		await this.readwrite.writeData(e, t);
	}
	async inProgMode() {
		return !!(await this.readwrite.readCs(11) & 8);
	}
	async waitUnlocked(e) {
		let t = new rr(e);
		for (; !t.expired();) if (!(await this.readwrite.readCs(11) & 1)) return !0;
		return !1;
	}
	async waitUrowProg(e, t) {
		let n = new rr(e);
		for (; !n.expired();) {
			let e = await this.readwrite.readCs(11);
			if (t) {
				if (e & 4) return !0;
			} else if (!(e & 4)) return !0;
		}
		return !1;
	}
	async unlock() {
		if (await this.readwrite.writeKey(0, Jn), !(await this.readwrite.readCs(7) & 8)) throw Error("Key not accepted");
		if (await this.reset(!0), await this.reset(!1), !await this.waitUnlocked(500)) throw Error("Failed to chip erase using key");
		if (!await this.waitChipEraseDone(1e3)) throw Error("Chip erase did not complete");
	}
	async waitChipEraseDone(e) {
		let t = new rr(e);
		for (; !t.expired();) if (!(await this.readwrite.readCs(7) & 8)) return !0;
		return !1;
	}
	async writeUserRowLockedDevice(e, t) {
		if (await this.readwrite.writeKey(0, Yn), !(await this.readwrite.readCs(7) & 32)) throw Error("Key not accepted");
		if (await this.reset(!0), await this.reset(!1), !await this.waitUrowProg(500, !0)) throw Error("Failed to enter UROW write mode using key");
		if (await this.readwrite.writeData(e, t), await this.readwrite.writeCs(10, 10), !await this.waitUrowProg(500, !1)) throw await this.reset(!0), await this.reset(!1), Error("Failed to exit UROW write mode");
		await this.readwrite.writeCs(7, 40), await this.reset(!0), await this.reset(!1);
	}
	async enterProgmode() {
		if (await this.inProgMode()) return !0;
		if (await this.reset(!0), await this.readwrite.writeKey(0, qn), !(await this.readwrite.readCs(7) & 16)) throw Error("Key not accepted");
		if (await this.reset(!0), await this.reset(!1), !await this.waitUnlocked(100)) throw Error("Failed to enter NVM programming mode: device is locked");
		if (!await this.inProgMode()) throw Error("Failed to enter NVM programming mode");
		return !0;
	}
	async leaveProgmode() {
		await this.reset(!0), await this.reset(!1), await this.readwrite.writeCs(3, 12);
	}
	async reset(e) {
		e ? await this.readwrite.writeCs(8, 89) : await this.readwrite.writeCs(8, 0);
	}
	async writeFlash(e, t) {
		if (!this.nvm) throw Error("NVM driver not initialized");
		await this.nvm.writeFlash(e, t);
	}
	async writeEeprom(e, t) {
		if (!this.nvm) throw Error("NVM driver not initialized");
		await this.nvm.writeEeprom(e, t);
	}
	async writeUserRow(e, t) {
		if (!this.nvm) throw Error("NVM driver not initialized");
		await this.nvm.writeUserRow(e, t);
	}
	async eraseFlashPage(e) {
		if (!this.nvm) throw Error("NVM driver not initialized");
		await this.nvm.eraseFlashPage(e);
	}
}, dr = 4096, fr = 3840, pr = 256, mr = class {
	port;
	opts;
	protocol = "updi";
	app = null;
	constructor(e, t = {}) {
		this.port = e, this.opts = t;
	}
	get a() {
		if (!this.app) throw Error("Not connected");
		return this.app;
	}
	async connect() {
		let e = new ur(this.port, this.opts.baud ?? 115200, {
			nvmctrlAddress: dr,
			sigrowAddress: Jt,
			syscfgAddress: fr
		}, this.opts.timeoutMs ?? 1e3);
		try {
			await e.init();
		} catch (e) {
			throw await this.closePort(), Error(`Could not open the serial port: ${e.message}`);
		}
		this.app = e;
		let t;
		try {
			t = await e.readDeviceInfo();
		} catch (e) {
			throw new on(`No UPDI device answered (${e.message})`);
		}
		if (!t) throw new on();
		try {
			await e.enterProgmode();
		} catch (n) {
			if (!await e.waitUnlocked(50).catch(() => !0)) return {
				protocol: "updi",
				family: t.family,
				nvm: t.NVM,
				locked: !0,
				signature: null
			};
			throw n;
		}
		let n = await e.readData(Jt, 3);
		return {
			protocol: "updi",
			family: t.family,
			nvm: t.NVM,
			locked: !1,
			signature: n
		};
	}
	async readSection(e, t, n, r) {
		return this.read($t(q[t], e).address + n, r);
	}
	async readSerial(e) {
		let t = q[e].serial;
		return t ? this.read(t.address, t.size) : null;
	}
	async read(e, t) {
		let n = new Uint8Array(t);
		for (let r = 0; r < t; r += pr) {
			let i = Math.min(pr, t - r), a = await this.a.readData(e + r, i);
			if (a.length !== i) throw Error(`Short read at 0x${(e + r).toString(16)} (${a.length}/${i} bytes)`);
			n.set(a, r);
		}
		return n;
	}
	async chipErase() {
		await this.a.unlock(), await this.a.enterProgmode();
	}
	async readSignature() {
		return this.a.readData(Jt, 3);
	}
	async writeFlashPage(e, t) {
		await this.a.writeFlash(e, t);
	}
	async writeEeprom(e, t, n) {
		let r = q[e], i = $t(r, "eeprom").address;
		for (let e of an(t, n, r.eepromPageSize)) await this.a.writeEeprom(i + e.offset, e.bytes);
	}
	async disconnect() {
		if (this.app) try {
			await this.app.leaveProgmode();
		} catch {}
		this.app = null, await this.closePort();
	}
	async closePort() {
		try {
			await this.port.readable?.cancel();
		} catch {}
		try {
			await this.port.writable?.abort();
		} catch {}
		try {
			await this.port.close();
		} catch {}
	}
}, hr = {
	vendorId: 5824,
	productId: 1500
}, Z = {
	CONNECT: 1,
	DISCONNECT: 2,
	TRANSMIT: 3,
	READFLASH: 4,
	ENABLEPROG: 5,
	WRITEFLASH: 6,
	READEEPROM: 7,
	WRITEEEPROM: 8,
	SETISPSCK: 10,
	GETCAPABILITIES: 127
}, gr = [
	50,
	100,
	300
], _r = {
	FIRST: 1,
	LAST: 2
}, vr = {
	attiny85: 10,
	attiny1634: 20
}, yr = 20, br = (e) => new Promise((t) => setTimeout(t, e)), xr = class {
	device;
	sleep;
	constructor(e, t = br) {
		this.device = e, this.sleep = t;
	}
	async open() {
		this.device.opened || await this.device.open(), this.device.configuration === null && await this.device.selectConfiguration(1), await this.device.claimInterface(0);
	}
	async close() {
		try {
			await this.device.releaseInterface(0);
		} catch {}
		try {
			await this.device.close();
		} catch {}
	}
	async request(e, t = 0, n = 0, r = 4) {
		let i = await this.device.controlTransferIn({
			requestType: "vendor",
			recipient: "device",
			request: e,
			value: t,
			index: n
		}, r);
		if (i.status !== "ok") throw Error(`USBasp request ${e} failed (${i.status})`);
		let a = i.data;
		return a ? new Uint8Array(a.buffer, a.byteOffset, a.byteLength) : /* @__PURE__ */ new Uint8Array();
	}
	async connect() {
		await this.request(Z.CONNECT);
	}
	async disconnect() {
		await this.request(Z.DISCONNECT);
	}
	async enableProg() {
		let e = await this.request(Z.ENABLEPROG, 0, 0, 1);
		return e.length >= 1 && e[0] === 0;
	}
	async enterProgmode(e = gr) {
		for (let t of e) {
			if (await this.connect(), await this.sleep(t), await this.enableProg()) return !0;
			await this.disconnect();
		}
		return !1;
	}
	async transmit(e, t, n, r) {
		let i = await this.request(Z.TRANSMIT, e | t << 8, n | r << 8, 4);
		if (i.length < 4) throw Error(`USBasp ISP transmit returned ${i.length} of 4 bytes`);
		return i[3];
	}
	async readMemory(e, t, n) {
		let r = e === "flash" ? Z.READFLASH : Z.READEEPROM, i = new Uint8Array(n);
		for (let a = 0; a < n; a += 200) {
			let o = Math.min(200, n - a), s = t + a;
			if (s + o > 65536) throw Error("Addresses above 64 KiB need SETLONGADDRESS (not needed for attiny85/1634)");
			let c = await this.request(r, s, 0, o);
			if (c.length !== o) throw Error(`Short ${e} read at 0x${s.toString(16)} (${c.length}/${o} bytes)`);
			i.set(c, a);
		}
		return i;
	}
	async writeFlashPage(e, t) {
		if (e < 0 || e + t.length > 65536) throw Error("Addresses above 64 KiB need SETLONGADDRESS (not needed for attiny85/1634)");
		let n = t.length, r = n & 255 | (_r.FIRST | _r.LAST) + ((n & 3840) >> 4) << 8, i = await this.device.controlTransferOut({
			requestType: "vendor",
			recipient: "device",
			request: Z.WRITEFLASH,
			value: e,
			index: r
		}, t);
		if (i.status !== "ok") throw Error(`USBasp flash write at 0x${e.toString(16)} failed (${i.status})`);
		if (i.bytesWritten !== n) throw Error(`Short flash write at 0x${e.toString(16)} (${i.bytesWritten}/${n} bytes)`);
	}
	async writeEeprom(e, t) {
		if (e < 0 || e + t.length > 65536) throw Error("EEPROM address out of range");
		let n = await this.device.controlTransferOut({
			requestType: "vendor",
			recipient: "device",
			request: Z.WRITEEEPROM,
			value: e,
			index: 0
		}, t);
		if (n.status !== "ok") throw Error(`USBasp EEPROM write at 0x${e.toString(16)} failed (${n.status})`);
		if (n.bytesWritten !== t.length) throw Error(`Short EEPROM write at 0x${e.toString(16)} (${n.bytesWritten}/${t.length} bytes)`);
	}
	async capabilities() {
		try {
			let e = await this.request(Z.GETCAPABILITIES, 0, 0, 4);
			return e.length >= 4 ? (e[0] | e[1] << 8 | e[2] << 16 | e[3] << 24) >>> 0 : null;
		} catch {
			return null;
		}
	}
	async setSck(e) {
		try {
			let t = await this.request(Z.SETISPSCK, e, 0, 4);
			return t.length >= 1 && t[0] === 0;
		} catch {
			return !1;
		}
	}
}, Sr = {
	signature: (e) => [
		48,
		0,
		e,
		0
	],
	lfuse: [
		80,
		0,
		0,
		0
	],
	hfuse: [
		88,
		8,
		0,
		0
	],
	efuse: [
		80,
		8,
		0,
		0
	],
	lock: [
		88,
		0,
		0,
		0
	],
	chipErase: [
		172,
		128,
		0,
		0
	]
};
function Cr(e) {
	return !(e & 3);
}
var wr = "The light does not answer the USBasp. Check that the pogo adapter touches the pads, the battery is out and the cable sits in the USBasp, then press the adapter on and try again.", Tr = class {
	protocol = "isp";
	usb;
	platform;
	sleep;
	mcu = null;
	constructor(e, t = {}) {
		this.sleep = t.sleep ?? br, this.usb = new xr(e, this.sleep), this.platform = t.platform;
	}
	async connect() {
		try {
			await this.usb.open();
		} catch (e) {
			throw await this.usb.close(), Er(e, this.platform);
		}
		if (await this.usb.capabilities(), await this.usb.setSck(0), !await this.usb.enterProgmode()) throw new on(wr);
		let e = await this.readSignature();
		return {
			protocol: "isp",
			locked: Cr(await this.usb.transmit(...Sr.lock)),
			signature: e
		};
	}
	async readSignature() {
		let e = /* @__PURE__ */ new Uint8Array(3);
		for (let t = 0; t < 3; t++) e[t] = await this.usb.transmit(...Sr.signature(t));
		return this.mcu = rn(e), e;
	}
	async readSection(e, t, n, r) {
		let i = $t(q[t], e);
		if (n < 0 || n + r > i.size) throw Error(`${e} read outside ${t} ${e} (0x${n.toString(16)}+${r})`);
		switch (e) {
			case "flash":
			case "eeprom": return this.usb.readMemory(e, n, r);
			case "fuses": return new Uint8Array([
				await this.usb.transmit(...Sr.lfuse),
				await this.usb.transmit(...Sr.hfuse),
				await this.usb.transmit(...Sr.efuse)
			]).slice(n, n + r);
			case "lock": return new Uint8Array([await this.usb.transmit(...Sr.lock)]).slice(n, n + r);
			default: throw Error(`${t} has no ${e} section`);
		}
	}
	async readSerial() {
		return null;
	}
	async chipErase() {
		if (await this.usb.transmit(...Sr.chipErase), await this.sleep((this.mcu && vr[this.mcu]) ?? yr), !await this.usb.enterProgmode()) throw new on(wr);
	}
	async writeFlashPage(e, t) {
		if (!this.mcu) throw Error("No supported ISP part connected");
		let n = q[this.mcu].flashPageSize;
		if (t.length !== n || e % n !== 0) throw Error(`${this.mcu} flash pages are ${n} bytes at page-aligned addresses (got ${t.length} bytes at 0x${e.toString(16)})`);
		if (e + n > q[this.mcu].regions.flash.size) throw Error(`Page at 0x${e.toString(16)} is outside the ${this.mcu} flash`);
		await this.usb.writeFlashPage(e, t);
	}
	async writeEeprom(e, t, n) {
		let r = q[e];
		if (t < 0 || t + n.length > $t(r, "eeprom").size) throw Error(`EEPROM write outside the ${e} EEPROM (0x${t.toString(16)}+${n.length})`);
		for (let e of an(t, n, r.eepromPageSize)) await this.usb.writeEeprom(e.offset, e.bytes);
	}
	async disconnect() {
		try {
			await this.usb.disconnect();
		} catch {}
		await this.usb.close();
	}
};
function Er(e, t) {
	let n = e, r = kr(t);
	return n?.name === "SecurityError" || n?.name === "NetworkError" && /access denied/i.test(n.message) ? new J(Ar(r)) : n?.name === "NetworkError" || n?.name === "InvalidStateError" ? new J(Dr) : new J(`The USBasp could not be opened: ${n?.message ?? String(e)}`);
}
var Dr = "The USBasp is in use by another program or browser tab. Close avrdude or other programs using the USBasp, and other tabs of this page, then try again.", Or = "SUBSYSTEM==\"usb\", ATTR{idVendor}==\"16c0\", ATTR{idProduct}==\"05dc\", MODE=\"0660\", TAG+=\"uaccess\"";
function kr(e) {
	let t = (e ?? "").toLowerCase();
	return t.includes("win") ? "windows" : t.includes("mac") ? "mac" : t.includes("linux") || t.includes("android") || t.includes("chrome os") || t.includes("cros") ? "linux" : "other";
}
function Ar(e) {
	return e === "linux" ? `The browser may not access the USBasp. Add the udev rule ${Or} (for example in /etc/udev/rules.d/50-usbasp.rules), replug the USBasp and try again.` : e === "windows" ? "The browser may not access the USBasp. It needs the WinUSB driver: install it with Zadig (choose USBasp, then WinUSB), replug the USBasp and try again." : "The browser may not access the USBasp. Replug it and try again; if it still fails, check that no other program uses it.";
}
function jr(e) {
	switch (kr(e)) {
		case "windows": return "On Windows the USBasp needs the WinUSB driver, or the browser does not list it. Install it once with Zadig: Options → List All Devices, choose USBasp, choose WinUSB, Install. avrdude 7 or newer keeps working with WinUSB; avrdude 6 does not.";
		case "linux": return `On Linux the browser needs access to the USBasp: add the udev rule ${Or}, then replug the USBasp.`;
		case "mac": return "On macOS the USBasp needs no driver.";
		default: return `The USBasp needs the WinUSB driver on Windows (install with Zadig) and the udev rule ${Or} on Linux; macOS needs nothing.`;
	}
}
function Mr() {
	return typeof navigator < "u" && "usb" in navigator ? navigator.usb : null;
}
async function Nr(e = Mr()) {
	return e ? (await e.getDevices()).filter((e) => {
		let t = e;
		return t.vendorId === 5824 && t.productId === 1500;
	}) : [];
}
// src/workflow/adapter.ts
async function Pr(e) {
	let [t, n] = await Promise.all([e.serial ? e.serial.getPorts().catch(() => []) : Promise.resolve([]), Nr(e.usb).catch(() => [])]);
	return {
		ports: t,
		usbasps: n
	};
}
function Fr(e) {
	return e.ports.length + e.usbasps.length === 1 ? e.ports.length ? {
		kind: "updi",
		port: e.ports[0]
	} : {
		kind: "usbasp",
		device: e.usbasps[0]
	} : null;
}
var Ir = "Choose the adapter: \"UPDI adapter (serial)\" or \"USBasp (ISP)\".", Lr = "ISP lights need a browser with WebUSB (for example Chrome or Edge) to use a USBasp.", Rr = "UPDI lights need a browser with Web Serial (for example Chrome, Edge or a recent Firefox).";
async function zr(e, t) {
	let n = t.makeUpdi ?? ((e) => new mr(e)), r = t.makeUsbasp ?? ((e) => new Tr(e, { platform: t.platform }));
	if (e === "auto") {
		let e = Fr(await Pr(t));
		if (!e) throw new J(Ir, "info");
		return e.kind === "updi" ? n(e.port) : r(e.device);
	}
	if (e === "updi") {
		if (!t.serial) throw new J(Rr);
		return n(await t.serial.requestPort());
	}
	if (!t.usb) throw new J(Lr);
	try {
		return r(await t.usb.requestDevice({ filters: [hr] }));
	} catch (e) {
		throw e.name === "NotFoundError" ? new J(`No USBasp was chosen. ${jr(t.platform)}`, "info") : e;
	}
}
// src/ui/dom.ts
var Br = {
	"&": "&amp;",
	"<": "&lt;",
	">": "&gt;",
	"\"": "&quot;",
	"'": "&#39;"
};
function Vr(e) {
	return String(e ?? "").replace(/[&<>"']/g, (e) => Br[e]);
}
var Hr = class {
	html;
	constructor(e) {
		this.html = e;
	}
};
function Q(e, ...t) {
	let n = e[0];
	return t.forEach((t, r) => {
		t instanceof Hr ? n += t.html : n += Array.isArray(t) ? t.map((e) => e instanceof Hr ? e.html : Vr(e)).join("") : t === !1 || t == null ? "" : Vr(t), n += e[r + 1];
	}), new Hr(n);
}
function Ur(e, t, n = "application/octet-stream") {
	let r = new Blob([t], { type: n }), i = URL.createObjectURL(r), a = document.createElement("a");
	a.href = i, a.download = e, document.body.append(a), a.click(), a.remove(), setTimeout(() => URL.revokeObjectURL(i), 1e4);
}
// src/ui/blink.ts
function Wr(e) {
	return [...e.toLowerCase()].map((e) => {
		if (e >= "0" && e <= "9") return Number(e);
		let t = "abcdef".indexOf(e);
		return t >= 0 ? 10 + t : 0;
	});
}
function Gr(e, t) {
	return Q`<span class="blink-digit"><span class="blink-char">${e}</span><span class="blink-dots" aria-hidden="true">${t === 0 ? Q`<i class="dot zero"></i>` : Array.from({ length: t }, () => Q`<i class="dot"></i>`)}</span></span>`;
}
function Kr(e) {
	let t = Wr(e);
	return Q`${[...e].map((e, n) => Gr(e, t[n]))}`;
}
function qr(e) {
	return Q`<span class="blink" role="img" aria-label="Version Check blinks for ${e}">${Kr(e)}</span>`;
}
function Jr(e) {
	if (u(e)) return Q`<span class="blink small" role="img" aria-label="build date ${e}">${e.split("-").map((e, t) => Q`<span class="blink-group">${t ? Yr : ""}${Kr(e)}</span>`)}</span>`;
	let t = /^0\.([0-9a-f]+)$/.exec(e)?.[1];
	return t ? Q`<span class="blink small" role="img" aria-label="build commit ${t}"><span class="blink-group">${Kr("0")}</span><span class="blink-group hash">${Yr}${[...t].map((e) => e >= "0" && e <= "9" ? Gr(e, Number(e)) : Xr(e))}</span></span>` : Q`<span class="small">${e}</span>`;
}
var Yr = Q`<span class="blink-sep" aria-hidden="true">-</span>`;
function Xr(e) {
	return Q`<span class="blink-digit"><span class="blink-char">${e}</span><span class="blink-dots" aria-hidden="true"><svg class="buzz" viewBox="0 0 20 6" preserveAspectRatio="none"><polyline points="0,5 2.5,1 5,5 7.5,1 10,5 12.5,1 15,5 17.5,1 20,5"/></svg></span></span>`;
}
// src/ui/panel.ts
function Zr(e, t, n = "plain", r = !1) {
	return Q`<button type="button" class="${n === "plain" ? "" : n}" data-action="${t}" ${r ? "disabled" : ""}>${e}</button>`;
}
function Qr(e) {
	return e.match(/.{1,4}/g).join(" ");
}
var $r = " ";
function ei(e) {
	return e >= 1024 && e % 1024 == 0 ? `${e / 1024}${$r}KiB` : `${e}${$r}B`;
}
function ti(e, t) {
	let n = t && e.startsWith(`${t}-`) ? e.slice(t.length + 1) : null;
	return n ? Q`<span class="display-vendor">${t}</span> ${n}` : Q`${e}`;
}
function ni(e, t = "no device") {
	return e ? Q`<div class="display" role="group" aria-label="device readout">
    <div class="display-blinks">
      <p class="display-caption">model</p>
      ${e.modelNumber ? qr(e.modelNumber) : Q`<span class="display-model-none" aria-hidden="true">----</span><span class="visually-hidden">model not read yet</span>`}
      ${e.buildDate ? Q`<p class="display-caption">build</p>${Jr(e.buildDate)}` : ""}
    </div>
    <dl class="readout">
      ${e.chipName ? Q`<dt>name</dt><dd>${e.chipName}</dd>` : ""}
      ${e.modelNumber ? Q`<dt>model</dt><dd>${e.modelName ? ti(e.modelName, e.vendor) : "not in catalog"}</dd>` : ""}
      <dt>mcu</dt><dd>${e.mcu}${e.experimental ? Q` <span class="tag">experimental</span>` : ""}</dd>
      <dt>signature</dt><dd>${e.signature}</dd>
      ${e.serial === void 0 ? "" : Q`<dt>serial</dt><dd class="serial">${e.serial ? Qr(e.serial) : "not identified"}</dd>`}
      ${e.flashBytes ? Q`<dt>flash</dt><dd>${ei(e.flashBytes)}</dd>` : ""}
      ${e.buildDate ? Q`<dt>build</dt><dd class="build">${e.buildStatus ? ri(e.buildStatus.lamp, e.buildStatus.word) : e.buildDate}${e.devSuffix ? Q` <span class="tag">development build ${e.devSuffix}</span>` : ""}</dd>` : ""}
    </dl></div>` : Q`<div class="display" role="group" aria-label="device readout">
      <span class="display-model-none" aria-hidden="true">----</span>
      <span class="display-empty">${t}</span></div>`;
}
function $(e, t) {
	return Q`<span class="lamp-word"><span class="lamp ${e === "off" ? "" : e}" aria-hidden="true"></span><span>${t}</span></span>`;
}
function ri(e, t) {
	return e === "up" ? Q`<span class="lamp-word"><span class="up-arrow" aria-hidden="true"></span><span>${t}</span></span>` : $(e, t);
}
var ii = {
	connecting: ["active", "connecting"],
	connected: ["ok", "UPDI connected"],
	lost: ["off", "connection lost"],
	"no-light": ["off", "no light found"],
	unsupported: ["off", "chip not supported"],
	locked: ["off", "light locked"]
};
function ai(e) {
	let [t, n] = ii[e.link], r = e.link === "connected" && e.protocol === "isp" ? "USBasp connected" : n, i = e.backup;
	return Q`<div class="status-line" role="group" aria-label="status of this session">
    <p class="status-lamps">${$(t, r)}
      ${i ? i.kept ? $("ok", Q`kept in this browser${i.byModel ? " by model" : ""}${i.unchanged ? " (unchanged)" : ""} <a href="#backups" class="status-link">${i.byModel ? "backups of this model" : "backups of this light"}</a>`) : $("off", i.word) : ""}
      ${e.keep ? $(e.keep.lamp, e.keep.word) : ""}
      ${e.zipSaved === void 0 ? "" : $(e.zipSaved ? "ok" : "off", e.zipSaved ? "ZIP saved" : "ZIP not saved")}</p>
    <p class="status-keys">${e.zipSaved === void 0 ? "" : Zr("save ZIP", "download-backup")}
      ${Zr("start over", "start-over", "plain", e.busy)}</p>
  </div>`;
}
function oi(e) {
	if (e.level === "info") return Q`<p class="notice info" role="status">${e.text}</p>`;
	let t = /^Refused:\s*/.exec(e.text);
	return Q`<div class="notice fault" role="alert"><span class="lamp fault" aria-hidden="true"></span>
    <p><strong class="notice-word">${t ? "refused" : "error"}</strong> ${t ? e.text.slice(t[0].length) : e.text}</p></div>`;
}
// src/ui/advice.ts
var si = [
	"The adapter is not a serial UPDI adapter. A USBasp is for ISP lights (attiny85, attiny1634): use \"USBasp (ISP)\".",
	"UPDI, GND or the series resistor is not connected; check the wiring.",
	"The driver has no power: with the battery out, the adapter supplies it through the VCC pin. Check that VCC touches its pad.",
	"The pogo pins do not touch the pads. Hold the adapter flat and steady.",
	"Another program (Arduino IDE, avrdude, a serial monitor) still has the port open."
], ci = [
	"The pogo pins do not touch the pads. Press the adapter on flat and steady, then try again.",
	"The battery is still in, or the light is switched on. Remove the battery: the USBasp powers the driver.",
	"The cable does not sit firmly in the USBasp or in the pogo adapter.",
	"The light is a UPDI light (attiny1616, avr32dd20): use a serial UPDI adapter instead."
], li = "This browser cannot reach a light: it has neither Web Serial nor WebUSB. Use Chrome or Edge (UPDI and ISP lights) or a recent Firefox (UPDI lights only).";
function ui(e) {
	let t = e.device;
	if (!t) return null;
	let n = {
		mcu: t.mcu,
		signature: t.signature,
		flashBytes: t.flashBytes,
		serial: t.protocol === "isp" ? void 0 : t.serial
	};
	if (e.backup) {
		let t = g(e.backup.sections.flash.data);
		t.status === "found" && (n.modelNumber = t.version.modelNumber, n.buildDate = t.version.buildDate, n.devSuffix = t.version.devSuffix), e.match?.kind === "matched" && (n.modelNumber = e.match.entry.modelNumber, n.modelName = e.match.entry.name, n.vendor = e.match.entry.vendor);
	}
	return n;
}
function di(e) {
	return e.phase.name === "connecting" ? "connecting" : e.notice?.code === "locked" ? "locked" : "no device";
}
function fi(e, t, n) {
	let r = n > 0 ? Math.round(t / n * 100) : 0;
	return Q`<div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${r}" aria-label="${e}">
    <div class="progress-fill" data-width="${r}"></div></div><p class="progress-text">${e}: ${r} %</p>`;
}
function pi(e) {
	let t = e.state;
	if (!t.device && !t.backup && t.phase.name === "idle" && !t.adapter) return Q``;
	let n = t.phase, r = {
		link: n.name === "connecting" ? "connecting" : t.notice?.code === "no-light" ? "no-light" : t.notice?.code === "locked" ? "locked" : n.name === "failed" && n.code === "connection" ? "lost" : t.device ? "connected" : "lost",
		busy: e.busy && n.name !== "confirming",
		protocol: t.adapter ?? void 0
	};
	return t.backup && (r.zipSaved = t.zipSaved, t.keep && (r.keep = t.keep.kind === "kept" ? {
		lamp: "ok",
		word: t.keep.word
	} : {
		lamp: "fault",
		word: `not kept by the page: ${t.keep.message}`
	})), ai(r);
}
function mi(e, t) {
	return Q`<p class="actions">${[e.apis.serial ? Zr("UPDI adapter (serial)", "connect-updi", t ? "primary" : "plain") : "", e.apis.usb ? Zr("USBasp (ISP)", "connect-usbasp") : ""]}${t ? Zr("cancel", "connect-cancel") : ""}</p>`;
}
function hi(e) {
	let t = e.state, n = t.phase;
	if (!e.apis.serial && !e.apis.usb) return Q`<p>${li}</p>`;
	if (e.waitingForConnect) return Q`<h3>Connect the light</h3><p>Choose the adapter the light is connected to. The browser then asks which device to use.</p>${mi(e, !0)}`;
	switch (n.name) {
		case "connecting": return Q`<h3>Connecting…</h3><p>Choose the adapter in the browser dialog.</p>`;
		case "reading": return n.section === "catalog" ? Q`<h3>Identifying the build…</h3><p class="progress-text">Comparing the flash with the firmware catalog.</p>` : Q`<h3>Reading the light…</h3>${fi(`reading ${n.section}`, n.progress.done, n.progress.total)}`;
		case "confirming": {
			let r = _i(e.host), i = vi(e.armed !== !1);
			if (n.bytes) return Ti(n.bytes, n.version, r, yi(t, r), i);
			let a = `${n.changes.length} ${n.changes.length === 1 ? "setting" : "settings"}`;
			return Q`<div class="confirm" role="group" aria-label="confirm the settings write">
        <h3>${n.version ? `Write ${a} from ${r} to the light?` : `Write ${a} to the light?`}</h3>
        ${n.version ? xi(n.version, n.note ?? null, r) : ""}
        <ul class="changes">${n.changes.map((e) => Q`<li><strong>${e.text.label}</strong> ${e.text.from} → ${e.text.to}</li>`)}</ul>
        ${yi(t, r)}
        ${i}</div>`;
		}
		case "writing": return Q`<h3>Writing settings…</h3>${fi("writing settings", n.progress.done, n.progress.total)}<p class="hint">Do not remove the adapter.</p>`;
		case "verifying": return Q`<h3>Writing settings…</h3>${fi("reading the EEPROM back to compare", n.progress.done, n.progress.total)}`;
		case "failed": return Q`<div class="result bad"><h3>${$("fault", n.code === "verify" ? "settings not verified" : "connection lost")}</h3>
        <p class="hint">${t.backup ? "Save the backup taken before the write: it holds the previous settings." : "Reconnect the light and try again."}</p></div>`;
		case "ready": return t.written !== null && t.writtenBytes ? Q`<div class="result ok"><h3>${$("ok", `${t.written} ${t.written === 1 ? "byte" : "bytes"} written and verified`)}</h3>
          <p>The light starts with them after it is disconnected.</p></div>` : t.written === null ? t.backup ? Ei(t) : Q`` : Q`<div class="result ok"><h3>${$("ok", "settings written and verified")}</h3>
          <p>${t.written} ${t.written === 1 ? "change" : "changes"}. The light starts with them after it is disconnected.</p></div>`;
		case "idle": return Q`${mi(e, !1)}${t.notice?.code === "no-light" ? Di(t) : ""}`;
	}
}
function gi(e) {
	let t = (e) => `0x${e.toString(16).toUpperCase().padStart(2, "0")}`, n = [];
	for (let r = 0; r < e.length;) {
		let i = r;
		for (; i + 1 < e.length && e[i + 1] === e[i] + 1;) i++;
		n.push(r === i ? t(e[r]) : `${t(e[r])}–${t(e[i])}`), r = i + 1;
	}
	return n.join(", ");
}
function _i(e) {
	return e?.trim() || "this page";
}
function vi(e) {
	return Q`<p class="actions">${Zr("write", "confirm-write", "primary", !e)}${Zr("cancel", "confirm-cancel")}</p>`;
}
function yi(e, t) {
	return e.zipSaved ? Q`<p class="hint">Your current settings are in the backup ZIP you saved.</p>` : e.keep?.kind === "kept" ? Q`<p class="hint">${t} kept a backup of your current settings (${e.keep.word}). Press "save ZIP" to keep your own copy.</p>` : Q`<p class="hint">Press "save ZIP" first to keep your current settings: the backup read before this write is kept only while this page is open. Without it, the only way back is a factory reset, which restores the firmware's defaults, not your settings.</p>`;
}
function bi(e) {
	return e.light ? `Your light runs different firmware: ${e.light.model} ${e.light.build}.` : "Your light does not report its firmware version, so the flasher cannot tell whether these settings fit.";
}
function xi(e, t, n) {
	return Q`<p>${n} says these settings are for firmware ${e.madeFor.model} ${e.madeFor.build}.</p>
    ${e.outcome === "match" ? "" : Q`<p class="warn">${bi(e)}</p>`}
    ${t === null ? "" : Q`<p class="hint">Note from ${n}:</p><blockquote class="note">${t}</blockquote>`}`;
}
function Si(e) {
	return `${e.model} ${e.name}${e.release ? `, release ${e.release}` : ""}`;
}
function Ci(e) {
	switch (e.kind) {
		case "known":
		case "no-layout": return `Identified as ${Si(e)}.`;
		case "version-only": return `Identified only by its version string ${e.versionString}.`;
		case "no-version": return "The firmware could not be identified: the light does not report its version.";
	}
}
function wi(e, t) {
	let n = e.identified, r = Q`<p class="hint">${Ci(n)}</p>`;
	if (e.layoutMode === "skip" || !e.warnings.length) return r;
	if (e.warnings.length === 1 && e.warnings[0] === "the flasher has no settings layout for this firmware") return Q`<p class="warn">The flasher does not know where this firmware keeps its settings, so it cannot check what ${t} changes. Write only if you trust ${t}.</p>${r}`;
	let i = n.kind === "known";
	return Q`<div class="warn"><p>${i ? `The flasher found problems with these settings for ${n.model} ${n.name}${n.release ? ` (release ${n.release})` : ""}:` : "The flasher could not check these settings:"}</p><ul class="warnings">${e.warnings.map((e) => Q`<li>${e}</li>`)}</ul>
    <p>${i ? `Write only if ${t} told you to expect this.` : `Write only if you trust ${t}.`}</p></div>
    ${i ? "" : r}`;
}
function Ti(e, t, n, r, i) {
	let a = e.bytes.length, o = t ?? {
		outcome: "match",
		madeFor: e.madeFor,
		light: null
	};
	return Q`<div class="confirm" role="group" aria-label="confirm the EEPROM write">
    <h3>Write ${a} ${a === 1 ? "byte" : "bytes"} of settings from ${n} to the light?</h3>
    <p>${n} says these settings are for firmware ${e.madeFor.model} ${e.madeFor.build}.</p>
    ${o.outcome === "match" ? "" : Q`<p class="warn">${bi(o)}</p>`}
    ${wi(e, n)}
    ${e.note === null ? Q`<p class="hint">${n} did not say what this changes.</p>` : Q`<p class="hint">Note from ${n}:</p><blockquote class="note">${e.note}</blockquote>`}
    <p class="hint small">${a === 1 ? "Byte" : "Bytes"} at <span class="num">${gi(e.bytes.map((e) => e.offset))}</span></p>
    ${r}
    ${i}</div>`;
}
function Ei(e) {
	let t = e.match;
	if (t?.kind !== "matched") return Q`<p class="hint">The light is read. The flasher does not know where this firmware keeps its settings.</p>`;
	if (t.evidence === "identical") return Q`<p class="hint">The light is read.</p>`;
	let n = Q`matched by default values, not by an identical build: ${t.entry.modelNumber} ${t.entry.name} from release ${t.manifest.tag}`, r = Gt(t.layout, e.eeprom ?? e.backup.sections.eeprom.data, t.evidence);
	return r.writable ? Q`<p class="hint">The light is read.</p><p class="hint"><span class="tag">experimental</span> Its firmware was ${n}. Keep the backup.</p>` : Q`<p class="hint">The light is read. Its firmware was ${n}. Its settings cannot be written: ${Kt(r)}</p>`;
}
function Di(e) {
	return Q`<p>Likely causes:</p><ul>${(e.adapter === "isp" ? ci : si).map((e) => Q`<li>${e}</li>`)}</ul>`;
}
function Oi(e) {
	let t = e.state, n = t.notice && (t.phase.name !== "ready" || t.written === null) ? oi(t.notice) : "";
	return Q`<div class="root" part="panel">
    ${ni(ui(t), di(t))}
    ${pi(e)}
    <div class="step" aria-live="polite">${hi(e)}</div>
    ${n}
  </div>`;
}
// src/widget/widget.css?inline
var ki = ":host{--housing:light-dark(#e3e4e0,#26292b);--housing-ink:light-dark(#1e2226,#e6e7e3);--housing-muted:light-dark(#4f565b,#a3a9ac);--frame:light-dark(#a9ada6,#555b5e);--panel:light-dark(#ecedea,#2d3133);--key-hover:light-dark(#d4d6d1,#353a3d);--display-bg:light-dark(#15181a,#0b0d0e);--display-ink:#e9ece8;--display-muted:light-dark(#9aa2a6,#8f989c);--display-line:light-dark(#2f3539,#262b2e);--accent:light-dark(#1d5a9e,#7fb2ec);--accent-ink:light-dark(#fff,#0a1626);--bezel:light-dark(#16191b,#000);--lamp-off:light-dark(#454b4f,#2e3336);--lamp-ok:light-dark(#3a9a4f,#4cc468);--lamp-active:light-dark(#e09a0b,#f2b230);--lamp-fault:light-dark(#e0442f,#f05a4b);--ok-ink:light-dark(#22693a,#6fd18a);--fault-ink:light-dark(#a8261a,#ff8577);--caution-line:light-dark(#8a5a00,#f2b230)}@supports not (color:light-dark(#000, #fff)){:host{--housing:#e3e4e0;--housing-ink:#1e2226;--housing-muted:#4f565b;--frame:#a9ada6;--panel:#ecedea;--key-hover:#d4d6d1;--display-bg:#15181a;--display-ink:#e9ece8;--display-muted:#9aa2a6;--display-line:#2f3539;--accent:#1d5a9e;--accent-ink:#fff;--bezel:#16191b;--lamp-off:#454b4f;--lamp-ok:#3a9a4f;--lamp-active:#e09a0b;--lamp-fault:#e0442f;--ok-ink:#22693a;--fault-ink:#a8261a;--caution-line:#8a5a00}}:host{--key-radius:4px;--use-accent:var(--anduril-accent,var(--accent));display:block}:host([hidden]){display:none}.root{background:var(--anduril-background,var(--panel));color:var(--housing-ink);border:1px solid var(--frame);font-family:var(--anduril-font,\"Archivo Variable\", \"Archivo\", system-ui, -apple-system, \"Segoe UI\", Roboto, sans-serif);font-variant-numeric:tabular-nums;text-align:left;padding:1rem;font-size:1rem;line-height:1.5}.root *,.root :before,.root :after{box-sizing:border-box}.root :focus-visible{outline:3px solid var(--use-accent);outline-offset:2px}.root h3{margin:1rem 0 .5rem;font-size:1.0625rem;font-weight:640;line-height:1.2}.root p,.root ul{margin:0 0 .75em}.root a{color:var(--housing-ink);text-underline-offset:2px}.num{letter-spacing:.03em;font-weight:640}.hint{color:var(--housing-muted);font-size:.9375rem}.visually-hidden{clip-path:inset(50%);white-space:nowrap;width:1px;height:1px;position:absolute;overflow:hidden}.root button{font:inherit;color:var(--housing-ink);border:1.5px solid var(--housing-ink);border-radius:var(--key-radius);cursor:pointer;background:0 0;min-height:2.5rem;padding:.5rem 1rem;font-weight:600}.root button:hover:not(:disabled){background:var(--key-hover)}.root button.primary{background:var(--use-accent);border-color:var(--use-accent);color:var(--accent-ink)}.root button.primary:hover:not(:disabled){background:var(--use-accent);filter:brightness(1.08)}.root button.danger{border-color:var(--lamp-fault);color:var(--fault-ink)}.root button:disabled{opacity:.45;cursor:not-allowed}.actions{flex-wrap:wrap;gap:.6rem;margin-top:1rem;display:flex}.lamp{border:3px solid var(--bezel);background:var(--lamp-off);border-radius:50%;flex:none;width:.95rem;height:.95rem;display:inline-block}.lamp.ok{background:var(--lamp-ok)}.lamp.active{background:var(--lamp-active)}.lamp.fault{background:var(--lamp-fault)}.lamp-word{align-items:center;gap:.45rem;display:inline-flex}.status-line{border:1px solid var(--frame);background:var(--housing);border-top:0;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:.5rem 1.5rem;padding:.55rem .9rem;display:flex}.status-line p{margin:0}.status-lamps{flex-wrap:wrap;gap:.3rem 1.4rem;font-size:.9375rem;font-weight:560;display:flex}.status-keys{flex-wrap:wrap;gap:.5rem;display:flex}.status-keys button{min-height:2.25rem;padding:.3rem .85rem}.notice{margin-top:1rem;padding:.6rem .8rem}.notice.info{border:1px solid var(--frame)}.notice.fault{border:2px solid var(--lamp-fault);align-items:flex-start;gap:.7rem;display:flex}.notice.fault .lamp{margin-top:.3rem}.notice.fault p{margin:0}.notice-word{color:var(--fault-ink);margin-right:.3rem}.confirm{border:2px solid var(--housing-ink);margin-top:.75rem;padding:.75rem .9rem}.confirm h3{margin-top:0}.changes{margin:.25rem 0 0;padding-left:1.1rem}.changes .was{color:var(--housing-muted)}.confirm .warn{border-left:4px solid var(--caution-line);padding-left:.6rem;font-weight:560}.confirm div.warn p{margin:0}.confirm .warnings{margin:.2rem 0 .75em;padding-left:1.1rem;font-weight:400}.confirm .small{font-size:.8125rem}.confirm .note{border:1px solid var(--frame);background:var(--housing);white-space:pre-wrap;overflow-wrap:anywhere;margin:0 0 .75em;padding:.4rem .6rem}.tag{border:1px solid;padding:0 .4rem;font-size:.8125rem;font-weight:600;display:inline-block}.result{border:2px solid var(--frame);margin:1rem 0 0;padding:.75rem .9rem}.result.ok{border-color:var(--lamp-ok)}.result.bad{border-color:var(--lamp-fault)}.result h3{align-items:center;gap:.6rem;margin-top:0;display:flex}.result.ok h3{color:var(--ok-ink)}.result.bad h3{color:var(--fault-ink)}.progress{border:1px solid var(--housing-ink);background:var(--display-bg);max-width:30rem;height:.85rem;position:relative}.progress-fill{background:var(--lamp-active);width:0;height:100%;transition:width .12s linear}.progress:after{content:\"\";background:repeating-linear-gradient(to right, transparent 0 calc(10% - 1px), var(--display-line) calc(10% - 1px) 10%);position:absolute;inset:0}.progress-text{color:var(--housing-muted);margin-top:.35rem;font-size:.9375rem}.display{background:var(--display-bg);color:var(--display-ink);border:1px solid var(--frame);outline:1px solid var(--display-line);outline-offset:-6px;grid-template-columns:minmax(0,1fr) auto;align-items:start;gap:.75rem 2rem;padding:1rem 1.25rem;display:grid}.display-empty{letter-spacing:.02em;color:var(--display-muted);align-self:center;font-size:1.125rem}.readout{grid-template-columns:auto auto;align-content:start;gap:.1rem .9rem;margin:0;font-size:.9375rem;display:grid}.readout dt{color:var(--display-muted)}.readout dd{letter-spacing:.02em;margin:0;font-weight:560}.readout dd.build{max-width:17rem}.display .tag{color:var(--display-muted)}.display-vendor{color:var(--display-muted);font-weight:400}.display-model-none{color:var(--display-muted);letter-spacing:.2em;font-size:3.25rem;font-stretch:75%;line-height:1}.display-blinks{--dot:.5rem;--dot-gap:3px}.display-caption{letter-spacing:.08em;color:var(--display-muted);margin:0 0 .3rem;font-size:.75rem}.display-caption:not(:first-child){margin-top:.75rem}.blink{--cell:calc(5 * var(--dot) + 4 * var(--dot-gap));flex-wrap:wrap;align-items:start;gap:.5rem 1rem;display:inline-flex}.blink-digit{width:var(--cell);flex-direction:column;align-items:center;gap:.35rem;display:inline-flex}.blink-char{font-variant-numeric:tabular-nums;font-size:3.25rem;font-weight:600;font-stretch:75%;line-height:1}.blink-dots{place-content:flex-start center;gap:var(--dot-gap);width:var(--cell);min-height:calc(2 * var(--dot) + var(--dot-gap));flex-wrap:wrap;display:flex}.dot{width:var(--dot);height:var(--dot);background:var(--lamp-active);border-radius:50%}.dot.zero{width:calc(1.4 * var(--dot));height:max(2px, calc(.4 * var(--dot)));margin-top:calc(.3 * var(--dot));border-radius:1px}.blink.small{--dot:.25rem;--dot-gap:2px;gap:.35rem .3rem}.blink.small .blink-char{font-size:1.25rem;font-stretch:85%}.blink.small .blink-digit{gap:.2rem}.blink-group{gap:.3rem;display:inline-flex}.blink-sep{color:var(--display-muted);font-size:1.25rem;line-height:1}.blink-group.hash{flex-wrap:wrap}.buzz{width:var(--cell);height:calc(2 * var(--dot));fill:none;stroke:var(--lamp-active);stroke-width:1.5px;vector-effect:non-scaling-stroke;stroke-linejoin:round}.display .lamp-word{gap:.4rem}@container (width<=34rem){.display{grid-template-columns:1fr;padding:.9rem 1rem}.blink-char{font-size:2.5rem}}.root{container-type:inline-size}@media (prefers-reduced-motion:reduce){.progress-fill{transition:none}}";
// src/widget/element.ts
function Ai(e) {
	return new URL("../../", e).href;
}
var ji = 700, Mi = class extends HTMLElement {
	static observedAttributes = ["catalog"];
	shadow;
	session;
	catalogSrc = null;
	catalogBase = null;
	waiting = null;
	activated = !1;
	preferred = null;
	hint = null;
	styleEl = null;
	devFake;
	lastPhase = null;
	lastProgress = "";
	constructor() {
		super(), this.shadow = this.attachShadow({ mode: "open" });
		let e = {
			index: () => this.catalog().index(),
			layoutIndex: () => this.catalog().layoutIndex(),
			manifest: (e) => this.catalog().manifest(e),
			hexImage: (e, t) => this.catalog().hexImage(e, t),
			layout: (e, t) => this.catalog().layout(e, t)
		};
		this.session = new Tn({
			open: () => this.open(),
			catalog: e
		}), this.adoptStyles(), this.shadow.addEventListener("click", (e) => this.onClick(e)), this.session.onBackup((e) => this.dispatchEvent(new CustomEvent("backup", { detail: e }))), this.session.subscribe((e) => this.onState(e));
	}
	attributeChangedCallback(e) {
		e === "catalog" && (this.catalogSrc = null);
	}
	read(e) {
		return this.start(e?.adapter, () => this.session.read(e));
	}
	write(e) {
		return this.start(e?.adapter, () => this.session.write(e));
	}
	writeEeprom(e) {
		return this.start(e?.adapter, () => this.session.writeEeprom(e));
	}
	get keepBackup() {
		return this.session.keepBackup;
	}
	set keepBackup(e) {
		this.session.keepBackup = typeof e == "function" ? e : null;
	}
	get state() {
		return this.session.state;
	}
	base() {
		return this.getAttribute("catalog")?.trim() || Ai(import.meta.url);
	}
	catalog() {
		let e = this.base();
		return this.catalogSrc && this.catalogBase === e || (this.catalogSrc = Kn(e), this.catalogBase = e), this.catalogSrc;
	}
	nav() {
		return globalThis.navigator ?? {};
	}
	apis() {
		let e = this.nav();
		return {
			serial: !!e.serial,
			usb: !!e.usb
		};
	}
	start(e, t) {
		return this.session.busy || (this.activated = !!this.nav().userActivation?.isActive, this.hint = e === "updi" || e === "usbasp" ? e : null), t();
	}
	env() {
		let e = this.nav();
		return {
			serial: e.serial ?? null,
			usb: e.usb ?? null,
			platform: e.platform
		};
	}
	async open() {
		let e = this.env();
		if (!e.serial && !e.usb) throw new Y("unsupported-browser", li);
		let t = this.activated, n = this.preferred, r = this.hint;
		if (this.activated = !1, this.preferred = null, this.hint = null, n) return zr(n, e);
		if (r && !(r === "updi" ? e.serial : e.usb)) throw new Y("unsupported-browser", r === "usbasp" ? "This browser has no WebUSB, which a USBasp (ISP lights) needs. Use Chrome or Edge." : "This browser has no Web Serial, which a UPDI adapter needs. Use Chrome, Edge or a recent Firefox.");
		if (Fr(await Pr(e))) return zr("auto", e);
		let i = r ?? (e.serial && e.usb ? null : e.serial ? "updi" : "usbasp");
		if (t && i) try {
			return await zr(i, e);
		} catch (e) {
			if (e.name !== "SecurityError") throw e;
		}
		return zr(await this.connectKey(), e);
	}
	connectKey() {
		return new Promise((e, t) => {
			this.waiting = {
				resolve: e,
				reject: t
			}, this.render();
		});
	}
	settleWaiting(e) {
		let t = this.waiting;
		this.waiting = null, t && (e ? t.resolve(e) : t.reject(new Y("no-adapter", "No adapter was chosen.")), this.render());
	}
	isTrusted(e) {
		return e.isTrusted;
	}
	onClick(e) {
		let t = e.target?.closest?.("button[data-action]");
		if (!t || t.disabled) return;
		let n = t.dataset.action;
		switch (n) {
			case "connect-updi":
			case "connect-usbasp": {
				let e = n === "connect-updi" ? "updi" : "usbasp";
				this.waiting ? this.settleWaiting(e) : this.session.busy || (this.activated = !0, this.preferred = e, this.session.read().catch(() => void 0));
				return;
			}
			case "connect-cancel":
				this.settleWaiting(null);
				return;
			case "confirm-write":
				this.isTrusted(e) && this.armed && this.session.confirm();
				return;
			case "confirm-cancel":
				this.session.cancel();
				return;
			case "download-backup": {
				let e = this.session.handover();
				if (!e) return;
				Ur(e.zipName, e.zip(), "application/zip"), this.session.markZipSaved();
				return;
			}
			case "start-over":
				this.settleWaiting(null), this.session.startOver();
				return;
		}
	}
	adoptStyles() {
		let e = globalThis.CSSStyleSheet;
		try {
			let t = new e();
			t.replaceSync(ki), this.shadow.adoptedStyleSheets = [t];
			return;
		} catch {}
		this.styleEl = document.createElement("style"), this.styleEl.textContent = ki;
	}
	armed = !0;
	armTimer = null;
	onState(e) {
		e.phase.name === "confirming" && this.lastPhase !== "confirming" ? this.arm() : e.phase.name !== "confirming" && this.armTimer && (clearTimeout(this.armTimer), this.armTimer = null), this.render();
		let t = e.phase, n = "progress" in t ? t.progress : null, r = `${t.name}:${"section" in t ? t.section : ""}:${n ? `${n.done}/${n.total}` : ""}`;
		(t.name !== this.lastPhase || r !== this.lastProgress) && (this.lastPhase = t.name, this.lastProgress = r, this.dispatchEvent(new CustomEvent("state", { detail: {
			phase: t.name,
			..."section" in t ? { section: t.section } : {},
			...n ? {
				done: n.done,
				total: n.total
			} : {},
			...t.name === "failed" ? {
				code: t.code,
				message: t.message
			} : {}
		} })));
	}
	arm() {
		let e = ji;
		this.armTimer && clearTimeout(this.armTimer), this.armed = !1, this.armTimer = setTimeout(() => {
			this.armTimer = null, this.armed = !0, this.render();
		}, e);
	}
	render() {
		let e = Oi({
			state: this.session.state,
			apis: this.apis(),
			waitingForConnect: !!this.waiting,
			busy: this.session.busy,
			armed: this.armed,
			host: location.hostname
		}).html;
		this.shadow.innerHTML = e, this.styleEl && this.shadow.prepend(this.styleEl);
		for (let e of this.shadow.querySelectorAll(".progress-fill[data-width]")) e.style.width = `${e.dataset.width}%`;
	}
	connectedCallback() {
		this.render();
	}
	disconnectedCallback() {
		queueMicrotask(() => {
			this.isConnected || (this.settleWaiting(null), this.session.startOver());
		});
	}
};
// src/widget/index.ts
typeof customElements < "u" && !customElements.get("anduril-light") && customElements.define("anduril-light", Mi);
export { Mi as AndurilLightElement, Y as AndurilLightError, fn as ERROR_CODES };
