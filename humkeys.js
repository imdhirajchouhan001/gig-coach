/* Hum to keys: hum or sing, see each note, and see which keys and chords of your chosen scale fit it.
   Uses the Live voice microphone (listeners), the harmonium sound (key_play) and the saved state (S, save). */
(() => {
  const SC = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10] };
  const RN = { major: ["I", "ii", "iii", "IV", "V", "vi", "vii°"], minor: ["i", "ii°", "III", "iv", "v", "VI", "VII"] };
  const LO = 48, HI = 72; // keyboard C3 to C5
  const DEF = { root: 2, mode: "major" }; // default D major until saved data loads
  const st = () => (S ? (S.hk = S.hk || { ...DEF }) : DEF);
  const notes = []; let run = { n: null, k: 0 }, lastSeen = 0, live = null;

  const scalePcs = () => SC[st().mode].map(x => mod12(x + st().root));
  const inScale = m => scalePcs().includes(mod12(m));
  const nm = m => NOTE[mod12(m)];
  const deg = m => { const i = scalePcs().indexOf(mod12(m)); return i < 0 ? "" : String(i + 1); };
  function chords() {
    const P = scalePcs(), seq = notes.slice(-8).map(mod12);
    return P.map((r, i) => {
      const tri = [P[i], P[(i + 2) % 7], P[(i + 4) % 7]], q = RN[st().mode][i];
      const name = NOTE[r] + (q.includes("°") ? "dim" : q === q.toLowerCase() ? "m" : "");
      const hit = seq.length ? seq.filter(p => tri.includes(p)).length / seq.length : 0;
      return { name, q, tri, hit, hasLast: seq.length && tri.includes(seq[seq.length - 1]) };
    }).sort((a, b) => (b.hasLast - a.hasLast) || (b.hit - a.hit));
  }

  const card = document.createElement("div");
  card.className = "card"; card.id = "hkCard";
  card.innerHTML = `<div class="row justify-between"><h2 class="m-0">Hum to keys</h2>
    <div class="row"><select id="hkRoot" aria-label="Scale root" class="!w-auto"></select><select id="hkMode" aria-label="Major or minor" class="!w-auto"><option value="major">major</option><option value="minor">minor</option></select></div></div>
    <div class="dim text-[13px] mt-1">Turn the mic on and hum. Each note you hold shows on the keys, with the chords that fit.</div>
    <div class="row mt-2 items-end"><div class="big" id="hkNote">–</div><div><div id="hkFit" class="dim">Waiting for your voice</div><div id="hkScale" class="dim text-xs"></div></div></div>
    <div id="hkKeys" class="relative h-[86px] mt-2 select-none" aria-label="Keyboard"></div>
    <div class="row justify-between mt-3"><b>Notes you hummed</b><span class="row"><button class="btn sm" id="hkPlay">Play back</button><button class="btn sm" id="hkClear">Clear</button></span></div>
    <div id="hkSeq" class="flex flex-wrap gap-1.5 mt-1.5 text-[13px]"></div>
    <div class="mt-3"><b>Chords that fit</b> <span class="dim text-xs">(best for your last notes first)</span></div>
    <div id="hkChords" class="grid gap-1.5 mt-1.5"></div>
    <details class="text-[13px] mt-2"><summary class="cursor-pointer dim">How to use it</summary><ul class="pl-5 mt-1 list-disc">
      <li>Pick your song's scale, for example D major.</li><li>Tinted keys are in the scale. The key you hum lights up.</li>
      <li>Hold each note a moment so it is added to the list. Tap a key or a chord to hear it.</li>
      <li>A note marked "not in scale" means the song may be in another scale, or that note is a passing note.</li></ul></details>`;
  const live0 = el("micBtn") && el("micBtn").closest(".card");
  if (live0) live0.after(card); else document.querySelector("aside")?.prepend(card);

  el("hkRoot").innerHTML = NOTE.map((n, i) => `<option value="${i}">${n}</option>`).join("");
  el("hkRoot").value = st().root; el("hkMode").value = st().mode;
  el("hkRoot").onchange = e => { st().root = +e.target.value; save(); paint(); };
  el("hkMode").onchange = e => { st().mode = e.target.value; save(); paint(); };
  el("hkClear").onclick = () => { notes.length = 0; paint(); };
  el("hkPlay").onclick = () => loadSounds().then(() => notes.slice(-16).forEach((m, i) => playNote(m, 0.5, i * 0.55)));
  window.hk_play = m => key_play(m);
  window.hk_chord = i => { const c = chords()[i]; loadSounds().then(() => c.tri.forEach(p => playNote(LO + p, 1.6))); };

  function keys() {
    const P = scalePcs(), white = [], black = [];
    for (let m = LO; m <= HI; m++) ([1, 3, 6, 8, 10].includes(mod12(m)) ? black : white).push(m);
    const w = 100 / white.length, xOf = m => white.indexOf(m - 1) * w + w * 0.68;
    const k = (m, cls, style) => {
      const on = live !== null && m === live, inS = P.includes(mod12(m));
      return `<button type="button" onclick="hk_play(${m})" title="${nm(m)}${Math.floor(m / 12) - 1}" aria-label="${nm(m)}${Math.floor(m / 12) - 1}${inS ? ", in scale" : ""}" class="${cls} ${on ? "!bg-[var(--accent)]" : ""}" style="${style}"><span class="absolute bottom-1 left-0 right-0 text-center text-[10px] ${on ? "text-white" : "dim"}">${inS ? nm(m) : ""}</span></button>`;
    };
    return white.map((m, i) => k(m, `absolute top-0 h-full border border-line rounded-b ${P.includes(mod12(m)) ? "bg-[color-mix(in_srgb,var(--good)_22%,white)]" : "bg-white"}`, `left:${i * w}%;width:${w}%`)).join("")
      + black.map(m => k(m, `absolute top-0 h-[58%] rounded-b z-10 ${P.includes(mod12(m)) ? "bg-[color-mix(in_srgb,var(--good)_55%,black)]" : "bg-neutral-800"}`, `left:${xOf(m)}%;width:${w * 0.64}%`)).join("");
  }
  function paint() {
    const P = scalePcs();
    el("hkScale").textContent = NOTE[st().root] + " " + st().mode + ": " + P.map(p => NOTE[p]).join(" ");
    el("hkKeys").innerHTML = keys();
    el("hkSeq").innerHTML = notes.length ? notes.slice(-24).map(m => `<button type="button" class="pill !text-[13px] ${inScale(m) ? "s3" : "s1"}" onclick="hk_play(${m})">${nm(m)}${Math.floor(m / 12) - 1}${deg(m) ? " · " + deg(m) : " · ✗"}</button>`).join("") : '<span class="dim">Nothing yet.</span>';
    el("hkChords").innerHTML = chords().slice(0, 4).map((c, i) => `<button type="button" class="btn sm !justify-start text-left" onclick="hk_chord(${i})"><b class="w-14 inline-block">${c.name}</b><span class="dim w-10 inline-block">${c.q}</span>${c.tri.map(p => NOTE[p]).join(" ")}${notes.length ? `<span class="dim ml-auto">${Math.round(c.hit * 100)}%</span>` : ""}</button>`).join("");
  }
  function hear(m) {
    if (m === null) { if (Date.now() - lastSeen > 400 && live !== null) { live = null; el("hkNote").textContent = "–"; paint(); } run = { n: null, k: 0 }; return; }
    lastSeen = Date.now(); const n = Math.round(m);
    if (n !== live) { live = n; el("hkNote").textContent = nm(n) + (Math.floor(n / 12) - 1);
      el("hkFit").className = inScale(n) ? "good" : "bad";
      el("hkFit").textContent = inScale(n) ? "In " + NOTE[st().root] + " " + st().mode + " · note " + deg(n) + " of the scale" : "Not in " + NOTE[st().root] + " " + st().mode;
      el("hkKeys").innerHTML = keys(); }
    run = run.n === n ? { n, k: run.k + 1 } : { n, k: 1 };
    if (run.k === 5 && notes[notes.length - 1] !== n) { notes.push(n); if (notes.length > 64) notes.shift(); paint(); }
  }
  listeners.add(hear);
  paint();
  const wait = setInterval(() => { if (!S) return; clearInterval(wait); el("hkRoot").value = st().root; el("hkMode").value = st().mode; paint(); }, 300);
})();
