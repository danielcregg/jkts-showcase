# JKTS Reproduction — Showcase

A self-contained static showcase for a **reproduction study** of the JKTS automated OH-radical
H-abstraction kinetics tool, run on the **MeluXina** EuroHPC supercomputer.

> Preliminary reproduction study · work in progress.

## Pages

| page | what |
|---|---|
| [`index.html`](index.html) | narrative overview — context, the pipeline, results, modelling conventions, roadmap |
| [`chemistry.html`](chemistry.html) | the visual showcase — interactive, animated 3D transition states (3Dmol.js), branching & tunnelling, vs-experiment charts, the rate ruler, and the basis-set barrier trend |

## What it shows

The hydroxyl radical OH sets the atmospheric lifetime of most organic gases. JKTS automates the
quantum-chemistry workflow — CREST conformers → Gaussian16 ωB97X-D/6-31++G(d,p) geometry+frequencies →
ORCA DLPNO-CCSD(T)/aug-cc-pVTZ energy → MC-TST + asymmetric Eckart tunnelling → k(298 K) + branching.
This study reproduces that pipeline, compares it against the paper and against the experimental
database (McGillen *et al.*), and characterises the open questions.

All structures and rate constants shown are our own computed values from real Gaussian16 frequency
jobs. The 3D animations show the **imaginary normal mode at the transition state** — a harmonic
diagnostic of the reaction coordinate, not a time-resolved trajectory (so labelled in the UI).

## Credits

Reproduction & visualisation: **Daniel Cregg** (computing / HPC). Underlying tool:
**JKTS** (Ayoubi, Hasan, Viegas, Kubečka, Elm), <https://github.com/kubeckaj/JKCS2.1>. Experimental
rates: McGillen *et al.* evaluated database. Libraries: 3Dmol.js, Chart.js.

## Running locally

The page loads data with `fetch()`, so serve it over HTTP rather than opening `file://`:

```bash
python3 -m http.server 8000
# then open http://localhost:8000/
```
