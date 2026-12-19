/* Gig Coach: singing coach. Finds your scale, lists mistakes, shows them on a chart, speaks them, and makes you sing that part again.
   First half is plain maths (tested with coach_test/coach.test.js). Second half is screen and sound; it uses helpers from index.html. */
const CO_STEP = 0.5, CO_TOL = 0.35;
const coD = (a, b) => { let d = (a - b) % 12; if (d > 6) d -= 12; if (d < -6) d += 12; return d; };
const coMed = a => { const b = [...a].sort((x, y) => x - y); return b.length ? b[b.length >> 1] : null; };
/* closest reference note around time bucket i (octave does not matter) */
function coNear(n, i, m, sh) { let best = null; for (let k = i - 1; k <= i + 1; k++) if (n[k]) { const d = coD(m, n[k] + sh); if (!best || Math.abs(d) < Math.abs(best.d)) best = { r: n[k], d }; } return best; }
/* Your scale against the singer's scale: the one constant distance that explains most of your notes. 0 = same scale. */
function coShift(frames, n, base = 0) {
  const h = Array(120).fill(0), rows = []; let tot = 0;
  frames.forEach(([t, m]) => { const r = n[Math.floor(t / CO_STEP)]; if (m === null || !r) return; const d = ((coD(m, r + base) % 12) + 12) % 12; h[Math.round(d * 10) % 120]++; rows.push([d, r]); tot++; });
  if (tot < 150) return 0;
  const sum = c => { let s = 0; for (let k = -3; k <= 3; k++) s += h[(c + k + 120) % 120]; return s; };
  let at = 0, pk = -1, zero = 0; for (let c = 0; c < 120; c++) { const v = sum(c); if (v > pk) { pk = v; at = c; } if (c <= 4 || c >= 116) zero = Math.max(zero, v); }
  if (pk < tot * 0.4 || pk < zero * 1.3) return 0;
  /* one held note can match any scale by luck: ask for at least 3 different notes */
  const near = rows.filter(([d]) => Math.abs(coD(d, at / 10)) <= CO_TOL), pcs = {}; near.forEach(([, r]) => { const p = Math.round(r) % 12; pcs[p] = (pcs[p] || 0) + 1; });
  if (Object.values(pcs).filter(v => v >= near.length * 0.05).length < 3) return 0;
  const s = coD(at / 10 + near.reduce((a, [d]) => a + coD(d, at / 10), 0) / near.length, 0);
  return Math.abs(s) < 0.75 ? 0 : Math.round(s * 10) / 10;
}
function coScore(frames, n, sh, seg = 10) {
  const o = { ok: 0, tot: 0, hi: 0, lo: 0, seg: {} };
  frames.forEach(([t, m]) => { if (m === null) return; const b = coNear(n, Math.floor(t / CO_STEP), m, sh); if (!b) return; const q = o.seg[Math.floor(t / seg)] = o.seg[Math.floor(t / seg)] || [0, 0]; o.tot++; q[1]++; if (Math.abs(b.d) <= CO_TOL) { o.ok++; q[0]++; } else if (b.d > 0) o.hi++; else o.lo++; });
  return o;
}
/* Talking is not singing. In talk the pitch never rests on a note. Frames come 25 a second.
   A frame is "held" when the notes 0.1 s around it stay inside one half step. A 2-second stretch where under 1 in 5 heard frames is held counts as talk.
   Measured on 2 speech and 4 singing recordings: 71 to 100% of talk stretches found, 0 to 10% of singing stretches lost. Returns 1 for each talk frame. */
function coTalk(frames) {
  const n = frames.length, held = new Uint8Array(n), out = new Uint8Array(n);
  for (let i = 0; i < n; i++) { if (frames[i][1] === null) continue; let lo = 1e9, hi = -1e9, c = 0; for (let k = Math.max(0, i - 2); k <= Math.min(n - 1, i + 2); k++) { const m = frames[k][1]; if (m === null) continue; c++; if (m < lo) lo = m; if (m > hi) hi = m; } if (c >= 4 && hi - lo <= 1) held[i] = 1; }
  for (let s = 0; s < n; s += 25) { const e = Math.min(n, s + 50); let v = 0, h = 0; for (let i = s; i < e; i++) if (frames[i][1] !== null) { v++; h += held[i]; } if (v >= 8 && h < v * 0.2) for (let i = s; i < e; i++) out[i] = 1; }
  return out;
}
/* same frames, with talk made silent */
const coSing = frames => { const k = coTalk(frames); return frames.map((f, i) => k[i] ? [f[0], null] : f); };
/* note line without octave jumps */
function coUnwrap(r) { let p = null; return r.map(x => { if (!x) return null; if (p !== null) x = p + coD(x, p); p = x; return Math.round(x * 10) / 10; }); }
/* keep only the last time you sang each part (you may have jumped back) */
function coLast(frames) {
  let pass = 0, pt = -1; const top = {}, a = frames.map(([t, m]) => { if (t < pt - 1) pass++; pt = t; const i = Math.floor(t / CO_STEP); top[i] = Math.max(top[i] || 0, pass); return [t, m, i, pass]; });
  return a.filter(x => x[3] === top[x[2]]).sort((x, y) => x[0] - y[0]);
}
function coParts(n) {
  const out = []; let s = null, gap = 0;
  const cut = (a, b) => { while (b - a > 12) { out.push([a, a + 10]); a += 10; } if (b - a >= 2) out.push([a, b]); };
  for (let i = 0; i <= n.length; i++) { if (i < n.length && n[i]) { if (s === null) s = i; gap = 0; } else if (s !== null && (++gap >= 2 || i >= n.length)) { cut(s, i - gap + 1); s = null; gap = 0; } }
  return out;
}
/* list of mistakes, worst first. free = no fixed melody (song with guitar): only wrong notes count, not timing */
function coFind(frames, n, sh, free) {
  const fr = coLast(frames), by = {}; fr.forEach(x => (by[x[2]] = by[x[2]] || []).push(x)); const out = [];
  coParts(n).forEach(([a, b]) => {
    const f = []; let all = 0; for (let i = a; i < b; i++) (by[i] || []).forEach(x => { all++; if (x[1] !== null) f.push(x); });
    if (f.length < 25 || f.length < all * 0.35) return;
    const dev = f.map(x => ({ t: x[0], d: coNear(n, x[2], x[1], sh), i: x[2] })).filter(x => x.d).map(x => ({ t: x.t, i: x.i, d: x.d.d, r: x.d.r }));
    if (dev.length < 25) return;
    const bad = dev.filter(x => Math.abs(x.d) > CO_TOL), acc = Math.round((1 - bad.length / dev.length) * 100); if (acc >= 65 || bad.length < 20) return;
    const hi = bad.filter(x => x.d > 0).length, lo = bad.length - hi, c = coMed(bad.map(x => Math.abs(x.d))), mid = (a + b) / 2;
    const part = q => { const z = dev.filter(q); return z.length ? z.filter(x => Math.abs(x.d) <= CO_TOL).length / z.length : 0; };
    const ws = {}; bad.forEach(x => { const k = Math.round(x.r); ws[k] = (ws[k] || 0) + 1; }); const worst = +Object.keys(ws).sort((x, y) => ws[y] - ws[x])[0];
    let kind = null, late = 0;
    if (!free) { let bl = acc / 100; [-1.5, -1.25, -1, -0.75, 0.75, 1, 1.25, 1.5].forEach(l => { let ok = 0, tt = 0; f.forEach(x => { const q = coNear(n, Math.floor((x[0] - l) / CO_STEP), x[1], sh); if (!q) return; tt++; if (Math.abs(q.d) <= CO_TOL) ok++; }); const v = tt >= f.length * 0.6 ? ok / tt : 0; if (v > bl + 0.05) { bl = v; late = l; } }); if (bl >= 0.75 && bl - acc / 100 >= 0.25) kind = late > 0 ? "late" : "early"; else late = 0; }
    if (!kind) {
      const buck = []; for (let i = a; i < b; i++) { const q = dev.filter(x => x.i === i).map(x => x.d); if (q.length >= 4) { const m = q.reduce((x, y) => x + y, 0) / q.length; buck.push(Math.sqrt(q.reduce((x, y) => x + (y - m) * (y - m), 0) / q.length)); } }
      const shake = buck.length ? coMed(buck) : 0;
      if (part(x => x.i < mid) >= 0.7 && part(x => x.i >= mid) < 0.5 && lo > hi * 2 && c < 1.5) kind = "drop";
      else if (c >= 2.5) kind = "other"; else if (lo > hi * 2) kind = "low"; else if (hi > lo * 2) kind = "high"; else kind = shake > 0.55 ? "shaky" : "other";
    }
    const r = coUnwrap(n.slice(a, b)), u = []; for (let k = 0; k < (b - a) * 5; k++) { const t0 = a * CO_STEP + k * 0.1, q = dev.filter(x => x.t >= t0 && x.t < t0 + 0.1); if (!q.length) { u.push(null); continue; } const x = q[q.length >> 1], base = r[Math.min(r.length - 1, Math.floor(k / 5))] ?? r.find(v => v !== null), ref = base + coD(x.r, base); u.push(Math.round((ref + coMed(q.map(z => z.d))) * 10) / 10); }
    out.push({ a: a * CO_STEP, b: b * CO_STEP, kind, c: Math.round(c * 100), late: late ? Math.abs(late) + 0.5 : 0, acc, worst, w: bad.length, r, u });
  });
  return out.sort((x, y) => y.w - x.w);
}
/* learned notes of one part turned into a clean phrase you can sing, inside your comfortable range */
function coPhrase(r, sh, lo = 47, hi = 60) {
  let v = r.map(x => x ? x + sh : null); const on = v.filter(x => x !== null); if (!on.length) return [];
  const s = on.reduce((a, x) => a + Math.sin(2 * Math.PI * x), 0), c = on.reduce((a, x) => a + Math.cos(2 * Math.PI * x), 0), fr = Math.atan2(s, c) / (2 * Math.PI);
  v = v.map(x => x === null ? null : Math.round(x - fr)); v = v.map((x, i) => x !== null && v[i - 1] !== null && v[i - 1] !== undefined && v[i - 1] === v[i + 1] ? v[i - 1] : x);
  const out = []; v.forEach(x => { const l = out[out.length - 1]; if (l && l.m === x) l.d += CO_STEP; else out.push({ m: x, d: CO_STEP }); });
  while (out.length && out[0].m === null) out.shift(); while (out.length && out[out.length - 1].m === null) out.pop();
  for (let i = 1; i < out.length; i++) if (out[i].m !== null) { let p = i - 1; while (out[p].m === null) p--; out[i].m = out[p].m + Math.round(coD(out[i].m, out[p].m)); }
  const ms = out.filter(x => x.m !== null).map(x => x.m), top = Math.max(...ms), bot = Math.min(...ms); let best = 0, bv = 1e9;
  for (let o = -60; o <= 60; o += 12) { const e = Math.max(0, top + o - hi) * 2 + Math.max(0, lo - bot - o) * 2 + Math.abs((top + bot) / 2 + o - 54) * 0.1; if (e < bv) { bv = e; best = o; } }
  out.forEach(x => { if (x.m !== null) x.m += best; }); return out;
}
/* score one repeat after the teacher. frames = [seconds from your turn, midi or null] */
function coJudge(notes, frames, maxLag = 1.2) {
  let t = 0; const ns = []; notes.forEach(x => { if (x.m !== null) ns.push({ m: x.m, s: t, e: t + x.d }); t += x.d; }); let best = null;
  for (let l = 0; l <= maxLag + 0.001; l += 0.05) {
    let num = 0, den = 0; const per = ns.map(x => { const d = x.e - x.s, q = frames.filter(f => f[0] >= x.s + l + Math.min(0.12, d * 0.25) && f[0] < x.e + l), v = q.filter(f => f[1] !== null).map(f => coD(f[1], x.m)), tol = d < 0.3 ? 0.5 : CO_TOL, heard = q.length > 0 && v.length >= Math.max(1, q.length * 0.3), ok = heard ? v.filter(z => Math.abs(z) <= tol).length / v.length : 0; num += ok * d; den += d; return { m: x.m, heard, ok, d: heard ? coMed(v) : null }; });
    const sc = den ? num / den : 0; if (!best || sc > best.sc + 0.02) best = { sc, per, lag: l };
  }
  return { score: Math.round(best.sc * 100), per: best.per, lag: Math.round(best.lag * 100) / 100 };
}
const coSize = c => c < 60 ? "a little" : c < 150 ? "half a step" : c < 250 ? "one full step" : "far";
const coClock = t => Math.floor(t / 60) + ":" + String(Math.floor(t % 60)).padStart(2, "0");
const coSpoken = t => { const m = Math.floor(t / 60), s = Math.floor(t % 60); return (m ? m + (m > 1 ? " minutes " : " minute ") : "") + (s || !m ? s + " seconds" : ""); };
const CO_N = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"], coName = m => CO_N[((Math.round(m) % 12) + 12) % 12];
const coVoiceName = s => s.replace(/([A-G])♯/g, "$1 sharp");
function coWhat(f) {
  const w = f.lab || coName(f.worst + (f.sh || 0)), s = coSize(f.c);
  return { low: `You sang ${s} too low. Hardest note: ${w}.`, high: `You sang ${s} too high. Hardest note: ${w}.`, drop: `You started right, then your note fell ${s}. Hardest note: ${w}.`, late: `Right notes, but you came in about ${f.late} seconds late.`, early: `Right notes, but you came in about ${f.late} seconds early.`, shaky: `Your voice was moving around the note, not staying on it. Hardest note: ${w}.`, other: `You sang different notes here. Hardest note: ${w}.` }[f.kind];
}
const CO_TIP = { low: "Think the note higher before you start. Keep breath moving. Do not push.", high: "Sing softer and relax. Let the note sit down.", drop: "Keep the same breath till the end of the note.", late: "Breathe earlier, so you are ready before the line starts.", early: "Wait. Listen to one beat first, then start.", shaky: "Sing it slow and plain on one sound: aa.", other: "Listen first. Then sing it slowly with me." };
/* ---- teacher class: phrases ---- */
const coRnd = seed => () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
function coClass(saM, th, lv, seed) {
  const R = coRnd(seed), m = d => saM + th[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7), pick = a => a[Math.floor(R() * a.length)], out = [];
  const walk = (len, top) => { let d = pick([0, 2, 4]); const a = [d]; while (a.length < len) { const s = pick([1, 1, 1, -1, -1, 2, -2]); if (d + s < 0 || d + s > top) continue; d += s; a.push(d); } return a; };
  const L = k => Math.min(6, Math.floor((lv[k] || 0) / 4)), add = (k, notes, o) => out.push(Object.assign({ k, notes }, o));
  [0, pick([2, 4])].forEach(d => add("long", [{ m: m(d), d: 6 + L("long") }], {}));
  for (let i = 0; i < 4; i++) add("sargam", walk(Math.min(8, 3 + L("sargam") + (i > 1 ? 1 : 0)), Math.min(7, 4 + L("sargam"))).map(d => ({ m: m(d), d: 0.8 })), {});
  { const b = pick([0, 1, 2, 3]), n = L("meru") >= 2 ? 4 : 3, set = [...Array(n)].map((_, i) => b + i), P = a => a.length < 2 ? [a] : a.flatMap((x, i) => P([...a.slice(0, i), ...a.slice(i + 1)]).map(q => [x, ...q])), all = P(set).sort(() => R() - 0.5); for (let i = 0; i < 3; i++) add("meru", [...all[i * 2], ...all[i * 2 + 1]].map(d => ({ m: m(d), d: 0.6 })), {}); }
  for (let i = 0; i < 3; i++) { const b = i, sp = Math.max(0.16, 0.45 - L("taan") * 0.05), a = [0, 1, 2, 3, 4, 3, 2, 1].map(x => x + b); if (b) a.push(b - 1); else a.push(0); add("taan", a.map((d, j) => ({ m: m(d), d: j === a.length - 1 ? sp * 2 : sp })), {}); }
  for (let i = 0; i < 3; i++) { const bd = Math.max(0.42, 0.62 - L("qawwali") * 0.03), a = walk(5, 7); add("qawwali", [...a.map(d => ({ m: m(d), d: bd })), { m: m(a[4] > 2 ? 2 : 1), d: bd }, { m: m(0), d: bd * 2 }], { bd }); }
  return out;
}
/* finds the exercises inside a lesson video from its learned notes: a short pattern that comes back 3 or more times, moved up or down */
function coPatterns(n) {
  const ns = []; n.forEach((x, i) => { if (!x) return; const m = Math.round(x), l = ns[ns.length - 1]; if (l && l.m === m && l.e === i) l.e++; else ns.push({ m, s: i, e: i + 1 }); });
  /* the piano bass note between two rounds is far below the voice line: it marks where a round starts */
  const groups = []; let g = null; ns.forEach((x, k) => { const near = ns.slice(Math.max(0, k - 6), k + 7).map(y => y.m).sort((a, b) => a - b), up = near[Math.floor(near.length * 0.6)], bass = x.m <= up - 13, gap = g && x.s - g[g.length - 1].e >= 2; if (bass || gap) g = null; if (bass) return; if (!g) groups.push(g = []); g.push(x); });
  const by = {}; groups.forEach(q => { if (q.length > 14 || q.some((x, i) => i && Math.abs(x.m - q[i - 1].m) > 12)) return; const len = q[q.length - 1].e - q[0].s; if (q.length < 3 && !(q.length === 1 && len >= 5)) return; if (len > 24) return; const key = q.map(x => x.m - q[0].m).join(","); (by[key] = by[key] || []).push(q); });
  return Object.keys(by).filter(k => new Set(by[k].map(q => q[0].m)).size >= 3).map(k => { const L = by[k], iv = k.split(",").map(Number), d = iv.map((_, i) => coMed(L.map(q => (i + 1 < q.length ? q[i + 1].s : q[i].e) - q[i].s)) * CO_STEP); return { iv, d, n: L.length, at: L[0][0].s * CO_STEP, end: (L[0][L[0].length - 1].e + 1) * CO_STEP, up: L[L.length - 1][0].m >= L[0][0].m }; }).filter(p => Math.max(...p.iv) - Math.min(...p.iv) <= 13).sort((a, b) => a.at - b.at);
}
/* one exercise in your own range, one half step higher each round */
function coKeys(p, lo = 47, hi = 60, max = 3) { const bot = Math.min(...p.iv), top = Math.max(...p.iv), a = lo - bot, b = hi - top, mid = Math.max(a, Math.min(b - max + 1, Math.round((a + b) / 2) - 1)), out = []; for (let k = mid; k <= b && out.length < max; k++) out.push(p.iv.map((x, i) => ({ m: k + x, d: p.d[i] }))); return out; }
if (typeof module !== "undefined") module.exports = { coTalk, coSing, coPatterns, coKeys, coD, coShift, coScore, coFind, coPhrase, coJudge, coWhat, coClass, coParts };

/* ================= screen, voice and sound (browser only) ================= */
let co = null, coRunIds = [];
const coFirst = () => ((S && S.name) || "").trim().split(/\s+/)[0] || "";
/* speaks with a voice stored on this device only, so nothing is sent out */
function coVoice() { try { const v = speechSynthesis.getVoices().filter(x => x.localService); return v.find(x => /en[-_]IN/i.test(x.lang)) || v.find(x => /^en/i.test(x.lang)) || null; } catch (e) { return null; } }
function coSay(text, force) {
  return new Promise(res => {
    const v = window.speechSynthesis && (force || S.say !== false) ? coVoice() : null; if (!v) { setTimeout(res, 900); return; }
    speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(coVoiceName(text)); u.voice = v; u.lang = v.lang; u.rate = 1; let done = false; const end = () => { if (!done) { done = true; clearTimeout(k); res(); } }, k = setTimeout(end, 1500 + text.length * 95); u.onend = end; u.onerror = end; speechSynthesis.speak(u);
  });
}
try { speechSynthesis.getVoices(); } catch (e) {}
const coHush = () => { try { speechSynthesis.cancel(); } catch (e) {} };
const coFixes = d => (S.fix || []).filter(f => f.d === d);
/* save mistakes of one practice. Returns ids, worst first */
function coSave(src, title, list, more) {
  S.fix = S.fix || []; const k = Date.now(), from = addDays(today(), -13);
  const add = list.slice(0, 5).map((f, i) => Object.assign({ id: "f" + k + i + src, d: today(), src, title, fixed: null, tries: 0, sh: 0, at: k }, f, more || {}));
  S.fix = S.fix.filter(f => f.d >= from).concat(add).slice(-80); save(); return add.map(f => f.id);
}
/* shared by lessons and songs with the singer */
function coReview(src, title, vid, frames, n, base) {
  if (!n || !frames.length) return null; frames = coSing(frames); const auto = coShift(frames, n, base), sh = base + auto, sc = coScore(frames, n, sh); coMiss(frames.filter(x => x[1] !== null).map(x => coNear(n, Math.floor(x[0] / CO_STEP), x[1], sh)).filter(Boolean).map(x => x.d));
  return { auto, sc, ids: coSave(src, title, coFind(frames, n, sh), { vid, sh: Math.round(sh * 10) / 10 }) };
}
/* while you sing: find your scale again every 3 seconds and recount if it changed */
function coRe(x, n, base) { const a = coShift(x.tr, n, base); if (Math.abs(a - x.auto) < 0.3) return; x.auto = a; Object.assign(x, coScore(x.tr, n, base + a)); }
const coTop = ids => ids.map(id => (S.fix || []).find(f => f.id === id)).filter(Boolean).sort((a, b) => b.w - a.w).slice(0, 5).map(f => f.id);
const coScaleWords = a => !a ? "" : Math.abs(Math.round(a)) + (Math.abs(Math.round(a)) === 1 ? " half step " : " half steps ") + (a > 0 ? "higher" : "lower");
const coScaleLine = a => !a ? "" : `You sang ${coScaleWords(a)} than the singer. That is fine: I checked you in your own scale. `;
function coSongRef(frames, pcs) { const by = {}; frames.forEach(([t, m]) => { if (m !== null) (by[Math.floor(t / CO_STEP)] = by[Math.floor(t / CO_STEP)] || []).push(m); }); const n = []; Object.keys(by).forEach(k => { if (by[k].length < 3) return; const m = coMed(by[k]); let b = null; pcs.forEach(p => { const x = m - coD(m, p); if (b === null || Math.abs(m - x) < Math.abs(m - b)) b = x; }); n[+k] = b; }); for (let i = 0; i < n.length; i++) if (n[i] === undefined) n[i] = null; return n; }

/* chart: thick bars = right notes, line = your voice. Green = right, red = wrong */
function coChart(o) {
  const W = 640, H = o.h || 170, L = 8, B = 20, T = Math.max(0.5, o.T), vals = [...o.bars.map(b => b.m), ...o.u.filter(p => p[1] !== null).map(p => p[1])]; if (!vals.length) return "";
  const bm = o.bars.length ? o.bars.map(b => b.m) : vals, lo = Math.max(Math.min(...vals), Math.min(...bm) - 4) - 1.3, hi = Math.min(Math.max(...vals), Math.max(...bm) + 4) + 1.6, x = t => L + t / T * (W - 2 * L), y = m => 6 + (hi - Math.max(lo, Math.min(hi, m))) / (hi - lo) * (H - B - 6);
  let s = `<svg viewBox="0 0 ${W} ${H}" class="w-full block rounded-lg bg-pit" role="img" aria-label="Right notes and your voice">`;
  o.bars.forEach(b => { const h = Math.max(6, y(b.m - 0.35) - y(b.m + 0.35)), w = Math.max(3, x(b.e) - x(b.s) - 2); s += `<rect x="${x(b.s).toFixed(1)}" y="${(y(b.m) - h / 2).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="3" style="fill:rgb(var(--c-accent) / .28)"/>`; if (b.lab && w > 14) s += `<text x="${(x(b.s) + w / 2).toFixed(1)}" y="${(y(b.m) - h / 2 - 4).toFixed(1)}" text-anchor="middle" font-size="13" font-weight="600" style="fill:rgb(var(--c-ink))">${b.lab}</text>`; });
  let d = "", c = null, pv = null; const put = () => { if (d) s += `<path d="${d}" fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" style="stroke:var(--${c})"/>`; d = ""; };
  o.u.forEach(p => { if (p[1] === null) { put(); pv = null; return; } const b = o.bars.filter(q => p[0] >= q.s - (o.slack || 0) && p[0] <= q.e + (o.slack || 0)), k = b.length ? (b.some(q => Math.abs(p[1] - q.m) <= CO_TOL) ? "good" : "bad") : (c || "good"), q = x(p[0]).toFixed(1) + " " + y(p[1]).toFixed(1); if (k !== c || !pv) { put(); d = pv ? "M" + pv + "L" + q : "M" + q + "l0.1 0"; c = k; } else d += "L" + q; pv = q; }); put();
  if (o.now !== undefined) s += `<line x1="${x(o.now)}" x2="${x(o.now)}" y1="4" y2="${H - B}" stroke-width="2" style="stroke:rgb(var(--c-ink) / .4)"/>`;
  return s + `<text x="${L}" y="${H - 5}" font-size="12" style="fill:rgb(var(--c-dim))">${o.from || ""}</text><text x="${W - L}" y="${H - 5}" text-anchor="end" font-size="12" style="fill:rgb(var(--c-dim))">${o.to || ""}</text></svg>`;
}
const coSw = m => HI[(((Math.round(m) - sa()) % 12) + 12) % 12];
function coFixChart(f) {
  const st = f.st || CO_STEP, us = f.us || 0.1, bars = []; f.r.forEach((m, i) => { if (m === null) return; const l = bars[bars.length - 1]; if (l && !f.st && Math.abs(l.e - i * st) < 0.01 && Math.abs(l.m - m) <= 0.5) { l.e += st; return; } bars.push({ m, s: i * st, e: (i + 1) * st }); });
  bars.forEach(b => b.lab = f.src === "riyaz" ? coSw(b.m) : coName(b.m + (f.sh || 0)));
  return coChart({ bars, u: f.u.map((m, k) => [k * us + us / 2, m]), T: f.r.length * st, slack: f.st ? 0 : 0.5, from: f.st ? "" : coClock(f.a), to: f.st ? "" : coClock(f.b) });
}
/* your own saved words and chords near that moment of the recording */
function coLines(f) { const s = f.song && S.songs.find(x => x.id === f.song); if (!s || f.pos === undefined || f.pos === null || !(s.sheet || "").trim()) return ""; const l = s.sheet.split("\n"), i = Math.floor(f.pos * l.length), part = l.slice(Math.max(0, i - 2), i + 3).join("\n"); return part.trim() ? `<div class="mt-2"><div class="dim text-xs">About here in your song sheet</div><div class="drill !max-h-none !text-[15px]">${sheetHTML(part, s.keyShift || 0, s.simple !== false)}</div></div>` : ""; }
function coCard(f, i) {
  return `<div class="py-3 border-t border-line"><div class="row justify-between"><b>${i + 1}. ${f.st ? esc(f.title) : esc(f.title) + " · " + coClock(f.a) + " to " + coClock(f.b)}</b>${f.fixed ? `<span class="good font-semibold text-[13px]">✓ Fixed ${f.fixed}%</span>` : `<span class="bad font-semibold text-[13px]">${f.acc}% right</span>`}</div>
    <div class="mt-0.5">${esc(coWhat(f))}</div><div class="dim text-[13px] mb-2">${CO_TIP[f.kind]}</div>${coFixChart(f)}${coLines(f)}
    <div class="row mt-2"><button class="btn sm primary" onclick="coFix('${f.id}')">Do it with me</button><button class="btn sm" onclick="coSayFix('${f.id}')">Speak</button>${f.vid ? `<button class="btn sm" onclick="coHearVid('${f.id}')">Hear the singer</button>` : ""}</div><div id="cv_${f.id}"></div></div>`;
}
function coList(ids, title) {
  const L = ids.map(id => (S.fix || []).find(f => f.id === id)).filter(Boolean); if (!L.length) return ""; const open = L.filter(f => !f.fixed);
  return `<div class="mt-4"><div class="row justify-between mb-1"><h2 class="m-0">${title || "Your mistakes"}</h2>${open.length > 1 ? `<button class="btn primary" onclick="coFix('${open.map(f => f.id).join(",")}')">Fix all ${open.length} with me</button>` : ""}</div>
    <div class="dim text-xs mb-2">Bars = right notes, in your scale. Line = your voice: green is right, red is wrong.</div>${L.map(coCard).join("")}</div>`;
}
window.coSayFix = id => { const f = S.fix.find(x => x.id === id); if (f) coSay(coSentence(f), true); };
const coSentence = f => (f.st ? f.title + ". " : `At ${coSpoken(f.a)}. `) + coWhat(f) + " " + CO_TIP[f.kind];
window.coHearVid = id => {
  const f = S.fix.find(x => x.id === id), b = el("cv_" + id); if (!f || !b || !window.YT || !YT.Player) { toast("Video is not ready. Check internet."); return; }
  try { if (sv && sv.t0) sv.player.pauseVideo(); } catch (e) {} b.innerHTML = '<div class="aspect-video max-h-[220px] mt-2"><div></div></div>';
  new YT.Player(b.querySelector("div > div"), { videoId: f.vid, width: "100%", height: "100%", playerVars: { start: Math.floor(f.a), end: Math.ceil(f.b) + 1, autoplay: 1, rel: 0, playsinline: 1 } });
};
/* spoken summary right after practice */
function coTell(score, ids, line) {
  const L = ids.map(id => (S.fix || []).find(f => f.id === id)).filter(Boolean), n = coFirst(); if (score === null && !L.length) return;
  coSay((n ? n + ". " : "") + (score === null ? "" : score + " percent right. ") + (line || "") + (L.length ? `${L.length === 1 ? "One part" : L.length + " parts"} to do again. ` + L.slice(0, 3).map((f, i) => ["First. ", "Second. ", "Third. "][i] + (f.st ? f.title + ". " : `At ${coSpoken(f.a)}. `) + coWhat(f)).join(" ") + " Press fix with me, and we do it together." : ""));
}
/* end of day */
function coDayText() {
  const d = today(), a = dayAcc(d), L = coFixes(d), left = L.filter(f => !f.fixed).sort((x, y) => y.w - x.w), n = coFirst();
  return (n ? n + ", " : "") + `today you practised ${dayMin(d)} minutes. ` + (a === null ? "" : `Accuracy ${a} percent. `) + (L.length ? `You made ${L.length} main ${L.length === 1 ? "mistake" : "mistakes"} and fixed ${L.length - left.length}. ` : "") + left.slice(0, 3).map(f => `In ${f.title}, ` + (f.st ? "" : `at ${coSpoken(f.a)}, `) + coWhat(f)).join(" ") + (left.length ? " Do these again with me before you stop." : "");
}
window.coSayDay = () => coSay(coDayText(), true);
function coDay() {
  const d = today(), L = coFixes(d).sort((x, y) => (x.fixed ? 1 : 0) - (y.fixed ? 1 : 0) || y.w - x.w), wk = (S.fix || []).filter(f => f.d >= addDays(d, -6)), cnt = {}; wk.forEach(f => cnt[f.kind] = (cnt[f.kind] || 0) + 1);
  const top = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0], nm = { low: "singing too low", high: "singing too high", drop: "notes falling at the end", late: "coming in late", early: "coming in early", shaky: "shaking notes", other: "singing different notes" };
  return `<div class="card !border-accent"><div class="row justify-between"><h2 class="m-0">Your mistakes today</h2><button class="btn sm" onclick="coSayDay()">Speak my report</button></div>
    ${wk.length >= 4 && cnt[top] >= wk.length * 0.4 ? `<div class="mt-2"><b>Your habit this week: ${nm[top]}</b>, ${cnt[top]} of ${wk.length} mistakes. ${CO_TIP[top]}</div>` : ""}
    ${L.length ? coList(L.slice(0, 8).map(f => f.id), L.filter(f => f.fixed).length + " of " + L.length + " fixed") : '<div class="dim mt-2">No mistakes saved today. They appear after a lesson, riyaz, song or reels practice.</div>'}</div>`;
}

/* ---- do it with me: teacher plays, we sing together, then you alone, scored. Repeats until right ---- */
const CO_STAGE = {
  long: ["1. Long notes", "Hold one note on aa. Keep it straight till the end."],
  sargam: ["2. Sargam by ear", "Listen. Sing the same notes back with their names."],
  meru: ["3. Merukhand", "Same few notes in different orders. Ustad Amir Khan trained like this for years."],
  taan: ["4. Taan", "Fast run on one vowel: aa. Clean first, fast later."],
  qawwali: ["5. Qawwali call and answer", "Lead sings one tabla round. You answer in the next round, on the beat."]
};
window.coFix = ids => { const L = ids.split(",").map(id => S.fix.find(f => f.id === id)).filter(Boolean).map(f => ({ f, title: f.st ? f.title : f.title + " · " + coClock(f.a), tip: CO_TIP[f.kind], notes: f.st ? f.r.filter(m => m !== null).map((m, i) => ({ m, d: (f.ds && f.ds[i]) || 1 })) : coPhrase(f.r, f.sh || 0) })).filter(p => p.notes.length); if (L.length) coOpen(L, "Do it with me", L[0].f.src); };
window.coUstad = () => { const z = S.rz, th = THAAT[z.thaat] || THAAT["Bilawal (all shuddha)"], L = coClass(sa(), th, S.ustad || {}, Math.floor(Date.now() / 1000)).map(p => Object.assign(p, { title: CO_STAGE[p.k][0], tip: CO_STAGE[p.k][1], notes: p.notes })); coOpen(L, "Ustad class", "riyaz", "ustad"); };
async function coOpen(list, title, src, cls) {
  if (co) return; if (rz) rzStop(); try { if (sv && sv.t0) { sv.userPause = true; sv.player.pauseVideo(); } if (ls && ls.t0) lsPlayer.pauseVideo(); } catch (e) {} if (metro) metro_(0); if (typeof bt !== "undefined" && bt) { /* running step clock keeps its own time */ }
  co = { list, title, src, cls, i: 0, tries: 0, slow: 1, best: 0, st: "load", fr: [], live: [], nodes: [], tm: null, t0: Date.now(), res: [], own: !(typeof bt !== "undefined" && bt) }; const me = co;
  el("coach").classList.remove("hidden"); document.body.style.overflow = "hidden"; coPaint();
  await loadSounds(); if (cls === "ustad") await loadTabla(); if (src === "voice") await loadInst("acoustic_grand_piano"); if (!micOn) await micToggle(); if (co !== me) return;
  if (!micOn) { co.st = "nomic"; coPaint(); return; }
  co.paint = setInterval(() => { if (co && (co.st === "you" || co.st === "with" || co.st === "listen")) coLive(); }, 100); coGo("listen", true);
}
const coIsSw = P => P.f ? P.f.src === "riyaz" : co.cls === "ustad", coLab = (P, m) => coIsSw(P) ? SWAR[(((Math.round(m) - sa()) % 12) + 12) % 12] : coName(m);
const coCur = () => co.list[co.i], coNotes = () => coCur().notes.map(x => ({ m: x.m, d: x.d * co.slow })), coLen = n => n.reduce((a, x) => a + x.d, 0);
function coPlay(notes, at, gain) { let t = at; notes.forEach(x => { if (x.m !== null) co.nodes.push(playNote(x.m, x.d * 0.96, t - ac.currentTime, co.src === "voice" && SF.inst.acoustic_grand_piano ? "acoustic_grand_piano" : "reed_organ")); t += x.d; }); }
function coTabla(at, bd) { const tl = TAALS["Keherwa (8)"]; for (let b = 0; b < 8; b++) tl[b].forEach((bol, j) => (BOL[bol] || ["ke"]).forEach(k => hit(k, at + b * bd + j * bd / tl[b].length, b === 0 && j === 0))); }
const coWait = (s, f) => { const me = co; co.tm = setTimeout(() => { if (co === me) f(); }, Math.max(0, s * 1000)); };
async function coGo(st, intro) {
  const me = co, P = coCur(), n = coNotes(), T = coLen(n), bd = P.bd && P.bd * co.slow; co.st = st; co.live = [];
  if (intro && (co.i === 0 || co.list[co.i - 1].title !== P.title)) { co.st = "say"; coPaint(); await coSay((co.i === 0 && coFirst() ? coFirst() + ". " : "") + P.title.replace(/^\d\. /, "").replace(" · ", ", at ") + ". " + P.tip); if (co !== me) return; co.st = st; }
  co.play = ac.currentTime + (st === "you" && !bd ? 0.35 : bd && st === "you" ? Math.max(0, co.beat - ac.currentTime) : 0.4); co.T = T; coPaint();
  if (st !== "you") { coPlay(n, co.play); if (bd) { coTabla(co.play, bd); coTabla(co.play + 8 * bd, bd); co.beat = co.play + 8 * bd; } }
  else co.fr = [];
  const lead = co.play - ac.currentTime;
  if (st === "listen") coWait(lead + (bd ? 8 * bd - 0.05 : T + 0.2), () => coGo(!bd && (!co.cls || co.tries > 0) ? "with" : "you"));
  else if (st === "with") coWait(lead + T + 0.3, () => coGo("you"));
  else coWait(lead + T + (bd ? 0.5 : 1.3), coMark);
}
async function coMark() {
  const me = co, P = coCur(), n = coNotes(), r = coJudge(n, co.fr, P.bd ? 0.5 : 1.2), heard = co.fr.filter(f => f[1] !== null).length;
  /* not heard is a microphone matter, never a wrong try */
  if (heard < 6) { co.quiet = (co.quiet || 0) + 1; co.last = null; co.pass = false; co.st = "say"; const stop = co.quiet >= 3; co.msg = stop ? "I cannot hear you today. This does not count against you. Plug in earphones or move closer, then start again." : "I did not hear you. It does not count. Come a little closer, once more."; coPaint(); await coSay(co.msg); if (co !== me || co.st !== "say") return; if (stop) coEnd(); else coGo("listen"); return; }
  co.quiet = 0; co.last = r; co.tries++; co.best = Math.max(co.best, r.score); co.st = "say"; { const z = r.per.filter(x => x.heard).map(x => x.d); if (z.length) coMiss(z.flatMap(d => Array(25).fill(d))); }
  const bad = r.per.filter(x => x.ok < 0.5).sort((a, b) => a.ok - b.ok)[0], lab = m => coLab(P, m), who = co.src === "voice" ? "Jacobs sings " : co.cls || coIsSw(P) ? "Right note is " : "Singer is on ";
  let msg; const pass = r.score >= 70, out = !pass && co.tries >= 5;
  if (pass) msg = `Right. ${r.score} percent.`; else msg = `${r.score} percent. ` + (bad ? (!bad.heard ? `${who}${lab(bad.m)}. You did not sing it.` : Math.abs(bad.d) >= 0.6 ? `${who}${lab(bad.m)}. You sang ${lab(bad.m + bad.d)}, too ${bad.d > 0 ? "high" : "low"}.` : `Your ${lab(bad.m)} is a little too ${bad.d > 0 ? "high" : "low"}.`) : "Hold each note steady.") + (P.bd && r.lag >= 0.3 ? " You came late. Start on the first beat." : "");
  if (!pass && !out) { if (co.tries === 2 || co.tries === 4) { co.slow = Math.min(1.8, co.slow * 1.3); msg += " Slower now."; } else msg += " Once more."; }
  if (out) msg = `Best was ${co.best} percent. Leave it now. We do it again tomorrow.`; co.msg = msg; co.pass = pass;
  if (pass || out) {
    co.res.push(co.best);
    if (P.f) { const f = S.fix.find(x => x.id === P.f.id); if (f) { f.tries += co.tries; if (pass) f.fixed = r.score; } }
    else if (pass) { if (co.cls === "ustad") { S.ustad = S.ustad || {}; S.ustad[P.k] = (S.ustad[P.k] || 0) + (co.tries === 1 ? 1 : 0.5); } }
    else { let t = 0; const us = 0.125, N = P.notes.filter(x => x.m !== null), u = []; N.forEach(x => { const d = x.d * co.slow; for (let k = 0; k < 8; k++) { const q = co.fr.filter(f => f[1] !== null && f[0] >= r.lag + t + k * d / 8 && f[0] < r.lag + t + (k + 1) * d / 8).map(f => coD(f[1], x.m)); u.push(q.length ? Math.round((x.m + coMed(q)) * 10) / 10 : null); } t += d; });
      const w = bad || r.per[0]; coSave(co.src, P.title.replace(/^\d\. /, ""), [{ st: 1, us, ds: N.map(x => Math.round(x.d * 100) / 100), r: N.map(x => x.m), u, kind: !w.heard || Math.abs(w.d) >= 2.5 ? "other" : w.d > 0 ? "high" : "low", c: Math.round(Math.abs(w.d || 3) * 100), acc: co.best, worst: w.m, lab: lab(w.m), w: 60 }]); }
    save();
  }
  coPaint(); await coSay(msg); if (co !== me || co.st !== "say") return;
  if (pass || out) { if (co.i + 1 >= co.list.length) { coEnd(); return; } co.i++; co.tries = 0; co.best = 0; co.slow = 1; co.msg = ""; co.last = null; coGo("listen", true); } else coGo("listen");
}
function coStop() { if (!co) return; clearTimeout(co.tm); co.nodes.forEach(x => { try { x.stop(); } catch (e) {} }); co.nodes = []; coHush(); }
function coEnd() {
  if (!co) return; coStop(); const c = co, sec = Math.round((Date.now() - c.t0) / 1000), d = today(); clearInterval(c.paint); co = null; document.body.style.overflow = ""; el("coach").classList.add("hidden"); el("coach").innerHTML = "";
  if (c.own && sec >= 10 && c.st !== "nomic") { const x = S.days[d] = S.days[d] || {}; if (c.src === "riyaz") x.rzSec = (x.rzSec || 0) + sec; else { x.t = x.t || {}; x.t[c.src] = (x.t[c.src] || 0) + sec; } }
  if (c.cls && c.res.length >= 3) { const sc = Math.round(c.res.reduce((a, b) => a + b, 0) / c.res.length); if (c.cls === "ustad") S.drills.push({ d, score: sc, lvl: 0, kind: "riyaz", notes: [] }); else { S.lessons = S.lessons || []; S.lessons.push({ d, v: "class", sec, acc: sc, m: 1 }); } save(); const ids = coFixes(d).filter(f => f.at >= c.t0 && !f.fixed).map(f => f.id), p = c.res.filter(v => v >= 70).length; showScore(c.title, sc, `${p} of ${c.res.length} phrases right.`, ids); return; }
  save(); render(); coQueue();
}
window.coClose = () => coEnd();
window.coSkip = () => { if (!co) return; coStop(); if (co.i + 1 >= co.list.length) { coEnd(); return; } co.i++; co.tries = 0; co.best = 0; co.slow = 1; co.msg = ""; co.last = null; coGo("listen", true); };
window.coAgain = () => { if (!co) return; coStop(); if (co.st === "nomic") return; coGo("listen"); };
/* every heard note comes here */
function coHear(m) { if (rz) { rz.tr.push([ac.currentTime - 0.1, m]); if (rz.tr.length > 800) rz.tr.shift(); } if (!co || (co.st !== "you" && co.st !== "with")) return; const t = ac.currentTime - co.play; if (t < 0) return; if (co.st === "you") co.fr.push([t, m]); co.live.push([t, m]); }
function coLive() {
  const e = el("coChart"); if (!e) return; const P = coCur(), n = coNotes(); let t = 0; const bars = []; n.forEach(x => { if (x.m !== null) bars.push({ m: x.m, s: t, e: t + x.d, lab: coIsSw(P) ? coSw(x.m) : coName(x.m) }); t += x.d; });
  const done = co.st === "say" && co.last, lag = done ? co.last.lag : 0.1, src = co.st === "say" ? co.fr : co.live, at = q => bars.find(b => q >= b.s && q < b.e) || bars[bars.length - 1];
  e.innerHTML = coChart({ bars, u: src.map(([q, m]) => { const z = Math.max(0, q - lag); return z > t ? [t, null] : [z, m === null ? null : at(z).m + coD(m, at(z).m)]; }), T: t, h: 220, now: ["listen", "with", "you"].includes(co.st) ? Math.max(0, Math.min(t, ac.currentTime - co.play)) : undefined });
}
function coPaint() {
  const b = el("coach"); if (!co || !b) return; const P = coCur(), st = { load: ["Getting ready", "dim"], nomic: ["Microphone is blocked. Allow it, then open this again.", "bad"], listen: ["Listen", "dim"], with: ["Sing together with me", "text-accent"], you: ["Your turn. Sing alone", "text-accent"], say: [co.msg || "Listen to me", co.msg ? (co.pass ? "good" : "warn") : "dim"] }[co.st];
  b.innerHTML = `<div class="max-w-[760px] mx-auto p-5"><div class="row justify-between"><div><div class="dim text-[13px]">${esc(co.title)} · ${co.i + 1} of ${co.list.length}</div><h2 class="!text-xl m-0">${esc(P.title)}</h2></div><button class="btn" onclick="coClose()">Close</button></div>
    <div class="dim mt-1">${esc(P.tip)}</div><div class="text-[28px] leading-tight font-bold mt-5 min-h-[72px] ${st[1]}" aria-live="polite">${esc(st[0])}</div><div id="coChart" class="mt-2"></div>
    <div class="row mt-4"><button class="btn" onclick="coAgain()">Play again</button><button class="btn" onclick="coSkip()">Skip this</button>${P.vid ? `<button class="btn" onclick="coMentor()">Hear Jacobs</button>` : ""}<span class="dim text-[13px] ml-auto">${co.tries ? "Try " + Math.min(5, co.tries + (co.st === "say" ? 0 : 1)) + " of 5 · best " + co.best + "%" : "70% = right, then next"}${co.slow > 1 ? " · slower" : ""}</span></div></div>`;
  coLive();
}
/* stop the loop and play this exercise from the real video */
window.coMentor = () => { const P = co && coCur(); if (!P || !window.YT || !YT.Player) { toast("Video is not ready. Check internet."); return; } coStop(); clearTimeout(co.tm); co.st = "say"; co.msg = "Listen to Jacobs. Then press Play again."; co.pass = true; co.last = null; coPaint(); const b = document.createElement("div"); b.className = "aspect-video max-h-[300px] mt-4"; b.innerHTML = "<div></div>"; el("coach").firstElementChild.appendChild(b); new YT.Player(b.firstElementChild, { videoId: P.vid, width: "100%", height: "100%", playerVars: { start: Math.max(0, Math.floor(P.at) - 2), end: Math.ceil(P.at + 22), autoplay: 1, rel: 0, playsinline: 1 } }); };
/* ---- Jacobs class: exercises found in his videos, taught like Sa Re Ga ---- */
const coVids = () => { const m = new Map(); ["mix", ...Object.keys(LSETS)].forEach(k => LSETS[k] && LSETS[k].list.forEach(L => { if (!m.has(L[0])) m.set(L[0], L); })); return [...m.values()]; };
let coJc = { k: "", v: [] };
function coJac() { const V = coVids(), k = V.map(L => refKnown(L[0])).join(); if (coJc.k !== k) coJc = { k, v: V.flatMap(L => { const r = refOf(L[0]); return r ? coPatterns(r.n).filter(p => coKeys(p).length).map(p => Object.assign(p, { vid: L[0], name: L[1] })) : []; }) }; return coJc.v; }
window.coJacobs = () => {
  const A = coJac(); if (!A.length) { toast("First press Learn all videos."); return; }
  /* 5 exercises a day, different ones tomorrow, from as many videos as possible */
  const day = Math.floor(Date.parse(today()) / 864e5), vids = [...new Set(A.map(p => p.vid))], pick = []; for (let k = 0; pick.length < Math.min(5, A.length) && k < 60; k++) { const q = A.filter(p => p.vid === vids[(day + k) % vids.length]), p = q[(day + Math.floor(k / vids.length)) % q.length]; if (!pick.includes(p)) pick.push(p); }
  pick.sort((a, b) => Math.max(...a.iv) - Math.max(...b.iv));
  coOpen(pick.flatMap((p, i) => coKeys(p).map(notes => ({ notes, vid: p.vid, at: p.at, title: (i + 1) + ". " + p.name, tip: "Exercise from this video at " + coClock(p.at) + ". Each round goes one half step higher. " + (/hum/i.test(p.name) ? "Hum it." : "Sing it on ah.") }))), "Jacobs class", "voice", "jacobs");
};
function coJacCard() { const A = coJac(), v = new Set(A.map(p => p.vid)).size, all = coVids().length; return `<div class="card !border-accent"><div class="row justify-between"><div class="flex-1 min-w-[220px]"><h2 class="m-0">Jacobs class</h2><div class="dim text-[13px]">${A.length ? `${A.length} exercises found in ${v} of his videos. Piano plays one, you repeat alone. Wrong? We sing it together, slower. Moved to your range.` : "Teach the tool his videos once. Then it takes out the exercises and practises them with you."}${v < all ? ` <span class="dim">Press "Learn all videos" below to add more.</span>` : ""}</div></div>${A.length ? `<button class="btn primary !text-lg !px-6 !py-3" onclick="coJacobs()">Start class</button>` : ""}</div></div>`; }
function coUstadCard() {
  const st = Object.keys(CO_STAGE), u = S.ustad || {}, a = (h, t) => `<a href="${h}" target="_blank" rel="noopener">${t}</a>`;
  return `<div class="card !border-accent"><div class="row justify-between"><div><h2 class="m-0">Ustad class</h2><div class="dim text-[13px]">Teacher plays, you repeat by ear. Wrong? Again, slower. About 10 minutes. It gets harder as you improve.</div></div><button class="btn primary !text-lg !px-6 !py-3" onclick="coUstad()">Start class</button></div>
    <div class="mt-3 grid gap-1 text-[14px]">${st.map(k => `<div><b>${CO_STAGE[k][0]}</b> <span class="dim">${CO_STAGE[k][1]}${u[k] ? " Level " + (1 + Math.min(6, Math.floor(u[k] / 4))) + "." : ""}</span></div>`).join("")}</div>
    <details class="mt-3 text-[13px]"><summary class="cursor-pointer dim">Where this comes from</summary><div class="dim mt-1">Nusrat Fateh Ali Khan learned from his father, then his uncle, voice to voice, with daily riyaz in sargam and taan (${a("https://www.samaschoolofmusic.com/blog/who-was-nusrat-fateh-ali-khan-and-how-did-he-actually-train", "Sama School of Music")}). Merukhand is how Ustad Amir Khan trained (${a("https://en.wikipedia.org/wiki/Merukhand", "Wikipedia")}). In qawwali the party answers the lead singer over harmonium and tabla (${a("https://www.nybooks.com/online/2025/06/16/our-nusrat-fateh-ali-khan/", "New York Review of Books")}). No source found gives Nusrat's exact daily exercises. The order, lengths and phrases here are made by this tool. They are not his words.</div></details></div>`;
}

/* ---- next song plays by itself: at once when you sang well, after the fixes when you did not ---- */
let coNextT = 0;
function coQueue(id, wait) {
  if (!resCard || view !== "reel") return; clearTimeout(coNextT); const R = S.reels || [];
  if (id) { const i = R.findIndex(x => x.id === id), n = R[(i + 1) % R.length]; if (!n || n.id === id) return; resCard.next = { id: n.id, title: n.title, on: !wait }; }
  else if (resCard.next) resCard.next.on = !(resCard.fixes || []).some(k => { const f = S.fix.find(x => x.id === k); return f && !f.fixed && !f.tries; });
  if (!resCard.next) return; if (resCard.next.on) coNextT = setTimeout(() => { if (resCard && resCard.next && !co) reelOpen(resCard.next.id); }, 10000); render();
}
window.coStay = () => { clearTimeout(coNextT); if (resCard && resCard.next) resCard.next.on = false; render(); };
function coNextHTML() { const n = resCard && resCard.next; return n ? `<div class="row mt-3"><button class="btn primary" onclick="reelOpen('${n.id}')">Play next: ${esc(n.title)}</button>${n.on ? `<span class="dim text-[13px]">Starts by itself in 10 seconds.</span><button class="btn sm" onclick="coStay()">Stay here</button>` : `<span class="dim text-[13px]">Plays by itself after you do the parts below.</span>`}</div>` : ""; }

/* ---- live: how you are singing right now, against the right notes ---- */
const coAvg = a => a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : null;
/* earlier scores of the same thing, oldest first */
function coPast() {
  if (view === "lesson") { const id = LESSONS[lsIdx()][0], a = (S.lessons || []).filter(x => x.v === id); return refOf(id) ? a.filter(x => x.m && x.acc !== null).map(x => x.acc) : a.filter(x => x.st !== undefined).map(x => x.st); }
  if (view === "reel") { const r = reel(); return ((r && r.plays) || []).map(p => p.acc).filter(x => x !== null && x !== undefined); }
  if (view === "riyaz") return S.drills.filter(x => x.kind === "riyaz").map(x => x.score);
  if (view === "song") { const g = cur(); return ((g && g.plays) || []).map(p => p.key).filter(x => x !== null && x !== undefined); }
  return [];
}
function coNowData() {
  const back = 6, ahead = 2; let t = null, bars = [], tr = [], now = null, all = null, u = [], lab = coName;
  const st = view === "lesson" ? ls : view === "reel" ? sv : null;
  if (st && st.tr.length) {
    const rf = view === "lesson" ? refOf(LESSONS[ls.i][0]) : sref(sv.vid), sh = (view === "reel" ? (reel() || {}).keyShift || 0 : 0) + st.auto; t = (view === "lesson" ? lsTime() : svTime()) ?? st.tr[st.tr.length - 1][0];
    tr = st.tr.slice(-170).filter(x => x[0] > t - back && x[0] <= t + 0.2);
    if (rf) {
      const i0 = Math.max(0, Math.floor((t - back) / CO_STEP)), r = coUnwrap(rf.n.slice(i0, Math.ceil((t + ahead) / CO_STEP) + 1));
      r.forEach((m, k) => { if (m === null) return; const s = (i0 + k) * CO_STEP, l = bars[bars.length - 1]; if (l && l.e === s && Math.abs(l.m - m) <= 0.5) l.e += CO_STEP; else bars.push({ m, s, e: s + CO_STEP }); });
      u = tr.map(([q, m]) => { if (m === null) return [q, null]; const k = Math.floor(q / CO_STEP), b = coNear(rf.n, k, m, sh); if (!b) return [q, null]; const base = r[k - i0] ?? r.find(v => v !== null) ?? b.r; return [q, base + coD(b.r, base) + b.d]; });
      lab = m => coName(m + sh); const z = coScore(st.tr.slice(-500), rf.n, sh); now = z.tot >= 25 ? Math.round(z.ok / z.tot * 100) : null; all = st.tot >= 25 ? Math.round(st.ok / st.tot * 100) : null;
    } else if (view === "lesson") { const f = []; let n = 0, k = 0; st.frames.slice(-162).forEach(m => { f.push(m); const z = lsSteady(f); if (z !== null) { n++; if (z) k++; } }); now = n >= 25 ? Math.round(k / n * 100) : null; all = st.stN >= 25 ? Math.round((st.stOk || 0) / st.stN * 100) : null; }
  } else if (view === "riyaz" && rz) {
    t = ac.currentTime; bars = rz.bars.filter(b => b.e > t - back && b.s < t + ahead); lab = coSw; const near = q => rz.bars.find(b => q >= b.s && q < b.e);
    const z = rz.tr.slice(-500).map(([q, m]) => { const b = m === null ? null : near(q); return b && b.sing && q - b.s > 0.12 ? Math.abs(coD(m, b.m)) <= 0.25 : null; }).filter(x => x !== null); now = z.length >= 25 ? Math.round(z.filter(Boolean).length / z.length * 100) : null; all = rz.tot >= 25 ? Math.round(rz.ok / rz.tot * 100) : null;
    u = rz.tr.filter(x => x[0] > t - back).map(([q, m]) => { const b = m === null ? null : near(q); return [q, b ? b.m + coD(m, b.m) : null]; });
  } else if (view === "song" && pa && pa.tr.length) {
    t = pa.tr[pa.tr.length - 1][0]; tr = pa.tr.slice(-170).filter(x => x[0] > t - back); const ok = m => pa.pcs.has(((Math.round(m) % 12) + 12) % 12), v = pa.tr.slice(-500).filter(x => x[1] !== null); now = v.length >= 25 ? Math.round(v.filter(x => ok(x[1])).length / v.length * 100) : null; all = pa.frames.length >= 25 ? Math.round(pa.frames.filter(ok).length / pa.frames.length * 100) : null;
    const n = coSongRef(tr, pa.pcs); n.forEach((m, k) => { if (m === null) return; m = Math.round(m); const s = k * CO_STEP, l = bars[bars.length - 1]; if (l && l.e === s && l.m === m) l.e += CO_STEP; else bars.push({ m, s, e: s + CO_STEP }); }); u = tr;
  } else return null;
  /* notes of this video not learned yet: show your voice against the nearest clean note */
  if (!bars.length && !u.length && tr.length) { u = tr; tr.forEach(([q, m]) => { if (m === null) return; const k = Math.round(m), l = bars[bars.length - 1]; if (l && l.m === k && q - l.e < 0.15) l.e = q; else bars.push({ m: k, s: q, e: q + 0.04 }); }); }
  const t0 = t - back; return { now, all, t: back, T: back + ahead, bars: bars.map(b => ({ m: b.m, s: Math.max(0, b.s - t0), e: Math.min(back + ahead, b.e - t0), lab: lab(b.m) })).filter(b => b.e > b.s), u: u.map(([q, m]) => [Math.max(0, q - t0), m]) };
}
const coSpark = a => a.length < 2 ? "" : `<svg viewBox="0 0 120 34" class="w-[120px] h-[34px]" role="img" aria-label="Last ${a.length} scores: ${a.join(", ")}"><line x1="0" x2="120" y1="${32 - 0.7 * 30}" y2="${32 - 0.7 * 30}" stroke-dasharray="3 3" style="stroke:rgb(var(--c-ink) / .25)"/><polyline fill="none" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" style="stroke:var(--accent)" points="${a.map((v, i) => (3 + i / (a.length - 1) * 114).toFixed(1) + "," + (32 - v / 100 * 30).toFixed(1)).join(" ")}"/><circle cx="117" cy="${(32 - a[a.length - 1] / 100 * 30).toFixed(1)}" r="3.5" style="fill:var(--accent)"/></svg>`;
function coNowPaint() {
  const e = el("coNow"); if (!e) return; const past = coPast(), d = coNowData(), last = past[past.length - 1], best = past.length ? Math.max(...past) : null;
  if (!d && !past.length) { e.innerHTML = ""; return; } const cmp = d && d.all !== null && last !== undefined ? d.all - last : null;
  const box = (l, v, c) => `<div><div class="dim text-xs">${l}</div><div class="text-2xl font-bold tabular-nums ${c}">${v === null || v === undefined ? "–" : v + "%"}</div></div>`;
  e.innerHTML = `<div class="row !gap-5 items-end mb-2">${d ? box(view === "lesson" && !refOf(LESSONS[lsIdx()][0]) ? "STEADY NOW" : "RIGHT NOW", d.now, accCls(d.now)) + box("THIS TIME", d.all, accCls(d.all)) : ""}${box("LAST TIME", last, "dim")}${box("BEST", best, "dim")}${cmp === null ? "" : `<div class="font-semibold pb-1 ${cmp >= 0 ? "good" : "bad"}">${cmp === 0 ? "Same as last time" : (cmp > 0 ? "▲ " : "▼ ") + Math.abs(cmp) + (cmp > 0 ? " better" : " lower") + " than last time"}</div>`}<div class="ml-auto">${coSpark(past.slice(-10))}</div></div>` + (d ? coChart({ bars: d.bars, u: d.u, T: d.T, now: d.t, slack: 0.5, h: 190 }) : "");
}
setInterval(() => { if (typeof S !== "undefined" && S && (rz || pa || (ls && ls.t0) || (sv && sv.t0)) && !co) coNowPaint(); }, 150);

/* ---- progress page: is my singing getting better ---- */
function coProgress() {
  const days = f => { const m = {}; f.forEach(([d, v]) => { if (v !== null && v !== undefined) (m[d] = m[d] || []).push(v); }); return Object.keys(m).sort().slice(-10).map(d => coAvg(m[d])); };
  const rows = [["Voice lesson", days((S.lessons || []).map(x => [x.d, lesA(x)]))], ["Sa Re Ga and Ustad class", days(S.drills.filter(x => x.kind === "riyaz").map(x => [x.d, x.score]))], ["Songs with guitar, right notes", days(S.songs.flatMap(s => (s.plays || []).map(p => [p.d, p.key])))], ["Reels practice", days((S.reels || []).flatMap(r => (r.plays || []).map(p => [p.d, p.acc])))]];
  const wk = (S.fix || []).filter(f => f.d >= addDays(today(), -6)), fx = wk.filter(f => f.fixed).length;
  return `<div class="card !border-accent"><h2>Is my singing getting better?</h2>${rows.map(([n, a]) => { const l = a[a.length - 1], c = a.length > 1 ? l - a[0] : null; return `<div class="row py-2 border-t border-line"><b class="flex-1 min-w-[150px]">${n}</b>${coSpark(a)}<b class="w-[52px] text-right ${accCls(l === undefined ? null : l)}">${l === undefined ? "–" : l + "%"}</b><span class="w-[120px] text-right text-[13px] ${c === null || c === 0 ? "dim" : c > 0 ? "good" : "bad"}">${c === null ? "needs 2 days" : c === 0 ? "no change" : (c > 0 ? "▲ " : "▼ ") + Math.abs(c) + " in " + a.length + " days"}</span></div>`; }).join("")}
    <div class="mt-2 text-[13px]">${wk.length ? `Mistakes this week: <b>${fx} of ${wk.length} fixed</b>.` : "No mistakes saved this week."} <span class="dim">Dashed line = goal 70%. Last 10 practice days.</span></div></div>`;
}

/* typical distance from the right note today, in cents (100 = half a step) */
function coMiss(ds) { if (ds.length < 25) return; const d = today(), x = S.days[d] = S.days[d] || {}, v = Math.round(coMed(ds.map(Math.abs)) * 100), o = x.ms || { n: 0, c: 0 }; x.ms = { n: o.n + ds.length, c: Math.round((o.c * o.n + v * ds.length) / (o.n + ds.length)) }; }

/* ---- 100 days: where you started, where you are, how far to go ---- */
const CO_LV = [[0, "Starting"], [50, "Getting steady"], [70, "In tune"], [85, "Stage singer"]], coLv = a => CO_LV.filter(l => a >= l[0]).pop()[1];
function coHund() {
  if (!S.hund) S.hund = { start: today() }; const D = [...Array(100)].map((_, i) => addDays(S.hund.start, i)), n = Math.min(100, D.filter(d => d <= today()).length), row = D.slice(0, n).map((d, i) => ({ i, d, m: dayMin(d), a: dayAcc(d) })), got = row.filter(x => x.a !== null);
  const old = Object.keys(S.days).concat((S.checks || []).map(c => c.d)).filter(d => d < S.hund.start).filter((d, i, A) => A.indexOf(d) === i).sort().map(dayAcc).filter(a => a !== null).slice(-3), base = old.length ? coAvg(old) : got.length ? got[0].a : null, now = myLevel().top ?? base;
  let pace = null; if (got.length >= 7) { const mx = got.reduce((a, x) => a + x.i, 0) / got.length, my = got.reduce((a, x) => a + x.a, 0) / got.length, v = got.reduce((a, x) => a + (x.i - mx) ** 2, 0), b = v ? got.reduce((a, x) => a + (x.i - mx) * (x.a - my), 0) / v : 0; pace = Math.max(0, Math.min(95, Math.round(my + b * (99 - mx)))); }
  const ms = Object.keys(S.days).filter(d => S.days[d].ms).sort().slice(-3).map(d => S.days[d].ms.c); return { D, n, row, done: row.filter(x => kept(x.d)).length, base, now, pace, miss: coAvg(ms) };
}
const CO_LAG = { low: "Notes too low", high: "Notes too high", drop: "Notes fall at the end", late: "Late start", early: "Early start", shaky: "Shaking notes", other: "Wrong notes" };
const coLags = () => { const c = {}; (S.fix || []).filter(f => f.d >= addDays(today(), -6)).forEach(f => (c[f.kind] = c[f.kind] || []).push(f)); return Object.keys(c).sort((a, b) => c[b].length - c[a].length).slice(0, 3).map(k => [k, c[k]]); };
/* top of Today: day, streak, level, and one message only */
function coHundStrip() {
  const h = coHund(), lv = myLevel(), st = streakInfo(), a = lv.top, nx = a === null ? null : CO_LV.find(l => l[0] > a), l = coLags()[0], old = a !== null && lv.gap >= 3;
  const msg = st.risk ? `<b class="warn">Rest day used yesterday.</b> Do ${STREAK_MIN} minutes today and your ${st.n}-day streak stays.`
    : old ? `<b class="warn">Not checked for ${lv.gap} days.</b> Your level is ${a}%. Sing today and prove you still are.`
    : lv.hard.length ? `<b>Hard for you now:</b> ${lv.hard.slice(0, 2).map(q => esc(q.name) + " " + q.acc + "%").join(", ")}.${lv.rest === null ? "" : ` <span class="dim">On everything else you are at ${lv.rest}%.</span>`}`
    : l ? `<b>You are lagging in: ${CO_LAG[l[0]].toLowerCase()}.</b> <span class="dim">${CO_TIP[l[0]]}</span>` : "";
  const day = a === null ? "" : (lv.today === null ? "" : ` · today <b class="${accCls(lv.today)}">${lv.today}%</b>`) + (lv.v < a ? ` <span class="dim">· last 7 days ${lv.v}%. Pass ${a} and your level goes up.</span>` : ' <span class="good">· level is at your best</span>');
  return `<div class="card !border-accent cursor-pointer" onclick="go('progress')"><div class="row justify-between"><b class="text-lg">Day ${h.n} of 100</b><b>${st.n} day streak</b></div>
    <div class="h-2.5 rounded-full bg-panel2 overflow-hidden mt-2"><div class="h-full bg-accent rounded-full" style="width:${h.n}%"></div></div>
    <div class="mt-2">${a === null ? "First score today starts your level." : `Your level <b class="${accCls(a)}">${a}%</b> · ${coLv(a)}${nx ? ` · ${nx[0] - a} to "${nx[1]}"` : ""}${day}`}</div>${msg ? `<div class="text-[13px] mt-1">${msg}</div>` : ""}</div>`;
}
function coHundCard() {
  const h = coHund(), t = today(), L = coLags(), by = {}; h.row.forEach(x => by[x.d] = x);
  const cell = (d, i) => { const x = by[d], on = x && kept(d), c = !x ? "border border-line" : on ? (x.a !== null && x.a >= 70 ? "bg-good" : "bg-accent") : d === t ? "border-2 border-accent" : "bg-panel2"; return `<i class="aspect-square rounded-sm ${c}" title="Day ${i + 1}, ${d}${x ? ": " + x.m + " min" + (x.a === null ? "" : ", " + x.a + "%") : ""}"></i>`; };
  const songs = (S.reels || []).map(r => [r.title, Math.max(-1, ...(r.plays || []).map(p => p.acc).filter(a => a !== null && a !== undefined))]).filter(x => x[1] >= 0).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const box = (l, v, c) => `<div><div class="dim text-xs">${l}</div><div class="text-2xl font-bold ${c || ""}">${v}</div></div>`;
  return `<div class="card !border-accent"><div class="row justify-between"><h2 class="m-0">100 days of voice</h2><b>Day ${h.n} · practised ${h.done}</b></div>
    <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-3">${box("WHERE YOU STARTED", h.base === null ? "–" : h.base + "%", "dim")}${box("YOUR LEVEL NOW", h.now === null ? "–" : h.now + "%", accCls(h.now))}${box("LEFT TO GOAL 70%", h.now === null ? "–" : h.now >= 70 ? "Reached" : 70 - h.now + (h.now === 69 ? " point" : " points"))}${box("DAY 100 AT THIS PACE", h.pace === null ? "–" : "about " + h.pace + "%")}</div>
    <div class="dim text-xs mt-1">${h.pace === null ? "Pace shows after 7 days with a score." : "Pace is a simple line through your scores. It is a guess, not a promise."}</div>
    <div class="grid gap-1 mt-3" style="grid-template-columns:repeat(20,minmax(0,1fr))">${h.D.map(cell).join("")}</div><div class="dim text-xs mt-1">Green = 16 minutes or more and 70% or more. Purple = 16 minutes or more. Grey = missed.</div>
    <h3>Your level</h3><div class="grid grid-cols-4 gap-1 text-center text-[13px]">${CO_LV.map((l, i) => { const on = h.now !== null && coLv(h.now) === l[1]; return `<div class="rounded-lg py-2 ${on ? "bg-accent text-onaccent font-bold" : "bg-panel2"}">${l[1]}<div class="text-xs">${l[0]}${CO_LV[i + 1] ? " to " + (CO_LV[i + 1][0] - 1) + "%" : "% and up"}</div></div>`; }).join("")}</div>
    <div class="dim text-xs mt-2">Level = the best number you reached. It never goes down. It goes up when your last 7 practice days, as one number, pass it. Voice and guitar together. Longer sessions count more. Talking is left out of lesson and reels scores.${myLevel().gap >= 3 ? ` <b class="warn">Last score is ${myLevel().gap} days old.</b>` : ""}</div>
    <h3>Hard for you now</h3>${myLevel().hard.length ? myLevel().hard.map(q => `<div class="row py-1 border-t border-line"><span class="flex-1 min-w-0">${esc(q.name)}</span><b class="${accCls(q.acc)}">${q.acc}%</b><span class="dim text-[13px] w-[150px] text-right">${h.now - q.acc} under your level</span></div>`).join("") + (myLevel().rest === null ? "" : `<div class="text-[13px] mt-1">On everything else you are at <b>${myLevel().rest}%</b>. These pull your level down. Do them slower and more often.</div>`) : '<div class="dim">Nothing is far under your level in your last 7 practice days.</div>'}
    <h3>You against trained singers</h3><div>${h.miss === null ? "Sing one lesson, class or reel. Then you see how far your notes are from a trained singer." : `Your notes miss by about <b>${h.miss} cents</b>. Trained singers miss by 30 to 42. ${h.miss <= 42 ? "<b class=\"good\">You are in their range.</b>" : `<b>You are ${h.miss - 42} cents away.</b>`} <span class="dim">100 cents = half a step.</span>`}</div>
    ${songs.length ? `<h3>You against the original singer</h3>${songs.map(([n, a]) => `<div class="row py-1"><span class="flex-1">${esc(n)}</span><b class="${accCls(a)}">${a}% matched</b><span class="dim text-[13px] w-[90px] text-right">${100 - a}% away</span></div>`).join("")}` : ""}
    <h3>Where you are lagging this week</h3>${L.length ? L.map(([k, f]) => { const o = f.filter(x => !x.fixed).sort((a, b) => b.w - a.w); return `<div class="row py-1.5 border-t border-line"><div class="flex-1 min-w-[200px]"><b>${CO_LAG[k]}</b> <span class="dim text-[13px]">${f.length} ${f.length === 1 ? "time" : "times"}. ${CO_TIP[k]}</span></div>${o.length ? `<button class="btn sm primary" onclick="coFix('${o.slice(0, 5).map(x => x.id).join(",")}')">Fix with me</button>` : '<span class="good text-[13px]">✓ all fixed</span>'}</div>`; }).join("") : '<div class="dim">Nothing saved yet.</div>'}
    <details class="mt-3 text-[13px]"><summary class="cursor-pointer dim">Why no top 10 or top 100 rank</summary><div class="dim mt-1">Nobody publishes measured pitch scores of famous singers, so a rank here would be invented. Trained singers' 30 to 42 cents comes from research (<a href="https://www.frontiersin.org/articles/10.3389/fpsyg.2014.00156/full" target="_blank" rel="noopener">Frontiers in Psychology, 2014</a>). This tool measures in a similar but not identical way. Level names are this tool's own.</div></details></div>`;
}
