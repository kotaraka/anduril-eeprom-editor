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
// src/lib/manifest.ts
function e(e) {
	return e.evidence ?? "identical";
}
function t(e) {
	return e.fork ? `${e.fork.name}, commit ${e.fork.commit}` : `release ${e.tag}`;
}
function n(e) {
	return e.verified && (e.flashable === "updi" || e.flashable === "isp");
}
function r(e) {
	return [...e].sort((e, t) => {
		let n = e.releaseDate ?? "", r = t.releaseDate ?? "";
		return n === r ? e.tag < t.tag ? 1 : e.tag > t.tag ? -1 : 0 : n < r ? 1 : -1;
	});
}
function i(e) {
	let t = new Uint8Array(e.length / 2);
	for (let n = 0; n < t.length; n++) t[n] = parseInt(e.slice(2 * n, 2 * n + 2), 16);
	return t;
}
function a(e, t, n = 2) {
	let r = [];
	if (!t.length) return r;
	let i = t[0];
	e: for (let a = e.indexOf(i); a !== -1 && a + t.length <= e.length; a = e.indexOf(i, a + 1)) {
		for (let n = 1; n < t.length; n++) if (e[a + n] !== t[n]) continue e;
		if (r.push(a), r.length >= n) break;
	}
	return r;
}
function o(e, t) {
	if (t.length / 2 < 16) return { kind: "too-short" };
	let n = a(e, i(t));
	return n.length === 0 ? { kind: "none" } : n.length > 1 ? { kind: "several" } : {
		kind: "once",
		address: n[0]
	};
}
// src/lib/version.ts
var s = "0-9a-z:;<=>?", c = "((?:\\+\\d+)?(?:#\\d+)?)(?!\\d)", l = RegExp(`(?<![${s}])([0-9][${s}]{3,7})\\.(\\d{4}-\\d{2}-\\d{2})${c}`, "g"), u = RegExp(`(?<![${s}])([0-9][${s}]{3,7})\\.0\\.([0-9a-f]{7,40})(?![0-9a-z])`, "g"), d = /(?<!\d)(\d{4})(\d{2})(\d{2})(\d{4})(?!\d)/g;
function f(e) {
	let t = e.indexOf(".");
	return t < 0 ? null : e.slice(t + 1);
}
var p = (e) => /^\d{4}-\d{2}-\d{2}$/.test(e);
function m(e, t, n) {
	let r = new Date(Date.UTC(e, t - 1, n));
	return r.getUTCFullYear() === e && r.getUTCMonth() === t - 1 && r.getUTCDate() === n;
}
var h = ":;<=>?";
function g(e) {
	let t = "";
	for (let n of e) {
		let e = h.indexOf(n);
		t += e >= 0 ? "abcdef"[e] : n;
	}
	return t;
}
function _(e) {
	let t = "", n = 32768;
	for (let r = 0; r < e.length; r += n) t += String.fromCharCode(...e.subarray(r, r + n));
	return t;
}
function v(e) {
	return e.every((e) => e === 255);
}
function y(e, t) {
	if (e.length > 0 && v(e)) return {
		status: "empty",
		candidates: []
	};
	let n = _(e), r = /* @__PURE__ */ new Map();
	for (let e of n.matchAll(l)) {
		let t = e[0];
		if (r.has(t)) continue;
		let n = {
			raw: t,
			modelNumber: g(e[1]),
			buildDate: e[2],
			isDevBuild: e[3] !== ""
		};
		e[3] && (n.devSuffix = e[3]), r.set(t, n);
	}
	for (let e of n.matchAll(u)) {
		let t = e[0];
		r.has(t) || r.set(t, {
			raw: t,
			modelNumber: g(e[1]),
			buildDate: `0.${e[2]}`,
			commit: e[2],
			isDevBuild: !1
		});
	}
	if (r.size === 0 && t) for (let e of n.matchAll(d)) {
		let [n, i, a, o, s] = e;
		!r.has(n) && m(+i, +a, +o) && t(s) && r.set(n, {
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
function b(e) {
	let t = RegExp(`^([0-9][${s}]{3,7})\\.(\\d{4}-\\d{2}-\\d{2})${c}$`).exec(e);
	if (t) return {
		modelNumber: g(t[1]),
		buildDate: t[2]
	};
	let n = RegExp(`^([0-9][${s}]{3,7})\\.0\\.([0-9a-f]{7,40})$`).exec(e);
	if (n) return {
		modelNumber: g(n[1]),
		buildDate: `0.${n[2]}`
	};
	let r = /^(\d{4})(\d{2})(\d{2})(\d{4})$/.exec(e);
	return r && m(+r[1], +r[2], +r[3]) ? {
		modelNumber: r[4],
		buildDate: `${r[1]}-${r[2]}-${r[3]}`
	} : null;
}
// src/lib/build-match.ts
function x(e, t) {
	if (t.length > e.length) return !1;
	for (let n = 0; n < t.length; n++) if (e[n] !== t[n]) return !1;
	return !0;
}
function S(e, t) {
	return e.eepStart !== t.eepStart || e.size !== t.size || e.fields.length !== t.fields.length ? !1 : e.fields.every((e, n) => {
		let r = t.fields[n];
		return e.name === r.name && e.offset === r.offset && e.type === r.type && e.count === r.count;
	});
}
var C = (e) => Date.parse(`${e}T00:00:00Z`) / 864e5;
function w(e, t) {
	let n = p(t) ? C(t) : 1e400, r = (e) => e.manifest.releaseDate ? Math.abs(C(e.manifest.releaseDate) - n) : 1e400;
	return [...e].sort((e, t) => r(e) - r(t) || (t.manifest.releaseDate ?? "").localeCompare(e.manifest.releaseDate ?? ""))[0];
}
async function ee(t, n) {
	if (!t.versionString) return {
		kind: "unknown",
		reason: "no-version"
	};
	let r = await n.index(), i = [], a = null;
	for (let o of r.releases) {
		let r = await n.manifest(o.manifest);
		i.push(r);
		for (let i of r.entries) if (i.embeddedVersion === t.versionString && x(t.flash, await n.hexImage(i, r))) {
			if (i.layout) {
				let t = await n.layout(r, i.layout);
				if (!t.combined) return {
					kind: "matched",
					evidence: e(t),
					entry: i,
					manifest: r,
					layout: t
				};
			}
			a ??= {
				entry: i,
				manifest: r
			};
		}
	}
	return await T(t, n, i) || (a ? {
		kind: "unknown",
		reason: "no-layout",
		...a
	} : {
		kind: "unknown",
		reason: "no-match"
	});
}
async function T(e, t, n) {
	let r = e.versionString ? b(e.versionString) : null;
	if (!r || !e.mcu) return null;
	let i = await Promise.all((await t.layoutIndex()).releases.map((e) => t.manifest(e.manifest))), a = [...n, ...i], s = await Promise.all(a.flatMap((n) => n.entries.filter((t) => t.modelNumber === r.modelNumber && t.mcu === e.mcu && t.layout).map(async (e) => ({
		entry: e,
		manifest: n,
		layout: await t.layout(n, e.layout)
	})))), c = /* @__PURE__ */ new Map(), l = [];
	for (let t of s) {
		if (t.layout.combined) continue;
		let n = c.get(t.layout.defaults);
		n === void 0 && c.set(t.layout.defaults, n = o(e.flash, t.layout.defaults).kind === "once"), n && l.push(t);
	}
	return l.length ? l.every((e) => S(e.layout, l[0].layout)) ? {
		kind: "matched",
		evidence: "defaults",
		...w(l, r.buildDate)
	} : {
		kind: "unknown",
		reason: "ambiguous"
	} : null;
}
// node_modules/fflate/esm/browser.js
var E = Uint8Array, D = Uint16Array, O = Int32Array, te = new E([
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
]), ne = new E([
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
]), k = new E([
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
]), A = function(e, t) {
	for (var n = new D(31), r = 0; r < 31; ++r) n[r] = t += 1 << e[r - 1];
	for (var i = new O(n[30]), r = 1; r < 30; ++r) for (var a = n[r]; a < n[r + 1]; ++a) i[a] = a - n[r] << 5 | r;
	return {
		b: n,
		r: i
	};
}, re = A(te, 2), j = re.b, ie = re.r;
j[28] = 258, ie[258] = 28;
var M = A(ne, 0);
M.b;
for (var ae = M.r, N = new D(32768), P = 0; P < 32768; ++P) {
	var F = (P & 43690) >> 1 | (P & 21845) << 1;
	F = (F & 52428) >> 2 | (F & 13107) << 2, F = (F & 61680) >> 4 | (F & 3855) << 4, N[P] = ((F & 65280) >> 8 | (F & 255) << 8) >> 1;
}
for (var I = (function(e, t, n) {
	for (var r = e.length, i = 0, a = new D(t); i < r; ++i) e[i] && ++a[e[i] - 1];
	var o = new D(t);
	for (i = 1; i < t; ++i) o[i] = o[i - 1] + a[i - 1] << 1;
	var s;
	if (n) {
		s = new D(1 << t);
		var c = 15 - t;
		for (i = 0; i < r; ++i) if (e[i]) for (var l = i << 4 | e[i], u = t - e[i], d = o[e[i] - 1]++ << u, f = d | (1 << u) - 1; d <= f; ++d) s[N[d] >> c] = l;
	} else for (s = new D(r), i = 0; i < r; ++i) e[i] && (s[i] = N[o[e[i] - 1]++] >> 15 - e[i]);
	return s;
}), oe = new E(288), P = 0; P < 144; ++P) oe[P] = 8;
for (var P = 144; P < 256; ++P) oe[P] = 9;
for (var P = 256; P < 280; ++P) oe[P] = 7;
for (var P = 280; P < 288; ++P) oe[P] = 8;
for (var L = new E(32), P = 0; P < 32; ++P) L[P] = 5;
var se = /*#__PURE__*/ I(oe, 9, 0), ce = /*#__PURE__*/ I(L, 5, 0), le = function(e) {
	return (e + 7) / 8 | 0;
}, ue = function(e, t, n) {
	return (t == null || t < 0) && (t = 0), (n == null || n > e.length) && (n = e.length), new E(e.subarray(t, n));
}, R = [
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
], z = function(e, t, n) {
	var r = Error(t || R[e]);
	if (r.code = e, Error.captureStackTrace && Error.captureStackTrace(r, z), !n) throw r;
	return r;
}, B = function(e, t, n) {
	n <<= t & 7;
	var r = t / 8 | 0;
	e[r] |= n, e[r + 1] |= n >> 8;
}, de = function(e, t, n) {
	n <<= t & 7;
	var r = t / 8 | 0;
	e[r] |= n, e[r + 1] |= n >> 8, e[r + 2] |= n >> 16;
}, fe = function(e, t) {
	for (var n = [], r = 0; r < e.length; ++r) e[r] && n.push({
		s: r,
		f: e[r]
	});
	var i = n.length, a = n.slice();
	if (i <= 1) {
		var o = i && n[0].s, s = new E(o + 1);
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
	var m = new D(p + 1), h = V(n[d - 1], m, 0);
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
		t: new E(m),
		l: h
	};
}, V = function(e, t, n) {
	return e.s == -1 ? Math.max(V(e.l, t, n + 1), V(e.r, t, n + 1)) : t[e.s] = n;
}, pe = function(e) {
	for (var t = e.length; t && !e[--t];);
	for (var n = new D(++t), r = 0, i = e[0], a = 1, o = function(e) {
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
}, me = function(e, t) {
	for (var n = 0, r = 0; r < t.length; ++r) n += e[r] * t[r];
	return n;
}, he = function(e, t, n) {
	var r = n.length, i = le(t + 2);
	e[i] = r, e[i + 1] = r >> 8, e[i + 2] = e[i] ^ 255, e[i + 3] = e[i + 1] ^ 255;
	for (var a = 0; a < r; ++a) e[i + a + 4] = n[a];
	return (i + 4 + r) * 8;
}, ge = function(e, t, n, r, i, a, o, s, c, l, u) {
	B(t, u++, n), ++i[256];
	for (var d = fe(i, 15), f = d.t, p = d.l, m = fe(a, 15), h = m.t, g = m.l, _ = pe(f), v = _.c, y = _.n, b = pe(h), x = b.c, S = b.n, C = new D(19), w = 0; w < v.length; ++w) ++C[v[w] & 31];
	for (var w = 0; w < x.length; ++w) ++C[x[w] & 31];
	for (var ee = fe(C, 7), T = ee.t, E = ee.l, O = 19; O > 4 && !T[k[O - 1]]; --O);
	var A = l + 5 << 3, re = me(i, oe) + me(a, L) + o, j = me(i, f) + me(a, h) + o + 14 + 3 * O + me(C, T) + 2 * C[16] + 3 * C[17] + 7 * C[18];
	if (c >= 0 && A <= re && A <= j) return he(t, u, e.subarray(c, c + l));
	var ie, M, ae, N;
	if (B(t, u, 1 + (j < re)), u += 2, j < re) {
		ie = I(f, p, 0), M = f, ae = I(h, g, 0), N = h;
		var P = I(T, E, 0);
		B(t, u, y - 257), B(t, u + 5, S - 1), B(t, u + 10, O - 4), u += 14;
		for (var w = 0; w < O; ++w) B(t, u + 3 * w, T[k[w]]);
		u += 3 * O;
		for (var F = [v, x], le = 0; le < 2; ++le) for (var ue = F[le], w = 0; w < ue.length; ++w) {
			var R = ue[w] & 31;
			B(t, u, P[R]), u += T[R], R > 15 && (B(t, u, ue[w] >> 5 & 127), u += ue[w] >> 12);
		}
	} else ie = se, M = oe, ae = ce, N = L;
	for (var w = 0; w < s; ++w) {
		var z = r[w];
		if (z > 255) {
			var R = z >> 18 & 31;
			de(t, u, ie[R + 257]), u += M[R + 257], R > 7 && (B(t, u, z >> 23 & 31), u += te[R]);
			var V = z & 31;
			de(t, u, ae[V]), u += N[V], V > 3 && (de(t, u, z >> 5 & 8191), u += ne[V]);
		} else de(t, u, ie[z]), u += M[z];
	}
	return de(t, u, ie[256]), u + M[256];
}, _e = /*#__PURE__*/ new O([
	65540,
	131080,
	131088,
	131104,
	262176,
	1048704,
	1048832,
	2114560,
	2117632
]), ve = /*#__PURE__*/ new E(0), ye = function(e, t, n, r, i, a) {
	var o = a.z == null ? e.length : a.z, s = new E(r + o + 5 * (1 + Math.ceil(o / 7e3)) + i), c = s.subarray(r, s.length - i), l = a.l, u = (a.r || 0) & 7, d = a.w || 0;
	if (t) {
		u && (c[0] = a.r >> 3);
		for (var f = _e[t - 1], p = f >> 13, m = f & 8191, h = (1 << n) - 1, g = a.p || new D(32768), _ = a.h || new D(h + 1), v = Math.ceil(n / 3), y = 2 * v, b = function(t) {
			return (e[t] ^ e[t + 1] << v ^ e[t + 2] << y) & h;
		}, x = new O(25e3), S = new D(288), C = new D(32), w = 0, ee = 0, T = a.i || 0, k = 0, A = d; T + 2 < o; ++T) {
			var re = b(T), j = T & 32767, M = _[re];
			if (g[j] = M, _[re] = j, d <= T) {
				var N = o - T;
				if ((w > 7e3 || k > 24576) && (N > 423 || !l)) {
					u = ge(e, c, 0, x, S, C, ee, k, A, T - A, u), k = w = ee = 0, A = T;
					for (var P = 0; P < 286; ++P) S[P] = 0;
					for (var P = 0; P < 30; ++P) C[P] = 0;
				}
				var F = 2, I = 0, oe = m, L = j - M & 32767;
				if (N > 2 && re == b(T - L)) for (var se = Math.min(p, N) - 1, ce = Math.min(32767, T), R = Math.min(258, N); L <= ce && --oe && j != M;) {
					if (e[T + F] == e[T + F - L]) {
						for (var z = 0; z < R && e[T + z] == e[T + z - L]; ++z);
						if (z > F) {
							if (F = z, I = L, z > se) break;
							for (var B = Math.min(L, z - 2), de = 0, P = 0; P < B; ++P) {
								var fe = T - L + P & 32767, V = fe - g[fe] & 32767;
								V > de && (de = V, M = fe);
							}
						}
					}
					j = M, M = g[j], L += j - M & 32767;
				}
				if (I) {
					x[k++] = 268435456 | ie[F] << 18 | ae[I];
					var pe = ie[F] & 31, me = ae[I] & 31;
					ee += te[pe] + ne[me], ++S[257 + pe], ++C[me], d = T + F, ++w;
				} else x[k++] = e[T], ++S[e[T]];
			}
		}
		for (T = Math.max(T, d); T < o; ++T) x[k++] = e[T], ++S[e[T]];
		u = ge(e, c, l, x, S, C, ee, k, A, T - A, u), l || (a.r = u & 7 | c[u / 8 | 0] << 3, u -= 7, a.h = _, a.p = g, a.i = T);
	} else {
		for (var ve = Math.max(o, d + l), T = d; T < ve; T += 65535) {
			var ye = T + 65535;
			ye >= o && (c[u / 8 | 0] = l, ye = o), u = he(c, u + 1, e.subarray(T, ye));
		}
		a.i = o;
	}
	return ue(s, 0, r + le(u) + i);
}, be = /*#__PURE__*/ (function() {
	for (var e = /* @__PURE__ */ new Int32Array(256), t = 0; t < 256; ++t) {
		for (var n = t, r = 9; --r;) n = (n & 1 && -306674912) ^ n >>> 1;
		e[t] = n;
	}
	return e;
})(), xe = function() {
	var e = -1;
	return {
		p: function(t) {
			for (var n = e, r = 0; r < t.length; ++r) n = be[n & 255 ^ t[r]] ^ n >>> 8;
			e = n;
		},
		d: function() {
			return ~e;
		}
	};
}, Se = function(e, t, n, r, i) {
	if (!i && (i = { l: 1 }, t.dictionary)) {
		var a = t.dictionary.subarray(-32768), o = new E(a.length + e.length);
		o.set(a), o.set(e, a.length), e = o, i.w = a.length;
	}
	return ye(e, t.level == null ? 6 : t.level, t.mem == null ? i.l ? Math.ceil(Math.max(8, Math.min(13, Math.log(e.length))) * 1.5) : 20 : 12 + t.mem, n, r, i);
}, Ce = function(e, t) {
	var n = {};
	for (var r in e) n[r] = e[r];
	for (var r in t) n[r] = t[r];
	return n;
}, H = function(e, t, n) {
	for (; n; ++t) e[t] = n, n >>>= 8;
}, we = function(e, t, n) {
	for (; n; ++t) n -= e[t] = n % 256, n /= 256;
};
function Te(e, t) {
	return Se(e, t || {}, 0, 0);
}
var Ee = function(e, t, n, r) {
	for (var i in e) {
		var a = e[i], o = t + i, s = r;
		Array.isArray(a) && (s = Ce(r, a[1]), a = a[0]), ArrayBuffer.isView(a) ? n[o] = [a, s] : (n[o += "/"] = [new E(0), s], Ee(a, o, n, r));
	}
}, De = typeof TextEncoder < "u" && /*#__PURE__*/ new TextEncoder(), Oe = typeof TextDecoder < "u" && /*#__PURE__*/ new TextDecoder();
try {
	Oe.decode(ve, { stream: !0 });
} catch {}
function ke(e, t) {
	if (t) {
		for (var n = new E(e.length), r = 0; r < e.length; ++r) n[r] = e.charCodeAt(r);
		return n;
	}
	if (De) return De.encode(e);
	for (var i = e.length, a = new E(e.length + (e.length >> 1)), o = 0, s = function(e) {
		a[o++] = e;
	}, r = 0; r < i; ++r) {
		if (o + 5 > a.length) {
			var c = new E(o + 8 + (i - r << 1));
			c.set(a), a = c;
		}
		var l = e.charCodeAt(r);
		l < 128 || t ? s(l) : l < 2048 ? (s(192 | l >> 6), s(128 | l & 63)) : l > 55295 && l < 57344 ? (l = 65536 + ((l & 1023) << 10) | e.charCodeAt(++r) & 1023, s(240 | l >> 18), s(128 | l >> 12 & 63), s(128 | l >> 6 & 63), s(128 | l & 63)) : (s(224 | l >> 12), s(128 | l >> 6 & 63), s(128 | l & 63));
	}
	return ue(a, 0, o);
}
var Ae = function(e) {
	var t = 0;
	if (e) for (var n in e) {
		var r = e[n].length;
		t += r + 4;
	}
	return t > 65535 && z(9), t;
}, je = function(e, t, n) {
	return Math.max(e, t, n) > 0xffffffff ? n < 0 ? 20 : 28 : 0;
}, Me = function(e, t, n, r, i, a, o, s) {
	var c = r.length, l = s && s.length, u = n.extra, d = n.size;
	u && u[1] && z(9), H(e, t, o >= 0 ? 33639248 : 67324752), t += 4, o >= 0 && (e[t++] = 20, e[t++] = n.os), e[t] = 20, t += 2, e[t++] = n.flag << 1 | (a < 0 && 8), e[t++] = i && 8, e[t++] = n.compression, e[t++] = n.compression >> 8;
	var f = new Date(n.mtime == null ? Date.now() : n.mtime), p = f.getFullYear() - 1980;
	if ((p < 0 || p > 119) && z(10), H(e, t, p << 25 | f.getMonth() + 1 << 21 | f.getDate() << 16 | f.getHours() << 11 | f.getMinutes() << 5 | f.getSeconds() >> 1), t += 4, a >= 0) {
		var m = je(d, a, o);
		if (m) {
			var h = new E(m - 4);
			u = Ce(u || {}, { 1: h }), we(h, 0, d), we(h, 8, a), o >= 0 && (we(h, 16, o), o = 0xffffffff), d = a = 0xffffffff;
		}
		H(e, t, n.crc), H(e, t + 4, a), H(e, t + 8, d);
	}
	for (var g in H(e, t + 12, c), H(e, t + 14, Ae(u)), t += 16, o >= 0 && (H(e, t, l), H(e, t + 6, n.attrs), H(e, t + 10, o), t += 14), e.set(r, t), t += c, u) {
		var _ = u[g], v = _.length;
		H(e, t, +g), H(e, t + 2, v), e.set(_, t + 4), t += 4 + v;
	}
	return l && (e.set(s, t), t += l), t;
}, Ne = function(e, t) {
	return e > 65535 || t > 0xffffffff ? 98 : 22;
}, Pe = function(e, t, n, r, i, a) {
	(r > 65535 || a > 0xffffffff) && (H(e, t, 0x6064b50), e[t + 4] = 44, e[t + 12] = e[t + 14] = 45, we(e, t + 24, r), we(e, t + 32, r), we(e, t + 40, i), we(e, t + 48, a), H(e, t + 56, 0x7064b50), we(e, t + 64, t + n), e[t + 72] = 1, r = 65535, i = a = 0xffffffff, t += 76), H(e, t, 0x6054b50), H(e, t + 8, r), H(e, t + 10, r), H(e, t + 12, i), H(e, t + 16, a);
};
function Fe(e, t) {
	t ||= {};
	var n = Object.create(null), r = [];
	Ee(e, "", n, t);
	var i = 0, a = 0;
	for (var o in n) {
		var s = n[o], c = s[0], l = s[1], u = l.level == 0 ? 0 : 8, d = ke(o), f = d.length, p = l.comment, m = p && ke(p), h = m ? m.length : 0, g = Ae(l.extra);
		f > 65535 && z(11), h > 65535 && z(15);
		var _ = u ? Te(c, l) : c, v = _.length, y = xe();
		y.p(c), r.push(Ce(l, {
			size: c.length,
			crc: y.d(),
			c: _,
			f: d,
			m,
			u: f != o.length || m && p.length != h,
			o: i,
			compression: u
		}));
		var b = 30 + f + g + je(c.length, v, -1) + v;
		a += b + 46 + f + g + je(c.length, v, i) + h, i += b;
	}
	for (var x = new E(a + Ne(r.length, i)), S = i, C = a - i, w = 0; w < r.length; ++w) {
		var d = r[w];
		x.set(d.c, Me(x, d.o, d, d.f, d.u, d.c.length, -1)), i = Me(x, i, d, d.f, d.u, d.c.length, d.o, d.m);
	}
	return Pe(x, i, 0, r.length, C, S), x;
}
// src/lib/hash.ts
async function Ie(e) {
	let t = typeof e == "string" ? new TextEncoder().encode(e) : e, n = globalThis.crypto?.subtle;
	return [...n ? new Uint8Array(await n.digest("SHA-256", t)) : Re(t)].map((e) => e.toString(16).padStart(2, "0")).join("");
}
var Le = new Uint32Array([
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
function Re(e) {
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
			let r = f + (o(l, 6) ^ o(l, 11) ^ o(l, 25)) + (l & u ^ ~l & d) + Le[e] + a[e] >>> 0, i = (o(t, 2) ^ o(t, 13) ^ o(t, 22)) + (t & n ^ t & s ^ n & s) >>> 0;
			f = d, d = u, u = l, l = c + r >>> 0, c = s, s = n, n = t, t = r + i >>> 0;
		}
		i[0] += t, i[1] += n, i[2] += s, i[3] += c, i[4] += l, i[5] += u, i[6] += d, i[7] += f;
	}
	let s = /* @__PURE__ */ new Uint8Array(32), c = new DataView(s.buffer);
	return i.forEach((e, t) => c.setUint32(t * 4, e)), s;
}
// src/lib/ihex.ts
function ze(e) {
	return e.toString(16).toUpperCase().padStart(2, "0");
}
function Be(e, t, n) {
	let r = n.length + (t >> 8 & 255) + (t & 255) + e, i = "";
	for (let e = 0; e < n.length; e++) r += n[e], i += ze(n[e]);
	let a = -r & 255;
	return `:${ze(n.length)}${ze(t >> 8 & 255)}${ze(t & 255)}${ze(e)}${i}${ze(a)}`;
}
function Ve(e, t = 0, n = 16) {
	let r = [], i = 0, a = 0;
	for (; a < e.length;) {
		let o = t + a, s = o >>> 16;
		s !== i && (r.push(Be(4, 0, [s >> 8 & 255, s & 255])), i = s);
		let c = 65536 - (o & 65535), l = Math.min(n, e.length - a, c);
		r.push(Be(0, o & 65535, e.subarray(a, a + l))), a += l;
	}
	return r.push(":00000001FF"), r.join("\n") + "\n";
}
function He(e) {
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
function Ue(e) {
	let t = He(e);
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
var We = [
	"flash",
	"eeprom",
	"fuses",
	"userrow",
	"lock"
], Ge = "anduril-webflasher";
function Ke(e) {
	return We.filter((t) => e[t] !== void 0);
}
var qe = (e) => String(e).padStart(2, "0");
function Je(e) {
	return `${e.getFullYear()}${qe(e.getMonth() + 1)}${qe(e.getDate())}-${qe(e.getHours())}${qe(e.getMinutes())}${qe(e.getSeconds())}`;
}
var Ye = (e) => e.trim().replace(/[^0-9A-Za-z.-]+/g, "_");
function Xe(e, t) {
	return `${Ye(e.chipName?.trim() ? e.chipName : e.modelNumber ?? (e.flashEmpty ? "empty" : "unknown"))}_${Ye(e.mcu)}_${Je(t)}`;
}
function Ze(e, t = {}) {
	return `${Xe({
		...e,
		chipName: t.chipName
	}, t.lastSeen ?? e.createdAt)}.zip`;
}
function Qe(e, t = {}) {
	return {
		tool: Ge,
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
		sections: Object.fromEntries(Ke(e.sections).map((t) => [t, {
			file: `${t}.hex`,
			deviceAddress: `0x${e.sections[t].address.toString(16)}`,
			size: e.sections[t].data.length,
			sha256: e.sections[t].sha256
		}]))
	};
}
function $e(e, t = {}, n = "") {
	let r = {};
	for (let t of Ke(e.sections)) r[`${n}${t}.hex`] = ke(Ve(e.sections[t].data, 0));
	return r[`${n}backup.json`] = ke(JSON.stringify(Qe(e, t), null, 2) + "\n"), r;
}
function et(e, t = {}) {
	let n = t.lastSeen ?? e.createdAt;
	return {
		name: Ze(e, t),
		bytes: Fe($e(e, t), { mtime: n })
	};
}
// src/lib/settings.ts
var tt = {
	u8: [0, 255],
	i8: [-128, 127],
	u16: [0, 65535]
}, nt = {
	u8: 1,
	i8: 1,
	u16: 2
};
function rt(e) {
	return tt[e];
}
function it(e, t) {
	return e.count === 1 ? e.name : `${e.name}[${t}]`;
}
function at(e) {
	let t = new Uint8Array(e.size);
	for (let n = 0; n < e.size; n++) t[n] = parseInt(e.defaults.slice(n * 2, n * 2 + 2), 16);
	return t;
}
function ot(e, t, n) {
	return n === "u16" ? e[t] | e[t + 1] << 8 : n === "i8" && e[t] >= 128 ? e[t] - 256 : e[t];
}
function st(e, t, n, r) {
	n === "u16" ? (e[t] = r & 255, e[t + 1] = r >> 8 & 255) : e[t] = r & 255;
}
function ct(e, t) {
	return e.fields.map((e) => Array.from({ length: e.count }, (n, r) => ot(t, e.offset + r * nt[e.type], e.type)));
}
function lt(e, t) {
	let n = new Uint8Array(e.size);
	return e.fields.forEach((e, r) => {
		for (let i = 0; i < e.count; i++) st(n, e.offset + i * nt[e.type], e.type, t[r][i]);
	}), n;
}
function ut(e, t) {
	return t[e.eepStart] === e.marker;
}
function dt(e, t) {
	let n = ut(e, t);
	return {
		saved: n,
		values: ct(e, n ? t.subarray(e.eepStart + 1, e.eepStart + 1 + e.size) : at(e))
	};
}
function ft(e, t, n) {
	let r = [];
	return e.fields.forEach((e, i) => {
		for (let a = 0; a < e.count; a++) t[i][a] !== n[i][a] && r.push({
			field: e,
			index: a,
			label: it(e, a),
			old: t[i][a],
			new: n[i][a]
		});
	}), r;
}
function pt(e, t, n) {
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
function mt(e, t, n, r) {
	if (e.combined) throw Error("the combined settings layout is never written to a light");
	let i = lt(e, n), a = new Uint8Array(e.size + 1);
	a[0] = e.marker, a.set(i, 1);
	let o = e.eepStart + 1, { saved: s, values: c } = dt(e, t);
	if (ft(e, c, n).length === 0) return {
		image: a,
		steps: []
	};
	if (!s) return {
		image: a,
		steps: [...pt(o, i, r), {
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
		l.push(...pt(o + u, i.slice(u, n), r)), u = n;
	}
	return {
		image: a,
		steps: l
	};
}
function ht(e, t, n) {
	let r = n.subarray(e.eepStart, e.eepStart + t.length);
	if (r[0] !== t[0]) return "marker";
	for (let n = 1; n < t.length; n++) {
		if (r[n] === t[n]) continue;
		let i = n - 1;
		for (let t of e.fields) {
			let e = nt[t.type];
			if (i >= t.offset && i < t.offset + e * t.count) return it(t, Math.floor((i - t.offset) / e));
		}
		return `byte ${i}`;
	}
	return null;
}
// src/lib/semantics.ts
var gt = (...e) => ({
	kind: "choice",
	options: e.map(([e, t, n]) => ({
		value: e,
		key: t,
		label: n
	}))
}), _t = [
	"smooth ramp",
	"stepped ramp",
	"Simple UI ramp"
], vt = gt([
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
]), yt = " Only used when “Aux LEDs while on” turns them on; it also sets how bright the voltage shows after turning off. On the light you click N for “at N and above”.", bt = "Main LED level above which the aux LEDs light at low while on." + yt, xt = "Main LED level above which the aux LEDs light at high while on." + yt, St = {
	ramp_style: {
		label: "Ramp style",
		group: "ramp",
		help: "Whether holding the button ramps smoothly or in steps.",
		kind: gt([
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
		elements: _t.map((e) => ({ label: e }))
	},
	ramp_ceils: {
		label: "Ceiling",
		group: "ramp",
		help: "The highest level of each ramp.",
		kind: { kind: "level" },
		elements: _t.map((e) => ({ label: e }))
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
		kind: vt
	},
	dont_ramp_after_moon: {
		label: "Hold from off",
		group: "ramp",
		help: "Whether holding from off keeps ramping up after the floor.",
		kind: gt([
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
		kind: gt([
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
		kind: gt([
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
		kind: vt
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
			min: 0,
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
		kind: gt([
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
		help: bt,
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
		help: xt,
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
		help: bt,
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
		help: xt,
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
			max: 255,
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
			min: 2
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
function Ct(e) {
	return Object.prototype.hasOwnProperty.call(St, e) ? St[e] : void 0;
}
function wt(e) {
	return e.replace(/_e$/, "").toLowerCase();
}
var Tt = [
	"cm_aux",
	"cm_",
	"aux_rgb_",
	"aux_aw2016_",
	"aux_"
], Et = {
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
function Dt(e) {
	if (Et[e]) return Et[e];
	let t = e;
	for (let e of Tt) if (t.startsWith(e) && t.length > e.length) {
		t = e === "cm_aux" ? `aux ${t.slice(e.length)}` : t.slice(e.length);
		break;
	}
	return t.replace(/_/g, " ").trim();
}
function U(e, t) {
	return (e?.[t])?.map((e) => ({
		value: e.value,
		key: wt(e.name),
		label: Dt(wt(e.name))
	}));
}
// src/lib/settings-model.ts
var Ot = "not named by this build";
function kt(e) {
	switch (e.kind) {
		case "buildChoice": return [e.fact];
		case "auxPacked": return [e.hi.fact, e.lo.fact];
		case "channelMask": return ["channelModes"];
		case "tacticalSlot": return ["strobeModes"];
		default: return [];
	}
}
function At(e) {
	return Object.entries(e ?? {}).map(([e, t]) => ({
		value: Number(e),
		key: t,
		label: t
	}));
}
function jt(e, t, n) {
	let r = it(t, n), i = Ct(t.name), a = {
		name: r,
		label: r,
		group: "other",
		kind: { kind: "raw" },
		known: !1
	};
	if (!i || !e.facts) return a;
	let o = i.elements?.[n], s = o?.kind ?? i.kind;
	if (kt(s).some((t) => !e.facts[t]?.length)) return a;
	let c = o?.label;
	return !c && i.elementsFrom && (c = U(e.facts, i.elementsFrom)?.find((e) => e.value === n)?.label ?? `#${n}`), {
		name: r,
		label: t.count > 1 && c ? `${i.label}, ${c}` : i.label,
		group: i.group,
		help: o?.help ?? i.help,
		kind: s,
		known: !0
	};
}
function Mt(e, t) {
	return t.kind === "choice" ? t.options : t.kind === "buildChoice" ? U(e.facts, t.fact) ?? [] : [];
}
function Nt(e, t) {
	let n = e.find((e) => e.value === t);
	return n ? {
		key: n.key,
		label: n.label
	} : { unnamed: t };
}
function Pt(e, t) {
	if (e.display) {
		let n = (t - e.display.offset) * e.display.step, r = n.toFixed(e.display.digits);
		return `${e.display.signed && n >= 0 ? "+" : ""}${r}${e.unit ? ` ${e.unit}` : ""}`;
	}
	return e.unit ? `${t} ${e.unit}` : String(t);
}
function Ft(e) {
	return e.facts?.rampSize ?? 0;
}
function It(e, t, n) {
	let r = t.kind, i = Ft(e);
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
			let t = U(e.facts, "strobeModes") ?? [], r = n > i && n - i - 1 < t.length ? t.find((e) => e.value === n - i - 1) : void 0;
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
			let t = Mt(e, r).find((e) => e.value === n);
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
			let t = U(e.facts, r.hi.fact) ?? [], i = U(e.facts, r.lo.fact) ?? [];
			return {
				kind: "packed",
				hi: Nt(t, n >> 4),
				lo: Nt(i, n & 15),
				format: r.format,
				hiLabel: r.hi.label,
				loLabel: r.lo.label,
				...r.offKey ? { offKey: r.offKey } : {}
			};
		}
		case "channelMask": {
			let t = U(e.facts, "channelModes") ?? [];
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
				text: Pt(r, n)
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
function Lt(e) {
	return "key" in e ? e.label : `${e.unnamed} (${Ot})`;
}
function Rt(e, t = !0) {
	switch (e.kind) {
		case "level": return `${e.above ? "above " : ""}level ${e.level}${t ? ` of ${e.of}` : ""}`;
		case "special":
		case "choice":
		case "strobe": return e.label;
		case "lastStrobe": return "last used strobe";
		case "packed": return e.format === "aux1" ? `off: ${Lt(e.lo)}, lockout: ${Lt(e.hi)}` : "key" in e.hi && e.hi.key === e.offKey ? Lt(e.hi) : `${Lt(e.hi)}, ${Lt(e.lo)}`;
		case "modes": {
			let t = e.on.map((e) => e.label);
			return e.otherBits && t.push(`other bits 0x${e.otherBits.toString(16)}`), t.length ? t.join(", ") : "none";
		}
		case "number": return e.text;
		case "unnamed": return `${e.n} (${Ot})`;
		case "raw": return String(e.n);
	}
}
function zt(e, t, n) {
	let r = jt(e, t, n).kind, i = Ft(e);
	switch (r.kind) {
		case "level": return {
			kind: "numeric",
			lo: r.min ?? 1,
			hi: r.max ?? i,
			specials: At(r.specials)
		};
		case "number": return {
			kind: "numeric",
			lo: r.min,
			hi: r.max === "ramp" ? i : r.max,
			specials: At(r.specials)
		};
		case "choice":
		case "buildChoice": return {
			kind: "choices",
			options: Mt(e, r)
		};
		case "auxPacked": return {
			kind: "packed",
			hi: U(e.facts, r.hi.fact) ?? [],
			lo: U(e.facts, r.lo.fact) ?? []
		};
		case "channelMask": return {
			kind: "mask",
			options: U(e.facts, "channelModes") ?? [],
			width: t.type === "u16" ? 16 : 8
		};
		case "tacticalSlot": return {
			kind: "tactical",
			rampSize: i,
			strobes: U(e.facts, "strobeModes") ?? []
		};
		case "raw": {
			let [e, n] = rt(t.type);
			return {
				kind: "numeric",
				lo: e,
				hi: n,
				specials: []
			};
		}
	}
}
function Bt(e) {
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
function Vt(e, t, n) {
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
function Ht(e, t, n, r, i) {
	let a = r.trim(), o = zt(e, t, n);
	if (!/^-?\d+$/.test(a)) return { error: Bt(o) };
	let s = Number(a), [c, l] = rt(t.type);
	return s === i && s >= c && s <= l ? { value: s } : s < c || s > l || !Vt(o, s, i) ? { error: Bt(o) } : { value: s };
}
function Ut(e, t) {
	let n = jt(e, t.field, t.index);
	return {
		label: n.label,
		name: n.name,
		from: Rt(It(e, n, t.old), !1),
		to: Rt(It(e, n, t.new), !1)
	};
}
// src/lib/layout-agree.ts
var Wt = [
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
], Gt = (e) => e ? e.map((e) => `${e.name}=${e.value}`).join(", ") || "(none)" : "(not listed)";
function Kt(e, t) {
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
	for (let { key: e, label: t } of Wt) {
		let n = Gt(a[e]), r = Gt(o[e]);
		if (n !== r) return {
			what: t,
			image: n,
			light: r
		};
	}
	return null;
}
// src/lib/image-check.ts
var qt = (e) => `0x${e.toString(16).toUpperCase().padStart(2, "0")}`;
function Jt(e) {
	if (e instanceof Uint8Array) return e;
	let t = Ue(e);
	if (t.address !== 0 && t.data.length > 0) throw Error(`the Intel HEX starts at address ${t.address}, not 0`);
	return t.data;
}
function Yt(e, t, n) {
	let r;
	try {
		r = Jt(t);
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
	o !== e.marker && a.push(`no settings marker: EEPROM address ${e.eepStart} holds ${qt(o)}, not ${qt(e.marker)}`);
	let s = ct(e, r.subarray(e.eepStart + 1, i));
	return e.fields.forEach((t, r) => {
		for (let i = 0; i < t.count; i++) {
			let o = Ht(e, t, i, String(s[r][i]), n?.[r]?.[i]);
			"error" in o && a.push(`${jt(e, t, i).label} = ${s[r][i]} is out of range (${o.error})`);
		}
	}), a.length ? {
		ok: !1,
		problems: a
	} : {
		ok: !0,
		values: s
	};
}
function Xt(e, t) {
	let n;
	if (e instanceof Uint8Array) n = new Map([...e].map((e, t) => [t, e]));
	else if (typeof e == "string") try {
		n = He(e);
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
function Zt(t, n, r = e(t)) {
	if (r === "identical") return { writable: !0 };
	if (n[t.eepStart] !== t.marker) return n.every((e) => e === 255) ? { writable: !0 } : {
		writable: !1,
		reason: "marker"
	};
	let { values: i } = dt(t, n), a = [];
	return t.fields.forEach((e, n) => {
		i[n].some((n, r) => "error" in Ht(t, e, r, String(n))) && a.push(e.name);
	}), a.length ? {
		writable: !1,
		reason: "range",
		fields: a
	} : { writable: !0 };
}
function Qt(e) {
	return e.reason === "marker" ? "The settings are not where this layout puts them: the EEPROM holds data, but not the Anduril marker at the layout's start." : `Saved values are outside the range this build allows: ${e.fields.join(", ")}.`;
}
// vendor/webupdi/devices.ts
var $t = {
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
}, en = 4352, tn = {
	attiny1616: {
		address: 4736,
		size: 10
	},
	avr32dd20: {
		address: 4176,
		size: 16
	}
}, nn = {
	attiny1616: {
		address: 4355,
		size: 10
	},
	avr32dd20: {
		address: 4368,
		size: 16
	}
};
function rn(e) {
	let t = $t[e];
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
			fuses: tn[e],
			userrow: {
				address: t.user_row_address,
				size: t.user_row_size
			}
		},
		serial: nn[e]
	};
}
function an(e, t, n, r, i) {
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
var W = {
	attiny1616: rn("attiny1616"),
	avr32dd20: rn("avr32dd20"),
	attiny85: an("attiny85", 2003723, 8192, 64, 512),
	attiny1634: an("attiny1634", 2003986, 16384, 32, 256)
};
function on(e, t) {
	let n = e.regions[t];
	if (!n) throw Error(`${e.mcu} has no ${t} section`);
	return n;
}
function sn(e) {
	return e[0] << 16 | e[1] << 8 | e[2];
}
function cn(e) {
	return [...e.subarray(0, 3)].map((e) => e.toString(16).toUpperCase().padStart(2, "0")).join(" ");
}
function ln(e) {
	return e.length === 0 || e.every((e) => e === 255) || e.every((e) => e === 0) ? null : [...e].map((e) => e.toString(16).toUpperCase().padStart(2, "0")).join("");
}
function un(e) {
	let t = sn(e);
	for (let e of Object.values(W)) if (e.deviceId === t) return e.mcu;
	return null;
}
function dn(e, t, n) {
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
var fn = class extends Error {
	constructor(e = "No UPDI device answered") {
		super(e), this.name = "NoDeviceError";
	}
}, G = class extends Error {
	level;
	constructor(e, t = "fault") {
		super(e), this.level = t, this.name = "AdapterError";
	}
};
// src/core/settings-write.ts
async function pn(e, t, n, r, i, a) {
	let o = W[t], s = mt(n, r, i, o.eepromPageSize), c = s.steps.reduce((e, t) => e + t.bytes.length, 0), l = 0;
	for (let n of s.steps) a?.("write", l, c), await e.writeEeprom(t, n.offset, n.bytes), l += n.bytes.length;
	a?.("verify", 0, o.regions.eeprom.size);
	let u = await e.readSection("eeprom", t, 0, o.regions.eeprom.size);
	a?.("verify", u.length, u.length);
	let d = ht(n, s.image, u);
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
function mn(e, t) {
	return [...t].filter(([t, n]) => e[t] !== n).sort(([e], [t]) => e - t).map(([t, n]) => ({
		offset: t,
		old: e[t],
		new: n
	}));
}
var hn = (e) => `0x${e.toString(16).toUpperCase().padStart(2, "0")}`;
function gn(e, t) {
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
async function _n(e, t, n, r, i) {
	let a = W[t], o = mn(n, r), s = gn(o, a.eepromPageSize), c = 0;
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
// src/core/flash-write.ts
var vn = 256;
function yn(e, t) {
	let n = W[e].regions.flash.size;
	return t > n ? `Refused: image is ${t} bytes, flash is ${n} bytes.` : null;
}
function bn(e, t) {
	let n = W[e].flashPageSize, r = new Uint8Array(Math.ceil(t.length / n) * n).fill(255);
	return r.set(t), r;
}
function xn(e, t) {
	let n = W[e].flashPageSize, r = [];
	for (let e = 0; e < t.length; e += n) t.subarray(e, e + n).some((e) => e !== 255) && r.push(e);
	return r;
}
async function Sn(e, t, n, r) {
	let i = yn(t, n.length);
	if (i) throw Error(i);
	let a = W[t], o = a.regions.flash, s = a.flashPageSize, c = bn(t, n), l = xn(t, c);
	r?.("erase", 0, 1), await e.chipErase();
	for (let t = 0; t < l.length; t++) r?.("write", t, l.length), await e.writeFlashPage(o.address + l[t], c.subarray(l[t], l[t] + s));
	let u = new Uint8Array(c.length);
	for (let n = 0; n < c.length; n += vn) {
		r?.("verify", n, c.length);
		let i = Math.min(vn, c.length - n);
		u.set(await e.readSection("flash", t, n, i), n);
	}
	let d = c.findIndex((e, t) => u[t] !== e);
	return d < 0 ? {
		ok: !0,
		padded: c
	} : {
		ok: !1,
		padded: c,
		offset: d,
		wrote: c[d],
		read: u[d]
	};
}
// src/lib/firmware-hex.ts
function Cn(e, t) {
	let n;
	if (typeof e == "string") n = e;
	else if (e instanceof Uint8Array) n = new TextDecoder("latin1").decode(e);
	else return {
		ok: !1,
		problem: "the firmware is neither Intel HEX text nor the bytes of a file"
	};
	let r;
	try {
		r = He(n);
	} catch (e) {
		return {
			ok: !1,
			problem: `the firmware is not Intel HEX (${e.message})`
		};
	}
	if (r.size === 0) return {
		ok: !1,
		problem: "the firmware holds no data"
	};
	let i = 0;
	for (let e of r.keys()) e > i && (i = e);
	if (i >= t) return {
		ok: !1,
		problem: `the firmware has data at 0x${i.toString(16)}, beyond the flash of every light the flasher knows (${t} bytes)`
	};
	let a = new Uint8Array(i + 1).fill(255);
	for (let [e, t] of r) a[e] = t;
	return {
		ok: !0,
		image: a
	};
}
function wn(e, t, n, r, i) {
	let a = y(e, r), o = {
		lightModel: t,
		mcu: null,
		hexVersion: null,
		hexModel: null,
		hexBuild: null
	};
	if (a.status !== "found") return {
		...o,
		outcome: "missing"
	};
	let { raw: s, modelNumber: c, buildDate: l } = a.version, u = {
		...o,
		hexVersion: s,
		hexModel: c,
		hexBuild: l
	};
	if (!r(c)) return {
		...u,
		outcome: "unknown-model"
	};
	let d = i(c), f = d && d !== n ? {
		catalog: d,
		detected: n
	} : null;
	return {
		...u,
		mcu: f,
		outcome: t !== null && c === t ? "ok" : "other-model"
	};
}
// src/core/session.ts
var Tn = [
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
], K = class extends Error {
	code;
	detail;
	constructor(e, t, n) {
		super(t), this.code = e, this.detail = n, this.name = "AndurilLightError";
	}
}, En = 500, Dn = 256, On = () => new K("cancelled", "The write was cancelled. Nothing was written."), kn = () => new K("light-changed", "Refused: the light's settings changed since it was read, so another light may be on the adapter. Nothing was written; the next read or write reads a new backup."), An = class extends K {
	why;
	constructor(e) {
		super("catalog", `Refused: the flasher's firmware list could not be loaded (${e}), so the light's firmware and the settings cannot be checked. Check the connection and try again. Nothing was written.`), this.why = e;
	}
}, q = (e) => new An(e), jn = (e) => `the flasher's firmware list could not be loaded (${e})`, Mn = "the flasher has no settings layout for this firmware", Nn = () => new K("busy", "The light is busy with another operation. Wait until it has finished."), Pn = () => ({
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
	catalogError: null,
	retry: null,
	restoreHint: !1,
	flashed: null
});
function Fn(e) {
	return e.entry.embeddedVersion && f(e.entry.embeddedVersion) || e.manifest.tag;
}
function In(e) {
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
function Ln(e) {
	return {
		model: e.modelNumber,
		build: e.versionString && b(e.versionString)?.buildDate || null
	};
}
var Rn = class {
	deps;
	s = Pn();
	prog = null;
	listeners = /* @__PURE__ */ new Set();
	backupListeners = /* @__PURE__ */ new Set();
	running = !1;
	closing = !1;
	current = null;
	decision = null;
	dirty = null;
	backupStale = !1;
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
			let t = this.s, n = t.match, r = Ln(t.backup);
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
			let { made: n, target: r } = await this.writeFront(e, "enforce"), i = this.s.match;
			if (i.kind !== "matched") throw new K("unknown-build", `Refused: the build on this light is not in the catalog with a settings layout${i.entry ? ` (${i.entry.modelNumber} ${i.entry.name})` : ""}, so its settings cannot be written.`);
			let a = Zt(i.layout, this.s.eeprom, i.evidence);
			if (!a.writable) throw new K("unknown-build", `Refused: this light's build was matched by its default values (${i.entry.modelNumber} ${i.entry.name}, ${t(i.manifest)}), and its settings cannot be written safely. ${Qt(a)} Nothing was written.`);
			let o;
			try {
				o = await r;
			} catch (e) {
				let t = this.s.backup.versionString ? b(this.s.backup.versionString) : null, r = i.evidence === "defaults" && t?.modelNumber === n.model.trim() && t.buildDate === n.build.trim();
				if (!(e instanceof K && e.code === "unknown-build" && r)) throw e;
				o = { layout: i.layout };
			}
			let s = Kt(o.layout, i.layout);
			if (s) throw new K("mismatch", `Refused: the image was made for ${n.model} ${n.build}, whose settings differ from this light's build (${i.entry.modelNumber} ${Fn(i)}) in ${s.what}: ${s.image} against ${s.light}.`, {
				field: s.what,
				expected: s.image,
				found: s.light
			});
			let c = dt(i.layout, this.s.eeprom), l = Yt(i.layout, e.eeprom, c.values);
			if (!l.ok) throw new K("invalid-image", `Refused: the image cannot be written: ${l.problems.join("; ")}.`, { problems: l.problems });
			let u = ft(i.layout, c.values, l.values);
			if (u.length === 0) return this.set({
				phase: { name: "ready" },
				notice: {
					level: "info",
					text: "The image holds the settings the light has already. Nothing was written."
				}
			}), {
				changes: [],
				eeprom: this.s.eeprom.slice()
			};
			let d = u.map((e) => ({
				...e,
				text: Ut(i.layout, e)
			}));
			await this.confirmation({
				name: "confirming",
				changes: d
			});
			let { plan: f, ...p } = await this.writeConfirmed(i.layout, l.values, d);
			return p;
		});
	}
	writeEeprom(e) {
		return this.run(async () => {
			let t = Kn(e), { made: n, target: r } = await this.writeFront(t, t.layoutMode), i = this.versionCheck(n);
			t.version === "strict" && qn(i);
			let a = Xt(t.eeprom, this.s.eeprom.length);
			if (!a.ok) throw Un(a.problems);
			let o = (e) => this.writeBytes(a.bytes, i, t.note, t.layoutMode, e);
			if (t.layoutMode === "skip") return o([]);
			if (this.s.match.kind !== "matched") {
				if (t.layoutMode === "enforce") throw new K("unknown-build", `Refused: the flasher does not know where the firmware on this light (${Hn(this.identified())}) keeps its settings, and this page writes only settings the flasher can check (layout mode enforce). Nothing was written.`);
				return o([this.s.catalogError ? jn(this.s.catalogError) : Mn]);
			}
			let s = t.layoutMode === "advise" ? [] : null, c = await this.knownChecks(a.bytes, n, r, s);
			return c ? this.writeKnown(c, i, t.note) : o(s);
		});
	}
	flash(n) {
		return this.run(async () => {
			let r = Qn(n), i = this.catalogModels();
			i.catch(() => void 0), await this.ensureBackup(r.require);
			let a = this.s.device, o = this.s.backup.modelNumber, s = await this.firmwareOf(r.source, o), c = yn(a.mcu, s.image.length);
			if (c) throw new K("invalid-image", `${c.replace(/\.$/, "")} on this light (${a.mcu}). Nothing was erased.`, { problems: [c] });
			let l = await this.hexCheck(r.hexMode, s, o, i), u = await this.flashedBuild(s, l.comparison), d = r.eeprom ? this.flashSettings(r.eeprom, u) : null, f = this.s.match, p = this.s.backup.versionString ? b(this.s.backup.versionString) : null;
			await this.confirmation({
				name: "confirming",
				changes: [],
				flash: {
					light: {
						model: o,
						name: f.kind === "matched" ? f.entry.name : null,
						build: p?.buildDate ?? null,
						mcu: a.mcu
					},
					firmware: r.hexMode === "skip" ? null : s.source === "catalog" ? {
						source: "catalog",
						model: s.entry.modelNumber,
						name: s.entry.name,
						build: u.build ?? s.manifest.tag,
						release: t(s.manifest)
					} : {
						source: "host",
						versionString: l.comparison?.hexVersion ?? null,
						model: l.comparison?.hexModel ?? null,
						build: l.comparison?.hexBuild ?? null
					},
					hexMode: r.hexMode,
					hexWarnings: l.warnings,
					settings: d && {
						bytes: d.bytes,
						checkedAgainst: d.layoutChecked ? u.label : null,
						layoutMode: d.layoutMode,
						warnings: d.warnings
					}
				}
			}), await this.reconnectSame(), await this.recheck(this.s.eeprom);
			let m = this.s.device;
			return this.runStages({
				mcu: m.mcu,
				signature: m.signature,
				serial: m.serial,
				padded: bn(m.mcu, s.image),
				backupFlash: this.s.backup.sections.flash.data,
				settings: d,
				flashVerified: !1,
				match: u.match,
				result: {
					source: s.source,
					model: u.model,
					build: u.build,
					name: u.name,
					layout: u.layout,
					evidence: u.layout ? e(u.layout) : null,
					hexWarnings: l.warnings,
					flashVerified: !0
				}
			}, "flash");
		});
	}
	retry() {
		return this.run(async () => {
			let e = this.dirty;
			if (!e) throw new K("invalid-options", "Refused: there is no failed flash to retry. Nothing was written.");
			this.prog && this.s.device && await this.sameLight() || (await this.drop(), this.set({ device: null }), await this.connect());
			let t = this.s.device, n = t.mcu === e.mcu && t.signature === e.signature && t.serial === e.serial, r = n ? await this.readFlashForRetry() : null, i = r ? Jn(r, e, W[e.mcu].flashPageSize) : "other";
			if (i === "other") throw this.dirty = null, await this.drop(), this.set({
				...Pn(),
				adapter: this.s.adapter,
				restoreHint: !0
			}), new K("light-changed", `Refused: the light on the adapter is not the one whose flash failed${n ? ", or its flash was changed since" : ""}. The firmware and the backup of the failed flash were dropped; nothing was written. ${this.restoreText()}`);
			let a = e.flashVerified && i === "new" ? "settings" : "flash";
			return this.set({ retry: { stage: a } }), await this.confirmation({
				name: "confirming",
				changes: [],
				retry: { stage: a }
			}), this.runStages(e, a);
		});
	}
	confirm() {
		let e = this.decision;
		this.s.phase.name === "confirming" && e && (this.decision = null, e.resolve());
	}
	cancel() {
		let e = this.decision;
		this.s.phase.name === "confirming" && e && (this.decision = null, e.reject(On()));
	}
	async startOver() {
		if (!this.closing) {
			this.closing = !0;
			try {
				this.cancel(), await this.current?.catch(() => void 0), await this.drop();
				let e = !!this.dirty;
				this.dirty = null, this.backupStale = !1, this.set({
					...Pn(),
					restoreHint: e
				});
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
			zipName: et(e).name,
			zip: () => et(e).bytes
		} : null;
	}
	async writeFront(e, t) {
		let n = e?.madeFor;
		if (typeof n?.model != "string" || typeof n?.build != "string" || !n.model.trim() || !n.build.trim()) throw new K("invalid-image", "Refused: the image does not name the model and build it was made for.");
		if (!(typeof e.eeprom == "string" || e.eeprom instanceof Uint8Array)) throw new K("invalid-image", "Refused: no EEPROM image was given (Intel HEX text or bytes).");
		let r = t === "skip" ? null : this.resolveBuild(n.model.trim(), n.build.trim());
		if (r?.catch(() => void 0), await this.ensureBackup(e.require), this.s.catalogError && t !== "skip" && (this.set({ phase: {
			name: "reading",
			section: "catalog",
			progress: {
				done: 1,
				total: 1
			}
		} }), this.set(await this.matchLight(this.s.backup)), this.s.catalogError && t === "enforce")) throw q(this.s.catalogError);
		return {
			made: n,
			target: r
		};
	}
	versionCheck(e) {
		let t = {
			model: e.model.trim(),
			build: e.build.trim()
		}, n = this.s.backup.versionString, r = n ? b(n) : null;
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
	async knownChecks(e, n, r, i) {
		let a = (e, t) => {
			if (!i) throw e;
			i.push(t);
		}, o = this.s.match, s = `${o.entry.modelNumber} ${o.entry.name}, ${t(o.manifest)}`, c = Zt(o.layout, this.s.eeprom, o.evidence);
		c.writable || a(new K("unknown-build", `Refused: this light's build was matched by its default values (${s}), and its settings cannot be written safely. ${Qt(c)} Nothing was written.`), `this light was recognised only by its default values (${s}), and its saved settings do not fit that firmware: ${Qt(c)}`);
		let l = null;
		try {
			l = await r;
		} catch (e) {
			if (e instanceof K && e.code === "unknown-build") l = { layout: o.layout };
			else if (e instanceof An) a(e, `${jn(e.why)}, so the layout of ${n.model} ${n.build} was not compared with the light's`);
			else throw e;
		}
		let u = l && Kt(l.layout, o.layout);
		u && a(new K("mismatch", `Refused: the image was made for ${n.model} ${n.build}, whose settings differ from this light's build (${o.entry.modelNumber} ${Fn(o)}) in ${u.what}: ${u.image} against ${u.light}. Nothing was written.`, {
			field: u.what,
			expected: u.image,
			found: u.light
		}), `these settings were made for firmware ${n.model} ${n.build}, which stores ${u.what} differently from this light's firmware, so they may come out wrong`);
		let d = this.s.eeprom, f = d.slice();
		for (let [t, n] of e) f[t] = n;
		let p = o.layout.eepStart + 1 + o.layout.size, m = mn(d, e).filter((e) => e.offset < o.layout.eepStart || e.offset >= p);
		if (m.length) {
			let e = m.map((e) => hn(e.offset)).join(", "), t = `${m.length} ${m.length === 1 ? "byte" : "bytes"}`;
			a(new K("invalid-image", `Refused: the image also changes ${t} outside the firmware's settings (at ${e}), which the flasher cannot check. Nothing was written.`, { problems: [`changes outside the settings at ${e}`] }), `the image also changes ${t} outside the firmware's settings (at ${e}), which the flasher cannot check`);
		}
		let h = dt(o.layout, d), g = Yt(o.layout, f, h.values);
		if (!g.ok) {
			if (!i) throw Un(g.problems);
			for (let e of g.problems) i.push(e);
		}
		return i?.length || !g.ok ? null : {
			layout: o.layout,
			values: g.values,
			changes: ft(o.layout, h.values, g.values)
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
			text: Ut(r, e)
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
		let a = this.s.eeprom.slice(), o = mn(a, e);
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
			await this.recheck(a), l = await _n(s, c, a, e, (e, t, n) => this.set({ phase: e === "write" ? {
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
			throw e instanceof K ? e : (await this.lose(), new K("connection", `The connection was lost while writing the EEPROM (${e.message}). Reconnect the light; the EEPROM from before the write is in the backup taken before it.`));
		}
		if (this.set({ eeprom: l.readBack.slice() }), !l.ok) {
			let e = hn(l.offset);
			throw new K("verify", `The EEPROM read back differs from what was written, first at ${e}. The EEPROM from before the write is in the backup taken before it.`, { field: e });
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
			source: t(e.manifest)
		};
		if (e.kind === "unknown" && e.reason === "no-layout" && e.entry) return {
			kind: "no-layout",
			model: e.entry.modelNumber,
			name: e.entry.name,
			source: e.manifest ? t(e.manifest) : ""
		};
		let n = this.s.backup.versionString;
		return n ? {
			kind: "version-only",
			versionString: n
		} : { kind: "no-version" };
	}
	async reconnectSame() {
		if (await this.sameLight()) return;
		let e = this.s.device;
		if (!e.serial) throw new K("light-changed", "Refused: the connection to the light was lost while waiting, and a light without a serial number can't be told apart from another. Nothing was written; read the light again.");
		await this.drop();
		try {
			await this.connect({ serial: e.serial });
		} catch (e) {
			throw e instanceof K && e.code === "mismatch" ? new K("light-changed", "Refused: another light is on the adapter than the one that was read. Nothing was written; read the light again.") : e;
		}
		if (this.s.device.signature !== e.signature) throw new K("light-changed", "Refused: another light is on the adapter than the one that was read. Nothing was written; read the light again.");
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
		}), kn();
	}
	async run(e) {
		if (this.running || this.closing) {
			let e = Nn();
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
				let t = e instanceof K ? e : new K("connection", `The connection to the light was lost (${e.message}).`), n = t.code === "verify" || t.code === "connection" ? {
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
		if (this.dirty && (this.dirty = null, this.set({
			retry: null,
			restoreHint: !0
		})), this.prog && this.s.device && await this.sameLight()) {
			if (!this.s.backup || this.backupStale) return this.readBackup(e);
			let t = Ln(this.s.backup);
			Vn(e, {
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
			return cn(await e.readSignature()) === t.signature && await zn(e, t.mcu) === t.serial;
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
			throw e instanceof K ? e : e.name === "NotFoundError" ? new K("no-adapter", "No adapter was chosen.") : e instanceof G ? new K("no-adapter", e.message) : new K("no-adapter", `The adapter could not be opened (${e.message}).`);
		}
		this.set({ adapter: t.protocol });
		try {
			let n = await t.connect();
			if (n.locked || !n.signature) throw await t.disconnect().catch(() => void 0), new K("locked", "The light is locked: its lock bits prevent reading memory, so no backup can be made. Nothing was erased or written; unlocking needs the full page.");
			let r = un(n.signature), i = cn(n.signature);
			if (!r) throw await t.disconnect().catch(() => void 0), new K("no-light", `The chip on the adapter (signature ${i}) is not an MCU of any light in the catalog. Nothing will be written.`);
			let a = await zn(t, r);
			Vn(e, {
				model: null,
				mcu: r,
				build: null,
				serial: a
			}, ["mcu", "serial"]), this.prog = t, this.set({ device: {
				mcu: r,
				protocol: n.protocol,
				signature: i,
				serial: a,
				flashBytes: W[r].regions.flash.size
			} });
		} catch (e) {
			throw e instanceof K ? (this.prog !== t && await t.disconnect().catch(() => void 0), e) : (await t.disconnect().catch(() => void 0), new K("no-light", e instanceof fn || e instanceof G ? e.message : `No light answered (${e.message}).`));
		}
	}
	async readBackup(e) {
		let t = this.prog, n = this.s.device, r = W[n.mcu], i = (this.deps.now ?? (() => /* @__PURE__ */ new Date()))(), a = {}, o = r.sections.reduce((e, t) => e + on(r, t).size, 0), s = 0, c = null;
		try {
			for (let i of r.sections) {
				let l = on(r, i), u = new Uint8Array(l.size);
				for (let e = 0; e < l.size; e += Dn) {
					this.set({ phase: {
						name: "reading",
						section: i,
						progress: {
							done: s,
							total: o
						}
					} });
					let r = Math.min(Dn, l.size - e), a = await t.readSection(i, n.mcu, e, r);
					if (a.length !== r) throw Error(`short read in ${i} at offset 0x${e.toString(16)}`);
					u.set(a, e), s += r;
				}
				if (a[i] = {
					address: l.address,
					data: u,
					sha256: await Ie(u)
				}, i === "flash") {
					c = await this.versionOf(u);
					let t = In(c);
					Vn(e, {
						model: t.model,
						mcu: n.mcu,
						build: t.build,
						serial: n.serial
					});
				}
			}
		} catch (e) {
			throw e instanceof K ? e : (await this.lose(), new K("connection", `The connection was lost while reading the light (${e.message}). No backup was made; reconnect the light and try again.`));
		}
		this.set({ phase: {
			name: "reading",
			section: "catalog",
			progress: {
				done: s,
				total: o
			}
		} });
		let l = In(c), u = {
			mcu: n.mcu,
			signature: n.signature,
			serial: n.serial,
			createdAt: i,
			modelNumber: l.model,
			versionString: l.raw,
			flashEmpty: c.status === "empty",
			sections: a
		}, { match: d, catalogError: f } = await this.matchLight(u);
		this.backupStale = !1, this.set({
			backup: u,
			match: d,
			eeprom: a.eeprom.data.slice(),
			zipSaved: !1,
			keep: null,
			catalogError: f,
			flashed: null,
			restoreHint: !1
		}), await this.handOver();
	}
	async versionOf(e) {
		let t = y(e);
		if (t.status !== "none" || y(e, () => !0).status === "none") return t;
		try {
			let t = await this.catalogModels();
			return y(e, (e) => t.has(e));
		} catch {
			return t;
		}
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
				match: await ee({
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
		let n = () => new K("unknown-build", `Refused: the catalog has no build ${e} ${t} with a settings layout, so the image cannot be read.`), r = (e) => e?.message || String(e), i;
		try {
			i = await this.deps.catalog.index();
		} catch (e) {
			throw q(r(e));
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
		throw a ? q(a) : n();
	}
	confirmation(e) {
		return new Promise((t, n) => {
			this.decision = {
				resolve: t,
				reject: n
			}, this.set({ phase: e });
		});
	}
	async catalogModels() {
		let e = await this.deps.catalog.index(), t = /* @__PURE__ */ new Map();
		for (let n of e.releases) {
			let e = await this.deps.catalog.manifest(n.manifest);
			for (let n of e.entries) t.has(n.modelNumber) || t.set(n.modelNumber, n.mcu);
		}
		return t;
	}
	async firmwareOf(e, t) {
		if (e.kind === "hex") return {
			source: "host",
			image: e.image
		};
		let i = (e) => e?.message || String(e), a = e.kind === "latest" ? t : e.model ?? t;
		if (!a) throw new K("unknown-build", e.kind === "latest" ? "Refused: the light does not report its model (its flash holds no version string), so the flasher cannot tell which release is the latest for it. Nothing was written; the page can name the model." : `Refused: the light does not report its model (its flash holds no version string), so the page has to name the model of build ${e.build}. Nothing was written.`);
		let o;
		try {
			o = await this.deps.catalog.index();
		} catch (e) {
			throw q(i(e));
		}
		let s = null, c = null;
		for (let t of r(o.releases)) {
			let r;
			try {
				r = await this.deps.catalog.manifest(t.manifest);
			} catch (t) {
				if (e.kind === "latest") throw q(i(t));
				s ??= i(t);
				continue;
			}
			let o = r.entries.find((t) => t.modelNumber === a && n(t) && (e.kind === "latest" || t.embeddedVersion === `${a}.${e.build}`));
			if (o) {
				c = {
					entry: o,
					manifest: r
				};
				break;
			}
		}
		if (!c) throw s ? q(s) : new K("unknown-build", e.kind === "latest" ? `Refused: the catalog has no firmware for model ${a} that the flasher can write. Nothing was written.` : `Refused: the catalog has no build ${a} ${e.build}. Nothing was written.`);
		let l;
		try {
			l = await this.deps.catalog.hexImage(c.entry, c.manifest);
		} catch (e) {
			throw q(i(e));
		}
		return {
			source: "catalog",
			image: l,
			...c
		};
	}
	async hexCheck(e, t, n, r) {
		let i = [];
		if (e === "skip" || t.source === "catalog" && t.entry.modelNumber === n && t.entry.mcu === this.s.device.mcu) return {
			comparison: e === "skip" ? null : this.compare(t.image, n, null),
			warnings: i
		};
		let a = null;
		try {
			a = await r;
		} catch (t) {
			let n = t?.message || String(t);
			if (e === "enforce") throw q(n);
			i.push(`${jn(n)}, so the flasher cannot tell whether it knows this firmware's model`);
		}
		let o = this.compare(t.image, n, a), s = n ?? "none";
		if (e === "enforce") {
			if (o.outcome === "missing") throw new K("unknown-build", "Refused: the firmware has no version string, so the flasher cannot tell which light it is for (hex mode enforce). Nothing was written.");
			if (o.outcome === "unknown-model") throw new K("unknown-build", `Refused: the firmware is for model ${o.hexModel}, which the flasher does not know (hex mode enforce). Nothing was written.`);
			if (o.outcome === "other-model") throw new K("mismatch", n ? `Refused: the firmware is for model ${o.hexModel}, but this light is a ${n}. Nothing was written.` : `Refused: the firmware is for model ${o.hexModel}, but this light does not report its model, so the flasher cannot tell whether it fits (hex mode enforce). Nothing was written.`, {
				field: "model",
				expected: s,
				found: o.hexModel
			});
			if (o.mcu) throw new K("mismatch", `Refused: the firmware's model ${o.hexModel} has an ${o.mcu.catalog}, but this light has an ${o.mcu.detected}. Nothing was written.`, {
				field: "mcu",
				expected: o.mcu.detected,
				found: o.mcu.catalog
			});
			return {
				comparison: o,
				warnings: i
			};
		}
		return o.outcome === "missing" && i.push("the firmware has no version string, so the flasher cannot tell which light it is for"), o.outcome === "unknown-model" && i.push(`the firmware is for model ${o.hexModel}, which the flasher does not know`), o.outcome === "other-model" && i.push(n ? `the firmware is for model ${o.hexModel}, but this light is a ${n}` : `the firmware is for model ${o.hexModel}, but this light does not report its model`), o.mcu && i.push(`the firmware's model ${o.hexModel} has an ${o.mcu.catalog}, but this light has an ${o.mcu.detected}`), {
			comparison: o,
			warnings: i
		};
	}
	compare(e, t, n) {
		return wn(e, t, this.s.device.mcu, (e) => !n || n.has(e), (e) => n?.get(e) ?? null);
	}
	async flashedBuild(n, r) {
		let i = (e) => e?.message || String(e);
		if (n.source === "catalog") {
			let { entry: r, manifest: a } = n, o = r.embeddedVersion && f(r.embeddedVersion) || null, s = {
				model: r.modelNumber,
				name: r.name,
				source: t(a)
			}, c = {
				model: r.modelNumber,
				build: o,
				name: r.name,
				label: s
			};
			if (!r.layout) return {
				...c,
				layout: null,
				match: {
					kind: "unknown",
					reason: "no-layout",
					entry: r,
					manifest: a
				},
				catalogError: null
			};
			try {
				let t = await this.deps.catalog.layout(a, r.layout);
				return t.combined ? {
					...c,
					layout: null,
					match: {
						kind: "unknown",
						reason: "no-layout",
						entry: r,
						manifest: a
					},
					catalogError: null
				} : {
					...c,
					layout: t,
					match: {
						kind: "matched",
						evidence: e(t),
						entry: r,
						manifest: a,
						layout: t
					},
					catalogError: null
				};
			} catch (e) {
				return {
					...c,
					layout: null,
					match: {
						kind: "unknown",
						reason: "no-match"
					},
					catalogError: i(e)
				};
			}
		}
		let a = r ?? this.compare(n.image, null, null), o = {
			model: a.hexModel,
			build: a.hexBuild,
			name: null,
			label: null,
			layout: null
		};
		if (!a.hexVersion) return {
			...o,
			match: {
				kind: "unknown",
				reason: "no-version"
			},
			catalogError: null
		};
		try {
			let e = await ee({
				flash: bn(this.s.device.mcu, n.image),
				versionString: a.hexVersion,
				mcu: this.s.device.mcu
			}, this.deps.catalog);
			return e.kind === "matched" ? {
				model: e.entry.modelNumber,
				build: a.hexBuild,
				name: e.entry.name,
				layout: e.layout,
				match: e,
				label: {
					model: e.entry.modelNumber,
					name: e.entry.name,
					source: t(e.manifest)
				},
				catalogError: null
			} : {
				...o,
				match: e,
				catalogError: null
			};
		} catch (e) {
			return {
				...o,
				match: {
					kind: "unknown",
					reason: "no-match"
				},
				catalogError: i(e)
			};
		}
	}
	flashSettings(e, t) {
		let n = W[this.s.device.mcu].regions.eeprom.size, r = Xt(e.bytes, n);
		if (!r.ok) throw Un(r.problems);
		let i = new Uint8Array(n).fill(255), a = mn(i, r.bytes).length, o = (t, n) => ({
			image: r.bytes,
			bytes: a,
			layoutChecked: t,
			layoutMode: e.layoutMode,
			warnings: n
		});
		if (e.layoutMode === "skip") return o(!1, []);
		let s = t.layout;
		if (!s) {
			if (e.layoutMode === "enforce") throw t.catalogError ? q(t.catalogError) : new K("unknown-build", "Refused: the flasher does not know where the firmware being flashed keeps its settings, and this page writes only settings the flasher can check (layout mode enforce). Nothing was written.");
			return o(!1, [t.catalogError ? jn(t.catalogError) : Mn]);
		}
		let c = [], l = i.slice();
		for (let [e, t] of r.bytes) l[e] = t;
		let u = s.eepStart + 1 + s.size, d = mn(i, r.bytes).filter((e) => e.offset < s.eepStart || e.offset >= u);
		if (d.length) {
			let e = d.map((e) => hn(e.offset)).join(", ");
			c.push(`the image also sets ${d.length} ${d.length === 1 ? "byte" : "bytes"} outside the firmware's settings (at ${e}), which the flasher cannot check`);
		}
		let f = Yt(s, l);
		if (f.ok || c.push(...f.problems), c.length && e.layoutMode === "enforce") throw Un(c);
		return o(c.length === 0, c);
	}
	restoreText() {
		let e = this.deps.flasherUrl;
		return `If the light stays dark, restore the backup ZIP on the flasher page${e ? ` (${e})` : ""}.`;
	}
	async readFlashForRetry() {
		let e = this.prog, t = this.s.device.mcu, n = W[t].regions.flash.size, r = new Uint8Array(n);
		try {
			for (let i = 0; i < n; i += Dn) {
				this.set({ phase: {
					name: "reading",
					section: "flash",
					progress: {
						done: i,
						total: n
					}
				} });
				let a = Math.min(Dn, n - i);
				r.set(await e.readSection("flash", t, i, a), i);
			}
		} catch (e) {
			throw await this.lose(), new K("connection", `The connection was lost while checking the light for the retry (${e.message}). Reconnect it and retry again.`, {
				stage: "flash",
				retry: !0
			});
		}
		return r;
	}
	async runStages(e, t) {
		let n = this.prog, r = e.mcu;
		this.dirty = e, this.backupStale = !0, this.set({
			retry: null,
			restoreHint: !1,
			flashed: null
		});
		let i = (t, n, r) => (this.set({ retry: { stage: e.flashVerified ? "settings" : "flash" } }), new K(n, r, {
			stage: t,
			retry: !0
		}));
		if (t === "flash") {
			e.flashVerified = !1;
			let t;
			try {
				t = await Sn(n, r, e.padded, (e, t, n) => this.set({ phase: {
					name: "flashing",
					stage: e,
					progress: {
						done: t,
						total: n
					}
				} }));
			} catch (e) {
				throw await this.lose(), i("flash", "connection", `The connection was lost while flashing (${e.message}). Reconnect the same light and retry the flash. ${this.restoreText()}`);
			}
			if (!t.ok) throw i("flash", "verify", `The flash read back differs from the firmware, first at 0x${t.offset.toString(16)} (wrote 0x${t.wrote.toString(16).padStart(2, "0")}, read 0x${t.read.toString(16).padStart(2, "0")}). Retry the flash. ${this.restoreText()}`);
			e.flashVerified = !0;
		}
		let a = W[r].regions.eeprom.size, o, s = null;
		if (e.settings) {
			let t = (e) => i("settings", "connection", `The firmware is flashed and verified, but the connection was lost while writing the settings (${e}): the light runs on the firmware's defaults. Reconnect the same light and retry to write the settings.`), c;
			try {
				c = await _n(n, r, await n.readSection("eeprom", r, 0, a), e.settings.image, (e, t, n) => this.set({ phase: e === "write" ? {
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
				throw await this.lose(), t(e.message);
			}
			if (!c.ok) throw i("settings", "verify", `The firmware is flashed and verified, but the settings read back differ from what was written, first at ${hn(c.offset)}: the light may start with wrong settings. Retry to write the settings again.`);
			s = c.readBack.slice(), o = {
				bytes: mn(new Uint8Array(a).fill(255), e.settings.image),
				layoutChecked: e.settings.layoutChecked,
				layoutWarnings: e.settings.warnings,
				eeprom: s.slice()
			};
		}
		this.dirty = null;
		let c = e.result, l = [c.model, c.name ?? c.build].filter(Boolean).join(" ") || "the firmware";
		return this.set({
			phase: { name: "ready" },
			retry: null,
			match: e.match,
			eeprom: s ?? new Uint8Array(a).fill(255),
			flashed: {
				model: c.model,
				build: c.build,
				name: c.name,
				settings: !!o
			},
			notice: {
				level: "info",
				text: `Firmware ${l} written and verified${o ? ", then the settings" : ""}. ${o ? "The light starts with them" : "The light starts with the firmware's default settings"} after it is disconnected.`
			}
		}), {
			...c,
			...o ? { settings: o } : {}
		};
	}
	async writeConfirmed(e, t, n) {
		let r = this.prog, i = this.s.device.mcu, a = this.s.eeprom, o;
		try {
			await this.recheck(a), o = await pn(r, i, e, a, t, (e, t, n) => this.set({ phase: e === "write" ? {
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
			throw e instanceof K ? e : (await this.lose(), new K("connection", `The connection was lost while writing settings (${e.message}). Reconnect the light; the settings from before the write are in the backup taken before it.`));
		}
		if (this.set({ eeprom: o.readBack.slice() }), !o.ok) throw new K("verify", `The settings read back differ from what was written, first at ${o.field}. The settings from before the write are in the backup taken before it.`, { field: o.field });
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
async function zn(e, t) {
	try {
		let n = await e.readSerial(t);
		return n ? ln(n) : null;
	} catch {
		return null;
	}
}
var Bn = {
	model: "model",
	mcu: "MCU",
	build: "build",
	serial: "serial number"
};
function Vn(e, t, n) {
	if (e) for (let r of n ?? [
		"model",
		"mcu",
		"build",
		"serial"
	]) {
		let n = e[r];
		if (n == null || n === "") continue;
		let i = t[r];
		if (!(r === "serial" ? i?.toUpperCase() === String(n).replace(/\s+/g, "").toUpperCase() : i === String(n))) throw new K("mismatch", `Refused: the page requires ${Bn[r]} ${n}, but the light has ${i ?? "none"}.`, {
			field: r,
			expected: String(n),
			found: i ?? "none"
		});
	}
}
function Hn(e) {
	switch (e.kind) {
		case "known":
		case "no-layout": return `${e.model} ${e.name}${e.source ? `, ${e.source}` : ""}`;
		case "version-only": return `version string ${e.versionString}`;
		case "no-version": return "no version string";
	}
}
function Un(e) {
	return new K("invalid-image", `Refused: the settings from this page cannot be written: ${e.join("; ")}. Nothing was written.`, { problems: e });
}
function J(e) {
	return new K("invalid-options", `Refused: this page called the flasher with options it does not support (${e}). Nothing was written; tell the page's owner.`);
}
var Wn = /^[0-9A-Za-z][0-9A-Za-z=._-]{0,15}$/, Gn = /^(\d{4}-\d{2}-\d{2}|0\.[0-9a-f]{7,40})$/;
function Kn(e) {
	if (!e || typeof e != "object") throw J("no options object");
	let t = e;
	if (t.layout !== void 0) throw J("\"layout\" is not an option; the layout mode is \"layoutMode\"");
	let n = t.madeFor, r = n?.model, i = n?.build;
	if (typeof r != "string" || typeof i != "string") throw J("madeFor needs a model and a build");
	if (!Wn.test(r.trim())) throw J("madeFor.model must be a model number such as 0631");
	if (/^[0-9a-f]{7,40}$/.test(i.trim())) throw J(`madeFor.build "${i.trim()}" is a bare commit; a build without a date is written "0.${i.trim()}"`);
	if (!Gn.test(i.trim())) throw J("madeFor.build must be a build date YYYY-MM-DD or 0.<commit> for a build without release tags");
	let a = t.eeprom;
	if (!(typeof a == "string" || a instanceof Uint8Array)) throw new K("invalid-image", "Refused: no EEPROM image was given (Intel HEX text or bytes). Nothing was written.");
	let o = t.version ?? "strict";
	if (o !== "strict" && o !== "warn") throw J(`the version mode ${JSON.stringify(String(o))} is not strict or warn`);
	let s = t.layoutMode ?? "advise";
	if (s !== "enforce" && s !== "advise" && s !== "skip") throw J(`the layout mode ${JSON.stringify(String(s))} is not enforce, advise or skip`);
	let c = t.note ?? null;
	if (c !== null && (typeof c != "string" || c.length > En)) throw J(`the note must be text of at most ${En} characters`);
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
function qn(e) {
	let t = `${e.madeFor.model} ${e.madeFor.build}`;
	if (!e.light) throw new K("mismatch", `Refused: these settings are for firmware ${t}, but the light does not report its firmware version, so the flasher cannot tell whether they fit. Nothing was written.`, {
		field: "version",
		expected: `${e.madeFor.model}.${e.madeFor.build}`,
		found: "none"
	});
	let n = e.light.model === e.madeFor.model ? e.light.build === e.madeFor.build ? null : "build" : "model";
	if (n) throw new K("mismatch", `Refused: these settings are for firmware ${t}, but the light runs ${e.light.model} ${e.light.build} (the ${Bn[n]} differs). Nothing was written. Settings made for ${e.light.model} ${e.light.build} are needed.`, {
		field: n,
		expected: e.madeFor[n],
		found: e.light[n]
	});
}
function Jn(e, t, n) {
	let { padded: r, backupFlash: i } = t, a = !0, o = 0, s = e.length === i.length;
	for (let t = 0; t < e.length; t += n) {
		let c = e.subarray(t, t + n), l = c.every((e) => e === 255), u = t < r.length ? r.subarray(t, t + n) : null, d = u ? c.every((e, t) => e === u[t]) : l;
		s && c.every((e, n) => e === i[t + n]) || (s = !1), d || (a = !1), !d && !l && o++;
	}
	return a ? "new" : s || o <= 2 ? "partial" : "other";
}
var Yn = [
	"enforce",
	"advise",
	"skip"
], Xn = /* @__PURE__ */ new Set([
	"source",
	"hexMode",
	"eeprom",
	"require",
	"adapter"
]), Zn = Math.max(...Object.values(W).map((e) => e.regions.flash.size));
function Qn(e) {
	let t = (e) => new K("invalid-options", `Refused: this page called the flasher with options it does not support (${e}). Nothing was written; tell the page's owner.`);
	if (!e || typeof e != "object") throw t("no options object");
	for (let n of Object.keys(e)) if (!Xn.has(n)) throw t(`${JSON.stringify(n)} is not an option of flash()`);
	let n = e, r = n.hexMode ?? "advise";
	if (!Yn.includes(r)) throw t(`the hex mode ${JSON.stringify(String(r))} is not enforce, advise or skip`);
	let i = n.source, a;
	if (i === "latest") a = { kind: "latest" };
	else if (i && typeof i == "object" && "hex" in i) {
		if (Object.keys(i).length !== 1) throw t("a hex source takes only \"hex\"");
		let e = i.hex;
		if (!(typeof e == "string" || e instanceof Uint8Array)) throw new K("invalid-image", "Refused: the firmware from this page is neither Intel HEX text nor the bytes of a file. Nothing was written.");
		let n = Cn(typeof e == "string" ? e : e.slice(), Zn);
		if (!n.ok) throw new K("invalid-image", `Refused: ${n.problem}. Nothing was written.`, { problems: [n.problem] });
		a = {
			kind: "hex",
			image: n.image
		};
	} else if (i && typeof i == "object" && "build" in i) {
		let { build: e, model: n, ...r } = i;
		if (Object.keys(r).length) throw t("a catalog source takes only \"build\" and \"model\"");
		if (typeof e != "string" || !Gn.test(e.trim())) throw t("source.build must be a build date YYYY-MM-DD or 0.<commit>");
		if (n !== void 0 && (typeof n != "string" || !Wn.test(n.trim()))) throw t("source.model must be a model number such as 0631");
		a = {
			kind: "build",
			build: e.trim(),
			model: typeof n == "string" ? n.trim() : null
		};
	} else throw t("source must be \"latest\", { build, model? } or { hex }");
	let o = null;
	if (n.eeprom !== void 0) {
		let e = n.eeprom;
		if (!e || typeof e != "object") throw t("eeprom must be { bytes, layoutMode? }");
		for (let n of Object.keys(e)) if (n !== "bytes" && n !== "layoutMode") throw t(`${JSON.stringify(n)} is not an option of eeprom`);
		let r = e.bytes;
		if (!(typeof r == "string" || r instanceof Uint8Array)) throw new K("invalid-image", "Refused: no settings image was given (Intel HEX text or bytes). Nothing was written.");
		let i = e.layoutMode ?? "advise";
		if (i !== "enforce" && i !== "advise" && i !== "skip") throw t(`the layout mode ${JSON.stringify(String(i))} is not enforce, advise or skip`);
		o = {
			bytes: typeof r == "string" ? r : r.slice(),
			layoutMode: i
		};
	}
	let s = n.require ? { ...n.require } : void 0;
	return {
		source: a,
		hexMode: r,
		eeprom: o,
		require: s,
		adapter: n.adapter
	};
}
function $n(e, t) {
	return e.endsWith("/") ? `${e}${t}` : `${e}/${t}`;
}
async function er(e) {
	let t = await fetch(e, { cache: "no-cache" });
	if (!t.ok) throw Error(`${e}: HTTP ${t.status}`);
	return await t.json();
}
var tr = (e) => e.split("/").map(encodeURIComponent).join("/"), nr = (e) => `releases/${encodeURIComponent(e.tag)}`, rr = (e, t, n = "./") => $n(n, `${nr(e)}/hex/${encodeURIComponent(t)}`), ir = (e = "./") => er($n(e, "releases.json"));
async function ar(e = "./") {
	let t = $n(e, "layout-releases.json"), n = await fetch(t, { cache: "no-cache" });
	if (n.status === 404) return {
		schema: 1,
		releases: []
	};
	if (!n.ok) throw Error(`${t}: HTTP ${n.status}`);
	return await n.json();
}
async function or(e = "./") {
	let t = $n(e, "fingerprints.json"), n = await fetch(t, { cache: "no-cache" });
	if (n.status === 404) return null;
	if (!n.ok) throw Error(`${t}: HTTP ${n.status}`);
	return await n.json();
}
var sr = (e, t = "./") => er($n(t, e));
async function cr(e, t, n = "./") {
	let r = await fetch(rr(t, e.file, n));
	if (!r.ok) throw Error(`${e.file}: HTTP ${r.status}`);
	let i = new Uint8Array(await r.arrayBuffer());
	if (await Ie(i) !== e.sha256) throw Error(`${e.file} does not match the catalog checksum; not flashing.`);
	let a = Ue(new TextDecoder().decode(i));
	if (a.address !== 0) throw Error(`${e.file} does not start at address 0.`);
	return a.data;
}
var lr = (e, t, n = "./") => er($n(n, `${nr(e)}/${tr(t)}`)), ur = 6e5;
function dr(e = 1e400) {
	let t = /* @__PURE__ */ new Map(), n = (e, n) => {
		let r = {
			answer: n(),
			at: Date.now()
		};
		return t.set(e, r), r.answer.catch(() => {
			t.get(e) === r && t.delete(e);
		}), r.answer;
	};
	return {
		ask: n,
		get: (r, i) => {
			let a = t.get(r);
			return !a || Date.now() - a.at > e ? n(r, i) : a.answer.catch(() => t.get(r)?.answer ?? n(r, i));
		}
	};
}
function fr(e) {
	let t = dr(ur), n = dr(), r = dr(), i = () => ir(e), a = () => ar(e), o = (t) => n.get(t, () => sr(t, e)), s = async (e) => {
		try {
			await Promise.all((await e).releases.map((e) => o(e.manifest).catch(() => void 0)));
		} catch {}
	};
	return {
		index: () => t.get("full", i),
		layoutIndex: () => t.get("layouts", a),
		manifest: o,
		hexImage: (t, n) => cr(t, n, e),
		layout: async (t, n) => JSON.parse(JSON.stringify(await r.get(`${t.tag}/${n}`, () => lr(t, n, e)))),
		fingerprints: () => or(e),
		preload: async () => {
			await Promise.all([s(t.ask("full", i)), s(t.ask("layouts", a))]);
		}
	};
}
var pr = "NVMProg ", mr = "NVMErase", hr = "NVMUs&te", gr = class {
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
}, _r = class extends gr {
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
}, vr = class extends gr {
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
}, yr = 115200, br = class {
	ibdly = 1e-4;
	port;
	baud;
	timeout;
	ser = null;
	initPromise;
	constructor(e, t, n) {
		this.port = e, this.baud = t ?? yr, this.timeout = n ?? 1e3, this.initPromise = this.initializePort();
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
}, xr = class {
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
}, Sr = class {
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
}, Cr = class {
	timeoutMs;
	startTime;
	constructor(e) {
		this.timeoutMs = e, this.startTime = Date.now();
	}
	expired() {
		return Date.now() - this.startTime > this.timeoutMs;
	}
}, wr = class e extends Sr {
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
		let n = new Cr(t);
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
}, Tr = class e extends Sr {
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
		let n = new Cr(t);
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
}, Er = class e extends Sr {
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
		let n = new Cr(t);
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
}, Dr = class e extends Sr {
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
		let n = new Cr(t);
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
}, Or = class e extends Sr {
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
		let n = new Cr(t);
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
function kr(e) {
	return e.length < 19 ? null : {
		family: e.substring(0, 7).trim(),
		NVM: e.substring(8, 11).trim().split(":")[1],
		OCD: e.substring(11, 14).trim().split(":")[1],
		OSC: e.substring(15, 19).trim(),
		extra: e.substring(19).trim()
	};
}
var Ar = class {
	phy;
	readwrite = null;
	nvm = null;
	device;
	constructor(e, t, n, r) {
		this.device = n, this.phy = new br(e, t, r);
	}
	async init() {
		await this.phy.waitForInit();
		let e = new vr();
		e.setPhysical(this.phy), await e.initDatalink(), this.readwrite = new xr(e), this.nvm = new Sr(this.readwrite, this.device);
	}
	async readDeviceInfo() {
		let e = kr(await this.readwrite.readSib());
		if (e === null && (await this.phy.sendDoubleBreak(), e = kr(await this.readwrite.readSib()), e === null)) throw Error("Failed to read device info.");
		if (e.NVM === "0") {
			let e = new _r();
			e.setPhysical(this.phy), await e.initDatalink(), this.readwrite = new xr(e), this.nvm = new wr(this.readwrite, this.device);
		} else if (e.NVM === "2") this.nvm = new Tr(this.readwrite, this.device);
		else if (e.NVM === "3") this.nvm = new Er(this.readwrite, this.device);
		else if (e.NVM === "4") this.nvm = new Dr(this.readwrite, this.device);
		else if (e.NVM === "5") this.nvm = new Or(this.readwrite, this.device);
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
		let t = new Cr(e);
		for (; !t.expired();) if (!(await this.readwrite.readCs(11) & 1)) return !0;
		return !1;
	}
	async waitUrowProg(e, t) {
		let n = new Cr(e);
		for (; !n.expired();) {
			let e = await this.readwrite.readCs(11);
			if (t) {
				if (e & 4) return !0;
			} else if (!(e & 4)) return !0;
		}
		return !1;
	}
	async unlock() {
		if (await this.readwrite.writeKey(0, mr), !(await this.readwrite.readCs(7) & 8)) throw Error("Key not accepted");
		if (await this.reset(!0), await this.reset(!1), !await this.waitUnlocked(500)) throw Error("Failed to chip erase using key");
		if (!await this.waitChipEraseDone(1e3)) throw Error("Chip erase did not complete");
	}
	async waitChipEraseDone(e) {
		let t = new Cr(e);
		for (; !t.expired();) if (!(await this.readwrite.readCs(7) & 8)) return !0;
		return !1;
	}
	async writeUserRowLockedDevice(e, t) {
		if (await this.readwrite.writeKey(0, hr), !(await this.readwrite.readCs(7) & 32)) throw Error("Key not accepted");
		if (await this.reset(!0), await this.reset(!1), !await this.waitUrowProg(500, !0)) throw Error("Failed to enter UROW write mode using key");
		if (await this.readwrite.writeData(e, t), await this.readwrite.writeCs(10, 10), !await this.waitUrowProg(500, !1)) throw await this.reset(!0), await this.reset(!1), Error("Failed to exit UROW write mode");
		await this.readwrite.writeCs(7, 40), await this.reset(!0), await this.reset(!1);
	}
	async enterProgmode() {
		if (await this.inProgMode()) return !0;
		if (await this.reset(!0), await this.readwrite.writeKey(0, pr), !(await this.readwrite.readCs(7) & 16)) throw Error("Key not accepted");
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
}, jr = 4096, Mr = 3840, Nr = 256, Pr = 1500, Fr = /* @__PURE__ */ new WeakMap(), Ir = (e) => new Promise((t) => setTimeout(t, e)), Lr = class {
	port;
	opts;
	protocol = "updi";
	app = null;
	onLost = () => {
		this.app = null, this.closePort();
	};
	constructor(e, t = {}) {
		this.port = e, this.opts = t;
	}
	get events() {
		return typeof this.port.addEventListener == "function" ? this.port : null;
	}
	get a() {
		if (!this.app) throw Error("Not connected");
		return this.app;
	}
	async connect() {
		let e = Fr.get(this.port);
		if (e !== void 0) {
			let t = Pr - (Date.now() - e);
			t > 0 && await Ir(t);
		}
		let t = new Ar(this.port, this.opts.baud ?? 115200, {
			nvmctrlAddress: jr,
			sigrowAddress: en,
			syscfgAddress: Mr
		}, this.opts.timeoutMs ?? 1e3);
		try {
			await t.init();
		} catch (e) {
			throw await this.closePort(), e instanceof G ? e : Error(`Could not open the serial port: ${e.message}`);
		}
		this.app = t, this.events?.addEventListener("disconnect", this.onLost);
		let n;
		try {
			n = await t.readDeviceInfo();
		} catch (e) {
			throw new fn(`No UPDI device answered (${e.message})`);
		}
		if (!n) throw new fn();
		try {
			await t.enterProgmode();
		} catch (e) {
			if (!await t.waitUnlocked(50).catch(() => !0)) return {
				protocol: "updi",
				family: n.family,
				nvm: n.NVM,
				locked: !0,
				signature: null
			};
			throw e;
		}
		let r = await t.readData(en, 3);
		return {
			protocol: "updi",
			family: n.family,
			nvm: n.NVM,
			locked: !1,
			signature: r
		};
	}
	async readSection(e, t, n, r) {
		return this.read(on(W[t], e).address + n, r);
	}
	async readSerial(e) {
		let t = W[e].serial;
		return t ? this.read(t.address, t.size) : null;
	}
	async read(e, t) {
		let n = new Uint8Array(t);
		for (let r = 0; r < t; r += Nr) {
			let i = Math.min(Nr, t - r), a = await this.a.readData(e + r, i);
			if (a.length !== i) throw Error(`Short read at 0x${(e + r).toString(16)} (${a.length}/${i} bytes)`);
			n.set(a, r);
		}
		return n;
	}
	async chipErase() {
		await this.a.unlock(), await this.a.enterProgmode();
	}
	async readSignature() {
		return this.a.readData(en, 3);
	}
	async writeFlashPage(e, t) {
		await this.a.writeFlash(e, t);
	}
	async writeEeprom(e, t, n) {
		let r = W[e], i = on(r, "eeprom").address;
		for (let e of dn(t, n, r.eepromPageSize)) await this.a.writeEeprom(i + e.offset, e.bytes);
	}
	async disconnect() {
		if (this.app) try {
			await this.app.leaveProgmode();
		} catch {}
		this.app = null, await this.closePort();
	}
	async closePort() {
		this.events?.removeEventListener("disconnect", this.onLost);
		try {
			await this.port.readable?.cancel();
		} catch {}
		try {
			await this.port.writable?.abort();
		} catch {}
		try {
			await this.port.close(), Fr.set(this.port, Date.now());
		} catch {}
	}
}, Rr = {
	vendorId: 5824,
	productId: 1500
}, Y = {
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
}, zr = [
	50,
	100,
	300
], Br = {
	FIRST: 1,
	LAST: 2
}, Vr = {
	attiny85: 10,
	attiny1634: 20
}, Hr = 20, Ur = (e) => new Promise((t) => setTimeout(t, e)), Wr = class {
	device;
	sleep;
	constructor(e, t = Ur) {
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
		await this.request(Y.CONNECT);
	}
	async disconnect() {
		await this.request(Y.DISCONNECT);
	}
	async enableProg() {
		let e = await this.request(Y.ENABLEPROG, 0, 0, 1);
		return e.length >= 1 && e[0] === 0;
	}
	async enterProgmode(e = zr) {
		for (let t of e) {
			if (await this.connect(), await this.sleep(t), await this.enableProg()) return !0;
			await this.disconnect();
		}
		return !1;
	}
	async transmit(e, t, n, r) {
		let i = await this.request(Y.TRANSMIT, e | t << 8, n | r << 8, 4);
		if (i.length < 4) throw Error(`USBasp ISP transmit returned ${i.length} of 4 bytes`);
		return i[3];
	}
	async readMemory(e, t, n) {
		let r = e === "flash" ? Y.READFLASH : Y.READEEPROM, i = new Uint8Array(n);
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
		let n = t.length, r = n & 255 | (Br.FIRST | Br.LAST) + ((n & 3840) >> 4) << 8, i = await this.device.controlTransferOut({
			requestType: "vendor",
			recipient: "device",
			request: Y.WRITEFLASH,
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
			request: Y.WRITEEEPROM,
			value: e,
			index: 0
		}, t);
		if (n.status !== "ok") throw Error(`USBasp EEPROM write at 0x${e.toString(16)} failed (${n.status})`);
		if (n.bytesWritten !== t.length) throw Error(`Short EEPROM write at 0x${e.toString(16)} (${n.bytesWritten}/${t.length} bytes)`);
	}
	async capabilities() {
		try {
			let e = await this.request(Y.GETCAPABILITIES, 0, 0, 4);
			return e.length >= 4 ? (e[0] | e[1] << 8 | e[2] << 16 | e[3] << 24) >>> 0 : null;
		} catch {
			return null;
		}
	}
	async setSck(e) {
		try {
			let t = await this.request(Y.SETISPSCK, e, 0, 4);
			return t.length >= 1 && t[0] === 0;
		} catch {
			return !1;
		}
	}
}, Gr = {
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
function Kr(e) {
	return !(e & 3);
}
var qr = "The light does not answer the USBasp. Check that the pogo adapter touches the pads, the battery is out and the cable sits in the USBasp, then press the adapter on and try again.", Jr = class {
	protocol = "isp";
	usb;
	platform;
	sleep;
	mcu = null;
	constructor(e, t = {}) {
		this.sleep = t.sleep ?? Ur, this.usb = new Wr(e, this.sleep), this.platform = t.platform;
	}
	async connect() {
		try {
			await this.usb.open();
		} catch (e) {
			throw await this.usb.close(), Yr(e, this.platform);
		}
		if (await this.usb.capabilities(), await this.usb.setSck(0), !await this.usb.enterProgmode()) throw new fn(qr);
		let e = await this.readSignature();
		return {
			protocol: "isp",
			locked: Kr(await this.usb.transmit(...Gr.lock)),
			signature: e
		};
	}
	async readSignature() {
		let e = /* @__PURE__ */ new Uint8Array(3);
		for (let t = 0; t < 3; t++) e[t] = await this.usb.transmit(...Gr.signature(t));
		return this.mcu = un(e), e;
	}
	async readSection(e, t, n, r) {
		let i = on(W[t], e);
		if (n < 0 || n + r > i.size) throw Error(`${e} read outside ${t} ${e} (0x${n.toString(16)}+${r})`);
		switch (e) {
			case "flash":
			case "eeprom": return this.usb.readMemory(e, n, r);
			case "fuses": return new Uint8Array([
				await this.usb.transmit(...Gr.lfuse),
				await this.usb.transmit(...Gr.hfuse),
				await this.usb.transmit(...Gr.efuse)
			]).slice(n, n + r);
			case "lock": return new Uint8Array([await this.usb.transmit(...Gr.lock)]).slice(n, n + r);
			default: throw Error(`${t} has no ${e} section`);
		}
	}
	async readSerial() {
		return null;
	}
	async chipErase() {
		if (await this.usb.transmit(...Gr.chipErase), await this.sleep((this.mcu && Vr[this.mcu]) ?? Hr), !await this.usb.enterProgmode()) throw new fn(qr);
	}
	async writeFlashPage(e, t) {
		if (!this.mcu) throw Error("No supported ISP part connected");
		let n = W[this.mcu].flashPageSize;
		if (t.length !== n || e % n !== 0) throw Error(`${this.mcu} flash pages are ${n} bytes at page-aligned addresses (got ${t.length} bytes at 0x${e.toString(16)})`);
		if (e + n > W[this.mcu].regions.flash.size) throw Error(`Page at 0x${e.toString(16)} is outside the ${this.mcu} flash`);
		await this.usb.writeFlashPage(e, t);
	}
	async writeEeprom(e, t, n) {
		let r = W[e];
		if (t < 0 || t + n.length > on(r, "eeprom").size) throw Error(`EEPROM write outside the ${e} EEPROM (0x${t.toString(16)}+${n.length})`);
		for (let e of dn(t, n, r.eepromPageSize)) await this.usb.writeEeprom(e.offset, e.bytes);
	}
	async disconnect() {
		try {
			await this.usb.disconnect();
		} catch {}
		await this.usb.close();
	}
};
function Yr(e, t) {
	let n = e, r = Qr(t);
	return n?.name === "SecurityError" || n?.name === "NetworkError" && /access denied/i.test(n.message) ? new G($r(r)) : n?.name === "NetworkError" || n?.name === "InvalidStateError" ? new G(Xr) : new G(`The USBasp could not be opened: ${n?.message ?? String(e)}`);
}
var Xr = "The USBasp is in use by another program or browser tab. Close avrdude or other programs using the USBasp, and other tabs of this page, then try again.", Zr = "SUBSYSTEM==\"usb\", ATTR{idVendor}==\"16c0\", ATTR{idProduct}==\"05dc\", MODE=\"0660\", TAG+=\"uaccess\"";
function Qr(e) {
	let t = (e ?? "").toLowerCase();
	return t.includes("win") ? "windows" : t.includes("mac") ? "mac" : t.includes("linux") || t.includes("android") || t.includes("chrome os") || t.includes("cros") ? "linux" : "other";
}
function $r(e) {
	return e === "linux" ? `The browser may not access the USBasp. Add the udev rule ${Zr} (for example in /etc/udev/rules.d/50-usbasp.rules), replug the USBasp and try again.` : e === "windows" ? "The browser may not access the USBasp. It needs the WinUSB driver: install it with Zadig (choose USBasp, then WinUSB), replug the USBasp and try again." : "The browser may not access the USBasp. Replug it and try again; if it still fails, check that no other program uses it.";
}
function ei(e) {
	switch (Qr(e)) {
		case "windows": return "On Windows the USBasp needs the WinUSB driver, or the browser does not list it. Install it once with Zadig: Options → List All Devices, choose USBasp, choose WinUSB, Install. avrdude 7 or newer keeps working with WinUSB; avrdude 6 does not.";
		case "linux": return `On Linux the browser needs access to the USBasp: add the udev rule ${Zr}, then replug the USBasp.`;
		case "mac": return "On macOS the USBasp needs no driver.";
		default: return `The USBasp needs the WinUSB driver on Windows (install with Zadig) and the udev rule ${Zr} on Linux; macOS needs nothing.`;
	}
}
function ti() {
	return typeof navigator < "u" && "usb" in navigator ? navigator.usb : null;
}
async function ni(e = ti()) {
	return e ? (await e.getDevices()).filter((e) => {
		let t = e;
		return t.vendorId === 5824 && t.productId === 1500;
	}) : [];
}
// src/workflow/adapter.ts
async function ri(e) {
	let [t, n] = await Promise.all([e.serial ? e.serial.getPorts().catch(() => []) : Promise.resolve([]), ni(e.usb).catch(() => [])]);
	return {
		ports: t,
		usbasps: n
	};
}
function ii(e) {
	return e.ports.length + e.usbasps.length === 1 ? e.ports.length ? {
		kind: "updi",
		port: e.ports[0]
	} : {
		kind: "usbasp",
		device: e.usbasps[0]
	} : null;
}
function ai(e) {
	if (e.kind === "updi") {
		let t = e.port.getInfo?.() ?? {};
		return {
			vendorId: t.usbVendorId,
			productId: t.usbProductId
		};
	}
	let t = e.device;
	return {
		vendorId: t.vendorId,
		productId: t.productId,
		serialNumber: t.serialNumber || void 0
	};
}
function oi(e, t) {
	if (!e) return null;
	let n = e.kind === "updi" ? t.ports.map((e) => ({
		kind: "updi",
		port: e
	})) : t.usbasps.map((e) => ({
		kind: "usbasp",
		device: e
	})), r = n.find((t) => t.kind === "updi" ? t.port === e.port : t.device === e.device);
	if (r) return r;
	if (e.vendorId === void 0 || e.productId === void 0) return null;
	let i = n.filter((t) => {
		let n = ai(t);
		return n.vendorId === e.vendorId && n.productId === e.productId && (e.serialNumber === void 0 || n.serialNumber === e.serialNumber);
	});
	return i.length === 1 ? i[0] : null;
}
var si = "Choose the adapter: \"UPDI adapter (serial)\" or \"USBasp (ISP)\".", ci = "ISP lights need a browser with WebUSB (for example Chrome or Edge) to use a USBasp.", li = "UPDI lights need a browser with Web Serial (for example Chrome, Edge or a recent Firefox).";
async function ui(e, t) {
	let n = t.makeUpdi ?? ((e) => new Lr(e)), r = t.makeUsbasp ?? ((e) => new Jr(e, { platform: t.platform })), i = (e) => (t.last = e.kind === "updi" ? {
		kind: "updi",
		port: e.port,
		...ai(e)
	} : {
		kind: "usbasp",
		device: e.device,
		...ai(e)
	}, e.kind === "updi" ? n(e.port) : r(e.device));
	if (e === "auto" || e === "last") {
		let n = await ri(t), r = (e === "last" ? oi(t.last, n) : null) ?? ii(n);
		if (!r) throw new G(si, "info");
		return i(r);
	}
	if (e === "updi") {
		if (!t.serial) throw new G(li);
		return i({
			kind: "updi",
			port: await t.serial.requestPort()
		});
	}
	if (!t.usb) throw new G(ci);
	try {
		return i({
			kind: "usbasp",
			device: await t.usb.requestDevice({ filters: [Rr] })
		});
	} catch (e) {
		throw e.name === "NotFoundError" ? new G(`No USBasp was chosen. ${ei(t.platform)}`, "info") : e;
	}
}
// src/workflow/adapter-box.ts
var di = {
	"1a86:7523": "CH340",
	"1a86:7522": "CH340K",
	"1a86:5523": "CH341",
	"1a86:55d4": "CH9102",
	"1a86:55d3": "CH343",
	"10c4:ea60": "CP2102",
	"10c4:ea70": "CP2105",
	"0403:6001": "FTDI FT232R",
	"0403:6015": "FTDI FT231X",
	"0403:6010": "FTDI FT2232",
	"0403:6014": "FTDI FT232H",
	"067b:2303": "PL2303",
	"067b:23a3": "PL2303"
}, fi = (e) => e.toString(16).padStart(4, "0");
function pi(e) {
	return e.usbVendorId === void 0 || e.usbProductId === void 0 ? e.bluetoothServiceClassId === void 0 ? "serial port" : "Bluetooth serial port" : di[`${fi(e.usbVendorId)}:${fi(e.usbProductId)}`] ?? "USB serial adapter";
}
function mi(e, t) {
	let n = (e) => e === t ? "connected" : "plugged in";
	return [...e.ports.map((e) => ({
		kind: "updi",
		chip: pi(e.getInfo?.() ?? {}),
		status: n(e),
		handle: e
	})), ...e.usbasps.map((e) => ({
		kind: "usbasp",
		chip: e.productName || "USBasp",
		status: n(e),
		handle: e
	}))];
}
function hi(e) {
	return `${e.kind === "updi" ? "UPDI adapter" : "ISP adapter"}: ${e.chip}, ${e.status}`;
}
// src/ui/dom.ts
var gi = {
	"&": "&amp;",
	"<": "&lt;",
	">": "&gt;",
	"\"": "&quot;",
	"'": "&#39;"
};
function _i(e) {
	return String(e ?? "").replace(/[&<>"']/g, (e) => gi[e]);
}
var vi = class {
	html;
	constructor(e) {
		this.html = e;
	}
};
function X(e, ...t) {
	let n = e[0];
	return t.forEach((t, r) => {
		t instanceof vi ? n += t.html : n += Array.isArray(t) ? t.map((e) => e instanceof vi ? e.html : _i(e)).join("") : t === !1 || t == null ? "" : _i(t), n += e[r + 1];
	}), new vi(n);
}
function yi(e, t, n = "application/octet-stream") {
	let r = new Blob([t], { type: n }), i = URL.createObjectURL(r), a = document.createElement("a");
	a.href = i, a.download = e, document.body.append(a), a.click(), a.remove(), setTimeout(() => URL.revokeObjectURL(i), 1e4);
}
// src/ui/blink.ts
function bi(e) {
	return [...e.toLowerCase()].map((e) => {
		if (e >= "0" && e <= "9") return Number(e);
		let t = "abcdef".indexOf(e);
		return t >= 0 ? 10 + t : 0;
	});
}
function xi(e, t) {
	return X`<span class="blink-digit"><span class="blink-char">${e}</span><span class="blink-dots" aria-hidden="true">${t === 0 ? X`<i class="dot zero"></i>` : Array.from({ length: t }, () => X`<i class="dot"></i>`)}</span></span>`;
}
function Si(e) {
	let t = bi(e);
	return X`${[...e].map((e, n) => xi(e, t[n]))}`;
}
function Ci(e) {
	return X`<span class="blink" role="img" aria-label="Version Check blinks for ${e}">${Si(e)}</span>`;
}
function wi(e) {
	if (p(e)) return X`<span class="blink small" role="img" aria-label="build date ${e}">${e.split("-").map((e, t) => X`<span class="blink-group">${t ? Ti : ""}${Si(e)}</span>`)}</span>`;
	let t = /^0\.([0-9a-f]+)$/.exec(e)?.[1];
	return t ? X`<span class="blink small" role="img" aria-label="build commit ${t}"><span class="blink-group">${Si("0")}</span><span class="blink-group hash">${Ti}${[...t].map((e) => e >= "0" && e <= "9" ? xi(e, Number(e)) : Ei(e))}</span></span>` : X`<span class="small">${e}</span>`;
}
var Ti = X`<span class="blink-sep" aria-hidden="true">-</span>`;
function Ei(e) {
	return X`<span class="blink-digit"><span class="blink-char">${e}</span><span class="blink-dots" aria-hidden="true"><svg class="buzz" viewBox="0 0 20 6" preserveAspectRatio="none"><polyline points="0,5 2.5,1 5,5 7.5,1 10,5 12.5,1 15,5 17.5,1 20,5"/></svg></span></span>`;
}
// src/ui/panel.ts
function Z(e, t, n = "plain", r = !1) {
	return X`<button type="button" class="${n === "plain" ? "" : n}" data-action="${t}" ${r ? "disabled" : ""}>${e}</button>`;
}
function Di(e) {
	return e.match(/.{1,4}/g).join(" ");
}
var Oi = " ";
function ki(e) {
	return e >= 1024 && e % 1024 == 0 ? `${e / 1024}${Oi}KiB` : `${e}${Oi}B`;
}
function Ai(e, t) {
	let n = t && e.startsWith(`${t}-`) ? e.slice(t.length + 1) : null;
	return n ? X`<span class="display-vendor">${t}</span> ${n}` : X`${e}`;
}
function ji(e, t = "no device") {
	return e ? X`<div class="display" role="group" aria-label="device readout">
    <div class="display-blinks">
      <p class="display-caption">model</p>
      ${e.modelNumber ? Ci(e.modelNumber) : X`<span class="display-model-none" aria-hidden="true">----</span><span class="visually-hidden">model not read yet</span>`}
      ${e.buildDate ? X`<p class="display-caption">build</p>${wi(e.buildDate)}` : ""}
    </div>
    <dl class="readout">
      ${e.chipName ? X`<dt>name</dt><dd>${e.chipName}</dd>` : ""}
      ${e.modelNumber ? X`<dt>model</dt><dd>${e.modelName ? Ai(e.modelName, e.vendor) : "not in catalog"}</dd>` : ""}
      <dt>mcu</dt><dd>${e.mcu}${e.experimental ? X` <span class="tag">experimental</span>` : ""}</dd>
      <dt>signature</dt><dd>${e.signature}</dd>
      ${e.serial === void 0 ? "" : X`<dt>serial</dt><dd class="serial">${e.serial ? Di(e.serial) : "not identified"}</dd>`}
      ${e.flashBytes ? X`<dt>flash</dt><dd>${ki(e.flashBytes)}</dd>` : ""}
      ${e.buildDate ? X`<dt>build</dt><dd class="build">${e.buildStatus ? Mi(e.buildStatus.lamp, e.buildStatus.word) : e.buildDate}${e.devSuffix ? X` <span class="tag">development build ${e.devSuffix}</span>` : ""}</dd>` : ""}
    </dl></div>` : X`<div class="display" role="group" aria-label="device readout">
      <span class="display-model-none" aria-hidden="true">----</span>
      <span class="display-empty">${t}</span></div>`;
}
function Q(e, t) {
	return X`<span class="lamp-word"><span class="lamp ${e === "off" ? "" : e}" aria-hidden="true"></span><span>${t}</span></span>`;
}
function Mi(e, t) {
	return e === "up" ? X`<span class="lamp-word"><span class="up-arrow" aria-hidden="true"></span><span>${t}</span></span>` : Q(e, t);
}
var Ni = {
	connecting: ["active", "connecting"],
	connected: ["ok", "UPDI connected"],
	lost: ["off", "connection lost"],
	"no-light": ["off", "no light found"],
	unsupported: ["off", "chip not supported"],
	locked: ["off", "light locked"]
};
function Pi(e) {
	let [t, n] = Ni[e.link], r = e.link === "connected" && e.protocol === "isp" ? "USBasp connected" : n, i = e.backup;
	return X`<div class="status-line" role="group" aria-label="status of this session">
    <p class="status-lamps">${Q(t, r)}
      ${i ? i.kept ? Q("ok", X`kept in this browser${i.byModel ? " by model" : ""}${i.unchanged ? " (unchanged)" : ""} <a href="#backups" class="status-link">${i.byModel ? "backups of this model" : "backups of this light"}</a>`) : Q("off", i.word) : ""}
      ${e.keep ? Q(e.keep.lamp, e.keep.word) : ""}
      ${e.zipSaved === void 0 ? "" : Q(e.zipSaved ? "ok" : "off", e.zipSaved ? "ZIP saved" : "ZIP not saved")}</p>
    <p class="status-keys">${e.zipSaved === void 0 ? "" : Z("save ZIP", "download-backup")}
      ${Z("start over", "start-over", "plain", e.busy)}</p>
  </div>`;
}
function Fi(e) {
	if (e.level === "info") return X`<p class="notice info" role="status">${e.text}</p>`;
	let t = /^Refused:\s*/.exec(e.text);
	return X`<div class="notice fault" role="alert"><span class="lamp fault" aria-hidden="true"></span>
    <p><strong class="notice-word">${t ? "refused" : "error"}</strong> ${t ? e.text.slice(t[0].length) : e.text}</p></div>`;
}
// src/ui/advice.ts
var Ii = [
	"The adapter is not a serial UPDI adapter. A USBasp is for ISP lights (attiny85, attiny1634): use \"USBasp (ISP)\".",
	"UPDI, GND or the series resistor is not connected; check the wiring.",
	"The driver has no power: with the battery out, the adapter supplies it through the VCC pin. Check that VCC touches its pad.",
	"The pogo pins do not touch the pads. Hold the adapter flat and steady.",
	"Another program (Arduino IDE, avrdude, a serial monitor) still has the port open."
], Li = [
	"The pogo pins do not touch the pads. Press the adapter on flat and steady, then try again.",
	"The battery is still in, or the light is switched on. Remove the battery: the USBasp powers the driver.",
	"The cable does not sit firmly in the USBasp or in the pogo adapter.",
	"The light is a UPDI light (attiny1616, avr32dd20): use a serial UPDI adapter instead."
];
// src/widget/view.ts
function Ri(e) {
	if (!e.apis.serial && !e.apis.usb) return X``;
	let t = e.adapters ?? [];
	return t.length ? X`${t.map((t, n) => X`<span class="adapter-box">${hi(t)}</span>${Z("forget", `forget-adapter-${n}`, "plain", e.busy || t.status === "connected")}`)}` : X`<span class="adapter-box empty" title="Plug in your UPDI adapter, or choose the USBasp with the USBasp key">Not selected</span>`;
}
var zi = "This browser cannot reach a light: it has neither Web Serial nor WebUSB. Use Chrome or Edge (UPDI and ISP lights) or a recent Firefox (UPDI lights only).", Bi = "This browser cannot reach a light: on Android, flashing needs a browser with WebUSB. Use Chrome.";
function Vi(e) {
	let t = e.device;
	if (!t) return null;
	let n = {
		mcu: t.mcu,
		signature: t.signature,
		flashBytes: t.flashBytes,
		serial: t.protocol === "isp" ? void 0 : t.serial
	};
	if (e.backup) {
		let t = y(e.backup.sections.flash.data);
		if (t.status === "found") n.modelNumber = t.version.modelNumber, n.buildDate = t.version.buildDate, n.devSuffix = t.version.devSuffix;
		else if (e.backup.versionString) {
			let t = b(e.backup.versionString);
			n.modelNumber = t?.modelNumber, n.buildDate = t?.buildDate;
		}
		e.match?.kind === "matched" && (n.modelNumber = e.match.entry.modelNumber, n.modelName = e.match.entry.name, n.vendor = e.match.entry.vendor);
	}
	return e.flashed && (n.modelNumber = e.flashed.model ?? void 0, n.buildDate = e.flashed.build ?? void 0, n.devSuffix = void 0, n.modelName = e.flashed.name ?? void 0, e.flashed.name || (n.vendor = void 0)), n;
}
function Hi(e) {
	return e.phase.name === "connecting" ? "connecting" : e.notice?.code === "locked" ? "locked" : "no device";
}
function Ui(e, t, n) {
	let r = n > 0 ? Math.round(t / n * 100) : 0;
	return X`<div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${r}" aria-label="${e}">
    <div class="progress-fill" data-width="${r}"></div></div><p class="progress-text">${e}: ${r} %</p>`;
}
function Wi(e) {
	let t = e.state;
	if (!t.device && !t.backup && t.phase.name === "idle" && !t.adapter) return X``;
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
	})), Pi(r);
}
function Gi(e, t) {
	return X`<p class="actions">${[e.apis.serial ? Z("UPDI adapter (serial)", "connect-updi", t ? "primary" : "plain") : "", e.apis.usb ? Z("USBasp (ISP)", "connect-usbasp") : ""]}${t ? Z("cancel", "connect-cancel") : ""}${Ri(e)}</p>`;
}
function Ki(e) {
	let t = e.state, n = t.phase;
	if (!e.apis.serial && !e.apis.usb) return X`<p>${e.apis.android ? Bi : zi}</p>`;
	if (e.waitingForConnect) return X`<h3>Connect the light</h3><p>Choose the adapter the light is connected to. The browser then asks which device to use.</p>${Gi(e, !0)}`;
	if (t.retry && (n.name === "idle" || n.name === "ready" || n.name === "failed")) return $i(t.retry, n.name === "failed" ? n.code : null, n.name === "ready", e.busy, e.flasherUrl, e.hostRetry);
	switch (n.name) {
		case "connecting": return X`<h3>Connecting…</h3><p>Choose the adapter in the browser dialog.</p>`;
		case "reading": return n.section === "catalog" ? X`<h3>Identifying the build…</h3><p class="progress-text">Comparing the flash with the firmware catalog.</p>` : X`<h3>Reading the light…</h3>${Ui(`reading ${n.section}`, n.progress.done, n.progress.total)}`;
		case "confirming": {
			let r = Ji(e.host);
			if (n.retry) return ea(n.retry, e.armed !== !1);
			if (n.flash) return ia(n.flash, r, aa(t, r), Yi(e.armed !== !1, "flash"));
			let i = Yi(e.armed !== !1);
			if (n.bytes) return da(n.bytes, n.version, r, aa(t, r), i);
			let a = `${n.changes.length} ${n.changes.length === 1 ? "setting" : "settings"}`;
			return X`<div class="confirm" role="group" aria-label="confirm the settings write">
        <h3>${n.version ? `Write ${a} from ${r} to the light?` : `Write ${a} to the light?`}</h3>
        ${n.version ? sa(n.version, n.note ?? null, r) : ""}
        <ul class="changes">${n.changes.map((e) => X`<li><strong>${e.text.label}</strong> ${e.text.from} → ${e.text.to}</li>`)}</ul>
        ${aa(t, r)}
        ${i}</div>`;
		}
		case "flashing": return X`<h3>Flashing…</h3>${Ui(Xi[n.stage], n.progress.done, n.progress.total)}<p class="hint">Do not remove the adapter.</p>`;
		case "writing": return X`<h3>Writing settings…</h3>${Ui("writing settings", n.progress.done, n.progress.total)}<p class="hint">Do not remove the adapter.</p>`;
		case "verifying": return X`<h3>Writing settings…</h3>${Ui("reading the EEPROM back to compare", n.progress.done, n.progress.total)}`;
		case "failed": return X`<div class="result bad"><h3>${Q("fault", n.code === "verify" ? "settings not verified" : "connection lost")}</h3>
        <p class="hint">${t.backup ? "Save the backup taken before the write: it holds the previous settings." : "Reconnect the light and try again."}</p></div>`;
		case "ready": return t.flashed ? X`<div class="result ok"><h3>${Q("ok", t.flashed.settings ? "firmware and settings written and verified" : "firmware written and verified")}</h3>
          <p>${t.flashed.settings ? "The light starts with the new firmware and these settings after it is disconnected." : "The light starts with the new firmware and its default settings after it is disconnected."}</p></div>` : t.restoreHint ? Qi(e.flasherUrl) : t.written !== null && t.writtenBytes ? X`<div class="result ok"><h3>${Q("ok", `${t.written} ${t.written === 1 ? "byte" : "bytes"} written and verified`)}</h3>
          <p>The light starts with them after it is disconnected.</p></div>` : t.written === null ? t.backup ? fa(t) : X`` : X`<div class="result ok"><h3>${Q("ok", "settings written and verified")}</h3>
          <p>${t.written} ${t.written === 1 ? "change" : "changes"}. The light starts with them after it is disconnected.</p></div>`;
		case "idle": return X`${t.restoreHint ? Qi(e.flasherUrl) : ""}${Gi(e, !1)}${t.notice?.code === "no-light" ? pa(t) : ""}`;
	}
}
function qi(e) {
	let t = (e) => `0x${e.toString(16).toUpperCase().padStart(2, "0")}`, n = [];
	for (let r = 0; r < e.length;) {
		let i = r;
		for (; i + 1 < e.length && e[i + 1] === e[i] + 1;) i++;
		n.push(r === i ? t(e[r]) : `${t(e[r])}–${t(e[i])}`), r = i + 1;
	}
	return n.join(", ");
}
function Ji(e) {
	return e?.trim() || "this page";
}
function Yi(e, t = "write") {
	return X`<p class="actions">${Z(t, "confirm-write", "primary", !e)}${Z("cancel", "confirm-cancel")}</p>`;
}
var Xi = {
	erase: "erasing the chip",
	write: "writing the firmware",
	verify: "reading the flash back to compare"
};
function Zi(e) {
	return e ? X`<a href="${e}" target="_blank" rel="noopener">the flasher page</a>` : X`the flasher page`;
}
function Qi(e) {
	return X`<p class="hint">A flash of this light did not finish. If it stays dark, restore the backup ZIP on ${Zi(e)}.</p>`;
}
function $i(e, t, n, r, i, a) {
	let o = e.stage === "settings", s = o ? "settings not written" : t === "verify" ? "firmware not verified" : "firmware not written", c = o ? "The firmware is flashed and verified; the light runs on its default settings." : "The light may not work until the firmware is flashed again.", l = t === "verify" || t === null && n ? "retry" : "reconnect and retry";
	return X`<div class="result bad"><h3>${Q("fault", s)}</h3>
    <p>${c} Reconnect the same light and press ${a ? X`the page's "Retry" button` : X`"${l}"`}. The flasher checks that it is the same light before it writes.</p>
    ${a ? "" : X`<p class="actions">${Z(l, "retry-flash", "primary", r)}</p>`}
    ${o ? "" : X`<p class="hint">If the light stays dark, restore the backup ZIP on ${Zi(i)}.</p>`}</div>`;
}
function ea(e, t) {
	return X`<div class="confirm" role="group" aria-label="confirm the retry">
    <h3>${e.stage === "settings" ? "Write the settings again?" : "Flash the firmware again?"}</h3>
    <p>This is the light whose ${e.stage === "settings" ? "settings write" : "flash"} failed. The flasher writes what you confirmed before.</p>
    <p class="actions">${Z("retry", "confirm-write", "primary", !t)}${Z("cancel", "confirm-cancel")}</p></div>`;
}
function ta(e) {
	let t = e.model ? `${e.model}${e.name ? ` ${e.name}` : ""}` : `an ${e.mcu} that does not report its model`;
	return e.build ? `${t}, build ${e.build}` : t;
}
function na(e, t) {
	let n = X`<p>Connected light: ${ta(e.light)}.</p>`, r = e.firmware, i = X``;
	i = r?.source === "catalog" ? X`<p>Firmware: ${r.model} ${r.name}, build ${r.build} (${r.release}).</p>` : r?.source === "host" ? r.versionString ? X`<p>${t} gives firmware ${r.model} ${r.build} for the connected light.</p>` : X`<p>${t} gives firmware for the connected light. It has no version string.</p>` : X`<p>${t} gives firmware for the connected light.</p>`;
	let a = e.hexWarnings.length ? X`<div class="warn"><ul class="warnings">${e.hexWarnings.map((e) => X`<li>${e}</li>`)}</ul><p>Flash only if you trust ${t}.</p></div>` : "";
	return X`<section aria-label="firmware">${n}${i}${a}</section>`;
}
function ra(e, t) {
	let n = e.settings;
	if (!n) return X`<p>The light's settings are reset to the new firmware's defaults.</p>`;
	let r = n.checkedAgainst ? X`<p class="hint">Checked against ${ca(n.checkedAgainst)}.</p>` : "", i = X``;
	return n.warnings.length === 1 && n.warnings[0] === "the flasher has no settings layout for this firmware" ? i = X`<p class="warn">The flasher does not know where this firmware keeps its settings, so it cannot check them. Write only if you trust ${t}.</p>` : n.warnings.length && (i = X`<div class="warn"><p>The flasher found problems with these settings:</p><ul class="warnings">${n.warnings.map((e) => X`<li>${e}</li>`)}</ul></div>`), X`<section aria-label="settings"><p>Then ${n.bytes} ${n.bytes === 1 ? "byte" : "bytes"} of settings from ${t} are written.</p>
    ${r}${i}<p class="hint">The light's current settings are erased; the backup holds them.</p></section>`;
}
function ia(e, t, n, r) {
	return X`<div class="confirm" role="group" aria-label="confirm the flash">
    <h3>${e.settings ? `Flash firmware and settings from ${t}?` : `Flash firmware from ${t}?`}</h3>
    ${na(e, t)}
    ${ra(e, t)}
    ${n}
    ${r}</div>`;
}
function aa(e, t) {
	return e.zipSaved ? X`<p class="hint">Your current settings are in the backup ZIP you saved.</p>` : e.keep?.kind === "kept" ? X`<p class="hint">${t} kept a backup of your current settings (${e.keep.word}). Press "save ZIP" to keep your own copy.</p>` : X`<p class="hint">Press "save ZIP" first to keep your current settings: the backup read before this write is kept only while this page is open. Without it, the only way back is a factory reset, which restores the firmware's defaults, not your settings.</p>`;
}
function oa(e) {
	return e.light ? `Your light runs different firmware: ${e.light.model} ${e.light.build}.` : "Your light does not report its firmware version, so the flasher cannot tell whether these settings fit.";
}
function sa(e, t, n) {
	return X`<p>${n} says these settings are for firmware ${e.madeFor.model} ${e.madeFor.build}.</p>
    ${e.outcome === "match" ? "" : X`<p class="warn">${oa(e)}</p>`}
    ${t === null ? "" : X`<p class="hint">Note from ${n}:</p><blockquote class="note">${t}</blockquote>`}`;
}
function ca(e) {
	return `${e.model} ${e.name}${e.source ? `, ${e.source}` : ""}`;
}
function la(e) {
	switch (e.kind) {
		case "known":
		case "no-layout": return `Identified as ${ca(e)}.`;
		case "version-only": return `Identified only by its version string ${e.versionString}.`;
		case "no-version": return "The firmware could not be identified: the light does not report its version.";
	}
}
function ua(e, t) {
	let n = e.identified, r = X`<p class="hint">${la(n)}</p>`;
	if (e.layoutMode === "skip" || !e.warnings.length) return r;
	if (e.warnings.length === 1 && e.warnings[0] === "the flasher has no settings layout for this firmware") return X`<p class="warn">The flasher does not know where this firmware keeps its settings, so it cannot check what ${t} changes. Write only if you trust ${t}.</p>${r}`;
	let i = n.kind === "known";
	return X`<div class="warn"><p>${i ? `The flasher found problems with these settings for ${n.model} ${n.name}${n.source ? ` (${n.source})` : ""}:` : "The flasher could not check these settings:"}</p><ul class="warnings">${e.warnings.map((e) => X`<li>${e}</li>`)}</ul>
    <p>${i ? `Write only if ${t} told you to expect this.` : `Write only if you trust ${t}.`}</p></div>
    ${i ? "" : r}`;
}
function da(e, t, n, r, i) {
	let a = e.bytes.length, o = t ?? {
		outcome: "match",
		madeFor: e.madeFor,
		light: null
	};
	return X`<div class="confirm" role="group" aria-label="confirm the EEPROM write">
    <h3>Write ${a} ${a === 1 ? "byte" : "bytes"} of settings from ${n} to the light?</h3>
    <p>${n} says these settings are for firmware ${e.madeFor.model} ${e.madeFor.build}.</p>
    ${o.outcome === "match" ? "" : X`<p class="warn">${oa(o)}</p>`}
    ${ua(e, n)}
    ${e.note === null ? X`<p class="hint">${n} did not say what this changes.</p>` : X`<p class="hint">Note from ${n}:</p><blockquote class="note">${e.note}</blockquote>`}
    <p class="hint small">${a === 1 ? "Byte" : "Bytes"} at <span class="num">${qi(e.bytes.map((e) => e.offset))}</span></p>
    ${r}
    ${i}</div>`;
}
function fa(e) {
	let n = e.match;
	if (n?.kind !== "matched") return X`<p class="hint">The light is read. The flasher does not know where this firmware keeps its settings.</p>`;
	if (n.evidence === "identical") return X`<p class="hint">The light is read.</p>`;
	let r = X`matched by default values, not by an identical build: ${n.entry.modelNumber} ${n.entry.name} from ${t(n.manifest)}`, i = Zt(n.layout, e.eeprom ?? e.backup.sections.eeprom.data, n.evidence);
	return i.writable ? X`<p class="hint">The light is read.</p><p class="hint"><span class="tag">experimental</span> Its firmware was ${r}. Keep the backup.</p>` : X`<p class="hint">The light is read. Its firmware was ${r}. Its settings cannot be written: ${Qt(i)}</p>`;
}
function pa(e) {
	return X`<p>Likely causes:</p><ul>${(e.adapter === "isp" ? Li : Ii).map((e) => X`<li>${e}</li>`)}</ul>`;
}
function ma(e) {
	let t = e.state.phase.name;
	return (t === "ready" || t === "failed") && e.selectOnly && !e.adapters?.length && !e.state.retry && !e.busy ? Gi(e, !1) : t === "ready" ? X`<p class="actions">${Ri(e)}</p>` : X``;
}
function ha(e) {
	let t = e.state, n = t.notice && (t.phase.name !== "ready" || t.written === null && !t.flashed) ? Fi(t.notice) : "";
	return X`<div class="root" part="panel">
    ${ji(Vi(t), Hi(t))}
    ${Wi(e)}
    <div class="step" aria-live="polite">${Ki(e)}</div>
    ${ma(e)}
    ${n}
  </div>`;
}
var ga = {
	vendorId: 6790,
	productId: 29987
}, $ = {
	REQ_READ_VERSION: 95,
	REQ_WRITE_REG: 154,
	REQ_READ_REG: 149,
	REQ_SERIAL_INIT: 161,
	REQ_MODEM_CTRL: 164,
	REG_BREAK: 5,
	REG_PRESCALER: 18,
	REG_DIVISOR: 19,
	REG_LCR: 24,
	REG_LCR2: 37,
	NBREAK_BITS: 1,
	LCR_ENABLE_RX: 128,
	LCR_ENABLE_TX: 64,
	LCR_PAR_EVEN: 16,
	LCR_ENABLE_PAR: 8,
	LCR_STOP_BITS_2: 4,
	LCR_CS8: 3,
	BIT_DTR: 32,
	BIT_RTS: 64
}, _a = $.LCR_ENABLE_RX | $.LCR_ENABLE_TX | $.LCR_CS8 | $.LCR_ENABLE_PAR | $.LCR_PAR_EVEN | $.LCR_STOP_BITS_2, va = "The UPDI adapter could not be opened: it may be in use by another app or browser tab. Close it and try again.", ya = 48e6, ba = (e, t) => 1 << 12 - 3 * e - t, xa = (e) => Math.floor(ya / (ba(e, 1) * 512)), Sa = xa(0), Ca = Math.floor(ya / (ba(3, 0) * 2));
function wa(e) {
	let t = Math.min(Math.max(Math.floor(e), Sa), Ca), n = 1, r = 3;
	for (; r >= 0 && !(t > xa(r));) r--;
	if (r < 0) throw Error(`Baud rate ${e} is not supported by the CH340`);
	let i = Math.floor(ya / (ba(r, n) * t)), a = ba(r, n);
	if ((i < 9 || i > 255) && (i = Math.floor(i / 2), a *= 2, n = 0), i < 2) throw Error(`Baud rate ${e} is not supported by the CH340`);
	return Math.floor(16 * ya / (a * i)) - 16 * t >= 16 * t - Math.floor(16 * ya / (a * (i + 1))) && i++, n === 1 && i % 2 == 0 && (i /= 2, n = 0), 256 - i << 8 | n << 2 | r;
}
var Ta = /* @__PURE__ */ new Set([
	"NetworkError",
	"InvalidStateError",
	"SecurityError"
]);
function Ea() {
	return Object.assign(/* @__PURE__ */ Error("The device has been lost."), { name: "NetworkError" });
}
var Da = class {
	device;
	events;
	readable = null;
	writable = null;
	epIn = 0;
	epOut = 0;
	inPacket = 32;
	outPacket = 32;
	control = Promise.resolve();
	reading = !1;
	readCtl = null;
	writeCtl = null;
	onDisconnect = (e) => {
		e.device === this.device && this.fail(Ea());
	};
	constructor(e, t = null) {
		this.device = e, this.events = t;
	}
	getInfo() {
		return {
			usbVendorId: this.device.vendorId,
			usbProductId: this.device.productId
		};
	}
	async open(e) {
		if (this.readable || this.writable) throw Object.assign(/* @__PURE__ */ Error("The port is already open."), { name: "InvalidStateError" });
		let { baudRate: t, dataBits: n = 8, parity: r = "none", stopBits: i = 1 } = e;
		if (n !== 8 || r !== "even" || i !== 2) throw Error(`The CH340 driver supports only 8 data bits, even parity and 2 stop bits (asked: ${n}${r[0].toUpperCase()}${i})`);
		let a = wa(t), o = this.device;
		try {
			o.opened || await o.open(), o.configuration === null && await o.selectConfiguration(1), await o.claimInterface(0);
		} catch (e) {
			throw await this.release(), Ta.has(e.name) ? new G(va) : e;
		}
		try {
			this.findEndpoints();
			let e = (await this.controlIn($.REQ_READ_VERSION, 0, 0, 2))[0];
			if (e < 48) throw Error(`CH340 version 0x${e.toString(16)} cannot be set to even parity and 2 stop bits`);
			await this.controlOut($.REQ_SERIAL_INIT, 0, 0), await this.controlOut($.REQ_WRITE_REG, $.REG_DIVISOR << 8 | $.REG_PRESCALER, a | 128), await this.controlOut($.REQ_WRITE_REG, $.REG_LCR2 << 8 | $.REG_LCR, _a), await this.controlOut($.REQ_MODEM_CTRL, ~($.BIT_DTR | $.BIT_RTS) & 65535, 0);
		} catch (e) {
			throw await this.release(), e;
		}
		this.events?.addEventListener("disconnect", this.onDisconnect), this.readable = this.makeReadable(), this.writable = this.makeWritable();
	}
	setSignals(e) {
		if (e.dataTerminalReady !== void 0 || e.requestToSend !== void 0) return Promise.reject(/* @__PURE__ */ Error("The CH340 driver supports only the break signal"));
		if (e.break === void 0) return Promise.resolve();
		let t = e.break, n = $.REG_LCR << 8 | $.REG_BREAK;
		return this.queue(async () => {
			let e = await this.rawControlIn($.REQ_READ_REG, n, 0, 2), r = e[0], i = e[1];
			t ? (r &= ~$.NBREAK_BITS, i &= ~$.LCR_ENABLE_TX) : (r |= $.NBREAK_BITS, i |= $.LCR_ENABLE_TX), await this.rawControlOut($.REQ_WRITE_REG, n, r | i << 8);
		});
	}
	async close() {
		this.reading = !1, this.events?.removeEventListener("disconnect", this.onDisconnect), this.readable = null, this.writable = null, this.readCtl = null, this.writeCtl = null, await this.release();
	}
	async release() {
		try {
			await this.device.releaseInterface(0);
		} catch {}
		try {
			await this.device.close();
		} catch {}
	}
	findEndpoints() {
		let e = this.device.configuration?.interfaces.find((e) => e.interfaceNumber === 0), t = (t) => e?.alternate.endpoints.find((e) => e.type === "bulk" && e.direction === t), n = t("in"), r = t("out");
		if (!n || !r) throw Error("The CH340 has no bulk endpoints on interface 0");
		this.epIn = n.endpointNumber, this.inPacket = n.packetSize, this.epOut = r.endpointNumber, this.outPacket = r.packetSize;
	}
	queue(e) {
		let t = this.control.then(e);
		return this.control = t.catch(() => void 0), t;
	}
	controlIn(e, t, n, r) {
		return this.queue(() => this.rawControlIn(e, t, n, r));
	}
	controlOut(e, t, n) {
		return this.queue(() => this.rawControlOut(e, t, n));
	}
	async rawControlIn(e, t, n, r) {
		let i = await this.device.controlTransferIn({
			requestType: "vendor",
			recipient: "device",
			request: e,
			value: t,
			index: n
		}, r);
		if (i.status !== "ok" || !i.data || i.data.byteLength < r) throw Error(`CH340 request 0x${e.toString(16)} failed (${i.status})`);
		return new Uint8Array(i.data.buffer, i.data.byteOffset, i.data.byteLength);
	}
	async rawControlOut(e, t, n) {
		let r = await this.device.controlTransferOut({
			requestType: "vendor",
			recipient: "device",
			request: e,
			value: t,
			index: n
		});
		if (r.status !== "ok") throw Error(`CH340 request 0x${e.toString(16)} failed (${r.status})`);
	}
	fail(e) {
		this.reading = !1;
		try {
			this.readCtl?.error(e);
		} catch {}
		try {
			this.writeCtl?.error(e);
		} catch {}
		this.readCtl = null, this.writeCtl = null;
	}
	makeReadable() {
		return this.reading = !0, new ReadableStream({
			type: "bytes",
			start: (e) => {
				this.readCtl = e, this.readLoop(e);
			},
			cancel: () => {
				this.reading = !1, this.readCtl = null;
			}
		});
	}
	async readLoop(e) {
		let t = () => this.reading && this.readCtl === e, n = [], r = () => n.push(this.device.transferIn(this.epIn, this.inPacket).then((e) => ({ r: e }), (e) => ({ e })));
		for (let e = 0; e < 8; e++) r();
		for (; t();) {
			let i = await n.shift();
			if (!t()) return;
			if ("e" in i) {
				this.fail(i.e.name === "NotFoundError" ? Ea() : i.e);
				return;
			}
			let a = i.r;
			if (a.status === "stall") {
				try {
					await this.device.clearHalt?.("in", this.epIn);
				} catch (e) {
					this.fail(e);
					return;
				}
				r();
				continue;
			}
			if (a.status !== "ok") {
				this.fail(/* @__PURE__ */ Error(`CH340 read failed (${a.status})`));
				return;
			}
			r();
			let o = a.data;
			o && o.byteLength > 0 && e.enqueue(new Uint8Array(new Uint8Array(o.buffer, o.byteOffset, o.byteLength)));
		}
	}
	makeWritable() {
		return new WritableStream({
			start: (e) => {
				this.writeCtl = e;
			},
			write: async (e) => {
				await this.control;
				for (let t = 0; t < e.byteLength; t += this.outPacket) {
					let n = new Uint8Array(e.subarray(t, t + this.outPacket)), r;
					try {
						r = await this.device.transferOut(this.epOut, n);
					} catch (e) {
						let t = e.name === "NotFoundError" ? Ea() : e;
						throw this.fail(t), t;
					}
					if (r.status !== "ok") throw Error(`CH340 write failed (${r.status})`);
				}
			}
		});
	}
};
// src/workflow/updi-serial.ts
function Oa(e = globalThis.navigator) {
	if (!e) return !1;
	let t = e.userAgentData?.platform;
	return t ? t === "Android" : /Android/i.test(e.userAgent ?? "");
}
var ka = /* @__PURE__ */ new WeakMap();
function Aa(e, t) {
	let n = ka.get(e);
	return n || (n = new Da(e, t), ka.set(e, n)), n;
}
var ja = (e) => {
	let t = e;
	return t.vendorId === 6790 && t.productId === 29987;
};
function Ma(e) {
	let t = typeof e.addEventListener == "function" ? e : null;
	return {
		async getPorts() {
			return (await e.getDevices()).filter(ja).map((e) => Aa(e, t));
		},
		async requestPort() {
			return Aa(await e.requestDevice({ filters: [ga] }), t);
		}
	};
}
function Na(e = globalThis.navigator) {
	return e ? Oa(e) ? e.usb ? Ma(e.usb) : null : e.serial ?? null : null;
}
// src/widget/widget.css?inline
var Pa = ":host{--housing:light-dark(#e3e4e0,#26292b);--housing-ink:light-dark(#1e2226,#e6e7e3);--housing-muted:light-dark(#4f565b,#a3a9ac);--frame:light-dark(#a9ada6,#555b5e);--panel:light-dark(#ecedea,#2d3133);--key-hover:light-dark(#d4d6d1,#353a3d);--display-bg:light-dark(#15181a,#0b0d0e);--display-ink:#e9ece8;--display-muted:light-dark(#9aa2a6,#8f989c);--display-line:light-dark(#2f3539,#262b2e);--accent:light-dark(#1d5a9e,#7fb2ec);--accent-ink:light-dark(#fff,#0a1626);--bezel:light-dark(#16191b,#000);--lamp-off:light-dark(#454b4f,#2e3336);--lamp-ok:light-dark(#3a9a4f,#4cc468);--lamp-active:light-dark(#e09a0b,#f2b230);--lamp-fault:light-dark(#e0442f,#f05a4b);--ok-ink:light-dark(#22693a,#6fd18a);--fault-ink:light-dark(#a8261a,#ff8577);--caution-line:light-dark(#8a5a00,#f2b230)}@supports not (color:light-dark(#000, #fff)){:host{--housing:#e3e4e0;--housing-ink:#1e2226;--housing-muted:#4f565b;--frame:#a9ada6;--panel:#ecedea;--key-hover:#d4d6d1;--display-bg:#15181a;--display-ink:#e9ece8;--display-muted:#9aa2a6;--display-line:#2f3539;--accent:#1d5a9e;--accent-ink:#fff;--bezel:#16191b;--lamp-off:#454b4f;--lamp-ok:#3a9a4f;--lamp-active:#e09a0b;--lamp-fault:#e0442f;--ok-ink:#22693a;--fault-ink:#a8261a;--caution-line:#8a5a00}}:host{--key-radius:4px;--use-accent:var(--anduril-accent,var(--accent));display:block}:host([hidden]){display:none}.root{background:var(--anduril-background,var(--panel));color:var(--housing-ink);border:1px solid var(--frame);font-family:var(--anduril-font,\"Archivo Variable\", \"Archivo\", system-ui, -apple-system, \"Segoe UI\", Roboto, sans-serif);font-variant-numeric:tabular-nums;text-align:left;padding:1rem;font-size:1rem;line-height:1.5}.root *,.root :before,.root :after{box-sizing:border-box}.root :focus-visible{outline:3px solid var(--use-accent);outline-offset:2px}.root h3{margin:1rem 0 .5rem;font-size:1.0625rem;font-weight:640;line-height:1.2}.root p,.root ul{margin:0 0 .75em}.root a{color:var(--housing-ink);text-underline-offset:2px}.num{letter-spacing:.03em;font-weight:640}.hint{color:var(--housing-muted);font-size:.9375rem}.visually-hidden{clip-path:inset(50%);white-space:nowrap;width:1px;height:1px;position:absolute;overflow:hidden}.root button{font:inherit;color:var(--housing-ink);border:1.5px solid var(--housing-ink);border-radius:var(--key-radius);cursor:pointer;background:0 0;min-height:2.5rem;padding:.5rem 1rem;font-weight:600}.root button:hover:not(:disabled){background:var(--key-hover)}.root button.primary{background:var(--use-accent);border-color:var(--use-accent);color:var(--accent-ink)}.root button.primary:hover:not(:disabled){background:var(--use-accent);filter:brightness(1.08)}.root button.danger{border-color:var(--lamp-fault);color:var(--fault-ink)}.root button:disabled{opacity:.45;cursor:not-allowed}.actions{flex-wrap:wrap;gap:.6rem;margin-top:1rem;display:flex}.adapter-box{box-sizing:border-box;min-width:16rem;min-height:2.5rem;color:var(--housing-ink);border:1.5px solid var(--housing-ink);border-radius:var(--key-radius);cursor:default;align-items:center;padding:.5rem 1rem;font-weight:600;display:inline-flex}.adapter-box.empty{color:var(--housing-muted);font-weight:400}.lamp{border:3px solid var(--bezel);background:var(--lamp-off);border-radius:50%;flex:none;width:.95rem;height:.95rem;display:inline-block}.lamp.ok{background:var(--lamp-ok)}.lamp.active{background:var(--lamp-active)}.lamp.fault{background:var(--lamp-fault)}.lamp-word{align-items:center;gap:.45rem;display:inline-flex}.status-line{border:1px solid var(--frame);background:var(--housing);border-top:0;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:.5rem 1.5rem;padding:.55rem .9rem;display:flex}.status-line p{margin:0}.status-lamps{flex-wrap:wrap;gap:.3rem 1.4rem;font-size:.9375rem;font-weight:560;display:flex}.status-keys{flex-wrap:wrap;gap:.5rem;display:flex}.status-keys button{min-height:2.25rem;padding:.3rem .85rem}.notice{margin-top:1rem;padding:.6rem .8rem}.notice.info{border:1px solid var(--frame)}.notice.fault{border:2px solid var(--lamp-fault);align-items:flex-start;gap:.7rem;display:flex}.notice.fault .lamp{margin-top:.3rem}.notice.fault p{margin:0}.notice-word{color:var(--fault-ink);margin-right:.3rem}.confirm{border:2px solid var(--housing-ink);margin-top:.75rem;padding:.75rem .9rem}.confirm h3{margin-top:0}.changes{margin:.25rem 0 0;padding-left:1.1rem}.changes .was{color:var(--housing-muted)}.confirm .warn{border-left:4px solid var(--caution-line);padding-left:.6rem;font-weight:560}.confirm div.warn p{margin:0}.confirm .warnings{margin:.2rem 0 .75em;padding-left:1.1rem;font-weight:400}.confirm .small{font-size:.8125rem}.confirm .note{border:1px solid var(--frame);background:var(--housing);white-space:pre-wrap;overflow-wrap:anywhere;margin:0 0 .75em;padding:.4rem .6rem}.tag{border:1px solid;padding:0 .4rem;font-size:.8125rem;font-weight:600;display:inline-block}.result{border:2px solid var(--frame);margin:1rem 0 0;padding:.75rem .9rem}.result.ok{border-color:var(--lamp-ok)}.result.bad{border-color:var(--lamp-fault)}.result h3{align-items:center;gap:.6rem;margin-top:0;display:flex}.result.ok h3{color:var(--ok-ink)}.result.bad h3{color:var(--fault-ink)}.progress{border:1px solid var(--housing-ink);background:var(--display-bg);max-width:30rem;height:.85rem;position:relative}.progress-fill{background:var(--lamp-active);width:0;height:100%;transition:width .12s linear}.progress:after{content:\"\";background:repeating-linear-gradient(to right, transparent 0 calc(10% - 1px), var(--display-line) calc(10% - 1px) 10%);position:absolute;inset:0}.progress-text{color:var(--housing-muted);margin-top:.35rem;font-size:.9375rem}.display{background:var(--display-bg);color:var(--display-ink);border:1px solid var(--frame);outline:1px solid var(--display-line);outline-offset:-6px;grid-template-columns:minmax(0,1fr) auto;align-items:start;gap:.75rem 2rem;padding:1rem 1.25rem;display:grid}.display-empty{letter-spacing:.02em;color:var(--display-muted);align-self:center;font-size:1.125rem}.readout{grid-template-columns:auto auto;align-content:start;gap:.1rem .9rem;margin:0;font-size:.9375rem;display:grid}.readout dt{color:var(--display-muted)}.readout dd{letter-spacing:.02em;margin:0;font-weight:560}.readout dd.build{max-width:17rem}.display .tag{color:var(--display-muted)}.display-vendor{color:var(--display-muted);font-weight:400}.display-model-none{color:var(--display-muted);letter-spacing:.2em;font-size:3.25rem;font-stretch:75%;line-height:1}.display-blinks{--dot:.5rem;--dot-gap:3px}.display-caption{letter-spacing:.08em;color:var(--display-muted);margin:0 0 .3rem;font-size:.75rem}.display-caption:not(:first-child){margin-top:.75rem}.blink{--cell:calc(5 * var(--dot) + 4 * var(--dot-gap));flex-wrap:wrap;align-items:start;gap:.5rem 1rem;display:inline-flex}.blink-digit{width:var(--cell);flex-direction:column;align-items:center;gap:.35rem;display:inline-flex}.blink-char{font-variant-numeric:tabular-nums;font-size:3.25rem;font-weight:600;font-stretch:75%;line-height:1}.blink-dots{place-content:flex-start center;gap:var(--dot-gap);width:var(--cell);min-height:calc(2 * var(--dot) + var(--dot-gap));flex-wrap:wrap;display:flex}.dot{width:var(--dot);height:var(--dot);background:var(--lamp-active);border-radius:50%}.dot.zero{width:calc(1.4 * var(--dot));height:max(2px, calc(.4 * var(--dot)));margin-top:calc(.3 * var(--dot));border-radius:1px}.blink.small{--dot:.25rem;--dot-gap:2px;gap:.35rem .3rem}.blink.small .blink-char{font-size:1.25rem;font-stretch:85%}.blink.small .blink-digit{gap:.2rem}.blink-group{gap:.3rem;display:inline-flex}.blink-sep{color:var(--display-muted);font-size:1.25rem;line-height:1}.blink-group.hash{flex-wrap:wrap}.buzz{width:var(--cell);height:calc(2 * var(--dot));fill:none;stroke:var(--lamp-active);stroke-width:1.5px;vector-effect:non-scaling-stroke;stroke-linejoin:round}.display .lamp-word{gap:.4rem}@container (width<=34rem){.display{grid-template-columns:1fr;padding:.9rem 1rem}.blink-char{font-size:2.5rem}}.root{container-type:inline-size}@media (prefers-reduced-motion:reduce){.progress-fill{transition:none}}";
// src/widget/element.ts
function Fa(e) {
	return new URL("../../", e).href;
}
var Ia = 700, La = class extends HTMLElement {
	static observedAttributes = [
		"catalog",
		"flasher",
		"host-retry"
	];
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
	adapters;
	opened = null;
	onPlug = (e) => {
		let t = this.nav(), n = e.type === "connect" ? e.device ?? (e.target && e.target !== t.serial ? e.target : null) : null;
		n ? this.keepOnly(n) : e.type === "connect" ? (async () => {
			let e = new Set((this.adapters ?? []).map((e) => e.handle)), t = await ri(this.env()), n = [...t.ports, ...t.usbasps].filter((t) => !e.has(t));
			await (n.length === 1 ? this.keepOnly(n[0]) : this.refreshAdapters());
		})() : this.refreshAdapters();
	};
	shownDevice = !1;
	adapterSig = "";
	constructor() {
		super(), this.shadow = this.attachShadow({ mode: "open" });
		let e = {
			index: () => this.catalog().index(),
			layoutIndex: () => this.catalog().layoutIndex(),
			manifest: (e) => this.catalog().manifest(e),
			hexImage: (e, t) => this.catalog().hexImage(e, t),
			layout: (e, t) => this.catalog().layout(e, t)
		}, t = this;
		this.session = new Rn({
			open: () => this.open(),
			catalog: e,
			get flasherUrl() {
				return t.flasherUrl();
			}
		}), this.adoptStyles(), this.shadow.addEventListener("click", (e) => this.onClick(e)), this.session.onBackup((e) => this.dispatchEvent(new CustomEvent("backup", { detail: e }))), this.session.subscribe((e) => this.onState(e));
	}
	attributeChangedCallback(e) {
		e === "catalog" ? this.catalogSrc = null : this.isConnected && this.render();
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
	flash(e) {
		return this.start(e?.adapter, () => this.session.flash(e));
	}
	retry() {
		return this.start(void 0, () => this.session.retry());
	}
	preload() {
		this.catalog().preload?.().catch(() => void 0);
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
	get adapterSelected() {
		return !!this.adapters?.length;
	}
	base() {
		return this.getAttribute("catalog")?.trim() || Fa(import.meta.url);
	}
	flasherUrl() {
		let e = this.getAttribute("flasher")?.trim();
		if (e) return e;
		try {
			return new URL(this.base(), globalThis.location?.href).href;
		} catch {
			return this.base();
		}
	}
	catalog() {
		let e = this.base();
		return this.catalogSrc && this.catalogBase === e || (this.catalogSrc = fr(e), this.catalogBase = e), this.catalogSrc;
	}
	nav() {
		return globalThis.navigator ?? {};
	}
	apis() {
		let e = this.nav();
		return {
			serial: !!Na(e),
			usb: !!e.usb,
			android: Oa(e)
		};
	}
	start(e, t) {
		return this.session.busy || (this.activated = !!this.nav().userActivation?.isActive, this.hint = e === "updi" || e === "usbasp" ? e : null), t();
	}
	env() {
		let e = this.nav();
		return {
			serial: Na(e),
			usb: e.usb ?? null,
			platform: e.platform
		};
	}
	async open() {
		let e = this.env(), t = Oa(this.nav());
		if (!e.serial && !e.usb) throw new K("unsupported-browser", t ? Bi : zi);
		let n = this.activated, r = this.preferred, i = this.hint;
		if (this.activated = !1, this.preferred = null, this.hint = null, r) return this.track(ui(r, e), e);
		if (i && !(i === "updi" ? e.serial : e.usb)) throw new K("unsupported-browser", i === "usbasp" ? "This browser has no WebUSB, which a USBasp (ISP lights) needs. Use Chrome or Edge." : t ? "This browser has no WebUSB, which a UPDI adapter needs on Android. Use Chrome." : "This browser has no Web Serial, which a UPDI adapter needs. Use Chrome, Edge or a recent Firefox.");
		if (ii(await ri(e))) return this.track(ui("auto", e), e);
		let a = i ?? (e.serial && e.usb ? null : e.serial ? "updi" : "usbasp");
		if (n && a) try {
			return await this.track(ui(a, e), e);
		} catch (e) {
			if (e.name !== "SecurityError") throw e;
		}
		return this.track(ui(await this.connectKey(), e), e);
	}
	async track(e, t) {
		let n = await e;
		return this.opened = t.last?.port ?? t.last?.device ?? null, this.opened ? this.keepOnly(this.opened) : this.refreshAdapters(), n;
	}
	async selectAdapter(e) {
		let t = this.env(), n = !this.adapterSelected, r;
		try {
			if (e === "updi") {
				if (!t.serial) return;
				r = await t.serial.requestPort();
			} else {
				if (!t.usb) return;
				r = await t.usb.requestDevice({ filters: [Rr] });
			}
		} catch {
			return;
		}
		if (this.session.state.device && r !== this.opened && !this.session.busy) {
			if (!n) try {
				await this.session.startOver();
			} catch {}
			this.opened = null;
		}
		await this.keepOnly(r);
	}
	async keepOnly(e) {
		let t = this.env();
		if ((t.serial || t.usb) && !this.session.busy) {
			let n = await ri(t), r = this.session.state.device ? this.opened : null;
			for (let t of [...n.ports, ...n.usbasps]) if (t !== e && t !== r) try {
				await t.forget?.();
			} catch {}
			this.opened !== e && this.opened !== r && (this.opened = null);
		}
		await this.refreshAdapters();
	}
	async refreshAdapters() {
		let e = this.env();
		if (!e.serial && !e.usb) return;
		let t = await ri(e), n = this.session.state, r = mi(t, n.device ? this.opened : null);
		if (n.device && !r.some((e) => e.status === "connected")) {
			let e = n.adapter === "isp" ? "usbasp" : "updi", t = r.filter((t) => t.kind === e);
			t.length === 1 && (t[0].status = "connected");
		}
		let i = r.map((e) => `${e.kind}:${e.chip}:${e.status}`).join("|"), a = i !== this.adapterSig || this.adapters === void 0, o = this.adapters === void 0 ? null : this.adapterSelected;
		this.adapters = r, this.adapterSig = i, a && this.render(), o !== this.adapterSelected && this.dispatchEvent(new CustomEvent("adapter", { detail: { selected: this.adapterSelected } }));
	}
	async forgetAdapter(e) {
		let t = this.adapters?.[e];
		if (t && t.status !== "connected" && !this.session.busy) {
			try {
				await t.handle.forget?.();
			} catch {}
			this.opened === t.handle && (this.opened = null), await this.refreshAdapters();
		}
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
		this.waiting = null, t && (e ? t.resolve(e) : t.reject(new K("no-adapter", "No adapter was chosen.")), this.render());
	}
	isTrusted(e) {
		return e.isTrusted;
	}
	onClick(e) {
		let t = e.target?.closest?.("button[data-action]");
		if (!t || t.disabled) return;
		let n = t.dataset.action;
		if (n?.startsWith("forget-adapter-")) this.forgetAdapter(Number(n.slice(15)));
		else switch (n) {
			case "connect-updi":
			case "connect-usbasp": {
				let e = n === "connect-updi" ? "updi" : "usbasp";
				this.waiting ? this.settleWaiting(e) : this.hasAttribute("select-only") ? this.session.busy || this.selectAdapter(e) : this.session.busy || (this.activated = !0, this.preferred = e, this.session.read().catch(() => void 0));
				return;
			}
			case "connect-cancel":
				this.settleWaiting(null);
				return;
			case "confirm-write":
				this.isTrusted(e) && this.armed && this.session.confirm();
				return;
			case "retry-flash":
				this.session.busy || (this.activated = !0, this.session.retry().catch(() => void 0));
				return;
			case "confirm-cancel":
				this.session.cancel();
				return;
			case "download-backup": {
				let e = this.session.handover();
				if (!e) return;
				yi(e.zipName, e.zip(), "application/zip"), this.session.markZipSaved();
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
			t.replaceSync(Pa), this.shadow.adoptedStyleSheets = [t];
			return;
		} catch {}
		this.styleEl = document.createElement("style"), this.styleEl.textContent = Pa;
	}
	armed = !0;
	armTimer = null;
	onState(e) {
		!!e.device !== this.shownDevice && (this.shownDevice = !!e.device, this.refreshAdapters()), e.phase.name === "confirming" && this.lastPhase !== "confirming" ? this.arm() : e.phase.name !== "confirming" && this.armTimer && (clearTimeout(this.armTimer), this.armTimer = null), this.render();
		let t = e.phase, n = "progress" in t ? t.progress : null, r = `${t.name}:${"section" in t ? t.section : ""}:${"stage" in t ? t.stage : ""}:${n ? `${n.done}/${n.total}` : ""}`;
		(t.name !== this.lastPhase || r !== this.lastProgress) && (this.lastPhase = t.name, this.lastProgress = r, this.dispatchEvent(new CustomEvent("state", { detail: {
			phase: t.name,
			..."section" in t ? { section: t.section } : {},
			..."stage" in t ? { stage: t.stage } : {},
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
		let e = Ia;
		this.armTimer && clearTimeout(this.armTimer), this.armed = !1, this.armTimer = setTimeout(() => {
			this.armTimer = null, this.armed = !0, this.render();
		}, e);
	}
	render() {
		let e = ha({
			state: this.session.state,
			apis: this.apis(),
			waitingForConnect: !!this.waiting,
			busy: this.session.busy,
			armed: this.armed,
			adapters: this.adapters,
			selectOnly: this.hasAttribute("select-only"),
			hostRetry: this.hasAttribute("host-retry"),
			host: location.hostname,
			flasherUrl: this.flasherUrl()
		}).html;
		this.shadow.innerHTML = e, this.styleEl && this.shadow.prepend(this.styleEl);
		for (let e of this.shadow.querySelectorAll(".progress-fill[data-width]")) e.style.width = `${e.dataset.width}%`;
	}
	connectedCallback() {
		this.render();
		let e = this.nav();
		for (let t of [e.serial, e.usb]) for (let e of ["connect", "disconnect"]) t?.addEventListener?.(e, this.onPlug);
		this.refreshAdapters();
	}
	disconnectedCallback() {
		queueMicrotask(() => {
			if (this.isConnected) return;
			let e = this.nav();
			for (let t of [e.serial, e.usb]) for (let e of ["connect", "disconnect"]) t?.removeEventListener?.(e, this.onPlug);
			this.settleWaiting(null), this.session.startOver();
		});
	}
};
// src/widget/index.ts
typeof customElements < "u" && !customElements.get("anduril-light") && customElements.define("anduril-light", La);
export { La as AndurilLightElement, K as AndurilLightError, Tn as ERROR_CODES };
