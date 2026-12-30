/* Gig Coach: Compose. Hum or sing a new tune, and see what it is made of: notes (sargam and letters), Sa, closest raga and scale,
   beat and taal, chords that fit, and ideas for the next line. Part 1 below is plain maths with no page or sound, so it is tested in coach_test/compose.test.js.
   Checked on the singer's own recordings on 23 Dec 2026: a guitar Reel with a known beat (117 BPM) and two takes of one song sung without music. */
const CMP = (() => {
  const NN = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"], SW = ["Sa", "re", "Re", "ga", "Ga", "ma", "Ma", "Pa", "dha", "Dha", "ni", "Ni"];
  const med = a => { const b = [...a].sort((x, y) => x - y); return b[b.length >> 1]; }, mod = (x, n = 12) => ((x % n) + n) % n, ok = x => x !== null && x !== undefined;
  /* raga: notes from Sa. strong = the two notes to rest on (vadi, samvadi) where well known. */
  /* the scales most film and pop songs use. When the notes fit two ragas equally, the common one is named first. */
  const COMMON = ["Bilawal", "Yaman", "Khamaj / Jhinjhoti", "Kafi / Bhimpalasi / Bageshri", "Asavari / Darbari", "Bhairavi", "Bhupali / Pahadi"];
  const RAGAS = [
    ["Bilawal", [0, 2, 4, 5, 7, 9, 11], "bright, plain, morning", [9, 4]], ["Yaman", [0, 2, 4, 6, 7, 9, 11], "calm, romantic, evening", [4, 11]],
    ["Khamaj / Jhinjhoti", [0, 2, 4, 5, 7, 9, 10], "light, sweet, romantic", [4, 10]], ["Desh", [0, 2, 4, 5, 7, 9, 10, 11], "monsoon, longing, patriotic", [2, 7]],
    ["Kafi / Bhimpalasi / Bageshri", [0, 2, 3, 5, 7, 9, 10], "folk, tender, late afternoon", [7, 0]], ["Asavari / Darbari", [0, 2, 3, 5, 7, 8, 10], "serious, sad, deep", [8, 3]],
    ["Bhairavi", [0, 1, 3, 5, 7, 8, 10], "devotional, sad-sweet, closing song", [5, 0]], ["Bhairav", [0, 1, 4, 5, 7, 8, 11], "serious, early morning", [8, 1]],
    ["Ahir Bhairav", [0, 1, 4, 5, 7, 9, 10], "morning, mystic"], ["Todi", [0, 1, 3, 6, 7, 8, 11], "heavy, pleading", [8, 3]], ["Purvi / Puriya Dhanashree", [0, 1, 4, 6, 7, 8, 11], "sunset, serious", [4, 11]],
    ["Marwa", [0, 1, 4, 6, 9, 11], "restless, sunset", [1, 9]], ["Kirwani", [0, 2, 3, 5, 7, 8, 11], "film-song sad, romantic"], ["Charukeshi", [0, 2, 4, 5, 7, 8, 10], "bittersweet, devotional"],
    ["Nat Bhairav", [0, 2, 4, 5, 7, 8, 11], "bright with a sad end"], ["Madhuvanti", [0, 2, 3, 6, 7, 9, 11], "sweet, afternoon"],
    ["Bhupali / Pahadi", [0, 2, 4, 7, 9], "peaceful, open, folk", [4, 9]], ["Durga", [0, 2, 5, 7, 9], "bright, simple", [5, 0]], ["Malkauns", [0, 3, 5, 8, 10], "deep, night, serious", [5, 0]],
    ["Shivaranjani", [0, 2, 3, 7, 9], "sad, longing", [7, 0]], ["Megh / Madhmad Sarang", [0, 2, 5, 7, 10], "rain, wide"], ["Hamsadhwani", [0, 2, 4, 7, 11], "happy, opening song"],
    ["Chandrakauns", [0, 3, 5, 8, 11], "night, strange"], ["Kalavati", [0, 4, 7, 9, 10], "sweet, late night"], ["Jog", [0, 3, 4, 5, 7, 10], "bluesy, night"], ["Tilang", [0, 4, 5, 7, 10, 11], "light, playful"]
  ].map(([name, pcs, mood, strong]) => ({ name, pcs, mood, strong: strong || null, common: COMMON.includes(name) }));
  const SCALES = [
    ["Major", [0, 2, 4, 5, 7, 9, 11]], ["Natural minor", [0, 2, 3, 5, 7, 8, 10]], ["Dorian (minor with a bright 6th)", [0, 2, 3, 5, 7, 9, 10]], ["Mixolydian (major with a flat 7th)", [0, 2, 4, 5, 7, 9, 10]],
    ["Lydian (major with a raised 4th)", [0, 2, 4, 6, 7, 9, 11]], ["Phrygian (minor with a flat 2nd)", [0, 1, 3, 5, 7, 8, 10]], ["Harmonic minor", [0, 2, 3, 5, 7, 8, 11]], ["Melodic minor", [0, 2, 3, 5, 7, 9, 11]],
    ["Major pentatonic", [0, 2, 4, 7, 9]], ["Minor pentatonic", [0, 3, 5, 7, 10]], ["Blues", [0, 3, 5, 6, 7, 10]], ["Phrygian dominant", [0, 1, 4, 5, 7, 8, 10]], ["Double harmonic", [0, 1, 4, 5, 7, 8, 11]]
  ].map(([name, pcs]) => ({ name, pcs }));
  /* frames: one pitch (MIDI number with decimals) or null per dt seconds. Returns held notes [{t, d, m, p}], the singer's tuning offset and how far the key slid during the tune, in semitones.
     A note = the pitch stays level for at least 0.12 s. Slides between notes and very fast ornaments are left out, so they do not show up as wrong extra notes.
     A voice with no instrument slides off key slowly (measured on this singer: up to 0.8 of a semitone in 10 s), so the tuning offset is followed through the tune.
     A note sung between two piano notes is read as the one of the two that the rest of the tune uses more. */
  const SLOPE = 0.25, MINLEN = 3, NEAR = 0.35, SIG = 0.3, WIN = 6;
  function notes(frames, dt = 0.04) {
    const f = frames.map((m, i) => { if (!ok(m)) return null; const w = []; for (let k = i - 2; k <= i + 2; k++) if (k >= 0 && k < frames.length && ok(frames[k])) w.push(frames[k]); return w.length >= 3 ? med(w) : null; });
    const level = i => i > 0 && i < f.length - 1 && f[i - 1] !== null && f[i + 1] !== null && Math.abs(f[i + 1] - f[i - 1]) <= SLOPE;
    const raw = []; let cur = null;
    const end = () => { if (cur && cur.v.length >= MINLEN && cur.core) raw.push({ t: cur.i * dt, d: cur.v.length * dt, m: med(cur.v) }); cur = null; };
    for (let i = 0; i < f.length; i++) {
      if (f[i] === null) { end(); continue; }
      if (cur && Math.abs(f[i] - med(cur.v)) > NEAR) end();
      if (!cur) cur = { i, v: [], core: 0 };
      cur.v.push(f[i]); if (level(i)) cur.core++;
    }
    end();
    if (!raw.length) return { notes: [], off: 0, drift: 0 };
    const tot = raw.reduce((a, n) => a + n.d, 0);
    /* 1. tuning offset near each note: circular mean of how far the notes around it sit from the piano grid, longer notes count more. Followed without jumps. */
    const offL = []; raw.forEach((n, k) => { let sx = 0, sy = 0; raw.forEach(q => { if (Math.abs(q.t - n.t) <= WIN) { const a = (q.m - Math.round(q.m)) * 2 * Math.PI; sx += Math.cos(a) * q.d; sy += Math.sin(a) * q.d; } }); let o = Math.atan2(sy, sx) / (2 * Math.PI); if (k) o += Math.round(offL[k - 1] - o); offL.push(o); });
    /* 2. read each note: the more likely of the two piano notes around it, given how much the tune uses each note */
    const read = () => { const x = raw.map((n, k) => n.m - offL[k]); let p = x.map(v => Math.round(v));
      for (let it = 0; it < 2; it++) { const w = Array(12).fill(0.02); raw.forEach((n, k) => { if (it || Math.abs(x[k] - p[k]) < 0.25) w[mod(p[k])] += n.d / tot; });
        p = x.map((v, k) => { const sg = raw[k].d < 0.25 ? SIG * 1.4 : SIG, a = Math.floor(v), b = a + 1, la = w[mod(a)] * Math.exp(-0.5 * ((v - a) / sg) ** 2), lb = w[mod(b)] * Math.exp(-0.5 * ((b - v) / sg) ** 2); return la >= lb ? a : b; }); }
      return p; };
    let p = read();
    /* 3. with the notes known, measure the offset again from them, and read once more */
    const off2 = raw.map((n, k) => { let s = 0, w = 0; raw.forEach((q, j) => { if (Math.abs(q.t - n.t) <= WIN && Math.abs(q.m - offL[j] - p[j]) <= 0.4) { s += (q.m - p[j]) * q.d; w += q.d; } }); return w ? s / w : offL[k]; });
    off2.forEach((o, k) => offL[k] = o); p = read();
    const off = raw.reduce((a, n, k) => a + offL[k] * n.d, 0) / tot, drift = offL[offL.length - 1] - offL[0];
    let out = raw.map((n, k) => ({ t: n.t, d: n.d, m: n.m - offL[k], p: p[k] }));
    /* the pitch finder sometimes jumps an octave. Nobody sings a short note an octave away and comes straight back, and no tune sits more than an octave from its own middle. */
    const mid = med(out.flatMap(n => Array(Math.max(1, Math.round(n.d / dt))).fill(n.p))), fold = (n, s) => { n.p += s; n.m += s; };
    out.forEach(n => { while (n.p - mid > 12) fold(n, -12); while (mid - n.p > 12) fold(n, 12); });
    for (let i = 1; i < out.length - 1; i++) { const a = out[i - 1].p, b = out[i].p, c = out[i + 1].p, s = b > a ? -12 : 12; if (out[i].d < 0.35 && Math.abs(b - a) >= 9 && Math.abs(b - a) + Math.abs(b - c) - Math.abs(b + s - a) - Math.abs(b + s - c) >= 8) fold(out[i], s); }
    /* a very short note on a pitch the tune hardly uses is a slide or an ornament, not a note of the tune */
    { const h = Array(12).fill(0); out.forEach(n => h[mod(n.p)] += n.d / tot); out = out.filter(n => n.d >= 0.2 || h[mod(n.p)] >= 0.05); }
    /* the same note again after a tiny break is one note */
    const merged = []; out.forEach(n => { const l = merged[merged.length - 1]; if (l && l.p === n.p && n.t - (l.t + l.d) < 0.15) l.d = n.t + n.d - l.t; else merged.push(n); });
    merged.forEach(n => { n.t = +n.t.toFixed(2); n.d = +n.d.toFixed(2); n.m = +n.m.toFixed(2); });
    return { notes: merged, off: +off.toFixed(3), drift: +drift.toFixed(2) };
  }
  const hist = ns => { const h = Array(12).fill(0); ns.forEach(n => h[mod(n.p)] += n.d); const s = h.reduce((a, b) => a + b, 0) || 1; return h.map(x => x / s); };
  /* lines of the tune: a pause longer than half a second starts a new line */
  const lines = ns => { const out = [[]]; ns.forEach((n, i) => { if (i && n.t - (ns[i - 1].t + ns[i - 1].d) > 0.5 && out[out.length - 1].length) out.push([]); out[out.length - 1].push(n); }); return out.filter(l => l.length); };
  /* which scales hold the tune. used = notes that take at least 4% of the singing time. fit = share of singing time inside the scale. score also takes a little off for scale notes never sung and for sung notes outside the scale. */
  function used(ns, sa) { const h = hist(ns); return h.map((w, pc) => ({ rel: mod(pc - sa), w })).filter(x => x.w >= 0.04).sort((a, b) => a.rel - b.rel); }
  function match(ns, sa, list) {
    const h = hist(ns), rel = h.map((_, i) => h[(i + sa) % 12]), u = used(ns, sa).map(x => x.rel);
    return list.map(s => { const inside = s.pcs.reduce((a, pc) => a + rel[pc], 0), miss = s.pcs.filter(pc => !u.includes(pc)).length, extra = u.filter(pc => !s.pcs.includes(pc));
      return { ...s, fit: Math.round(inside * 100), miss, extra, score: inside - 0.04 * miss - 0.03 * extra.length + (s.common ? 0.03 : 0) }; }).sort((a, b) => b.score - a.score);
  }
  /* Sa (home note). The same notes can be read from different home notes: the notes of Bilawal on E are also Khamaj on B and Bhairavi on G♯. So this gives a ranked list of readings, not one answer.
     Clues, strongest first: the notes fit a raga from this Sa; the tune spends time on Sa and Pa; lines end on Sa; key profiles (Krumhansl and Kessler 1982); the singer's own riyaz Sa. */
  const KMAJ = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88], KMIN = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
  const corr = (a, b) => { const ma = a.reduce((x, y) => x + y, 0) / a.length, mb = b.reduce((x, y) => x + y, 0) / b.length; let n = 0, da = 0, db = 0; a.forEach((x, i) => { n += (x - ma) * (b[i] - mb); da += (x - ma) ** 2; db += (b[i] - mb) ** 2; }); return da && db ? n / Math.sqrt(da * db) : 0; };
  function readings(ns, mySa) {
    if (!ns.length) return [];
    const h = hist(ns), ls = lines(ns), ends = ls.map(l => l[l.length - 1]), endW = ends.reduce((a, n) => a + n.d, 0) || 1, last = mod(ns[ns.length - 1].p), out = [];
    for (let sa = 0; sa < 12; sa++) {
      const rel = h.map((_, i) => h[(i + sa) % 12]), raga = match(ns, sa, RAGAS)[0], ks = Math.max(corr(rel, KMAJ), corr(rel, KMIN));
      const home = rel[0] + 0.5 * rel[7], end = ends.reduce((a, n) => a + (mod(n.p - sa) === 0 ? n.d : mod(n.p - sa) === 7 ? 0.4 * n.d : 0), 0) / endW;
      out.push({ sa, raga, score: +(0.9 * raga.score + 0.8 * home + 0.35 * end + 0.25 * ks + (last === sa ? 0.08 : 0) + (ok(mySa) && sa === mod(mySa) ? 0.05 : 0)).toFixed(3) });
    }
    return out.sort((a, b) => b.score - a.score);
  }
  /* beat. Note starts make a pulse train. The beat length (0.3 to 1.0 s) is the gap at which the train best matches itself, so the singer may speed up or slow down a little.
     Then beats are placed one by one to follow the note starts (Ellis 2007, beat tracking by dynamic programming). sure 0..1; under SURE means no steady beat found.
     Checked on the singer's real recordings (23 Dec 2026): on a Reel with guitar at 117 BPM the voice alone did not give the beat, by note starts or by loudness. So this only
     answers for very steady singing, says "not found" otherwise, and the page lets the singer tap the beat. */
  const SURE = 0.5, RES = 0.01;
  function tempo(ns, pick) {
    pick = pick || {};
    const none = { bpm: null, sure: 0, meter: null, beats: [], bar0: 0, set: false }, taps = (pick.taps || []).slice().sort((x, y) => x - y), byHand = taps.length >= 4 || !!pick.bpm;
    if (ns.length < 2 || (!byHand && ns.length < 8)) return none;
    const T = ns[ns.length - 1].t + ns[ns.length - 1].d, n = Math.ceil(T / RES) + 2;
    let P, sure = 1, bt = [];
    if (taps.length >= 4) {
      /* the singer tapped the beat: those are the beats. A skipped tap is filled in, and the beat runs on to both ends of the tune. */
      const iv = med(taps.slice(1).map((t, i) => t - taps[i])); if (!(iv > 0.2 && iv < 2)) return none;
      taps.forEach((t, i) => { if (i) { const g = t - taps[i - 1], k = Math.max(1, Math.round(g / iv)); for (let j = 1; j < k; j++) bt.push(taps[i - 1] + g * j / k); } bt.push(t); });
      while (bt[0] - iv > ns[0].t - iv) bt.unshift(bt[0] - iv); while (bt[bt.length - 1] + iv < T + iv) bt.push(bt[bt.length - 1] + iv);
      P = iv / RES;
    } else if (pick.bpm) {
      /* a typed BPM: even beats, placed where most note starts fall on them */
      const per = 60 / pick.bpm; let x = 0, y = 0; ns.forEach(q => { const a = 2 * Math.PI * q.t / per, w = Math.min(1, 0.3 + q.d); x += w * Math.cos(a); y += w * Math.sin(a); });
      let t = mod(Math.atan2(y, x) / (2 * Math.PI) * per, per); while (t - per > ns[0].t - per) t -= per; for (; t < T + per; t += per) bt.push(t);
      P = per / RES;
    } else {
      /* the gap at which the train of note starts best matches itself, and how far that peak stands above the average of the curve */
      const train = q => { const o = new Float32Array(n); q.forEach(x => { const w = Math.min(1, 0.3 + x.d), c = Math.round(x.t / RES); for (let k = -9; k <= 9; k++) { const i = c + k; if (i >= 0 && i < n) o[i] += w * Math.exp(-0.5 * (k / 3.5) ** 2); } }); return o; };
      const period = o => { const acf = L => { let s = 0; for (let i = 0; i + L < n; i++) s += o[i] * o[i + L]; return s; }, A = []; for (let L = 20; L <= 205; L++) A[L] = acf(L);
        const base = A.slice(20).reduce((a, b) => a + b, 0) / (A.length - 20) || 1e-9, sc = L => (A[L] + 0.5 * A[2 * L]) / (1.5 * base) * (0.8 + 0.2 * Math.exp(-0.5 * (Math.log2(60 / (L * RES) / 105) / 0.6) ** 2));
        let best = 30; for (let L = 30; L <= 100; L++) if (sc(L) > sc(best)) best = L;
        const a = sc(best - 1), b = sc(best), c = sc(best + 1), den = a - 2 * b + c;
        return { P: best + (best > 30 && best < 100 && den ? (a - c) / (2 * den) : 0) }; };
      const o = train(ns), full = period(o);
      /* how sure: do the note starts line up with a steady pulse? The tune is cut into 10-second pieces. In each piece every note start is a point on a circle, once round = one beat
         (and again with once round = half a beat, for notes that start between beats). Starts that fall anywhere cancel out; starts on a pulse add up.
         With no beat the sum S follows a known curve (gamma), so the chance p of a sum this high can be worked out. 50 = allowance for having picked the best of many beat lengths.
         The height of the peak of the self-match curve cannot be used for this: tunes with no beat reach high peaks by chance when notes are few or all longer than half a second. */
      const pulse = per => { let S = 0, K = 0; for (let a = ns[0].t; a < T; a += 10) { const q = ns.filter(x => x.t >= a && x.t < a + 10); if (q.length < 5) continue; let x1 = 0, y1 = 0, x2 = 0, y2 = 0, ww = 0;
          q.forEach(x => { const w = Math.min(1, 0.3 + x.d), ph = 2 * Math.PI * x.t / per; x1 += w * Math.cos(ph); y1 += w * Math.sin(ph); x2 += w * Math.cos(2 * ph); y2 += w * Math.sin(2 * ph); ww += w * w; });
          S += (x1 * x1 + y1 * y1 + x2 * x2 + y2 * y2) / ww; K++; }
        return { S, K }; };
      /* the beat length is fine-tuned to where the starts line up best, within 2% */
      let bs = { S: 0, K: 0 }; P = full.P; for (let k = -4; k <= 4; k++) { const c = full.P * (1 + k * 0.005), r = pulse(c * RES); if (r.S > bs.S) { bs = r; P = c; } }
      sure = 0; if (bs.K) { let term = 1, sum = 1; for (let j = 1; j < 2 * bs.K; j++) { term *= bs.S / j; sum += term; } sure = Math.max(0, Math.min(1, -(Math.log10(50) + (Math.log(sum) - bs.S) / Math.LN10) / 8)); }
      /* place the beats one by one */
      let mean = 0; for (let i = 0; i < n; i++) mean += o[i]; mean /= n; let sd = 0; for (let i = 0; i < n; i++) sd += (o[i] - mean) ** 2; sd = Math.sqrt(sd / n) || 1;
      const C = new Float32Array(n), B = new Int32Array(n).fill(-1), lo = Math.max(1, Math.round(P / 2)), hi = Math.round(P * 2), TIGHT = 60, pen = []; for (let k = lo; k <= hi; k++) pen[k] = -TIGHT * Math.log(k / P) ** 2;
      for (let t = 0; t < n; t++) { let bs = 0, bi = -1; for (let k = lo; k <= hi && k <= t; k++) { const s = C[t - k] + pen[k]; if (s > bs) { bs = s; bi = t - k; } } C[t] = o[t] / sd + bs; B[t] = bi; }
      let e = n - 1; for (let t = Math.max(0, n - 1 - Math.round(P)); t < n; t++) if (C[t] > C[e]) e = t;
      for (let t = e; t >= 0; t = B[t]) bt.unshift(t * RES);
    }
    bt = bt.map(t => +t.toFixed(2));
    if (bt.length < 2) return none;
    /* 3 or 4 beats in a bar: long notes mostly start on beat 1. Each share is set against what chance gives (a third, a quarter). 4 unless 3 is clearly better. */
    const s = bt.map(() => 0); ns.forEach(x => { let j = 0; for (let k = 1; k < bt.length; k++) if (Math.abs(bt[k] - x.t) < Math.abs(bt[j] - x.t)) j = k; if (Math.abs(bt[j] - x.t) < 0.3 * P * RES) s[j] += Math.min(2, x.d) ** 2; });
    const fold = m => { const a = Array(m).fill(0); s.forEach((v, j) => a[j % m] += v); const tot = a.reduce((p, q) => p + q, 0) || 1, k = a.indexOf(Math.max(...a)); return { k, share: a[k] / tot }; };
    const f3 = fold(3), f4 = fold(4), meter = pick.meter || (f3.share * 3 > f4.share * 4 * 1.15 ? 3 : 4);
    return { bpm: Math.round(60 / (P * RES)), sure: +sure.toFixed(2), meter, beats: bt, bar0: (meter === 3 ? f3 : f4).k, set: byHand, tapped: taps.length >= 4 };
  }
  /* bars: by the beat when there is one, else every 2 seconds. w = singing time on each of the 12 notes inside the bar. */
  function bars(ns, tp) {
    if (!ns.length) return [];
    const endT = ns[ns.length - 1].t + ns[ns.length - 1].d, cut = [];
    if (tp.bpm && tp.sure >= SURE && tp.beats.length > tp.meter) {
      const bl = 60 / tp.bpm, b = tp.beats.slice(); while (b[0] > ns[0].t) b.unshift(+(b[0] - bl).toFixed(2)); while (b[b.length - 1] < endT) b.push(+(b[b.length - 1] + bl).toFixed(2));
      const shift = tp.beats.length ? b.indexOf(tp.beats[0]) : 0; let k = mod(tp.bar0 + shift, tp.meter); if (k > 0 && b[k] > ns[0].t + 0.05) cut.push(b[0]);
      for (; k < b.length; k += tp.meter) cut.push(b[k]); if (cut[cut.length - 1] < endT) cut.push(+(cut[cut.length - 1] + bl * tp.meter).toFixed(2));
    } else for (let t = Math.max(0, ns[0].t - 0.05); t < endT + 2; t += 2) cut.push(+t.toFixed(2));
    const out = []; for (let i = 0; i + 1 < cut.length; i++) { const t = cut[i], len = cut[i + 1] - t, w = Array(12).fill(0); ns.forEach(n => { const o = Math.min(n.t + n.d, t + len) - Math.max(n.t, t); if (o > 0) w[mod(n.p)] += o; }); out.push({ t, len: +len.toFixed(3), w }); }
    while (out.length && !out[0].w.some(x => x > 0)) out.shift(); while (out.length && !out[out.length - 1].w.some(x => x > 0)) out.pop();
    return out;
  }
  /* chords of the key. minor third in the tune = minor key. */
  const isMinor = (ns, sa) => { const h = hist(ns); return h[(sa + 3) % 12] > h[(sa + 4) % 12]; };
  const DIA = { major: [[0, "", "I"], [2, "m", "ii"], [4, "m", "iii"], [5, "", "IV"], [7, "", "V"], [9, "m", "vi"], [10, "", "♭VII"]], minor: [[0, "m", "i"], [3, "", "III"], [5, "m", "iv"], [7, "m", "v"], [7, "", "V"], [8, "", "VI"], [10, "", "VII"]] };
  const cPcs = (root, q) => [root, (root + (q === "m" ? 3 : 4)) % 12, (root + 7) % 12];
  const cFit = (w, root, q) => { const p = cPcs(root, q), s = w.reduce((a, b) => a + b, 0) || 1; return (w[p[0]] + 0.9 * w[p[1]] + 0.8 * w[p[2]]) / s; };
  function chords(ns, sa, tp) {
    const mode = isMinor(ns, sa) ? "minor" : "major", bs = bars(ns, tp), D = DIA[mode];
    const seq = bs.map((b, i) => { let best = null; D.forEach(([deg, q, rn], k) => { const s = cFit(b.w, (sa + deg) % 12, q) + (i === 0 && deg === 0 ? 0.12 : 0) - k * 0.004 - (rn === "♭VII" || (mode === "minor" && rn === "V") ? 0.05 : 0); if (!best || s > best.s) best = { s, deg, q, rn }; }); return b.w.some(x => x > 0) ? { t: b.t, len: b.len, root: (sa + best.deg) % 12, q: best.q, rn: best.rn } : { t: b.t, len: b.len, root: null, q: "", rn: "–" }; });
    return { mode, bars: seq };
  }
  const PROG = { major: [["I", "V", "vi", "IV"], ["I", "vi", "IV", "V"], ["vi", "IV", "I", "V"], ["I", "IV", "V", "IV"], ["I", "IV", "vi", "V"], ["I", "IV", "I", "V"], ["ii", "V", "I", "I"]], minor: [["i", "VI", "III", "VII"], ["i", "iv", "v", "i"], ["i", "VII", "VI", "VII"], ["i", "VI", "iv", "V"], ["i", "iv", "VII", "III"], ["i", "VII", "VI", "V"]] };
  /* well-known 4-chord loops, ranked by how much of the tune sits on chord notes */
  function loops(ns, sa, tp) {
    const mode = isMinor(ns, sa) ? "minor" : "major", bs = bars(ns, tp).filter(b => b.w.some(x => x > 0)), D = DIA[mode];
    return PROG[mode].map(rns => { const cs = rns.map(rn => { const [deg, q] = D.find(d => d[2] === rn); return { root: (sa + deg) % 12, q, rn }; }); const fit = bs.length ? bs.reduce((a, b, i) => a + cFit(b.w, cs[i % 4].root, cs[i % 4].q), 0) / bs.length : 0; return { rns, cs, fit: Math.round(fit * 100) }; }).sort((a, b) => b.fit - a.fit);
  }
  /* guitar: capo and open shapes */
  function capo(sa, mode) { const easy = mode === "minor" ? [9, 4, 2] : [7, 0, 2, 9, 4]; let best = null; easy.forEach((shape, k) => { const c = mod(sa - shape); if (c <= 7 && (!best || c + k * 0.1 < best.c + best.k * 0.1)) best = { c, k, shape }; }); return best ? { capo: best.c, shape: best.shape } : { capo: 0, shape: sa }; }
  /* move notes up or down by steps of a scale (pcs = scale notes from Sa). A note outside the scale keeps its distance above the scale note under it. */
  function stepShift(ns, sa, pcs, k) {
    const sc = [...pcs].sort((a, b) => a - b), L = sc.length;
    return ns.map(n => { const o = Math.floor((n.p - sa) / 12), pc = mod(n.p - sa); let i = 0; sc.forEach((x, j) => { if (x <= pc) i = j; }); const x = pc - sc[i], j = i + k; return { ...n, p: sa + 12 * (o + Math.floor(j / L)) + sc[mod(j, L)] + x }; });
  }
  /* ideas for the next line, made from the singer's own last line: change the ending, or move the same shape up or down. Each has notes to play and to read. */
  function ideas(ns, sa, raga) {
    if (ns.length < 2) return [];
    const ls = lines(ns), endT = ns[ns.length - 1].t + ns[ns.length - 1].d; let ph = ls[ls.length - 1]; if (ph.length < 3 && ls.length > 1) ph = ls[ls.length - 2].concat(ph); ph = ph.filter(n => n.t >= endT - 8);
    if (ph.length < 2) return [];
    const pcs = raga ? raga.pcs : [0, 2, 4, 5, 7, 9, 11], rel = p => mod(p - sa), last = ph[ph.length - 1], lr = rel(last.p), out = [];
    const near = pc => { let best = null; for (let o = -11; o <= 11; o++) if (rel(last.p + o) === pc && (best === null || Math.abs(o) < Math.abs(best))) best = o; return last.p + best; };
    const endOn = (pc, long) => ph.map((n, i) => i === ph.length - 1 ? { ...n, p: near(pc), d: Math.max(n.d, long ? 1.2 : 0.8) } : n);
    if (lr !== 0) out.push({ k: "close", title: "Close the line on Sa", txt: `Your line stops on ${SW[lr]}. Sing it again and land on Sa: it feels finished.`, notes: endOn(0, true) });
    else { const pc = pcs.includes(7) ? 7 : pcs.includes(2) ? 2 : pcs[1]; out.push({ k: "open", title: `Leave it open on ${SW[pc]}`, txt: `Your line stops on Sa, so it feels finished. Land on ${SW[pc]} and the listener waits for the next line.`, notes: endOn(pc, true) }); }
    if (raga && raga.strong) { const s = raga.strong.find(pc => pc !== lr && pc !== 0); if (s !== undefined) out.push({ k: "rest", title: `Rest on ${SW[s]}`, txt: `In ${raga.name.split(" / ")[0]} the notes to rest on are ${raga.strong.map(pc => SW[pc]).join(" and ")}. Land on ${SW[s]} and hold it.`, notes: endOn(s, true) }); }
    out.push({ k: "up", title: "Answer one note higher", txt: "Same shape, every note one step up the scale. It builds.", notes: stepShift(ph, sa, pcs, 1) });
    out.push({ k: "down", title: "Answer one note lower", txt: "Same shape, every note one step down the scale. It settles.", notes: stepShift(ph, sa, pcs, -1) });
    return out.map(x => ({ ...x, from: ph }));
  }
  /* plain hints for the second part of the song */
  function hints(ns, sa, raga) {
    if (!ns.length || !raga) return [];
    const h = hist(ns), sh = pc => h[mod(sa + pc)], none = raga.pcs.filter(pc => sh(pc) < 0.005), few = raga.pcs.filter(pc => sh(pc) >= 0.005 && sh(pc) < 0.04), say = a => a.map(pc => SW[pc]).join(", "), out = [];
    if (none.length) out.push(`You did not use ${say(none)} yet. Keep ${none.length > 1 ? "them" : "it"} for the second part (antara), so it sounds new.`);
    if (few.length) out.push(`You only touched ${say(few)}. Give ${few.length > 1 ? "them" : "it"} more room in the second part (antara).`);
    out.push("For the second part, start higher than the highest note here. The lift makes the first part feel like home when you come back.");
    return out;
  }
  /* one note different = a colour you can borrow */
  function mixes(ns, sa, raga) {
    if (!raga) return [];
    const a = raga.pcs, out = [];
    RAGAS.forEach(r => { if (r.name === raga.name || r.pcs.length !== a.length) return; const gone = a.filter(x => !r.pcs.includes(x)), come = r.pcs.filter(x => !a.includes(x)); if (gone.length === 1 && come.length === 1) out.push({ name: r.name, mood: r.mood, from: gone[0], to: come[0] }); });
    return out.slice(0, 4);
  }
  /* does the tune sit in the singer's strong zone? lo, hi = strong zone as MIDI. shift = semitones to move the key. */
  function zone(ns, lo, hi, brk) {
    if (!ns.length) return null;
    const tot = ns.reduce((a, n) => a + n.d, 0), mid = med(ns.flatMap(n => Array(Math.max(1, Math.round(n.d / 0.1))).fill(n.p))), top = Math.max(...ns.map(n => n.p)), low = Math.min(...ns.map(n => n.p)), inBrk = ns.filter(n => n.p >= brk[0] && n.p <= brk[1]).reduce((a, n) => a + n.d, 0) / tot, c = (lo + hi) / 2;
    return { mid, top, low, inBrk: Math.round(inBrk * 100), shift: mid > hi || mid < lo ? Math.round(c - mid) : 0 };
  }
  /* everything from saved notes [[start, length, note], ...]. o.sa, o.bpm, o.meter, o.taps = set by the singer, else found. o.mySa = the singer's riyaz Sa. */
  function study(n3, o) {
    o = o || {};
    const ns = n3.map(([t, d, p]) => ({ t, d, p, m: p })), rd = readings(ns, o.mySa), sa = ok(o.sa) ? o.sa : rd.length ? rd[0].sa : 0, tp = tempo(ns, o);
    return { ns, sa, reads: rd.slice(0, 3), tp, ragas: match(ns, sa, RAGAS).slice(0, 3), scales: match(ns, sa, SCALES).slice(0, 3) };
  }
  function analyse(frames, dt, o) { const { notes: ns, off, drift } = notes(frames, dt); return { ...study(ns.map(n => [n.t, n.d, n.p]), o), off, drift }; }
  return { NN, SW, RAGAS, SCALES, SURE, notes, hist, lines, readings, used, match, tempo, bars, chords, loops, capo, stepShift, ideas, hints, mixes, zone, analyse, study, isMinor, cPcs, mod };
})();
if (typeof module !== "undefined") module.exports = CMP;

/* ---------- Part 2: the page ---------- */
if (typeof document !== "undefined") (() => {
  const N = CMP.NN, SWR = CMP.SW, mod = CMP.mod;
  /* his measured voice (Nov 2026): strong zone F♯3 to B3, break zone C4 to E4 */
  /* the app writes the black keys as sharps. Chord charts often write the same notes as flats. */
  const FLAT = { 1: "D♭", 3: "E♭", 6: "G♭", 8: "A♭", 10: "B♭" };
  const ZONE = [54, 59], BRK = [60, 64], MAXSEC = 180, LEAD = 0.15;
  let cr = null, cp = null, tap = null, open = null, tips = null, tipAt = 0, tipTag = null, tipAll = false, urls = {};
  const memo = new Map();
  const list = () => (S.ideas || []).slice().sort((a, b) => b.id - a.id), idea = () => (S.ideas || []).find(x => x.id === open) || null;
  /* the study of one idea, kept until the idea or the riyaz Sa changes */
  const A = it => { const mine = mod(sa()), k = it.id + ":" + it.mod + ":" + mine; if (!memo.has(k)) { if (memo.size > 80) memo.clear(); memo.set(k, CMP.study(it.tr ? it.n.map(([t, d, p]) => [t, d, p + it.tr]) : it.n, { sa: it.sa, bpm: it.bpm, meter: it.meter, taps: it.taps, mySa: mine })); } return memo.get(k); };
  const hasBeat = a => !!a.tp.bpm && a.tp.sure >= CMP.SURE;
  const cName = c => c.root === null ? "–" : N[c.root] + c.q;
  const nName = p => N[mod(p)] + (Math.floor(p / 12) - 1);
  const swar = (p, base) => (p < base ? "." : "") + SWR[mod(p - base)] + (p >= base + 12 ? "'" : "");
  const baseOf = a => { const ps = a.ns.map(n => n.p).sort((x, y) => x - y), md = ps[ps.length >> 1]; let b = md; while (mod(b) !== a.sa) b--; return b; };
  const lines = ns => { const out = [[]]; ns.forEach((n, i) => { if (i && n.t - (ns[i - 1].t + ns[i - 1].d) > 0.5 && out[out.length - 1].length) out.push([]); out[out.length - 1].push(n); }); return out; };
  const ownUrl = id => { const u = urls[id]; return u && u !== "wait" && u !== "none" ? u : null; };
  window.cmpBusy = () => !!cr || !!tap;
  window.cmpLeave = () => { if (cr) cmpEnd(true); if (tap) cmpTapEnd(false); cmpStop(); };

  /* ---- record ---- */
  window.cmpRec = async () => {
    if (cr) return cmpEnd(false);
    cmpStop(); if (tap) cmpTapEnd(false);
    if (!micOn) await micToggle();
    if (!micOn) { toast("Microphone is blocked. Allow it in the browser."); return; }
    cr = { t0: Date.now(), fr: [], chunks: [], rec: null };
    cr.f = m => { if (cr) cr.fr.push([Date.now() - cr.t0, m]); }; listeners.add(cr.f);
    try { cr.rec = new MediaRecorder(micStream); cr.rec.ondataavailable = e => cr && cr.chunks.push(e.data); cr.rec.start(1000); } catch (e) { cr.rec = null; }
    cr.t = setInterval(() => { if (!cr) return; const sec = Math.round((Date.now() - cr.t0) / 1000), c = el("cmpClock"), l = el("cmpLive"), last = cr.fr.length ? cr.fr[cr.fr.length - 1][1] : null; if (c) c.textContent = fmt(sec); if (l) l.textContent = last === null || last === undefined ? "…" : N[mod(Math.round(last))] + " heard"; if (sec >= MAXSEC) cmpEnd(false); }, 250);
    open = null; render();
  };
  function cmpEnd(drop) {
    const r = cr; if (!r) return; cr = null; clearInterval(r.t); listeners.delete(r.f);
    const dur = (Date.now() - r.t0) / 1000, chunks = r.chunks;
    const done = blob => {
      if (drop) return;
      /* pitch readings arrive about every 40 ms, not exactly. Put them on an even 40 ms grid. A slot the timer skipped is filled from its two neighbours, so it does not cut a note in two. */
      const dt = 0.04, n = Math.ceil(dur / dt) + 1, grid = Array(n); r.fr.forEach(([ms, m]) => { const i = Math.round(ms / 1000 / dt); if (i < n) grid[i] = m; });
      for (let i = 0; i < n; i++) if (grid[i] === undefined) grid[i] = i > 0 && i < n - 1 && typeof grid[i - 1] === "number" && typeof grid[i + 1] === "number" && Math.abs(grid[i - 1] - grid[i + 1]) < 1 ? (grid[i - 1] + grid[i + 1]) / 2 : null;
      const { notes: ns, off, drift } = CMP.notes(grid, dt), sung = ns.reduce((a, x) => a + x.d, 0);
      if (ns.length < 4 || sung < 3) { toast("I heard too little singing. Not saved. Sing closer to the microphone."); render(); return; }
      const id = Date.now();
      S.ideas = S.ideas || []; S.ideas.push({ id, d: today(), name: "Idea " + (S.ideas.length + 1), dur: Math.round(dur), off, drift, n: ns.map(x => [x.t, x.d, x.p]), sa: null, bpm: null, meter: null, taps: null, mod: id });
      if (blob) { urls[id] = URL.createObjectURL(blob); recPut("c" + id, blob); } save(); open = id; render(); scrollTo(0, 0);
    };
    if (r.rec && r.rec.state !== "inactive") { r.rec.onstop = () => done(chunks.length ? new Blob(chunks, { type: r.rec.mimeType || "audio/webm" }) : null); try { r.rec.stop(); } catch (e) { done(null); } } else done(null);
  }
  /* ---- change an idea ---- */
  const touch = it => { it.mod = Date.now(); save(); render(); };
  let chAll = false;
  window.cmpOpen = id => { cmpStop(); if (tap) cmpTapEnd(false); open = id; chAll = false; render(); scrollTo(0, 0); };
  window.cmpChAll = () => { chAll = !chAll; render(); };
  window.cmpName = v => { const it = idea(); if (it) { it.name = v.trim() || it.name; it.mod = Date.now(); save(); } };
  window.cmpSa = v => { const it = idea(); if (!it) return; cmpStop(); it.sa = v === "" || v === null ? null : mod(+v); touch(it); };
  window.cmpBeat = (bpm, meter) => { const it = idea(); if (!it) return; cmpStop(); const b = +bpm; if (bpm !== "" && !(b >= 40 && b <= 220)) { toast("BPM must be from 40 to 220."); return; } if (b) { it.bpm = Math.round(b); it.taps = null; } it.meter = +meter === 3 || +meter === 4 ? +meter : null; touch(it); };
  /* move the whole tune k frets (semitones) up or down, to try another key. The notes as sung stay saved; it.tr is how far they are moved. */
  window.cmpMove = k => { const it = idea(); if (!it) return; cmpStop(); const tr = Math.max(-12, Math.min(12, (it.tr || 0) + k)), by = tr - (it.tr || 0); if (!by) return; it.tr = tr; if (it.sa !== null && it.sa !== undefined) it.sa = mod(it.sa + by); touch(it); };
  window.cmpBeatClear = () => { const it = idea(); if (!it) return; cmpStop(); it.bpm = null; it.taps = null; it.meter = null; touch(it); };
  window.cmpDel = id => { if (!confirm("Delete this idea and its recording from this device?")) return; cmpStop(); if (tap) cmpTapEnd(false); S.ideas = (S.ideas || []).filter(x => x.id !== id); S.ideasGone = [...(S.ideasGone || []), id]; try { idb().then(db => db.transaction("rec", "readwrite").objectStore("rec").delete("c" + id)); } catch (e) {} if (open === id) open = null; save(); render(); };

  /* ---- play back ---- */
  function cmpStop() { if (!cp) return; cp.nodes.forEach(n => { try { n.stop(); } catch (e) {} }); clearTimeout(cp.t); cp = null; const b = el("cmpStopBtn"); if (b) b.classList.add("hidden"); }
  window.cmpStop = cmpStop;
  /* the app's recorded tanpura on this Sa (0 to 11), for dur seconds. Same sample and tuning as the Tanpura button. No sample loaded: one long harmonium Sa. */
  function tan(pc, dur, gain) {
    const dsa = pc + 36 < 43 ? pc + 48 : pc + 36, now = ac.currentTime;
    if (!SMP.tan) return playNote(dsa, dur);
    const src = ac.createBufferSource(), g = ac.createGain(); src.buffer = SMP.tan; src.loop = true; src.playbackRate.value = Math.pow(2, (dsa - 12 - 39.66) / 12);
    g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(gain, now + 0.3); g.gain.setValueAtTime(gain, now + Math.max(0.4, dur - 0.5)); g.gain.linearRampToValueAtTime(0, now + Math.max(0.5, dur));
    src.connect(g); g.connect(bus("tan")); src.start(now); src.stop(now + Math.max(0.5, dur) + 0.05); return src;
  }
  /* ---- beat sounds: tabla, or one of these recorded kits (snd/perc, public domain). Each row is one matra, two matras to a beat, like the taals. [sound, loudness]; every sound has two takes. ---- */
  const KITS = {
    cajon: { name: "cajon", 4: [[["low", 1], ["shd", .3]], [["shu", .2]], [["slap", .8], ["shd", .3]], [["low", .6], ["shu", .2]], [["shd", .3]], [["low", .8], ["shu", .2]], [["slap", .8], ["shd", .3]], [["shu", .2]]], 3: [[["low", 1], ["shd", .3]], [["shu", .2]], [["slap", .6], ["shd", .3]], [["shu", .2]], [["slap", .6], ["shd", .3]], [["shu", .2]]] },
    darbuka: { name: "darbuka", 4: [[["doum", 1]], [["tek", .7]], [["ka", .4]], [["tek", .7]], [["doum", .9]], [["ka", .4]], [["tek", .7]], [["ka", .4]]], 3: [[["doum", 1]], [["ka", .4]], [["tek", .7]], [["ka", .4]], [["tek", .7]], [["ka", .4]]] },
    clap: { name: "claps and shaker", 4: [[["shd", .4]], [["shu", .25]], [["clap", .7], ["shd", .4]], [["shu", .25]], [["shd", .4]], [["shu", .25]], [["clap", .7], ["shd", .4]], [["shu", .25]]], 3: [[["shd", .5]], [["shu", .25]], [["clap", .6], ["shd", .4]], [["shu", .25]], [["clap", .6], ["shd", .4]], [["shu", .25]]] }
  };
  const PERC = {}, kitOf = it => KITS[it.kit] ? it.kit : "tabla", kitName = it => KITS[it.kit] ? KITS[it.kit].name : "tabla";
  async function loadKit(k) {
    const names = [...new Set([...KITS[k][4], ...KITS[k][3]].flat().map(x => x[0]))].flatMap(n => [n + 1, n + 2]);
    await Promise.all(names.map(async n => { if (PERC[n]) return; try { const r = await fetch("snd/perc/" + n + ".mp3"); if (r.ok) PERC[n] = await ac.decodeAudioData(await r.arrayBuffer()); } catch (e) {} }));
    return names.every(n => PERC[n]);
  }
  function hitKit(n, vol, t, nodes) {
    const src = ac.createBufferSource(), g = ac.createGain(); src.buffer = PERC[n + (Math.random() < 0.5 ? 1 : 2)];
    g.gain.value = vol * (0.9 + Math.random() * 0.1); src.connect(g); g.connect(bus("tabla")); src.start(t); nodes.push(src);
  }
  window.cmpKit = k => { const it = idea(); if (!it) return; cmpStop(); it.kit = KITS[k] ? k : null; touch(it); };
  /* kind: tune, chords, tabla, all, loop (arg = which loop), idea (arg = which idea), mix (arg = which colour), drone (arg = the Sa to hear the tune against), tap (the tune, while the singer taps the beat) */
  window.cmpPlay = async (kind, arg) => {
    const it = idea(); if (!it) return; cmpStop();
    ac = ac || new AudioContext(); await ac.resume(); await loadSounds();
    const a = A(it), beat = hasBeat(a), nodes = [], G = "acoustic_guitar_nylon", lastN = a.ns[a.ns.length - 1];
    const wantCh = ["chords", "all", "loop"].includes(kind), wantTb = ["tabla", "all"].includes(kind);
    if (wantTb && !beat) { toast("No beat yet. Tap the beat first."); return; }
    const kit = kitOf(it);
    if (wantCh) await loadInst(G);
    if (wantTb) { if (kit === "tabla") await loadTabla(); else if (!(await loadKit(kit))) { toast("Beat sound did not load. Check internet, then press again."); return; } }
    if (idea() !== it || cp) return;
    const t0 = ac.currentTime, len = n => Math.max(0.12, n.d * 0.95), showStop = () => { const b = el("cmpStopBtn"); if (b) b.classList.remove("hidden"); };
    if (kind === "idea") {
      /* the singer's own last line, a short breath, then the new line. Tanpura on Sa under both, so the ear knows where home is. */
      const I = CMP.ideas(a.ns, a.sa, a.ragas[0])[arg]; if (!I) return;
      const f0 = I.from[0].t, fl = I.from[I.from.length - 1], one = fl.t + fl.d - f0, gap = 0.5, nl = I.notes[I.notes.length - 1], total = one + gap + nl.t + nl.d - f0;
      I.from.forEach(n => nodes.push(playNote(n.p, len(n), LEAD + n.t - f0)));
      I.notes.forEach(n => nodes.push(playNote(n.p, len(n), LEAD + one + gap + n.t - f0)));
      nodes.push(tan(a.sa, LEAD + total + 0.6, 0.35));
      cp = { nodes, t0, start: 0, t: setTimeout(cmpStop, (LEAD + total + 0.8) * 1000) }; showStop(); return;
    }
    let ns = a.ns, start = Math.max(0, ns[0].t - 0.3), endT = lastN.t + lastN.d, swap = null;
    const at = t => t - start + LEAD;
    if (kind === "mix") { const M = CMP.mixes(a.ns, a.sa, a.ragas[0])[arg]; if (!M) return; swap = [mod(a.sa + M.from), M.to - M.from]; }
    if (kind === "drone") { const lim = start + 12; ns = a.ns.filter(n => n.t < lim); endT = Math.min(endT, lim); nodes.push(tan(mod(+arg), at(endT) + 0.8, 0.5)); }
    ns.forEach(n => { let p = n.p; if (swap && mod(p) === swap[0]) p += swap[1]; nodes.push(playNote(p, Math.max(0.12, Math.min(n.d, endT - n.t) * 0.95), at(n.t))); });
    if (wantCh) { const ch = CMP.chords(a.ns, a.sa, a.tp).bars, lp = kind === "loop" ? CMP.loops(a.ns, a.sa, a.tp)[arg] : null; ch.forEach((b, i) => { const c = lp ? lp.cs[i % 4] : b; if (c.root === null) return; let r = 48 + c.root; if (r > 55) r -= 12; CMP.cPcs(0, c.q).forEach((st, k) => nodes.push(playNote(r + st, Math.max(0.4, b.len * 0.95), Math.max(0, at(b.t)) + k * 0.02, G))); }); }
    if (wantTb) {
      /* tabla follows the beats one by one, so it stays with a singer who speeds up or slows down. Two strokes (matras) to a beat. */
      const tp = a.tp, bd = 60 / tp.bpm, taal = TAALS[tp.meter === 3 ? "Dadra (6)" : "Keherwa (8)"], b = tp.beats;
      b.forEach((t, j) => { const half = ((j + 1 < b.length ? b[j + 1] : t + bd) - t) / 2; [0, 1].forEach(h => { const tt = t + h * half; if (tt < start - 0.01 || tt > endT) return; const m = (mod(j - tp.bar0, tp.meter) * 2 + h) % taal.length;
        if (kit !== "tabla") { KITS[kit][tp.meter === 3 ? 3 : 4][m].forEach(([n, v]) => hitKit(n, v, t0 + at(tt), nodes)); return; }
        taal[m].forEach((bol, q, arr) => (BOL[bol] || ["ke"]).forEach(x => hit(x, t0 + at(tt) + q * half / arr.length, m === 0))); }); });
    }
    cp = { nodes, t0, start, t: setTimeout(kind === "tap" ? () => cmpTapEnd(true) : cmpStop, (at(endT) + 0.8) * 1000) };
    showStop();
  };

  /* ---- tap the beat: the tune plays (his own recording when it is on this device, else the clean notes) and the singer taps on every beat ---- */
  const tapNow = () => tap.au ? tap.au.currentTime : cp ? cp.start + ac.currentTime - cp.t0 - LEAD : null;
  const tapText = () => { const t = tap ? tap.taps : [], n = t.length; if (n < 2) return n + (n === 1 ? " tap" : " taps"); const iv = t.slice(1).map((x, i) => x - t[i]).sort((x, y) => x - y)[(n - 1) >> 1]; return n + " taps · about " + Math.round(60 / iv) + " BPM" + (n < 4 ? " · keep going" : ""); };
  window.cmpTapStart = async () => {
    const it = idea(); if (!it || tap || cr) return; cmpStop();
    const u = ownUrl(it.id), me = tap = { id: it.id, taps: [], au: null };
    render();
    if (u) { const au = new Audio(u); au.onended = () => { if (tap === me) cmpTapEnd(true); }; try { await au.play(); if (tap === me) me.au = au; else au.pause(); } catch (e) {} }
    if (tap === me && !me.au) await cmpPlay("tap");
  };
  window.cmpTap = () => { if (!tap) return; const t = tapNow(), l = tap.taps[tap.taps.length - 1]; if (t === null || t < 0 || (l !== undefined && t - l < 0.12)) return; tap.taps.push(+t.toFixed(3)); const e = el("cmpTapN"); if (e) e.textContent = tapText(); };
  function cmpTapEnd(keep) {
    const tp = tap; if (!tp) return; tap = null; if (tp.au) { tp.au.onended = null; tp.au.pause(); } cmpStop();
    const it = (S.ideas || []).find(x => x.id === tp.id);
    if (keep && it) {
      if (tp.taps.length < 4) toast("Too few taps. Tap at least 4 beats.");
      else { const r = CMP.tempo(A(it).ns, { taps: tp.taps }); if (!r.bpm) toast("Taps were too fast or too slow to be a beat. Try again."); else { it.taps = tp.taps; it.bpm = null; it.mod = Date.now(); save(); toast("Beat set from your taps: " + r.bpm + " BPM"); } }
    }
    render();
  }
  window.cmpTapEnd = cmpTapEnd;
  document.addEventListener("keydown", e => { if (tap && e.code === "Space" && !e.repeat) { e.preventDefault(); cmpTap(); } });

  /* ---- tips from the artist study ---- */
  const STAGE = { capture: "Catch the idea", melody: "Tune", chords: "Chords", lyrics: "Words", arrange: "Build the song", record: "Record the demo" };
  const TAG = { "voice-memo": "hum or sing the idea into the phone first", "melody-first": "make the tune before the words", "mumble-words": "sing dummy or nonsense words, then fit real words", "lyrics-first": "write the words first", "chords-first": "start from chords on guitar or piano", "beat-first": "start from a beat or track", "loop-layers": "build by layering loops", "harmony-stack": "stack many voice layers", "home-demo": "make the demo at home", "co-write": "write with a partner", "title-first": "start from a title or one line", "many-drafts": "write many versions and keep the best", "raga-based": "start from a raga", "freestyle": "sing it in the moment, nothing written" };
  function tipsLoad() { if (tips) return; tips = []; fetch("compose-tips.json", { cache: "no-cache" }).then(r => r.ok ? r.json() : []).then(j => { tips = Array.isArray(j) ? j.filter(t => t && t.artist && t.how && /^https:\/\//.test(t.url || "")) : []; tipAt = Math.floor(Date.now() / 864e5) * 3 % Math.max(1, tips.length); if (view === "compose" && !cr && !tap) render(); }).catch(() => {}); }
  window.cmpTips = () => { tipAt += 3; render(); };
  window.cmpTipTag = k => { tipTag = tipTag === k || !k ? null : k; tipAt = 0; render(); };
  window.cmpTipAll = () => { tipAll = !tipAll; render(); };
  function tipsCard() {
    if (!tips || !tips.length) return "";
    const cnt = {}; tips.forEach(t => cnt[t.tag] = (cnt[t.tag] || 0) + 1);
    const all = Object.entries(cnt).sort((a, b) => b[1] - a[1]), rows = tipAll ? all : all.slice(0, 6), pool = tipTag ? tips.filter(t => t.tag === tipTag) : tips, show = [0, 1, 2].map(k => pool[(tipAt + k) % pool.length]).filter((t, i, a) => t && a.indexOf(t) === i);
    return `<div class="card"><h2>How ${tips.length} artists make a song</h2>
      <div class="dim text-[13px]">Short summaries of interviews and articles, in plain words. Each has its source: open it for the exact words. ✓✓ = a second reader checked it against the page (${tips.filter(t => t.c).length} of ${tips.length}). Tap a row to see who works that way.</div>
      <div class="mt-2 text-[14px]"><div class="flex justify-between gap-3 dim text-xs pb-1"><span>WHAT THEY DO</span><span>ARTISTS</span></div>${rows.map(([k, n]) => `<button class="w-full text-left border-t border-line py-1.5 flex justify-between gap-3 ${tipTag === k ? "text-accent" : ""}" onclick="cmpTipTag('${esc(k)}')"><span>${tipTag === k ? "✓ " : ""}${esc(TAG[k] || k)}</span><b>${n}</b></button>`).join("")}</div>
      ${all.length > 6 ? `<button class="btn sm mt-2" onclick="cmpTipAll()">${tipAll ? "Show top 6 ways" : "Show all " + all.length + " ways"}</button>` : ""}
      <div class="dim text-xs mt-3">${tipTag ? `${pool.length} ${pool.length === 1 ? "ARTIST" : "ARTISTS"}: ${esc((TAG[tipTag] || tipTag).toUpperCase())}` : "3 ARTISTS AT A TIME"}</div>
      ${show.map(t => `<div class="border-t border-line py-2.5 mt-1"><b>${esc(t.artist)}</b> <span class="dim text-[13px]">${esc(t.region || "")}${STAGE[t.stage] ? " · " + STAGE[t.stage] : ""}</span><div class="mt-0.5">${esc(t.how)}</div><a class="text-accent text-[13px]" href="${esc(t.url)}" target="_blank" rel="noopener">Source: ${esc(t.source || "link")}</a>${t.c ? ` <span class="good text-[13px]" title="Checked twice against the page">✓✓</span>` : ""}</div>`).join("")}
      <div class="row mt-2">${pool.length > 3 ? `<button class="btn sm" onclick="cmpTips()">Show 3 more</button>` : ""}${tipTag ? `<button class="btn sm" onclick="cmpTipTag('')">All artists</button>` : ""}</div></div>`;
  }

  /* ---- the page ---- */
  const row = (k, ind, intl) => `<div class="border-t border-line py-2 dim text-[13px]">${k}</div><div class="border-t border-line py-2 pr-2 min-w-0 break-words">${ind}</div><div class="border-t border-line py-2 min-w-0 break-words">${intl}</div>`;
  function ideaCard(it) {
    if (tap && tap.id === it.id) return `<div class="card !border-accent"><h2>Tap the beat</h2><div class="mt-1">Your tune is playing. Tap the big button on every beat, like clapping along. Keep going to the end.</div>
      <button class="btn primary w-full !py-8 !text-2xl mt-3" style="touch-action:manipulation" onpointerdown="cmpTap()">TAP</button>
      <div class="row mt-3"><b id="cmpTapN">${tapText()}</b><span class="flex-1"></span><button class="btn sm primary" onclick="cmpTapEnd(true)">Done</button><button class="btn sm" onclick="cmpTapEnd(false)">Cancel</button></div>
      <div class="dim text-[13px] mt-2">On a computer, press the space bar. Bluetooth earphones play late: use the speaker or wired earphones for this.</div></div>`;
    const a = A(it), base = baseOf(a), rg = a.ragas[0], sc = a.scales[0], beat = hasBeat(a), ch = CMP.chords(a.ns, a.sa, a.tp), lps = CMP.loops(a.ns, a.sa, a.tp).slice(0, 3), ids = CMP.ideas(a.ns, a.sa, rg), hs = CMP.hints(a.ns, a.sa, rg), mx = CMP.mixes(a.ns, a.sa, rg), z = CMP.zone(a.ns, ZONE[0], ZONE[1], BRK), cap = CMP.capo(a.sa, ch.mode), mine = mod(sa()), cents = Math.round((it.off || 0) * 100), tr = it.tr || 0, fr = n => Math.abs(n) + (Math.abs(n) === 1 ? " fret" : " frets"), slide = Math.round((it.drift || 0) * 100), ls = lines(a.ns);
    const shape = c => c.root === null ? "–" : N[mod(c.root - cap.capo)] + c.q, bars8 = chAll ? ch.bars : ch.bars.slice(0, 16), close = a.reads.length > 1 && a.reads[0].score - a.reads[1].score < 0.08 && it.sa === null;
    const opts = a.reads.map(r => ({ sa: r.sa, raga: r.raga })); [mine, a.sa].forEach(pc => { if (!opts.some(o => o.sa === pc)) opts.push({ sa: pc, raga: CMP.match(a.ns, pc, CMP.RAGAS)[0] }); });
    const how = a.tp.tapped ? "from your taps" : a.tp.set ? "typed by you" : "found by itself", u = ownUrl(it.id);
    if (!urls[it.id]) { urls[it.id] = "wait"; recGet("c" + it.id).then(b => { urls[it.id] = b ? URL.createObjectURL(b) : "none"; if (open === it.id && view === "compose" && !cr && !tap) render(); }); }
    return `<div class="card !border-accent"><div class="row justify-between"><button class="btn sm" onclick="cmpOpen(null)">← All ideas</button><span class="dim text-[13px]">${it.d} · ${fmt(it.dur)}</span></div>
      <input class="w-full mt-2 !text-[18px] font-bold" value="${esc(it.name)}" onchange="cmpName(this.value)" aria-label="Name of this idea">
      ${u ? `<audio controls src="${u}" class="w-full mt-2"></audio>` : urls[it.id] === "none" ? `<div class="dim text-[13px] mt-2">Your own recording is on the device where you sang it. Notes below are saved on all devices.</div>` : ""}
      <div class="row mt-3"><button class="btn primary" onclick="cmpPlay('tune')">▶ Play my tune as clean notes</button><button class="btn" onclick="cmpPlay('chords')">▶ With chords</button><button class="btn" onclick="cmpPlay('tabla')">▶ With ${kitName(it)}</button><button class="btn" onclick="cmpPlay('all')">▶ All together</button><button id="cmpStopBtn" class="btn hidden" onclick="cmpStop()">■ Stop</button></div>
      <label class="row mt-2 text-[13px]"><span class="dim">Beat sound</span><select class="!w-auto" onchange="cmpKit(this.value)">${[["tabla", "Tabla"], ["cajon", "Cajon"], ["darbuka", "Darbuka"], ["clap", "Claps and shaker"]].map(([k, n]) => `<option value="${k}" ${kitOf(it) === k ? "selected" : ""}>${n}</option>`).join("")}</select></label>
      <div class="grid grid-cols-[52px_1fr_1fr] text-[15px] mt-3"><div></div><div class="dim text-xs pb-1">INDIAN</div><div class="dim text-xs pb-1">INTERNATIONAL</div>
        ${row("Home note", `<b>Sa = ${N[a.sa]}</b>`, `<b>Key of ${N[a.sa]} ${ch.mode}</b>${FLAT[a.sa] ? `<div class="dim text-[13px]">also written ${FLAT[a.sa]} ${ch.mode}</div>` : ""}`)}
        ${row("Scale", `<b>${esc(rg.name)}</b> <span class="dim text-[13px]">${rg.fit}% of your notes</span><div class="dim text-[13px]">Feel: ${esc(rg.mood)}</div>${a.ragas.slice(1).map(r => `<div class="dim text-[13px]">or ${esc(r.name)} ${r.fit}%</div>`).join("")}`, `<b>${esc(sc.name)}</b> <span class="dim text-[13px]">${sc.fit}%</span>${a.scales.slice(1).map(r => `<div class="dim text-[13px]">or ${esc(r.name)} ${r.fit}%</div>`).join("")}`)}
        ${row("Beat", beat ? `<b>${a.tp.meter === 3 ? "Dadra (6)" : "Keherwa (8)"}</b><div class="dim text-[13px]">${a.tp.meter === 3 ? "" : "or Teentaal (16) for a slow song"}</div>` : `<span class="warn">No steady beat found</span>`, beat ? `<b>${a.tp.bpm} BPM, ${a.tp.meter} beats in a bar</b><div class="dim text-[13px]">${a.tp.meter === 3 ? "3/4 or 6/8" : "4/4"} · ${how}</div>` : `<span class="dim text-[13px]">A voice alone rarely keeps a beat the tool can find. Tap it below.</span>`)}
      </div>
      <div class="row mt-2"><button class="btn sm ${beat ? "" : "primary"}" onclick="cmpTapStart()">${a.tp.tapped ? "Tap the beat again" : "Tap the beat"}</button><span class="dim text-[13px]">or BPM</span><input id="cmpBpm" type="number" min="40" max="220" class="w-[76px]" value="${it.bpm || ""}" placeholder="${beat ? a.tp.bpm : "–"}"><select id="cmpMet" class="!w-auto"><option value="">beats: found</option><option value="4" ${it.meter === 4 ? "selected" : ""}>4 beats</option><option value="3" ${it.meter === 3 ? "selected" : ""}>3 beats</option></select><button class="btn sm" onclick="cmpBeat(el('cmpBpm').value,el('cmpMet').value)">Set</button>${it.bpm || it.taps || it.meter ? `<button class="btn sm" onclick="cmpBeatClear()">Find again</button>` : ""}</div>

      <h3 class="mt-4">Which note is home (Sa)?</h3>
      <div class="dim text-[13px]">One tune can be read from more than one Sa. Hear each with tanpura. The right Sa feels like rest.</div>
      ${close ? `<div class="warn text-[13px] mt-1">The first two are close. Hear both before you trust the raga and chords.</div>` : ""}
      ${opts.map(o => `<div class="row border-t border-line py-2"><div class="flex-1 min-w-[170px]"><b>Sa = ${N[o.sa]}</b> · ${esc(o.raga.name)} <span class="dim text-[13px]">${o.raga.fit}%${o.sa === mine ? " · your riyaz Sa" : ""}</span></div><button class="btn sm" onclick="cmpPlay('drone',${o.sa})">▶ Hear with tanpura</button>${o.sa === a.sa ? `<span class="good text-[13px] min-w-[70px] text-center">✓ in use</span>` : `<button class="btn sm primary min-w-[70px]" onclick="cmpSa(${o.sa})">Use this</button>`}</div>`).join("")}
      <div class="row mt-1 text-[13px]"><span class="dim">Other Sa</span><select class="!w-auto" onchange="cmpSa(this.value)"><option value="">${it.sa === null ? "Found by itself" : "Find again"}</option>${N.map((x, i) => `<option value="${i}" ${it.sa === i ? "selected" : ""}>${x}</option>`).join("")}</select></div>
      <div class="dim text-xs mt-1.5">Raga here means "closest by the notes you used". A raga also has its own way of moving, so take it as a starting point, not a verdict.</div>
      ${tr ? `<div class="text-[13px] mt-2">Moved <b>${fr(tr)} ${tr < 0 ? "lower" : "higher"}</b> than you sang it. Clean notes, chords and names are in the new key. Your own recording still plays in the old key.</div>`
      : Math.abs(cents) >= 35 ? `<div class="text-[13px] mt-2">You sang about halfway between two keys: <b>${Math.abs(cents)} cents ${cents < 0 ? "below" : "above"} ${N[a.sa]}</b>, so ${N[mod(a.sa + (cents < 0 ? -1 : 1))]} is as near. Pick one before guitar: stay here, or press "1 fret ${cents < 0 ? "lower" : "higher"}" at the bottom.</div>`
      : Math.abs(cents) >= 15 ? `<div class="text-[13px] mt-2">You sang <b>${Math.abs(cents)} cents ${cents < 0 ? "below" : "above"}</b> standard tuning. Fine for a voice idea. Before guitar, sing along with the clean notes above to lock the key.</div>` : ""}
      ${Math.abs(slide) >= 30 ? `<div class="text-[13px] mt-2">Your key slid <b>${Math.abs(slide)} cents ${slide < 0 ? "down" : "up"}</b> from start to end. Normal without an instrument. For the real recording, keep tanpura or one guitar chord in your ear.</div>` : ""}

      <h3 class="mt-4">Your notes</h3>
      <div class="drill !max-h-[240px] !text-[16px] mt-1">${ls.map(l => `<div class="mb-2"><div><b>${l.map(n => esc(swar(n.p, base)) + (n.d >= 0.8 ? " –" : "")).join(" ")}</b></div><div class="dim text-[13px]">${l.map(n => nName(n.p)).join(" ")}</div></div>`).join("")}</div>
      <div class="dim text-xs mt-1">Dot before = low octave. Mark after = high octave. Dash = held long. Small re ga dha ni = komal. ma = normal Ma, big Ma = tivra (sharp) Ma. Fast turns and slides between notes are left out.</div>

      <h3 class="mt-4">Chords that fit</h3>
      ${bars8.length ? `<div class="grid grid-cols-4 gap-1.5 mt-2">${bars8.map((b, i) => `<div class="border border-line rounded-lg px-1 py-1 text-center min-w-0"><div class="dim text-[11px]">${i + 1}</div><div class="text-[17px] font-bold leading-tight">${cName(b)}</div><div class="dim text-xs">${b.rn}</div>${cap.capo ? `<div class="text-accent text-[13px]">${shape(b)}</div>` : ""}</div>`).join("")}</div>
      <div class="dim text-xs mt-1">Read left to right, 4 ${beat ? "bars" : "parts"} a line. Under each chord: its number in the key${cap.capo ? ", then in blue the shape to play with the capo" : ""}.</div>
      ${ch.bars.length > 16 ? `<button class="btn sm mt-1" onclick="cmpChAll()">${chAll ? "Show first 16" : "Show all " + ch.bars.length}</button>` : ""}` : ""}
      ${cap.capo ? `<div class="text-[13px] mt-1">Guitar: put <b>capo on fret ${cap.capo}</b> and play the blue shapes. Same sound, open chords.</div>` : ""}
      <div class="dim text-[13px] mt-2">Known 4-chord loops, best fit first:</div>
      ${lps.map((l, i) => `<div class="row border-t border-line py-1.5"><div class="flex-1 min-w-[150px]"><b>${l.cs.map(cName).join(" – ")}</b><div class="dim text-[13px]">${l.rns.join(" – ")}${cap.capo ? " · capo " + cap.capo + ": " + l.cs.map(shape).join(" – ") : ""}</div></div><span class="dim text-[13px]">${l.fit}% fit</span><button class="btn sm" onclick="cmpPlay('loop',${i})">▶ Hear</button></div>`).join("")}
      <div class="dim text-xs mt-1">${beat ? "One chord per bar." : "No beat yet, so one chord per 2 seconds. Tap the beat to get real bars."} Chords are a suggestion from your notes. Your ear decides.</div>

      ${ids.length ? `<h3 class="mt-4">Where the next line can go</h3><div class="dim text-[13px]">Made from your own last line. Hear it, then sing it.</div>
      ${ids.map((x, i) => `<div class="border-t border-line py-2"><div class="row"><div class="flex-1 min-w-[200px]"><b>${esc(x.title)}</b><div class="text-[13px]">${esc(x.txt)}</div></div><button class="btn sm" onclick="cmpPlay('idea',${i})">▶ Hear</button></div><div class="mt-1 text-[15px]"><b>${x.notes.map(n => esc(swar(n.p, base))).join(" ")}</b></div></div>`).join("")}` : ""}
      ${hs.length ? `<div class="dim text-[13px] mt-3">For the second part (antara):</div><ul class="pl-5 list-disc text-[14px]">${hs.map(h => `<li class="mt-1">${esc(h)}</li>`).join("")}</ul>` : ""}

      ${mx.length ? `<h3 class="mt-4">Colours you can mix in</h3><div class="dim text-[13px]">Change one note and the mood changes.</div>${mx.map((m, i) => `<div class="row border-t border-line py-2"><div class="flex-1 min-w-[200px]">Sing <b>${SWR[m.to]}</b> in place of <b>${SWR[m.from]}</b>: <b>${esc(m.name)}</b> <span class="dim text-[13px]">${esc(m.mood)}</span></div><button class="btn sm" onclick="cmpPlay('mix',${i})">▶ Hear your tune this way</button></div>`).join("")}
      <div class="text-[13px] mt-2">Chord colours: ${ch.mode === "major" ? `try <b>${N[mod(a.sa + 10)]}</b> (♭VII) or <b>${N[mod(a.sa + 5)]}m</b> (minor iv) for one bar` : `try <b>${N[mod(a.sa + 7)]}</b> (major V) before going home, or <b>${N[mod(a.sa + 5)]}</b> (major IV) for a brighter bar`}.</div>` : ""}

      ${z ? `<h3 class="mt-4">Does it sit in your voice?</h3><div class="border-t border-line py-1.5 flex justify-between gap-3 mt-1"><span class="dim text-[13px]">Lowest · middle · highest</span><b>${nName(z.low)} · ${nName(z.mid)} · ${nName(z.top)}</b></div><div class="border-t border-line py-1.5 flex justify-between gap-3"><span class="dim text-[13px]">Time in your break zone (C4 to E4)</span><b class="${z.inBrk > 25 ? "warn" : "good"}">${z.inBrk}%</b></div>
      <div class="mt-1">${z.shift ? `Middle of the tune is outside your strong zone (F♯3 to B3). Better: <b>${fr(z.shift)} ${z.shift < 0 ? "lower" : "higher"}</b>, Sa = <b>${N[mod(a.sa + z.shift)]}</b>.` : z.inBrk > 25 ? "Middle is in your strong zone, but a lot of time is in the break zone. Keep those notes short or soft." : "Middle of the tune is in your strong zone. Good key for you."}</div>
      <div class="row mt-2">${z.shift ? `<button class="btn sm primary" onclick="cmpMove(${z.shift})">Move it ${fr(z.shift)} ${z.shift < 0 ? "lower" : "higher"}</button>` : ""}<button class="btn sm" onclick="cmpMove(-1)">1 fret lower</button><button class="btn sm" onclick="cmpMove(1)">1 fret higher</button>${tr ? `<button class="btn sm" onclick="cmpMove(${-tr})">Back to where I sang it</button>` : ""}</div>
      <div class="dim text-xs mt-1">Moving changes the key of the clean notes and chords, so you can hear and sing the tune where it suits you.</div>` : ""}
      <div class="row mt-4"><button class="btn sm" onclick="cmpDel(${it.id})">Delete this idea</button></div></div>`;
  }
  window.vCompose = () => {
    tipsLoad();
    const it = idea(), all = list();
    const rec = `<div class="card ${cr ? "!border-accent" : ""}"><h2>Compose a new song</h2>
      ${cr ? `<div class="row mt-2"><button class="btn primary !text-base !px-5 !py-2.5" onclick="cmpRec()">■ Stop · <span id="cmpClock">0:00</span></button><span id="cmpLive" class="dim text-base">…</span></div><div class="dim text-[13px] mt-2">Sing now. Stop when the idea is over. It stops by itself at 3 minutes.</div>`
      : `<div class="mt-1">Hum or sing your new tune. No words needed: use "la" or "na".</div>
        <div class="row mt-3"><button class="btn primary !text-base !px-5 !py-2.5" onclick="cmpRec()">● Record a tune</button></div>
        <div class="dim text-[13px] mt-2">Voice only. No guitar and no speaker sound, or their notes get mixed into yours. 10 seconds to 3 minutes.</div>
        <div class="text-[13px] mt-2">You get: your notes in sargam and letters · Sa · closest raga and scale · beat and taal · chords · ideas for the next line.</div>`}</div>`;
    if (cr) return rec;
    if (it) return ideaCard(it) + (tap ? "" : tipsCard());
    return rec + (all.length ? `<div class="card"><h2>Your ideas</h2>${all.map(x => { const a = A(x); return `<div class="row border-t border-line py-2.5"><div class="flex-1 min-w-[180px]"><b>${esc(x.name)}</b><div class="dim text-[13px]">${x.d} · ${fmt(x.dur)} · Sa ${N[a.sa]} · ${esc(a.ragas[0].name.split(" / ")[0])}${hasBeat(a) ? " · " + a.tp.bpm + " BPM" : ""}</div></div><button class="btn sm primary" onclick="cmpOpen(${x.id})">Open</button><button class="btn sm" onclick="cmpDel(${x.id})">Delete</button></div>`; }).join("")}</div>` : "") + tipsCard();
  };
})();
