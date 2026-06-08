/* Chemistry showcase — 3Dmol transition-state animations + Chart.js results.
   Data: data/ts_manifest.json (per-site TS modes), data/results.json (rates/branching). */
"use strict";

const C_HOT = 0xff5d5d, C_DONOR = 0xf9e2af, C_ACC = 0x94e2d5;
const GRID = "#262640", TICK = "#a3a3c2";
const CLASS_COLOR = { clean: "#a6e3a1", alcohol: "#fab387", aldehyde: "#f38ba8" };

let MAN, RES, byMol = {}, molIndex = {};

async function boot() {
  [MAN, RES] = await Promise.all([
    fetch("data/ts_manifest.json").then(r => r.json()),
    fetch("data/results.json").then(r => r.json()),
  ]);
  MAN.modes.forEach(m => (byMol[m.mol] = byMol[m.mol] || []).push(m));
  RES.molecules.forEach(m => (molIndex[m.name] = m));

  buildStats(); buildHero(); buildPipeline(); buildGallery(); buildBranching();
  buildRuler(); buildCharts(); initModal(); initReveal();
}

/* ---------- hero stats ---------- */
function buildStats() {
  const valid = MAN.modes.filter(m => m.valid).length;
  const stats = [
    [MAN.stats.total, "frequency jobs"],
    [MAN.modes.length, "transition states"],
    [Object.keys(byMol).length, "molecules"],
    ["100%", "bit-identical*"],
  ];
  document.getElementById("statrow").innerHTML = stats.map(
    s => `<div class="stat"><div class="n">${s[0]}</div><div class="l">${s[1]}</div></div>`).join("");
}

/* ---------- 3Dmol helpers ---------- */
function parseXYZ(txt) {
  const L = txt.trim().split("\n");
  const n = parseInt(L[0], 10), atoms = [];
  for (let i = 0; i < n; i++) {
    const p = L[2 + i].trim().split(/\s+/);
    atoms.push({ el: p[0], x: +p[1], y: +p[2], z: +p[3], dx: +p[4], dy: +p[5], dz: +p[6] });
  }
  return atoms;
}
function plainXYZ(atoms, comment) {
  return atoms.length + "\n" + (comment || "") + "\n" +
    atoms.map(a => `${a.el} ${a.x} ${a.y} ${a.z}`).join("\n") + "\n";
}
/** load an extended-xyz TS into a viewer, colour key atoms, vibrate + animate */
function loadMode(v, txt, ent, opts) {
  opts = opts || {};
  const atoms = parseXYZ(txt);
  try { v.stopAnimate(); } catch (e) {}
  try { v.spin(false); } catch (e) {}
  v.removeAllModels();
  const model = v.addModel(plainXYZ(atoms, "TS"), "xyz");
  // assign displacement vectors for vibrate() (robust regardless of parser)
  const ma = model.selectedAtoms({});
  ma.forEach((a, i) => { a.dx = atoms[i].dx; a.dy = atoms[i].dy; a.dz = atoms[i].dz; });
  if (!opts.novib) v.vibrate(10, opts.amp || 1.0, true);   // oscillation frames both ways
  v.setStyle({}, { stick: { radius: 0.13, colorscheme: "Jmol" }, sphere: { scale: 0.26, colorscheme: "Jmol" } });
  if (ent.donor_index != null) v.setStyle({ index: ent.donor_index }, { sphere: { scale: 0.30, color: C_DONOR }, stick: { radius: 0.13, color: C_DONOR } });
  if (ent.acceptor_index != null) v.setStyle({ index: ent.acceptor_index }, { sphere: { scale: 0.32, color: C_ACC }, stick: { radius: 0.13, color: C_ACC } });
  v.setStyle({ index: ent.h_index }, { sphere: { scale: 0.42, color: C_HOT } });
  v.zoomTo();
  if (!opts.novib) v.animate({ loop: "backAndForth", reps: 0, interval: opts.interval || 60 });
  if (opts.spin) v.spin("y", opts.spinSpeed || 0.6);
  v.render();
}

/* ---------- hero ---------- */
function buildHero() {
  // flagship: a clear, recognisable transfer with strong motion
  const flag = byMol["ethanol"]?.find(m => m.site === "C2H6O_H2") || MAN.modes.find(m => m.valid);
  const v = $3Dmol.createViewer(document.getElementById("hero3d"), { backgroundColor: "#0b0b14" });
  fetch(flag.xyz).then(r => r.text()).then(txt => {
    loadMode(v, txt, flag, { spin: true, interval: 70 });
    document.getElementById("herocap").innerHTML =
      `<b>${flag.mol_pretty}</b> · ${flag.site} · ν<sub>imag</sub> = ${flag.imag_freq} cm⁻¹ · <span style="color:#ff5d5d">●</span> transferred H`;
  });
  window.addEventListener("resize", () => v.resize());
}

/* ---------- interactive pipeline (incorporates the 3D mode animation) ---------- */
let PV = null, pipeText = "", pipeI = 0, pipeTimer = null, pipePlaying = true, PIPE_FLAG = null;
function buildPipeline() {
  const flag = byMol["ethanol"]?.find(m => m.site === "C2H6O_H2") || MAN.modes.find(m => m.valid);
  PIPE_FLAG = flag;
  const mol = molIndex[flag.mol] || {};
  const STAGES = [
    { n: 1, t: "Molecule + OH•", m: "the reactants", icon: "⌬", mode: "static", spin: 0.4,
      d: `Every abstractable hydrogen is treated as its own reaction <b>site</b>. Here: ${flag.mol_pretty}, with the OH radical poised to pull a hydrogen from carbon.`,
      cap: "reactants — VOC + OH•" },
    { n: 2, t: "CREST", m: "GFN2-xTB conformers", icon: "≈", mode: "static", spin: 1.4,
      d: "Fast semi-empirical sampling enumerates the accessible shapes this floppy molecule can adopt — the conformer set that feeds the accurate steps.",
      cap: "sampling conformers (GFN2-xTB)…" },
    { n: 3, t: "Gaussian16", m: "ωB97X-D · opt + freq", icon: "〜", mode: "vibrate",
      d: "The transition state is optimised and its vibrations computed. One frequency is <b>imaginary</b> (a negative force constant) — and that single mode <b>is</b> the reaction coordinate: the H crossing from carbon to oxygen. ▶ it's animating now.",
      cap: `<b>imaginary mode ν = ${flag.imag_freq} cm⁻¹</b> — the transferring H` },
    { n: 4, t: "ORCA", m: "DLPNO-CCSD(T0)/aVTZ", icon: "⚡", mode: "vibrate",
      d: "A high-accuracy coupled-cluster single point pins down the <b>barrier height</b>. Because the rate depends on it exponentially, this step sets the accuracy.",
      ov: [`barrier → rate: <b>~5.4×</b> per kcal/mol`, `breaking ${flag.donor_el}–H <b>${flag.d_breaking} Å</b>`, `forming H–O <b>${flag.d_forming} Å</b>`],
      cap: "coupled-cluster energy → barrier" },
    { n: 5, t: "MC-TST + Eckart", m: "rate + tunnelling κ", icon: "∫", mode: "vibrate",
      d: "Multi-conformer transition-state theory with an Eckart tunnelling correction (κ) combines the conformers into a rate constant and the branching between sites.",
      ov: [`k₂₉₈ (site) <b>${fmtK(flag.k_site)}</b>`, `κ <b>${flag.kappa_ours ?? "—"}</b>`,
           `branching <b>${flag.branching != null ? (flag.branching * 100).toFixed(0) + "%" : "—"}</b>`,
           `k₂₉₈ (molecule) <b>${fmtK(mol.k_ours)}</b>`],
      cap: "k(298 K) + branching computed" },
  ];
  window.__STAGES = STAGES;

  document.getElementById("ptrack").innerHTML = STAGES.map((s, i) =>
    `<div class="pstep" data-i="${i}"><div class="pdot">${s.icon}</div>
      <div class="pt">${s.t}</div><div class="pm">${s.m}</div></div>`).join("");
  document.querySelectorAll(".pstep").forEach(el =>
    el.addEventListener("click", () => { setStage(+el.dataset.i); restartAuto(); }));
  const auto = document.getElementById("pipeAuto");
  auto.addEventListener("click", () => { pipePlaying = !pipePlaying; auto.textContent = pipePlaying ? "⏸" : "▶"; pipePlaying ? restartAuto() : clearInterval(pipeTimer); });

  // lazy-init the viewer + autoplay when the section first scrolls into view
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) {
      if (!PV) { PV = $3Dmol.createViewer(document.getElementById("pipe3d"), { backgroundColor: "#0a0a14" }); }
      fetch(flag.xyz).then(r => r.text()).then(t => { pipeText = t; PV.resize(); setStage(0); restartAuto(); });
      io.disconnect();
    }
  }), { threshold: .25 });
  io.observe(document.getElementById("pipeline"));
  window.addEventListener("resize", () => { if (PV) PV.resize(); });
}
function setStage(i) {
  const S = window.__STAGES; pipeI = i; const s = S[i];
  document.querySelectorAll(".pstep").forEach((el, k) => {
    el.classList.toggle("active", k === i); el.classList.toggle("done", k < i);
  });
  document.getElementById("pipeDetail").innerHTML =
    `<div class="pn">Step ${s.n} / ${S.length}</div><h3>${s.t}</h3><div class="meth">${s.m}</div>
     <p>${s.d}</p>${s.ov ? `<div class="ov">${s.ov.map(o => `<span>${o}</span>`).join("")}</div>` : ""}`;
  document.getElementById("pipeCap").innerHTML = s.cap;
  if (PV && pipeText) {
    if (s.mode === "vibrate") loadMode(PV, pipeText, PIPE_FLAG, { interval: 60 });
    else loadMode(PV, pipeText, PIPE_FLAG, { novib: true, spin: true, spinSpeed: s.spin });
  }
}
function restartAuto() {
  clearInterval(pipeTimer);
  if (!pipePlaying) return;
  pipeTimer = setInterval(() => setStage((pipeI + 1) % window.__STAGES.length), 3800);
}

/* ---------- gallery ---------- */
function buildGallery() {
  const order = ["methane", "ethane", "propane", "methanol", "ethanol", "propanol",
    "acetaldehyde", "propionaldehyde", "n-butanol", "formaldehyde"];
  const mols = Object.keys(byMol).sort((a, b) => order.indexOf(a) - order.indexOf(b));
  document.getElementById("gallery").innerHTML = mols.map(mol => {
    const sites = byMol[mol].sort((a, b) => a.site.localeCompare(b.site));
    const pretty = sites[0].mol_pretty, formula = sites[0].xyz; // formula from results if present
    const r = molIndex[mol];
    const klass = r ? r.class : "alcohol";
    const chips = sites.map(s =>
      `<span class="chip" data-key="${s.mol}|${s.site}">${siteLabel(s)}</span>`).join("");
    const ratio = r
      ? `<div class="ratio">ours/paper <b>${fmtX(r.ours_over_paper)}</b> · ours/expt <b>${fmtX(r.ours_over_expt)}</b>${r.complete ? "" : " · <span class='dim'>partial</span>"}</div>`
      : `<div class="ratio dim">provisional target (no paper value)</div>`;
    return `<div class="mol reveal" data-mol="${mol}">
      <span class="badge b-${klass}">${klass}</span>
      <div class="svgbox" data-svg="${mol}"></div>
      <h3>${pretty}</h3>
      <div class="formula">${r ? r.formula : ""}</div>
      <div class="sites">${chips}</div>
      ${ratio}
    </div>`;
  }).join("");

  // inject the 2D SVGs (fetch each scheme)
  document.querySelectorAll(".svgbox").forEach(box => {
    fetch(`data/schemes/${box.dataset.svg}.svg`).then(r => r.ok ? r.text() : "").then(s => { if (s) box.innerHTML = s; });
  });
  document.querySelectorAll(".chip").forEach(c =>
    c.addEventListener("click", e => { e.stopPropagation(); openModal(c.dataset.key); }));
  document.querySelectorAll(".mol").forEach(card =>
    card.addEventListener("click", () => {
      const first = byMol[card.dataset.mol].sort((a, b) => a.site.localeCompare(b.site))[0];
      openModal(first.mol + "|" + first.site);
    }));
}
function siteLabel(s) {
  // friendly label: donor element + a position hint from branching, else the raw H tag
  const tag = s.site.split("_").pop();           // e.g. H1
  return `${tag}`;
}
const fmtX = x => x == null ? "—" : (x >= 0.1 ? x.toFixed(2) : x.toExponential(1)) + "×";
const fmtK = k => k == null ? "—" : k.toExponential(2);

/* ---------- modal ---------- */
let MV = null;
function initModal() {
  const m = document.getElementById("modal");
  document.getElementById("closeModal").onclick = () => closeModal();
  m.addEventListener("click", e => { if (e.target === m) closeModal(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape") closeModal(); });
}
function openModal(key) {
  const [mol, site] = key.split("|");
  const ent = byMol[mol].find(s => s.site === site);
  const r = molIndex[mol];
  const modal = document.getElementById("modal");
  modal.classList.add("open");
  if (!MV) MV = $3Dmol.createViewer(document.getElementById("modal3d"), { backgroundColor: "#08080f" });
  fetch(ent.xyz).then(x => x.text()).then(txt => { MV.resize(); loadMode(MV, txt, ent, { interval: 55 }); });

  const paperK = ent.paper_kappa != null
    ? `<span class="dim">paper</span> ${ent.paper_kappa.toFixed(2)}` : "<span class='dim'>—</span>";
  document.getElementById("modalMeta").innerHTML = `
    <div class="sub">${r ? r.class : "transition state"}</div>
    <h3>${ent.mol_pretty} — site ${site.split("_").pop()}</h3>
    <span class="modebadge">ν<sub>imag</sub> = ${ent.imag_freq} cm⁻¹ · imaginary mode</span>
    <div class="legend">
      <span><i style="background:#ff5d5d"></i>transferred H</span>
      <span><i style="background:#f9e2af"></i>donor (${ent.donor_el})</span>
      <span><i style="background:#94e2d5"></i>acceptor O (OH)</span>
    </div>
    <div class="kv">
      <div class="k">Breaking ${ent.donor_el}–H</div><div class="v">${ent.d_breaking} Å</div>
      <div class="k">Forming H–O</div><div class="v">${ent.d_forming} Å</div>
      <div class="k">Tunnelling κ (ours)</div><div class="v">${ent.kappa_ours ?? "—"}</div>
      <div class="k">Tunnelling κ (paper)</div><div class="v">${paperK}</div>
      <div class="k">Site branching</div><div class="v">${ent.branching != null ? (ent.branching * 100).toFixed(1) + "%" : "—"}</div>
      <div class="k">Site k(298 K)</div><div class="v">${fmtK(ent.k_site)}</div>
      <div class="k">Atoms</div><div class="v">${ent.n_atoms}</div>
    </div>
    ${r ? `<div class="kv">
      <div class="k">Molecule k — ours</div><div class="v">${fmtK(r.k_ours)}</div>
      <div class="k">— paper</div><div class="v">${fmtK(r.k_paper)}</div>
      <div class="k">— experiment</div><div class="v">${fmtK(r.k_expt)}</div>
    </div>` : ""}
    ${ent.paper_kappa != null ? `<div class="honesty"><b>Why this site matters:</b> our Eckart κ ≈ 1 follows
      from the small ωB97X-D imaginary frequency at this early/submerged saddle, while the published value is
      κ = ${ent.paper_kappa.toFixed(2)}. Reconciling the oxygenate κ is one of the open questions in this study.</div>` : ""}
    <div class="honesty">This animates the <b>imaginary normal mode</b> at the saddle point — a harmonic
      diagnostic of the reaction coordinate, <b>not</b> a time-resolved trajectory. The oscillation direction is
      arbitrary; amplitude is exaggerated for visibility. Geometry &amp; mode are from the same Gaussian16
      frequency job (${ent.source_log.split("/").slice(-1)[0]}).</div>`;
}
function closeModal() {
  document.getElementById("modal").classList.remove("open");
  if (MV) MV.stopAnimate();
}

/* ---------- branching ---------- */
function buildBranching() {
  const palette = ["#89b4fa", "#f9e2af", "#94e2d5", "#f38ba8", "#cba6f7", "#a6e3a1", "#fab387"];
  const order = ["methane", "ethane", "propane", "methanol", "ethanol", "propanol", "acetaldehyde", "propionaldehyde"];
  const wrap = document.getElementById("branchwrap");
  wrap.innerHTML = order.filter(m => RES.branching[m]).map(mol => {
    const sites = RES.branching[mol].filter(s => s.branching != null)
      .sort((a, b) => b.branching - a.branching);
    if (!sites.length) return "";
    const bar = sites.map((s, i) =>
      `<span style="width:${(s.branching * 100).toFixed(1)}%;background:${palette[i % palette.length]}" title="${s.site}"></span>`).join("");
    const rows = sites.map((s, i) =>
      `<div class="brow"><span><span style="color:${palette[i % palette.length]}">●</span> ${s.site.split("_").pop()}
        (${s.donor_el}, ${s.imag_freq}i)</span><span>${(s.branching * 100).toFixed(1)}% · κ ${s.kappa_ours}</span></div>`).join("");
    const r = molIndex[mol];
    return `<div class="bcard reveal"><h4>${r ? r.formula : mol} <span class="dim" style="font-weight:400">${mol}</span></h4>
      <div class="bar">${bar}</div>${rows}</div>`;
  }).join("");
}

/* ---------- rate ruler ---------- */
function buildRuler() {
  document.getElementById("ruler").innerHTML = RES.rate_ruler.map(t =>
    `<div class="tick${t.dE === 2.0 ? " hot" : ""}">
      <div class="e">+${t.dE.toFixed(1)} kcal/mol</div>
      <div class="f">${t.factor}×</div>
      <div class="e dim">slower</div></div>`).join("");
}

/* ---------- charts ---------- */
function buildCharts() {
  const mols = RES.molecules;
  const labels = mols.map(m => m.name);
  const logOpt = (title) => ({
    responsive: true, maintainAspectRatio: false,
    plugins: { legend: { labels: { color: TICK } }, title: { display: !!title, text: title, color: TICK } },
    scales: {
      x: { ticks: { color: TICK, maxRotation: 60, minRotation: 40 }, grid: { color: GRID } },
      y: { type: "logarithmic", ticks: { color: TICK }, grid: { color: GRID } },
    },
  });

  new Chart(document.getElementById("cmpChart"), {
    type: "bar",
    data: {
      labels,
      datasets: [
        { label: "ours", data: mols.map(m => m.k_ours), backgroundColor: "#89b4fa" },
        { label: "paper", data: mols.map(m => m.k_paper), backgroundColor: "#cba6f7" },
        { label: "experiment", data: mols.map(m => m.k_expt), backgroundColor: "#94e2d5" },
      ],
    },
    options: logOpt(""),
  });

  // paper/expt as log10 diverging
  const dev = mols.map(m => Math.log10(m.paper_over_expt));
  new Chart(document.getElementById("errChart"), {
    type: "bar",
    data: {
      labels,
      datasets: [{
        label: "log₁₀(paper ÷ expt)", data: dev,
        backgroundColor: dev.map(d => d > 0 ? "#f38ba8" : "#89b4fa"),
      }],
    },
    options: {
      indexAxis: "y", responsive: true, maintainAspectRatio: false,
      plugins: { legend: { labels: { color: TICK } } },
      scales: {
        x: { ticks: { color: TICK }, grid: { color: GRID }, title: { display: true, text: "← under   ·   over →", color: TICK } },
        y: { ticks: { color: TICK }, grid: { color: GRID } },
      },
    },
  });

  new Chart(document.getElementById("basisChart"), {
    type: "line",
    data: {
      labels: RES.basis_trend.map(b => b.basis),
      datasets: [{
        label: "TS barrier (kcal/mol)", data: RES.basis_trend.map(b => b.barrier),
        borderColor: "#cba6f7", backgroundColor: "rgba(203,166,247,.15)",
        fill: true, tension: .25, pointRadius: 6,
        pointBackgroundColor: RES.basis_trend.map((b, i) => i === RES.basis_trend.length - 1 ? "#ff5d5d" : "#cba6f7"),
      }],
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { labels: { color: TICK } } },
      scales: { x: { ticks: { color: TICK }, grid: { color: GRID } }, y: { ticks: { color: TICK }, grid: { color: GRID } } },
    },
  });
}

/* ---------- reveal ---------- */
function initReveal() {
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { threshold: .12 });
  document.querySelectorAll(".reveal").forEach(el => io.observe(el));
}

boot();
