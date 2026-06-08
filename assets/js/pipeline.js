/* Self-contained interactive pipeline widget.
   Drop <div class="cpipe" id="cpipe-root"></div> on a page, include pipeline.css, 3Dmol, and this file.
   Builds the stepper + a 3Dmol viewer that animates the imaginary normal mode at the frequency step.
   Fully namespaced (IIFE); reads data/ts_manifest.json + data/results.json relative to the page. */
(function () {
  "use strict";
  const root = document.getElementById("cpipe-root");
  if (!root || typeof window.$3Dmol === "undefined") return;

  const C_HOT = 0xff5d5d, C_DONOR = 0xf9e2af, C_ACC = 0x94e2d5;
  const fmtK = k => k == null ? "—" : k.toExponential(2);

  function parseXYZ(txt) {
    const L = txt.trim().split("\n"); const n = parseInt(L[0], 10); const a = [];
    for (let i = 0; i < n; i++) { const p = L[2 + i].trim().split(/\s+/);
      a.push({ el: p[0], x: +p[1], y: +p[2], z: +p[3], dx: +p[4], dy: +p[5], dz: +p[6] }); }
    return a;
  }
  const plainXYZ = a => a.length + "\nTS\n" + a.map(x => `${x.el} ${x.x} ${x.y} ${x.z}`).join("\n") + "\n";

  function loadMode(v, txt, ent, opts) {
    opts = opts || {};
    const atoms = parseXYZ(txt);
    try { v.stopAnimate(); } catch (e) {}
    try { v.spin(false); } catch (e) {}
    v.removeAllModels();
    const model = v.addModel(plainXYZ(atoms), "xyz");
    model.selectedAtoms({}).forEach((a, i) => { a.dx = atoms[i].dx; a.dy = atoms[i].dy; a.dz = atoms[i].dz; });
    if (!opts.novib) v.vibrate(10, 1.0, true);
    v.setStyle({}, { stick: { radius: 0.13, colorscheme: "Jmol" }, sphere: { scale: 0.26, colorscheme: "Jmol" } });
    if (ent.donor_index != null) v.setStyle({ index: ent.donor_index }, { sphere: { scale: 0.30, color: C_DONOR }, stick: { radius: 0.13, color: C_DONOR } });
    if (ent.acceptor_index != null) v.setStyle({ index: ent.acceptor_index }, { sphere: { scale: 0.32, color: C_ACC }, stick: { radius: 0.13, color: C_ACC } });
    v.setStyle({ index: ent.h_index }, { sphere: { scale: 0.42, color: C_HOT } });
    v.zoomTo();
    if (!opts.novib) v.animate({ loop: "backAndForth", reps: 0, interval: 60 });
    if (opts.spin) v.spin("y", opts.spinSpeed || 0.6);
    v.render();
  }

  root.innerHTML = `
    <div class="cpipe-eyebrow">From molecule to rate constant</div>
    <h3>How a rate is computed</h3>
    <p class="cpipe-lede">Five stages turn a molecule into a reaction rate, each a separate job on the
      supercomputer. Step through them — at the <b>frequency</b> step the transition state comes alive in 3D,
      animating the exact vibration that carries the hydrogen across.</p>
    <div class="cpipe-track" id="cpipe-track"></div>
    <div class="cpipe-body">
      <div class="cpipe-detail" id="cpipe-detail"></div>
      <div class="cpipe-view">
        <div id="cpipe-3d" style="position:absolute;inset:0"></div>
        <div class="cpipe-cap" id="cpipe-cap"></div>
        <div class="cpipe-auto" id="cpipe-auto" title="play / pause">⏸</div>
      </div>
    </div>`;

  let V = null, text = "", idx = 0, timer = null, playing = true, FLAG = null, STAGES = [];

  Promise.all([
    fetch("data/ts_manifest.json").then(r => r.json()),
    fetch("data/results.json").then(r => r.json()),
  ]).then(([man, res]) => {
    const flag = man.modes.find(m => m.mol === "ethanol" && m.site === "C2H6O_H2") || man.modes.find(m => m.valid);
    FLAG = flag;
    const mol = (res.molecules.find(m => m.name === flag.mol)) || {};
    STAGES = [
      { n: 1, t: "Molecule + OH•", m: "the reactants", icon: "⌬", mode: "static", spin: 0.4,
        d: `Every abstractable hydrogen is treated as its own reaction <b>site</b>. Here: ${flag.mol_pretty}, with the OH radical poised to pull a hydrogen from carbon.`,
        cap: "reactants — VOC + OH•" },
      { n: 2, t: "CREST", m: "GFN2-xTB conformers", icon: "≈", mode: "static", spin: 1.4,
        d: "Fast semi-empirical sampling enumerates the accessible shapes this floppy molecule can adopt — the conformer set that feeds the accurate steps.",
        cap: "sampling conformers (GFN2-xTB)…" },
      { n: 3, t: "Gaussian16", m: "ωB97X-D · opt + freq", icon: "〜", mode: "vibrate",
        d: "The transition state is optimised and its vibrations computed. One frequency is <b>imaginary</b> — and that single mode <b>is</b> the reaction coordinate: the H crossing from carbon to oxygen. ▶ it's animating now.",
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
    document.getElementById("cpipe-track").innerHTML = STAGES.map((s, i) =>
      `<div class="cpipe-step" data-i="${i}"><div class="cpipe-dot">${s.icon}</div>
        <div class="ct">${s.t}</div><div class="cm">${s.m}</div></div>`).join("");
    root.querySelectorAll(".cpipe-step").forEach(el =>
      el.addEventListener("click", () => { setStage(+el.dataset.i); restart(); }));
    const auto = document.getElementById("cpipe-auto");
    auto.addEventListener("click", () => { playing = !playing; auto.textContent = playing ? "⏸" : "▶"; playing ? restart() : clearInterval(timer); });

    const io = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) {
        if (!V) V = $3Dmol.createViewer(document.getElementById("cpipe-3d"), { backgroundColor: "#0a0a14" });
        fetch(flag.xyz).then(r => r.text()).then(t => { text = t; V.resize(); setStage(0); restart(); });
        io.disconnect();
      } else if (!e.isIntersecting && timer) { clearInterval(timer); }
    }), { threshold: .25 });
    io.observe(root);
    window.addEventListener("resize", () => { if (V) V.resize(); });
  });

  function setStage(i) {
    idx = i; const s = STAGES[i];
    root.querySelectorAll(".cpipe-step").forEach((el, k) => {
      el.classList.toggle("active", k === i); el.classList.toggle("done", k < i);
    });
    document.getElementById("cpipe-detail").innerHTML =
      `<div class="cn">Step ${s.n} / ${STAGES.length}</div><h4>${s.t}</h4><div class="meth">${s.m}</div>
       <p>${s.d}</p>${s.ov ? `<div class="ov">${s.ov.map(o => `<span>${o}</span>`).join("")}</div>` : ""}`;
    document.getElementById("cpipe-cap").innerHTML = s.cap;
    if (V && text) {
      if (s.mode === "vibrate") loadMode(V, text, FLAG, {});
      else loadMode(V, text, FLAG, { novib: true, spin: true, spinSpeed: s.spin });
    }
  }
  function restart() { clearInterval(timer); if (playing) timer = setInterval(() => setStage((idx + 1) % STAGES.length), 3800); }
})();
