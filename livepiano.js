/* Live piano: a full-screen keyboard. While you sing it lights the note you are on, shows your scale,
   draws the line of your voice above the keys, and shows what you play: exact keys from a MIDI keyboard,
   or the chord it hears through the microphone (guitar or piano).
   Uses the Live voice microphone (listeners, micToggle, analyser2, detectChord), sounds (key_play) and saved state (S, save). */
(() => {
  const SC = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] };
  const SWR = ["Sa", "re", "Re", "ga", "Ga", "ma", "Ma", "Pa", "dha", "Dha", "ni", "Ni"];
  const RANGES = { low: [36, 60], mid: [48, 72], wide: [36, 84] };
  const DEF = { root: 2, mode: "major" };
  const st = () => (S ? (S.hk = S.hk || { ...DEF }) : DEF);
  const lp = { open: false, range: "mid", sung: null, cents: 0, trail: [], midi: new Set(), heard: null, heardAt: 0, tick: 0, sungList: [], run: { n: null, k: 0 }, midiOk: null };
  const nm = m => NOTE[mod12(m)], oct = m => Math.floor(m / 12) - 1, full = m => nm(m) + oct(m);
  const pcs = () => SC[st().mode].map(x => mod12(x + st().root));
  const scaleName = () => NOTE[st().root] + " " + st().mode;
  const swarOf = m => SWR[mod12(m - st().root)];
  const isBlack = m => [1, 3, 6, 8, 10].includes(mod12(m));

  /* ---------- layout ---------- */
  const box = document.createElement("div");
  box.id = "lpView"; box.className = "hidden fixed inset-0 z-40 bg-stage overflow-y-auto"; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "Live piano");
  box.innerHTML = `<div class="max-w-[1400px] mx-auto p-3 sm:p-5 grid gap-3">
    <div class="row justify-between flex-wrap gap-2">
      <h2 class="m-0 text-xl">Live piano</h2>
      <div class="row flex-wrap gap-2">
        <label class="row gap-1 text-[13px]">Scale <select id="lpRoot" class="!w-auto"></select><select id="lpMode" class="!w-auto"><option value="major">major</option><option value="minor">minor</option></select></label>
        <label class="row gap-1 text-[13px]">Keys <select id="lpRange" class="!w-auto"><option value="low">C2–C4 (low voice)</option><option value="mid">C3–C5</option><option value="wide">C2–C6 (all)</option></select></label>
        <button class="btn sm primary" id="lpMic">Mic on</button>
        <button class="btn sm" id="lpClose" aria-label="Close live piano">Close</button>
      </div>
    </div>
    <div class="grid gap-3 sm:grid-cols-3">
      <div class="card !m-0"><div class="dim text-xs">You sing</div><div class="row items-end gap-3"><div id="lpSung" class="text-5xl font-bold leading-none">–</div><div><div id="lpSwar" class="text-lg"></div><div id="lpFit" class="dim text-[13px]">Turn the mic on and sing</div></div></div>
        <div class="cents mt-2"><i id="lpNeedle"></i></div><div class="row dim justify-between text-xs"><span>flat</span><span id="lpCents">0 cents</span><span>sharp</span></div></div>
      <div class="card !m-0"><div class="dim text-xs">You play</div><div id="lpPlay" class="text-4xl font-bold leading-none mt-1">–</div><div id="lpPlaySub" class="dim text-[13px] mt-1">Play guitar or piano near the mic, or plug in a MIDI keyboard</div></div>
      <div class="card !m-0"><div class="dim text-xs">Together</div><div id="lpTog" class="text-2xl font-bold leading-tight mt-1">–</div><div id="lpTogSub" class="dim text-[13px] mt-1">Shows if your voice fits the chord you play</div></div>
    </div>
    <div class="card !m-0 !p-2"><canvas id="lpTrail" class="w-full h-[30vh] min-h-[160px] !bg-transparent"></canvas>
      <div id="lpKeys" class="relative h-[26vh] min-h-[140px] max-h-[260px] select-none mt-1" aria-label="Piano keyboard"></div>
      <div class="row flex-wrap gap-3 text-xs dim mt-2"><span class="row gap-1"><i class="inline-block w-3 h-3 rounded-sm" style="background:var(--accent)"></i>you sing</span><span class="row gap-1"><i class="inline-block w-3 h-3 rounded-sm" style="background:var(--warn)"></i>you play</span><span class="row gap-1"><i class="inline-block w-3 h-3 rounded-sm" style="background:color-mix(in srgb,var(--good) 35%,white)"></i>in scale</span><span id="lpScaleTxt"></span></div></div>
    <div class="card !m-0"><div class="row justify-between"><b>Notes you sang</b><span class="row gap-2"><button class="btn sm" id="lpPlayBack">Play back</button><button class="btn sm" id="lpClear">Clear</button></span></div><div id="lpList" class="flex flex-wrap gap-1.5 mt-1.5 text-[13px]"></div>
      <details class="text-[13px] mt-2"><summary class="cursor-pointer dim">How to use it</summary><ul class="pl-5 mt-1 list-disc">
        <li>Pick your song's scale. Green keys are in the scale.</li>
        <li>Sing: the key you are on lights up, and your voice draws a line above the keys. The needle shows if you are a little flat or sharp.</li>
        <li>Play a chord on guitar or piano: its notes light up in orange. With a MIDI keyboard plugged in (Chrome or Edge), you see the exact keys you press.</li>
        <li>"Together" tells you if the note you sing is in the chord you play (best), in the scale (fine) or outside it (clash).</li>
        <li>Use headphones if you play the guide from Logic, so the mic hears only you and your instrument.</li></ul></details></div>
  </div>`;
  document.body.appendChild(box);

  el("lpRoot").innerHTML = NOTE.map((n, i) => `<option value="${i}">${n}</option>`).join("");
  const syncSel = () => { el("lpRoot").value = st().root; el("lpMode").value = st().mode; el("lpRange").value = lp.range; };
  const setScale = () => { st().root = +el("lpRoot").value; st().mode = el("lpMode").value; if (S) save();
    const r = el("hkRoot"), md = el("hkMode"); if (r && md) { r.value = st().root; md.value = st().mode; r.dispatchEvent(new Event("change")); } paintKeys(); paintText(); };
  el("lpRoot").onchange = setScale; el("lpMode").onchange = setScale;
  el("lpRange").onchange = e => { lp.range = e.target.value; try { localStorage.setItem("gigcoach-lp-range", lp.range); } catch (_) {} paintKeys(); };
  try { lp.range = localStorage.getItem("gigcoach-lp-range") || "mid"; } catch (_) {}
  el("lpClose").onclick = () => lpShow(false);
  el("lpMic").onclick = () => micToggle().then(() => { const b = el("micBtn"); if (b) b.classList.toggle("primary", !micOn); micPaint(); });
  el("lpClear").onclick = () => { lp.sungList.length = 0; paintList(); };
  el("lpPlayBack").onclick = () => loadSounds().then(() => lp.sungList.slice(-16).forEach((m, i) => playNote(m, 0.5, i * 0.55)));
  window.lp_key = m => key_play(m);
  document.addEventListener("keydown", e => { if (lp.open && e.key === "Escape") lpShow(false); });
  const micPaint = () => { el("lpMic").textContent = micOn ? "Mic off" : "Mic on"; el("lpMic").classList.toggle("primary", !micOn); };

  /* ---------- keyboard geometry ---------- */
  const keysIn = () => { const [lo, hi] = RANGES[lp.range]; const a = []; for (let m = lo; m <= hi; m++) a.push(m); return a; };
  function geo() {
    const all = keysIn(), whites = all.filter(m => !isBlack(m)), w = 100 / whites.length, cx = {};
    whites.forEach((m, i) => { cx[m] = (i + 0.5) * w; });
    all.filter(isBlack).forEach(m => { cx[m] = (whites.indexOf(m - 1) + 1) * w; });
    return { all, whites, w, cx, lo: all[0], hi: all[all.length - 1] };
  }
  const xOf = (g, m) => { const a = Math.floor(m), b = a + 1, f = m - a; if (a < g.lo) return g.cx[g.lo]; if (b > g.hi) return g.cx[g.hi]; return g.cx[a] + (g.cx[b] - g.cx[a]) * f; };
  const playing = () => (lp.midi.size ? [...lp.midi] : lp.heard ? lp.heard.notes : []);
  const playPcs = () => new Set(playing().map(mod12));

  function paintKeys() {
    const g = geo(), P = pcs(), sung = lp.sung === null ? null : Math.round(lp.sung), pl = new Set(playing()), pp = playPcs(), exact = lp.midi.size > 0;
    const key = (m, black) => {
      const inS = P.includes(mod12(m)), isSung = m === sung, isPlay = exact ? pl.has(m) : pp.has(mod12(m));
      const bg = isSung ? "var(--accent)" : isPlay ? "var(--warn)" : black ? (inS ? "color-mix(in srgb,var(--good) 55%,black)" : "#1f1f22") : (inS ? "color-mix(in srgb,var(--good) 30%,white)" : "#fff");
      const fg = isSung || isPlay || black ? "#fff" : "#333";
      const left = black ? g.cx[m] - g.w * 0.32 : g.cx[m] - g.w / 2, width = black ? g.w * 0.64 : g.w;
      const lab = black ? (inS ? nm(m) : "") : nm(m) + (mod12(m) === 0 ? oct(m) : "");
      const sw = inS ? swarOf(m) : "";
      return `<button type="button" onclick="lp_key(${m})" aria-label="${full(m)}${inS ? ", in scale" : ""}" class="absolute top-0 ${black ? "h-[60%] z-10 rounded-b-md" : "h-full rounded-b-lg border border-line"}" style="left:${left}%;width:${width}%;background:${bg};color:${fg}">
        <span class="absolute bottom-1.5 left-0 right-0 text-center leading-tight ${black ? "text-[10px]" : "text-[12px] font-semibold"}">${lab}${sw && !black ? `<br><span class="font-normal opacity-80">${sw}</span>` : ""}</span></button>`;
    };
    el("lpKeys").innerHTML = g.whites.map(m => key(m, false)).join("") + g.all.filter(isBlack).map(m => key(m, true)).join("");
    el("lpScaleTxt").textContent = scaleName() + ": " + P.map(p => NOTE[p]).join(" ");
  }

  /* ---------- voice trail ---------- */
  function drawTrail() {
    const c = el("lpTrail"), r = c.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    if (c.width !== Math.round(r.width * dpr) || c.height !== Math.round(r.height * dpr)) { c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr); }
    const G = c.getContext("2d"), W = c.width, H = c.height, g = geo(), P = pcs(), X = m => xOf(g, m) / 100 * W;
    G.clearRect(0, 0, W, H);
    g.all.forEach(m => { if (!P.includes(mod12(m))) return; G.fillStyle = tc("good", mod12(m) === st().root ? 0.16 : 0.07); const hw = (isBlack(m) ? 0.32 : 0.5) * g.w / 100 * W; G.fillRect(X(m) - hw, 0, hw * 2, H); });
    const N = lp.trail.length, rowH = H / 150; // newest at the bottom, next to the keys
    G.fillStyle = tc("warn", 0.35);
    lp.trail.forEach((p, i) => { if (!p.play) return; const y = H - (N - i) * rowH; p.play.forEach(m => G.fillRect(X(m) - 3 * dpr, y, 6 * dpr, rowH + 0.5)); });
    G.strokeStyle = tc("accent", 1); G.lineWidth = 4 * dpr; G.lineCap = "round"; G.beginPath(); let pen = false;
    lp.trail.forEach((p, i) => { const y = H - (N - i) * rowH; if (p.m === null || p.m < g.lo - 0.5 || p.m > g.hi + 0.5) { pen = false; return; } const x = X(p.m); if (pen) G.lineTo(x, y); else G.moveTo(x, y); pen = true; });
    G.stroke();
  }

  /* ---------- text ---------- */
  function paintText() {
    const P = pcs(), s = lp.sung === null ? null : Math.round(lp.sung);
    if (s === null) { el("lpSung").textContent = "–"; el("lpSwar").textContent = ""; el("lpFit").className = "dim text-[13px]"; el("lpFit").textContent = micOn ? "Sing or hum" : "Turn the mic on and sing"; }
    else {
      const inS = P.includes(mod12(s));
      el("lpSung").textContent = full(s); el("lpSwar").textContent = inS ? swarOf(s) + " · note " + (P.indexOf(mod12(s)) + 1) + " of " + scaleName() : "";
      el("lpFit").className = "text-[13px] " + (inS ? "good" : "bad"); el("lpFit").textContent = inS ? "In the scale" : "Not in " + scaleName();
      const c = Math.round(lp.cents); el("lpNeedle").style.left = (50 + c) + "%"; el("lpNeedle").style.background = Math.abs(c) <= 15 ? "var(--good)" : "var(--bad)";
      el("lpCents").textContent = (c > 0 ? "+" : "") + c + " cents" + (Math.abs(c) <= 15 ? " ✓" : c > 0 ? " sharp" : " flat");
    }
    const pl = playing();
    if (lp.midi.size) { el("lpPlay").textContent = [...lp.midi].sort((a, b) => a - b).map(full).join(" "); el("lpPlaySub").textContent = "From your MIDI keyboard"; }
    else if (lp.heard) { el("lpPlay").textContent = lp.heard.name; el("lpPlaySub").textContent = "Chord heard: " + lp.heard.notes.map(nm).join(" ") + (lp.heard.pcs.every(p => P.includes(p)) ? " · in the scale" : " · has notes outside the scale"); }
    else { el("lpPlay").textContent = "–"; el("lpPlaySub").textContent = lp.midiOk ? "MIDI keyboard connected. Press some keys, or play near the mic" : "Play guitar or piano near the mic, or plug in a MIDI keyboard"; }
    const pp = playPcs();
    if (s === null || !pl.length) { el("lpTog").className = "text-2xl font-bold leading-tight mt-1"; el("lpTog").textContent = "–"; el("lpTogSub").textContent = "Sing and play together to see if they fit"; }
    else if (pp.has(mod12(s))) { el("lpTog").className = "text-2xl font-bold leading-tight mt-1 good"; el("lpTog").textContent = nm(s) + " is in the chord ✓"; el("lpTogSub").textContent = "Strongest fit: your note is one of the chord's notes."; }
    else if (P.includes(mod12(s))) { el("lpTog").className = "text-2xl font-bold leading-tight mt-1 warn"; el("lpTog").textContent = nm(s) + " fits the scale"; el("lpTogSub").textContent = "Fine as a passing note. Land on a chord note when you hold it."; }
    else { el("lpTog").className = "text-2xl font-bold leading-tight mt-1 bad"; el("lpTog").textContent = nm(s) + " clashes"; el("lpTogSub").textContent = "Not in the chord or the scale. Try " + near(s).map(full).join(" or ") + "."; }
  }
  const near = s => { const P = pcs(), pp = playPcs(); return [s - 1, s + 1, s - 2, s + 2, s - 3, s + 3].filter(x => pp.has(mod12(x)) || P.includes(mod12(x))).sort((x, y) => (pp.has(mod12(y)) - pp.has(mod12(x))) || (Math.abs(x - s) - Math.abs(y - s))).slice(0, 2); };
  function paintList() {
    const P = pcs();
    el("lpList").innerHTML = lp.sungList.length ? lp.sungList.slice(-32).map(m => `<button type="button" class="pill !text-[13px] ${P.includes(mod12(m)) ? "s3" : "s1"}" onclick="lp_key(${m})">${full(m)} · ${P.includes(mod12(m)) ? swarOf(m) : "✗"}</button>`).join("") : '<span class="dim">Nothing yet. Hold a note for a moment and it is added here.</span>';
  }

  /* ---------- hearing ---------- */
  function heardChord() {
    if (!analyser2 || !buf2 || typeof detectChord !== "function") return;
    try { analyser2.getFloatTimeDomainData(buf2); const c = detectChord(buf2, ac.sampleRate);
      if (c && c.name) { const root = pcOfName(c.name), minor = /m(?!aj)/.test(c.name.slice(1)); if (root < 0) return;
        const ps = [root, mod12(root + (minor ? 3 : 4)), mod12(root + 7)], base = 48 + mod12(root - 48 + 12);
        lp.heard = { name: c.name, pcs: ps, notes: [base, base + (minor ? 3 : 4), base + 7] }; lp.heardAt = Date.now(); }
    } catch (_) {}
  }
  const pcOfName = n => { const m = String(n).match(/^([A-G])([#♯b♭]?)/); if (!m) return -1; const b = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]]; return mod12(b + (/[#♯]/.test(m[2]) ? 1 : /[b♭]/.test(m[2]) ? -1 : 0)); };
  function hear(m) {
    if (!lp.open) return;
    lp.tick++;
    if (lp.tick % 6 === 0) { heardChord(); if (lp.heard && Date.now() - lp.heardAt > 1500) lp.heard = null; }
    if (m === null) { lp.run = { n: null, k: 0 }; if (lp.sung !== null && Date.now() - (lp.lastAt || 0) > 350) lp.sung = null; }
    else { lp.sung = m; lp.lastAt = Date.now(); lp.cents = (m - Math.round(m)) * 100; const n = Math.round(m);
      lp.run = lp.run.n === n ? { n, k: lp.run.k + 1 } : { n, k: 1 };
      if (lp.run.k === 5 && lp.sungList[lp.sungList.length - 1] !== n) { lp.sungList.push(n); if (lp.sungList.length > 96) lp.sungList.shift(); paintList(); } }
    lp.trail.push({ m: lp.sung, play: playing().length ? playing() : null }); if (lp.trail.length > 150) lp.trail.shift();
    const sig = (lp.sung === null ? "" : Math.round(lp.sung)) + "|" + playing().join(",") + "|" + lp.midi.size;
    if (sig !== lp.sig) { lp.sig = sig; paintKeys(); }
    paintText(); drawTrail();
  }
  listeners.add(hear);

  /* ---------- MIDI keyboard (Chrome, Edge) ---------- */
  function midiStart() {
    if (lp.midiOk !== null || !navigator.requestMIDIAccess) { if (!navigator.requestMIDIAccess) lp.midiOk = false; return; }
    navigator.requestMIDIAccess().then(acc => {
      const bind = () => acc.inputs.forEach(inp => { inp.onmidimessage = e => { const [s, n, v] = e.data, k = s & 0xf0;
        if (k === 0x90 && v > 0) lp.midi.add(n); else if (k === 0x80 || (k === 0x90 && v === 0)) lp.midi.delete(n); else return;
        if (lp.open && !micOn) { paintKeys(); paintText(); } }; });
      bind(); acc.onstatechange = bind; lp.midiOk = acc.inputs.size > 0; if (lp.open) paintText();
    }, () => { lp.midiOk = false; });
  }

  /* ---------- open / close ---------- */
  window.lpShow = on => {
    lp.open = on; box.classList.toggle("hidden", !on); document.body.style.overflow = on ? "hidden" : "";
    if (on) { syncSel(); micPaint(); midiStart(); paintKeys(); paintText(); paintList(); requestAnimationFrame(drawTrail); el("lpClose").focus(); }
  };
  addEventListener("resize", () => { if (lp.open) drawTrail(); });

  /* entry points: a button in the top bar and one in the Hum to keys card */
  const bar = el("themeBtn");
  if (bar) { const b = document.createElement("button"); b.className = "btn sm primary"; b.id = "lpOpen"; b.textContent = "Live piano"; b.onclick = () => lpShow(true); bar.before(b); }
  const hk = el("hkCard");
  if (hk) { const b = document.createElement("button"); b.className = "btn sm mt-2"; b.textContent = "Open big live piano"; b.onclick = () => lpShow(true); hk.querySelector("details")?.before(b); }
})();
