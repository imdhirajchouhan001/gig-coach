/* Mix room: plan a mix as a 3D room between the speakers, after David Gibson's "The Art of Mixing".
   Left-right = pan. Front-back = volume (front is loud). Up-down = pitch (high sounds sit high).
   You add tracks by instrument family, pick a genre template, and get a starting volume, pan, EQ, compressor
   and reverb setting for every track. Uses the saved state (S, save), esc, tc, toast and el from the page. */
(() => {
  const CAT = {
    vox: ["Vocals", "#e11d48"], drums: ["Drums", "#f59e0b"], perc: ["Percussion", "#c2410c"], bass: ["Bass", "#7c3aed"],
    gtr: ["Guitars and plucked strings", "#16a34a"], keys: ["Keys", "#2563eb"], pad: ["Bowed strings and pads", "#0891b2"],
    syn: ["Synths", "#db2777"], ind: ["Indian melodic", "#a16207"], fx: ["Effects", "#64748b"],
  };
  /* n name, c family, f centre pitch (Hz), lv Gibson volume level 1-6, s pan of a single track (-1..1),
     w how wide several tracks of this kind spread, st stereo source, rev reverb amount 0..1 */
  const T = {
    leadVox: { n: "Lead vocal", c: "vox", f: 1000, lv: 2, s: 0, w: 0, rev: .35, hp: "80–100 Hz", cut: "250–350 Hz, −2 to −3 dB if boxy", boost: "3–5 kHz +2 dB (presence), 10–12 kHz shelf +2 dB (air)", comp: "3:1 to 4:1, 4–6 dB reduction, then a de-esser at 6–8 kHz", fx: "Plate reverb 1.2–1.8 s, plus a quiet 1/8 or 1/4-note delay" },
    dblVox: { n: "Vocal double", c: "vox", f: 1000, lv: 3.5, s: .25, w: .35, rev: .4, hp: "120 Hz", cut: "3 kHz −2 dB, so the lead stays in front", boost: "none", comp: "4:1, 6–8 dB reduction (keep it steady)", fx: "Same reverb as the lead, a little more of it" },
    harmVox: { n: "Harmony / backing vocal", c: "vox", f: 1300, lv: 4, s: -.5, w: .75, rev: .55, hp: "150 Hz", cut: "300–400 Hz −3 dB", boost: "8–10 kHz +2 dB (air)", comp: "4:1, 6–8 dB reduction", fx: "More reverb than the lead: it pushes them back" },
    adlib: { n: "Ad-lib", c: "vox", f: 1500, lv: 4, s: .5, w: .65, rev: .5, hp: "150 Hz", cut: "300 Hz −2 dB", boost: "none", comp: "4:1, 5–7 dB reduction", fx: "Delay throw on the last word" },
    kick: { n: "Kick", c: "drums", f: 70, lv: 3, s: 0, w: 0, rev: 0, hp: "30 Hz", cut: "300–400 Hz −3 dB (boxy)", boost: "50–70 Hz +2 dB (weight), 3–5 kHz +2 dB (click)", comp: "4:1, slow attack, 3–5 dB reduction", fx: "None" },
    snare: { n: "Snare", c: "drums", f: 900, lv: 2.5, s: 0, w: 0, rev: .3, hp: "100 Hz", cut: "400–600 Hz −2 dB", boost: "200 Hz +2 dB (body), 5 kHz +2 dB (crack)", comp: "4:1, 3–6 dB reduction", fx: "Short plate 0.8–1.2 s" },
    clap: { n: "Clap / snap", c: "drums", f: 1500, lv: 3, s: 0, w: .3, rev: .35, hp: "200 Hz", cut: "none", boost: "none", comp: "Light or none", fx: "Short room or plate" },
    hat: { n: "Hi-hat", c: "drums", f: 8000, lv: 4, s: .3, w: .4, rev: .05, hp: "300–500 Hz", cut: "3–4 kHz −2 dB if harsh", boost: "none", comp: "None", fx: "Almost dry" },
    toms: { n: "Toms", c: "drums", f: 150, lv: 3.5, s: -.3, w: .6, rev: .2, hp: "60 Hz", cut: "400 Hz −3 dB", boost: "100 Hz +2 dB, 4 kHz +2 dB", comp: "4:1, 3–5 dB; gate the gaps", fx: "Short room" },
    oh: { n: "Cymbals / overheads", c: "drums", f: 9000, lv: 4, s: 0, w: 1, st: 1, rev: .1, hp: "300–400 Hz", cut: "none", boost: "none", comp: "Light, 2:1, 2 dB", fx: "Almost dry" },
    drumLoop: { n: "Drum / beat loop", c: "drums", f: 1200, lv: 3, s: 0, w: .5, st: 1, rev: .1, hp: "40 Hz", cut: "250 Hz −2 dB", boost: "none", comp: "2:1, about 2 dB", fx: "Dry. If the loop has a kick, do not add another" },
    s808: { n: "808", c: "bass", f: 50, lv: 3, s: 0, w: 0, rev: 0, hp: "25 Hz", cut: "200–300 Hz −2 dB", boost: "Light saturation so phones can hear it", comp: "Limiter only", fx: "None. Keep it mono. Duck it 3–4 dB when the kick hits" },
    tabla: { n: "Tabla", c: "perc", f: 400, lv: 3, s: -.25, w: .4, rev: .2, hp: "60–80 Hz (keep the bayan's bass)", cut: "400–500 Hz −2 dB", boost: "2–4 kHz +2 dB (dayan attack)", comp: "2:1 to 3:1, 2–3 dB reduction", fx: "Small room" },
    dholak: { n: "Dholak / dhol", c: "perc", f: 250, lv: 3, s: .25, w: .4, rev: .2, hp: "60 Hz", cut: "400 Hz −3 dB", boost: "100 Hz +2 dB, 3 kHz +2 dB", comp: "3:1, 3–4 dB reduction", fx: "Small room" },
    shaker: { n: "Shaker / tambourine", c: "perc", f: 7000, lv: 4.5, s: .5, w: .7, rev: .1, hp: "500–800 Hz", cut: "none", boost: "none", comp: "None", fx: "Almost dry" },
    percLoop: { n: "Percussion loop", c: "perc", f: 2500, lv: 4, s: -.4, w: .65, rev: .15, hp: "150–200 Hz", cut: "none", boost: "none", comp: "Light or none", fx: "Almost dry" },
    bassGtr: { n: "Bass", c: "bass", f: 90, lv: 3, s: 0, w: 0, rev: 0, hp: "35–40 Hz", cut: "200–300 Hz −2 dB (mud)", boost: "700–900 Hz +2 dB so small speakers hear it", comp: "4:1, 5–7 dB reduction", fx: "None" },
    subBass: { n: "Synth / sub bass", c: "bass", f: 55, lv: 3, s: 0, w: 0, rev: 0, hp: "30 Hz", cut: "Low-pass at 200–300 Hz if it is only a sub", boost: "none", comp: "Duck 3–6 dB to the kick (sidechain)", fx: "None. Keep it mono" },
    acStrum: { n: "Acoustic guitar (strum)", c: "gtr", f: 1500, lv: 3, s: -.35, w: .8, rev: .2, hp: "100–120 Hz (150 Hz in a full mix)", cut: "200–300 Hz −2 to −4 dB (boom)", boost: "8–12 kHz +1 to +2 dB (shimmer)", comp: "3:1, 2–4 dB reduction", fx: "Short room or plate" },
    acPick: { n: "Acoustic guitar (picked)", c: "gtr", f: 2500, lv: 3.5, s: .4, w: .7, rev: .3, hp: "120 Hz", cut: "250 Hz −2 dB", boost: "5 kHz +2 dB (pick attack)", comp: "2:1 to 3:1, 2–3 dB reduction", fx: "Plate, and a soft 1/8-note delay" },
    elRhythm: { n: "Electric guitar (rhythm)", c: "gtr", f: 1200, lv: 3, s: -.6, w: 1, rev: .1, hp: "90–100 Hz, and low-pass at 8–10 kHz", cut: "300–500 Hz −2 dB, 2.5–4 kHz if harsh", boost: "none", comp: "Little or none (distortion already squashes it)", fx: "Almost dry" },
    elLead: { n: "Electric guitar (lead)", c: "gtr", f: 2200, lv: 2.5, s: .15, w: .4, rev: .35, hp: "120 Hz", cut: "none", boost: "2–3 kHz +2 dB", comp: "3:1, 3–4 dB reduction", fx: "1/4-note delay and a plate" },
    sitar: { n: "Sitar / sarod", c: "gtr", f: 2200, lv: 3.5, s: -.35, w: .5, rev: .35, hp: "120 Hz", cut: "3 kHz −2 dB if harsh", boost: "none", comp: "2:1, 2–3 dB reduction", fx: "Hall or plate" },
    pluck: { n: "Pluck / arp", c: "syn", f: 3000, lv: 4, s: -.5, w: .8, rev: .35, hp: "200 Hz", cut: "none", boost: "none", comp: "None", fx: "Ping-pong delay" },
    piano: { n: "Piano", c: "keys", f: 700, lv: 3.5, s: 0, w: .7, st: 1, rev: .3, hp: "80–100 Hz when a bass plays", cut: "250–350 Hz −2 dB", boost: "3–5 kHz +2 dB if it hides", comp: "2:1 to 3:1, 2–3 dB reduction", fx: "Hall or plate, medium" },
    ePiano: { n: "Electric piano", c: "keys", f: 600, lv: 4, s: 0, w: .6, st: 1, rev: .3, hp: "120 Hz", cut: "300 Hz −2 dB", boost: "none", comp: "Light", fx: "Chorus or tremolo, light reverb" },
    harmonium: { n: "Harmonium", c: "keys", f: 800, lv: 3.5, s: -.2, w: .4, rev: .2, hp: "120 Hz", cut: "500–800 Hz −2 to −3 dB (honk)", boost: "none", comp: "2:1, 2 dB", fx: "Small room" },
    organ: { n: "Organ", c: "keys", f: 500, lv: 4, s: .2, w: .5, rev: .25, hp: "120 Hz", cut: "300–400 Hz −2 dB", boost: "none", comp: "None", fx: "Light room" },
    strings: { n: "Strings (violins, section)", c: "pad", f: 1500, lv: 4, s: 0, w: .9, st: 1, rev: .6, hp: "150–200 Hz", cut: "2.5–3.5 kHz −2 dB (where the voice lives)", boost: "10 kHz +1 to +2 dB (air)", comp: "None or very gentle", fx: "Hall 2–2.5 s" },
    sarangi: { n: "Solo violin / sarangi", c: "pad", f: 1500, lv: 3.5, s: .35, w: .5, rev: .45, hp: "180 Hz", cut: "3 kHz −2 dB if it fights the voice", boost: "none", comp: "2:1, 2–3 dB", fx: "Hall" },
    pad: { n: "Synth pad", c: "pad", f: 500, lv: 4.5, s: 0, w: 1, st: 1, rev: .5, hp: "150–250 Hz", cut: "300–500 Hz −3 dB, and low-pass at 8–10 kHz", boost: "none", comp: "None. Turn it down when the voice sings", fx: "Long reverb is fine" },
    synLead: { n: "Synth lead", c: "syn", f: 2500, lv: 3, s: .2, w: .4, rev: .3, hp: "150 Hz", cut: "none", boost: "none", comp: "Light", fx: "Delay. If it plays while you sing, drop it 4–6 dB or mute it" },
    flute: { n: "Flute / bansuri", c: "ind", f: 1800, lv: 3, s: .25, w: .4, rev: .45, hp: "200 Hz", cut: "2–3 kHz −2 dB if piercing", boost: "none", comp: "2:1, 2–3 dB", fx: "Hall 1.8–2.2 s" },
    chop: { n: "Vocal chop", c: "fx", f: 2500, lv: 4.5, s: -.5, w: .8, rev: .5, hp: "250 Hz", cut: "none", boost: "none", comp: "None", fx: "Delay and reverb" },
    fx: { n: "Riser / effect", c: "fx", f: 5000, lv: 5, s: 0, w: 1, st: 1, rev: .6, hp: "200 Hz", cut: "none", boost: "none", comp: "None", fx: "Automate the volume: up into the chorus, then gone" },
  };
  /* genre templates: lv overrides the volume level per instrument, rev scales reverb, w scales width */
  const G = {
    indie: { n: "Hindi acoustic indie-pop", like: "Baarishein, Jo Tum Mere Ho", rev: .8, w: .9, lv: { leadVox: 2, acStrum: 2.5, acPick: 3, kick: 4, snare: 4, drumLoop: 4, bassGtr: 3.5, piano: 3.5, pad: 5, strings: 4.5, synLead: 4.5, percLoop: 4.5 },
      notes: ["The voice and one guitar carry the song. Everything else sits behind them.", "Keep it sparse. Mute a layer before you EQ it.", "Voice close and fairly dry. Short reverb.", "Kick and snare are soft, at level 4."] },
    bolly: { n: "Bollywood romantic ballad", like: "Tum Se Hi, Khairiyat", rev: 1.3, w: 1.1, lv: { leadVox: 1.7, strings: 3.5, tabla: 3.5, dholak: 3.5, piano: 3.5, acStrum: 3.5, acPick: 3.5, flute: 3, kick: 3.5, bassGtr: 3.5, harmVox: 4, pad: 4 },
      notes: ["The voice is the loudest thing, 2–4 dB above everything else.", "Long hall reverb and a delay on the voice.", "Strings and flute answer the voice in the gaps. Raise them between lines.", "Wide and lush: spread strings and pads far left and right."] },
    punjabi: { n: "Punjabi pop / hip-hop", like: "Excuses, Tauba Tauba", rev: .7, w: 1, lv: { s808: 2, kick: 2.3, leadVox: 2, snare: 3, clap: 3, hat: 3.5, dblVox: 3.5, adlib: 4, synLead: 3.5, pluck: 3.5, sitar: 3.5, flute: 3.5, subBass: 2.3, dholak: 3 },
      notes: ["The 808 and kick are as loud as the voice.", "Few elements, each one big.", "Voice bright and tuned, with delay throws on last words.", "Hi-hats and percussion spread wide; lows stay in the centre."] },
    rock: { n: "Rock", like: "", rev: .9, w: 1.2, lv: { elRhythm: 2.5, snare: 2, kick: 2.5, leadVox: 2.5, bassGtr: 3, toms: 3, oh: 3.5, elLead: 2, acStrum: 3.5 },
      notes: ["A wall of sound: full, with little empty space.", "Record the rhythm guitar twice and pan the two takes hard left and right.", "The snare is loud, at level 2.", "The voice sits inside the band, not on top of it."] },
    lofi: { n: "Lo-fi / chill", like: "", rev: 1, w: .7, lv: { leadVox: 3, ePiano: 2.5, piano: 2.5, kick: 3, snare: 3.5, drumLoop: 3, bassGtr: 3, subBass: 3, acPick: 3, pad: 4, fx: 5.5 },
      notes: ["Low-pass the whole mix around 8–10 kHz for the soft, dull tone.", "Keep it narrow and close.", "Soft drums: no sharp attacks.", "Vinyl noise or room tone very quiet, at level 5–6."] },
    edm: { n: "Dance / EDM", like: "", rev: 1.1, w: 1.3, lv: { kick: 1.7, subBass: 2.5, s808: 2.5, synLead: 2, leadVox: 2.3, clap: 2.5, snare: 2.5, hat: 3.5, pad: 3.5, pluck: 3, fx: 4 },
      notes: ["The kick is the loudest thing.", "Duck the bass and pads 4–8 dB each time the kick hits (sidechain).", "Synths wide; everything under 120 Hz in the centre.", "Build with risers, then drop them out."] },
    sufi: { n: "Sufi / ghazal / qawwali", like: "Hoshwalon Ko Khabar Kya", rev: 1.1, w: .9, lv: { leadVox: 1.7, harmonium: 3, tabla: 2.7, dholak: 2.7, harmVox: 3, clap: 3.5, sarangi: 3.5, flute: 3.5, acStrum: 3.5, kick: 5, bassGtr: 4 },
      notes: ["Natural, like sitting in the room with the musicians.", "Light compression only (2:1). Let the voice breathe.", "Chorus voices spread wide and answer the lead.", "Tabla and harmonium stay near the centre, close to the singer."] },
    live: { n: "Unplugged / jazz", like: "", rev: .8, w: 1, lv: { leadVox: 2, piano: 3, acStrum: 3, acPick: 3, bassGtr: 3, kick: 4.5, snare: 3.5, oh: 3, hat: 3.5, elLead: 2.5 },
      notes: ["Natural, like a live stage. Pan each player where they would stand.", "Almost no compression.", "The kick is barely there, at level 4–5.", "Even volumes: no instrument jumps out."] },
  };
  const SKETCH = [["leadVox", "Audio 12 (your vocal)"], ["percLoop", "Audio 10 (percussion)"], ["acStrum", "Chill Melody Guitar Chords"], ["acStrum", "Prismatic Rhythm Guitar"], ["acPick", "Harmonic Waves Guitar"], ["acPick", "Icy Crystals Guitar"], ["acPick", "Hourglass Guitar"], ["synLead", "Harmonic Waves Synth Lead"], ["pad", "Harmonic Waves Synth Pad"], ["pad", "Simple Foundation"], ["piano", "Studio Grand"], ["bassGtr", "Planetary Body Bass"], ["drumLoop", "Hand in Hand Beat 02"], ["percLoop", "Heart Throb Layers 01"]];
  const BAND = ["leadVox", "acStrum", "bassGtr", "kick", "snare", "hat", "piano"];

  let tmp = null;
  const st = () => { const m = S ? (S.mix = S.mix || tmp || { g: "indie", L: [], k: 1 }) : (tmp = tmp || { g: "indie", L: [], k: 1 }); return m; };
  const keep = () => { if (S) save(); };
  const mr = { open: false, sel: null, yaw: .42, pitch: .2, C: [], pts: [] };
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const hz = f => (f >= 1000 ? (f / 1000).toFixed(f % 1000 ? 1 : 0) + " kHz" : Math.round(f) + " Hz");
  const dbTxt = d => (Math.abs(d) < .25 ? "0 dB (same as the lead)" : (d > 0 ? "+" : "−") + Math.abs(d).toFixed(1) + " dB");
  const panTxt = p => { const v = Math.round(p * 63); return v === 0 ? "Centre · Logic pan 0" : Math.round(Math.abs(p) * 100) + "% " + (p < 0 ? "left" : "right") + " · Logic pan " + (v > 0 ? "+" : "−") + Math.abs(v); };
  const lvTxt = l => "Level " + (Math.round(l * 2) / 2) + " of 6";

  /* ---------- the model: where every track sits ---------- */
  function compute() {
    const m = st(), g = G[m.g] || G.indie, grp = {};
    m.L.forEach(l => { if (T[l.t]) (grp[l.t] = grp[l.t] || []).push(l); });
    mr.C = m.L.filter(l => T[l.t]).map(l => {
      const t = T[l.t], arr = grp[l.t], n = arr.length, i = arr.indexOf(l), lv = g.lv[l.t] ?? t.lv;
      let pan = 0, wide = 0;
      if (n === 1) { if (t.st) wide = Math.min(1, t.w * g.w); else pan = clamp(t.s * g.w, -1, 1); }
      else if (t.w) { const W = Math.min(1, t.w * g.w), j = i % 2 ? n - 1 - (i - 1) / 2 : i / 2; pan = -W + 2 * W * j / (n - 1); }
      let dB = -(lv - 2) * 4.5 + (n > 1 ? -6 * Math.log10(n) - (i >= 2 ? 2 : 0) : 0);
      const sPan = pan, sdB = dB, moved = l.p != null || l.d != null;
      if (l.p != null) pan = l.p; if (l.d != null) dB = l.d;
      const f = t.f * Math.pow(2, n > 1 ? ((i % 3) - 1) * .12 : 0);
      return { l, t, n, i, sPan, sdB, moved, lv: 2 - dB / 4.5, base: lv, pan, wide, dB, f, h: clamp(Math.log(f / 40) / Math.log(12000 / 40), 0, 1), z: clamp((4.5 - dB) / 27, 0, 1), rev: clamp(t.rev * g.rev, 0, 1), name: l.name || t.n + (n > 1 ? " " + (i + 1) : "") };
    });
  }
  function clashes() {
    const out = [], C = mr.C;
    for (let a = 0; a < C.length; a++) for (let b = a + 1; b < C.length; b++) {
      const x = C[a], y = C[b]; if (x.l.t === y.l.t || x.dB < -11 || y.dB < -11) continue;
      if (Math.abs(x.pan - y.pan) < .18 && !x.wide && !y.wide && Math.abs(Math.log2(x.f / y.f)) < .6 && Math.abs(x.dB - y.dB) < 5) {
        const lead = x.l.t === "leadVox" ? x : y.l.t === "leadVox" ? y : null, other = lead === x ? y : x;
        if (x.f < 130 && y.f < 130) { out.push(`<b>${esc(x.name)}</b> and <b>${esc(y.name)}</b> share the low end. Let one own 50–80 Hz and cut that range 2–3 dB in the other, or duck the bass 3 dB each time the kick hits.`); continue; }
        out.push(lead ? `<b>${esc(other.name)}</b> sits on top of your voice. Pan it aside, or cut 2–4 kHz in it by 2–3 dB.` : `<b>${esc(x.name)}</b> and <b>${esc(y.name)}</b> sit in the same spot. Pan one aside, or cut about ${hz(x.dB >= y.dB ? x.f : y.f)} by 2–3 dB in the quieter one.`);
      }
    }
    return out.slice(0, 6);
  }
  function groupHelp(c) {
    if (c.n < 2) return "";
    const W = Math.round(Math.min(1, c.t.w * (G[st().g] || G.indie).w) * 100), per = (6 * Math.log10(c.n)).toFixed(1), lines = [];
    lines.push(`You have <b>${c.n} × ${esc(c.t.n)}</b>. Together they should sound like one instrument at ${lvTxt(c.base).toLowerCase()}, so each one is turned down about ${per} dB.`);
    if (c.t.w) lines.push(c.n === 2 ? `Pan them as a pair: one ${W}% left, one ${W}% right.` : `Tracks 1 and 2 are the main pair, ${W}% left and right. The others fill the space between, 2 dB quieter.`);
    else lines.push("Keep them all in the centre. Low sounds lose power when panned.");
    if (c.n >= 3) lines.push("In Logic, select them all and make a <b>Summing Stack</b> (Track › Create Track Stack). Put one EQ and one compressor on the stack, and ride one fader.");
    if (c.n >= 3) lines.push("Raise the high-pass on each extra layer by 20–40 Hz, so the low end does not pile up.");
    if (c.n >= 5) lines.push(`${c.n} layers of one kind is a lot. Mute them one at a time: if you do not miss a layer, leave it out. A clear mix has space in it.`);
    return `<div class="take mt-2 text-[13px]"><b>Managing the layers</b><ul class="pl-5 mt-1 list-disc space-y-1">${lines.map(x => `<li>${x}</li>`).join("")}</ul></div>`;
  }

  /* ---------- layout ---------- */
  const box = document.createElement("div");
  box.id = "mrView"; box.className = "hidden fixed inset-0 z-40 bg-stage overflow-y-auto"; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "Mix room");
  box.innerHTML = `<div class="max-w-[1500px] mx-auto p-3 sm:p-5 grid grid-cols-[minmax(0,1fr)] gap-3">
    <div class="row justify-between flex-wrap gap-2">
      <div><h2 class="m-0 text-xl">Mix room</h2><div class="dim text-[13px]">Left–right is pan. Front is loud, back is quiet. High sounds sit high, low sounds sit low.</div></div>
      <div class="row flex-wrap gap-2">
        <label class="row gap-1 text-[13px]">Song style <select id="mrGenre" class="!w-auto"></select></label>
        <button class="btn sm" id="mrSketch">Load my Logic sketch</button>
        <button class="btn sm" id="mrBand">Basic band</button>
        <button class="btn sm" id="mrClear">Clear</button>
        <button class="btn sm primary" id="mrClose">Close</button>
      </div>
    </div>
    <div class="grid grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-[280px_minmax(0,1fr)_340px] items-start">
      <div class="card !m-0"><b>Add tracks</b><div class="dim text-xs mb-1">Press + once for every layer you have.</div><div id="mrAdd"></div></div>
      <div class="grid grid-cols-[minmax(0,1fr)] gap-3 min-w-0">
        <div class="card !m-0 !p-2"><canvas id="mrCanvas" class="w-full h-[52vh] min-h-[300px] touch-none cursor-grab" aria-label="3D picture of the mix"></canvas>
          <div class="row justify-between flex-wrap gap-2 px-1 mt-1 text-xs dim"><span>Drag a ball to move it: left–right changes its pan, front–back changes its volume. Top view is easiest for volume. Drag empty space to turn the room.</span><span class="row gap-2"><button class="btn sm" id="mrReset">Reset positions</button><button class="btn sm" id="mrFront">Front view</button><button class="btn sm" id="mrTop">Top view</button><button class="btn sm" id="mrBack">Back view</button><button class="btn sm" id="mrAngle">3D view</button><button class="btn sm" id="mrSpin">Spin</button></span></div>
          <div id="mrLegend" class="flex flex-wrap gap-x-3 gap-y-1 px-1 mt-2 text-xs dim"></div></div>
        <div class="card !m-0" id="mrNotes"></div>
      </div>
      <div class="card !m-0" id="mrDetail"></div>
    </div>
    <div class="card !m-0"><div class="row justify-between flex-wrap gap-2"><b>Settings for every track</b><button class="btn sm" id="mrCopy">Copy as text</button></div><div class="overflow-x-auto mt-2" id="mrSheet"></div>
      <div class="dim text-xs mt-2">These are starting points, not rules. Set the lead vocal first so it peaks around −10 dB on its meter, then set every other fader against it. Always finish by ear.</div></div>
  </div>`;
  document.body.appendChild(box);

  el("mrGenre").innerHTML = Object.entries(G).map(([k, g]) => `<option value="${k}">${g.n}</option>`).join("");
  el("mrGenre").onchange = e => { st().g = e.target.value; keep(); paint(); };
  el("mrClose").onclick = () => mrShow(false);
  el("mrClear").onclick = () => { st().L = []; mr.sel = null; keep(); paint(); };
  const add = (t, name) => { const m = st(); m.k = (m.k || 1) + 1; m.L.push({ id: m.k, t, ...(name ? { name } : {}) }); return m.k; };
  el("mrSketch").onclick = () => { st().L = []; st().g = "indie"; SKETCH.forEach(x => add(x[0], x[1])); mr.sel = st().L[0].id; keep(); paint(); };
  el("mrBand").onclick = () => { st().L = []; BAND.forEach(t => add(t)); mr.sel = st().L[0].id; keep(); paint(); };
  window.mr_add = t => { if (st().L.length >= 60) { toast("60 tracks is the limit here"); return; } mr.sel = add(t); keep(); paint(); };
  window.mr_sub = t => { const L = st().L; for (let i = L.length - 1; i >= 0; i--) if (L[i].t === t) { if (mr.sel === L[i].id) mr.sel = null; L.splice(i, 1); break; } keep(); paint(); };
  window.mr_sel = id => { mr.sel = id; paintDetail(); paintSheet(); draw(); };
  window.mr_reset = id => { const l = st().L.find(x => x.id === id); if (l) { delete l.p; delete l.d; } keep(); paint(); };
  el("mrReset").onclick = () => { st().L.forEach(l => { delete l.p; delete l.d; }); keep(); paint(); };
  window.mr_del = id => { st().L = st().L.filter(l => l.id !== id); mr.sel = null; keep(); paint(); };
  window.mr_name = (id, v) => { const l = st().L.find(x => x.id === id); if (!l) return; if (v.trim()) l.name = v.trim().slice(0, 40); else delete l.name; keep(); compute(); paintSheet(); draw(); };
  const view = (y, p) => { mr.yaw = y; mr.pitch = p; draw(); };
  el("mrFront").onclick = () => view(0, 0); el("mrTop").onclick = () => view(0, 1.25); el("mrAngle").onclick = () => view(.42, .2); el("mrBack").onclick = () => view(Math.PI, .15);
  let spin = null; el("mrSpin").onclick = () => { if (spin) { clearInterval(spin); spin = null; } else spin = setInterval(() => { if (!mr.open || dragP) return; mr.yaw += .012; draw(); }, 33); el("mrSpin").textContent = spin ? "Stop" : "Spin"; };
  el("mrCopy").onclick = () => {
    const g = G[st().g], txt = "Mix plan · " + g.n + "\n\n" + mr.C.map(c => `${c.name} [${CAT[c.t.c][0]}]\n  Volume: ${lvTxt(c.lv)}, ${dbTxt(c.dB)} against the lead vocal\n  Pan: ${c.wide ? "Stereo, " + Math.round(c.wide * 100) + "% wide" : panTxt(c.pan)}\n  High-pass: ${c.t.hp}\n  Cut: ${c.t.cut}\n  Boost: ${c.t.boost}\n  Compressor: ${c.t.comp}\n  Space: ${c.t.fx}`).join("\n\n");
    navigator.clipboard.writeText(txt).then(() => toast("Mix plan copied"), () => toast("Copy was blocked by the browser"));
  };
  document.addEventListener("keydown", e => { if (mr.open && e.key === "Escape") mrShow(false); });

  /* ---------- panels ---------- */
  function paintAdd() {
    const cnt = {}; st().L.forEach(l => { cnt[l.t] = (cnt[l.t] || 0) + 1; });
    el("mrAdd").innerHTML = Object.entries(CAT).map(([c, v]) => `<div class="mt-2.5"><div class="row gap-1.5 text-xs font-semibold"><i class="inline-block w-2.5 h-2.5 rounded-full" style="background:${v[1]}"></i>${v[0]}</div>` +
      Object.entries(T).filter(x => x[1].c === c).map(([k, t]) => `<div class="flex flex-nowrap items-center justify-between gap-2 text-[13px] py-0.5"><span class="min-w-0 ${cnt[k] ? "font-semibold" : ""}">${t.n}</span><span class="flex flex-nowrap items-center gap-1 shrink-0">${cnt[k] ? `<button class="btn sm !min-w-[30px] !px-0 justify-center" onclick="mr_sub('${k}')" aria-label="Remove one ${t.n}">−</button><b class="w-5 text-center tabular-nums">${cnt[k]}</b>` : ""}<button class="btn sm !min-w-[30px] !px-0 justify-center" onclick="mr_add('${k}')" aria-label="Add one ${t.n}">+</button></span></div>`).join("") + "</div>").join("");
  }
  function paintNotes() {
    const g = G[st().g], cl = clashes(), n = mr.C.length;
    el("mrNotes").innerHTML = `<b>${g.n}</b>${g.like ? ` <span class="dim text-[13px]">· like ${g.like}</span>` : ""}<ul class="pl-5 mt-1 list-disc text-[13px] space-y-0.5">${g.notes.map(x => `<li>${x}</li>`).join("")}</ul>` +
      (n ? `<div class="mt-2 text-[13px]"><b>Crowd check</b> · ${n} track${n === 1 ? "" : "s"}` + (cl.length ? `<ul class="pl-5 mt-1 list-disc space-y-0.5">${cl.map(x => `<li>${x}</li>`).join("")}</ul>` : ` <span class="good">· nothing sits on top of anything else ✓</span>`) + "</div>" : "");
  }
  function paintDetail() {
    const c = mr.C.find(x => x.l.id === mr.sel), d = el("mrDetail");
    if (!mr.C.length) { d.innerHTML = `<b>Start here</b><ol class="pl-5 mt-1 list-decimal text-[13px] space-y-1"><li>Pick your song style at the top.</li><li>Press + for each track in your song. Ten guitar layers? Press + ten times.</li><li>Tap any ball to see its volume, pan, EQ, compressor and reverb.</li></ol><div class="row flex-wrap gap-2 mt-3"><button class="btn sm primary" onclick="el('mrSketch').click()">Load my Logic sketch (14 tracks)</button><button class="btn sm" onclick="el('mrBand').click()">Basic band</button></div>`; return; }
    if (!c) { d.innerHTML = `<b>No track selected</b><div class="dim text-[13px] mt-1">Tap a ball in the room, or a row in the table below.</div>`; return; }
    const row = (k, v) => `<div class="grid grid-cols-[92px_minmax(0,1fr)] gap-2 py-1.5 border-b border-line text-[13px]"><span class="dim">${k}</span><span>${v}</span></div>`;
    d.innerHTML = `<div class="row gap-2"><i class="inline-block w-3 h-3 rounded-full shrink-0" style="background:${CAT[c.t.c][1]}"></i><input id="mrName" aria-label="Track name" class="!p-1.5 font-semibold" value="${esc(c.name)}" onchange="mr_name(${c.l.id},this.value)"></div>
      <div class="dim text-xs mt-1">${c.t.n} · ${CAT[c.t.c][0]}</div>
      <div class="mt-2">${row("Volume", `<b>${lvTxt(c.lv)}</b> · ${dbTxt(c.dB)}${c.l.t === "leadVox" && c.n === 1 ? "" : " against the lead vocal"}`)}${row("Pan", c.wide ? `<b>Stereo, ${Math.round(c.wide * 100)}% wide</b> · ${Math.abs(c.pan) < .01 ? "leave the pan at 0" : panTxt(c.pan)}` : `<b>${panTxt(c.pan)}</b>`)}${row("High-pass", c.t.hp)}${row("EQ cut", c.t.cut)}${row("EQ boost", c.t.boost)}${row("Compressor", c.t.comp)}${row("Space", `${c.t.fx}${c.rev > .05 ? ` · reverb send about ${Math.round(-26 + c.rev * 18)} dB` : ""}`)}${row("Sits at", `around ${hz(c.t.f)} · ${c.z < .3 ? "front of the room" : c.z < .55 ? "middle of the room" : "back of the room"}`)}</div>
      ${groupHelp(c)}
      ${c.moved ? `<div class="take mt-2 text-[13px]"><b>You moved this track.</b> The style suggests ${dbTxt(c.sdB).replace(" (same as the lead)", "")} and ${panTxt(c.sPan).split(" · ")[0].toLowerCase()}. <button class="btn sm ml-1" onclick="mr_reset(${c.l.id})">Use suggested</button></div>` : ""}
      <div class="row justify-between mt-3"><button class="btn sm" onclick="mr_add('${c.l.t}')">Add another ${c.t.n.toLowerCase()}</button><button class="btn sm" onclick="mr_del(${c.l.id})">Remove</button></div>`;
  }
  function paintSheet() {
    if (!mr.C.length) { el("mrSheet").innerHTML = '<div class="dim text-[13px]">No tracks yet.</div>'; return; }
    el("mrSheet").innerHTML = `<table class="min-w-[900px]"><tr><th>Track</th><th>Volume</th><th>Pan</th><th>High-pass</th><th>EQ cut</th><th>EQ boost</th><th>Compressor</th><th>Space</th></tr>` +
      mr.C.map(c => `<tr class="cursor-pointer ${c.l.id === mr.sel ? "bg-panel2" : ""}" onclick="mr_sel(${c.l.id})"><td><span class="row gap-1.5"><i class="inline-block w-2.5 h-2.5 rounded-full shrink-0" style="background:${CAT[c.t.c][1]}"></i><b>${esc(c.name)}</b></span></td><td class="whitespace-nowrap">${lvTxt(c.lv)}<br><span class="dim">${dbTxt(c.dB).replace(" (same as the lead)", "")}</span></td><td class="whitespace-nowrap">${c.wide ? "Stereo " + Math.round(c.wide * 100) + "%" : panTxt(c.pan).replace(" · ", "<br><span class='dim'>") + "</span>"}</td><td>${c.t.hp}</td><td>${c.t.cut}</td><td>${c.t.boost}</td><td>${c.t.comp}</td><td>${c.t.fx}</td></tr>`).join("") + "</table>";
  }

  /* ---------- the 3D room ---------- */
  function proj(x, y, z, W, H) {
    const cy = Math.cos(mr.yaw), sy = Math.sin(mr.yaw), cp = Math.cos(mr.pitch), sp = Math.sin(mr.pitch);
    const x1 = x * cy - z * sy, z1 = x * sy + z * cy, y1 = y * cp + z1 * sp, z2 = -y * sp + z1 * cp, d = 4.2, k = Math.min(W / 4.3, H / 2.9) * d / (z2 + d);
    return [W / 2 + x1 * k, H / 2 - y1 * k, k, z2];
  }
  const P3 = c => [c.pan * 1.25, (c.h - .5) * 1.25, (c.z - .5) * 1.7];
  function draw() {
    const cv = el("mrCanvas"); if (!cv || !mr.open) return;
    const r = cv.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    if (cv.width !== Math.round(r.width * dpr) || cv.height !== Math.round(r.height * dpr)) { cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); }
    const g = cv.getContext("2d"), W = cv.width, H = cv.height, X = 1.25, Y = .625, Z = .85;
    g.clearRect(0, 0, W, H);
    const line = (a, b, col, w) => { const p = proj(...a, W, H), q = proj(...b, W, H); g.strokeStyle = col; g.lineWidth = (w || 1) * dpr; g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(q[0], q[1]); g.stroke(); };
    const grid = tc("ink", .1), edge = tc("ink", .3);
    for (let i = 0; i <= 8; i++) { const x = -X + 2 * X * i / 8; line([x, -Y, -Z], [x, -Y, Z], grid); line([x, -Y, Z], [x, Y, Z], grid); }
    for (let i = 0; i <= 6; i++) { const z = -Z + 2 * Z * i / 6; line([-X, -Y, z], [X, -Y, z], grid); }
    for (let i = 0; i <= 4; i++) { const y = -Y + 2 * Y * i / 4; line([-X, y, Z], [X, y, Z], grid); }
    [[-X, -Y], [X, -Y], [X, Y], [-X, Y]].forEach((a, i, A) => { const b = A[(i + 1) % 4]; line([a[0], a[1], -Z], [b[0], b[1], -Z], edge); line([a[0], a[1], Z], [b[0], b[1], Z], edge); line([a[0], a[1], -Z], [a[0], a[1], Z], edge); });
    line([0, -Y, -Z], [0, -Y, Z], tc("accent", .35), 1.5);
    const lab = (t, x, y, z, al) => { const p = proj(x, y, z, W, H); g.fillStyle = tc("dim", 1); g.font = `${12 * dpr}px system-ui,sans-serif`; g.textAlign = al || "center"; g.fillText(t, p[0], p[1]); };
    lab("LEFT", -X, -Y - .12, -Z); lab("RIGHT", X, -Y - .12, -Z); lab("loud · front", 0, -Y - .12, -Z); lab("quiet · back", 0, Y + .08, Z);
    lab("high notes", -X - .06, Y, -Z, "right"); lab("low notes", -X - .06, -Y, -Z, "right");
    [-1, 1].forEach(s => { const p = proj(s * (X + .12), 0, -Z, W, H), w = .13 * p[2], h = .22 * p[2]; g.fillStyle = tc("ink", .75); g.fillRect(p[0] - w / 2, p[1] - h / 2, w, h); g.fillStyle = tc("stage", 1); g.beginPath(); g.arc(p[0], p[1] + h * .14, w * .3, 0, 7); g.fill(); g.beginPath(); g.arc(p[0], p[1] - h * .26, w * .14, 0, 7); g.fill(); });
    mr.pts = mr.C.map(c => { const q = P3(c), p = proj(...q, W, H), rad = (.2 - c.h * .12) * p[2]; return { c, q, x: p[0], y: p[1], r: Math.max(6 * dpr, rad), d: p[3] }; }).sort((a, b) => b.d - a.d);
    mr.pts.forEach(o => {
      const col = CAT[o.c.t.c][1], sel = o.c.l.id === mr.sel;
      const sh = proj(o.q[0], -Y, o.q[2], W, H); g.fillStyle = tc("ink", .12); g.beginPath(); g.ellipse(sh[0], sh[1], o.r * .9, o.r * .28, 0, 0, 7); g.fill();
      if (o.c.wide) { const a = proj(o.q[0] - o.c.wide * X, o.q[1], o.q[2], W, H), b = proj(o.q[0] + o.c.wide * X, o.q[1], o.q[2], W, H); g.strokeStyle = col + "40"; g.lineWidth = o.r * 1.5; g.lineCap = "round"; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); }
      if (o.c.rev > .05) { g.fillStyle = col + "26"; g.beginPath(); g.arc(o.x, o.y, o.r * (1.25 + o.c.rev * 1.6), 0, 7); g.fill(); }
      const gr = g.createRadialGradient(o.x - o.r * .35, o.y - o.r * .4, o.r * .1, o.x, o.y, o.r); gr.addColorStop(0, "#ffffff"); gr.addColorStop(.25, col); gr.addColorStop(1, col + "cc");
      g.fillStyle = gr; g.beginPath(); g.arc(o.x, o.y, o.r, 0, 7); g.fill();
      if (sel) { g.strokeStyle = tc("ink", 1); g.lineWidth = 3 * dpr; g.beginPath(); g.arc(o.x, o.y, o.r + 4 * dpr, 0, 7); g.stroke(); }
    });
    const used = [];
    [...mr.pts].sort((a, b) => (b.c.l.id === mr.sel) - (a.c.l.id === mr.sel) || a.d - b.d).forEach(o => { const sel = o.c.l.id === mr.sel; g.font = `${sel ? "600 " : ""}${(sel ? 13 : 11) * dpr}px system-ui,sans-serif`; g.textAlign = "center"; const t = o.c.name.length > 22 && !sel ? o.c.name.slice(0, 20) + "…" : o.c.name, y = o.y + o.r + 13 * dpr, w = g.measureText(t).width;
      const bx = [o.x - w / 2 - 4 * dpr, y - 12 * dpr, o.x + w / 2 + 4 * dpr, y + 4 * dpr]; if (!sel && used.some(u => bx[0] < u[2] && bx[2] > u[0] && bx[1] < u[3] && bx[3] > u[1])) return; used.push(bx);
      g.fillStyle = tc("stage", sel ? .95 : .7); g.fillRect(o.x - w / 2 - 3 * dpr, y - 11 * dpr, w + 6 * dpr, 14 * dpr); g.fillStyle = tc("ink", sel ? 1 : .8); g.fillText(t, o.x, y); });
    if (!mr.C.length) { g.fillStyle = tc("dim", 1); g.font = `${15 * dpr}px system-ui,sans-serif`; g.textAlign = "center"; g.fillText("Your mix is empty. Add tracks on the left.", W / 2, H / 2); }
  }
  const cv = el("mrCanvas"); let dragP = null;
  const at = e => { const r = cv.getBoundingClientRect(), k = cv.width / r.width, x = (e.clientX - r.left) * k, y = (e.clientY - r.top) * k; for (let i = mr.pts.length - 1; i >= 0; i--) { const o = mr.pts[i]; if (Math.hypot(o.x - x, o.y - y) <= o.r + 6 * k) return o; } return null; };
  cv.addEventListener("pointerdown", e => { const o = at(e); dragP = { x: e.clientX, y: e.clientY, yaw: mr.yaw, pitch: mr.pitch, moved: false };
    if (o) { const W = cv.width, H = cv.height, p0 = proj(...o.q, W, H), px = proj(o.q[0] + 1.25, o.q[1], o.q[2], W, H), pz = proj(o.q[0], o.q[1], o.q[2] + 1.7, W, H);
      dragP.ball = { l: o.c.l, pan: o.c.pan, z: o.c.z, ex: [px[0] - p0[0], px[1] - p0[1]], ez: [pz[0] - p0[0], pz[1] - p0[1]], k: W / cv.getBoundingClientRect().width }; if (mr.sel !== o.c.l.id) mr_sel(o.c.l.id); }
    cv.setPointerCapture(e.pointerId); });
  cv.addEventListener("pointermove", e => { if (!dragP) { cv.style.cursor = at(e) ? "move" : "grab"; return; } const dx = e.clientX - dragP.x, dy = e.clientY - dragP.y; if (Math.abs(dx) + Math.abs(dy) > 5) dragP.moved = true; if (!dragP.moved) return;
    const b = dragP.ball; if (!b) { mr.yaw = dragP.yaw + dx * .008; mr.pitch = clamp(dragP.pitch + dy * .008, -1.5, 1.5); draw(); return; }
    const X = dx * b.k, Y = dy * b.k, ex = b.ex, ez = b.ez, lx = Math.hypot(...ex), lz = Math.hypot(...ez), det = ex[0] * ez[1] - ex[1] * ez[0]; let da = 0, dz = 0;
    if (Math.abs(det) > .25 * lx * lz && lz > .35 * lx) { da = (X * ez[1] - Y * ez[0]) / det; dz = (ex[0] * Y - ex[1] * X) / det; }
    else if (lx >= lz) da = (X * ex[0] + Y * ex[1]) / (lx * lx); else dz = (X * ez[0] + Y * ez[1]) / (lz * lz);
    if (da) { const v = clamp(b.pan + da, -1, 1); b.l.p = Math.abs(v) < .04 ? 0 : v; } if (dz) b.l.d = Math.round((4.5 - 27 * clamp(b.z + dz, 0, 1)) * 2) / 2;
    compute(); draw(); paintDetail(); });
  cv.addEventListener("pointerup", () => { const d = dragP; dragP = null; if (d && d.ball && d.moved) { keep(); paint(); } });
  cv.addEventListener("pointercancel", () => { dragP = null; });

  function paint() { compute(); el("mrGenre").value = st().g; paintAdd(); paintNotes(); paintDetail(); paintSheet(); draw();
    el("mrLegend").innerHTML = Object.values(CAT).map(v => `<span class="row gap-1"><i class="inline-block w-2.5 h-2.5 rounded-full" style="background:${v[1]}"></i>${v[0]}</span>`).join("") + '<span>· big ball = low sound · soft glow = reverb · bar = stereo width</span>'; }
  window.mrShow = on => { mr.open = on; box.classList.toggle("hidden", !on); document.body.style.overflow = on ? "hidden" : ""; if (on) { paint(); requestAnimationFrame(draw); el("mrClose").focus(); } };
  addEventListener("resize", () => { if (mr.open) draw(); });
  const wait = setInterval(() => { if (!S) return; clearInterval(wait); if (tmp && !S.mix) S.mix = tmp; if (mr.open) paint(); }, 400);

  const bar = el("themeBtn");
  if (bar) { const b = document.createElement("button"); b.className = "btn sm"; b.id = "mrOpen"; b.textContent = "Mix room"; b.onclick = () => mrShow(true); bar.before(b); }
})();
