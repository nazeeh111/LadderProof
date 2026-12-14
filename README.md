# LadderProof

**The code rises. The voltage falls.**

Find the exact resistor assignment that makes an ideal R-2R digital-to-analog
converter step backward. Then choose which resistors need tighter tolerances,
export the circuit bounds and independently recheck every admitted corner.

[Verify a result](#verify-the-included-results-without-installing) · [Open the workbench](#try-the-complete-workflow) · [Choose component tolerances](#choose-a-tolerance-allocation) · [Model and assumptions](#model-and-limits)

<picture>
  <source media="(max-width: 600px)" srcset="docs/presentation/falling-step-mobile.svg">
  <img src="docs/presentation/falling-step.svg" alt="Static six-bit DAC transfer for the attaining five-percent resistor assignment: code 31 produces about 0.5104 V, but code 32 produces about 0.4753 V. A detail panel shows the negative step on a labeled local voltage scale.">
</picture>

At a 1 V reference, the six-bit ±5% model admits a **31 → 32 decrease of
−269227/7660721 V**, approximately **−35.14 mV**. The whole-transfer view and
its detail use the same physical resistor assignment. These are exact ideal
circuit calculations, not hardware measurements.
[Exact data, resistor values and reproduction](docs/presentation/README.md).

[Tightening four of twelve resistors](#choose-a-tolerance-allocation) to ±1%
raises the minimum to **+1.923 mV**. Tightening all twelve gives **+5.472 mV**.
Each minimum is rounded here and comes from its own attaining assignment.
The verifier checks all 4,096 corners of each model.

[Inspect the complete circuit workbench](docs/workbench.jpg), including the
attaining resistor assignment, or read the [verification record](docs/verification.md).

## Verify the included results without installing

Python 3.11+ and the standard library are enough after cloning:

```sh
git clone https://github.com/nazeeh111/LadderProof.git
cd LadderProof
PYTHONPATH=src python3 -m ladderproof verify examples/six-bit-five-percent.certificate.json
PYTHONPATH=src python3 -m ladderproof verify examples/six-bit-one-percent.certificate.json
```

Each command rechecks all 4,096 admitted resistor corners. The five-percent
case reports `nondecreasing: false`; the one-percent case reports `true`.
Both are ideal static models, not physical measurements or yield estimates.

## Try the complete workflow

Python 3.11 or newer is required. Runtime dependencies are all in the standard library. This checkout identifies itself as development version `0.1.3.dev0`. Install this checkout in a virtual environment:

```sh
python3 -m venv .venv
.venv/bin/python -m pip install .
.venv/bin/ladderproof serve
```

The browser application listens on the local loopback address. Use the terminal's URL. You can also perform every analysis/export/verification step from the CLI:

```sh
.venv/bin/ladderproof create --bits 6 --tolerance 1/20 --vref 1 --output loose.json
.venv/bin/ladderproof analyze loose.json --output loose-certificate.json
.venv/bin/ladderproof verify loose-certificate.json
.venv/bin/ladderproof create --bits 6 --tolerance 1/100 --vref 1 --output tighter.json
.venv/bin/ladderproof analyze tighter.json --output tighter-certificate.json
.venv/bin/ladderproof compare loose-certificate.json tighter-certificate.json
```

Edit the generated JSON to enter measured ranges or different nominal values for individual components. All numbers are exact strings such as `"2000"`, `"1999.125"` or `"15992/8"`. Certificate export normalizes them to reduced fractions; no binary floating-point values enter the analysis. Existing files are protected unless `--force` is supplied. A refused or interrupted computation cannot replace an earlier output even with `--force`. If interruption happens during the final atomic publication, the CLI asks you to check whether the complete new file was already written.

## Choose a tolerance allocation

**Which four resistors prevent a backward step?** Start with the
[six-bit catalog](examples/six-bit-catalog.json). Every part offers ±5% at
zero cost or ±1% at one unit. Require a minimum step of 0 V. Flat steps would
qualify, but the optimum actually leaves a positive margin.

| Part IDs | Selected tolerance | Cost per part |
| --- | ---: | ---: |
| B0, B1, S0, S1 | ±1% | 1 |
| B2, B3, B4, B5, S2, S3, S4, T | ±5% | 0 |

This costs **4 units** versus 12 for tightening every part. At a 1 V reference,
the worst step is **151177027/78625532039 V** (about **+1.923 mV**) at
31 → 32. These synthetic costs count precision parts. They say nothing about
prices, manufacturing yield or switching glitches.

### Run the six-bit search

From the source directory, use Python 3.11 or newer. Choose fresh filenames.

```sh
PYTHONPATH=src python3 -m ladderproof catalog examples/six-bit-catalog.json --max-designs 4096 --output result.json
PYTHONPATH=src python3 -m ladderproof choose result.json --output selected.json
PYTHONPATH=src python3 -m ladderproof compare examples/six-bit-five-percent.certificate.json selected.json
```

Look for `status` equal to `optimal` and `selection.cost` equal to `"4"` in
`result.json`. The comparison independently checks the baseline and selection.
It shows the minimum step rising by about 37.07 mV. To check the **minimum
cost**, rerun the catalog search. The selected certificate alone proves only
the circuit bounds.

The search considers 764 of 4,096 combinations in increasing cost and index
order. Two get a full analysis and independent replay. For each of the other
762, both evaluators confirm one step below the requirement. A separate
[Kirchhoff current-balance test](tests/test_exact_search.py) checks every
earlier choice. See the [derivation](docs/model.md#eliminating-a-catalog-choice)
and [work counts](docs/verification.md#six-bit-catalog).

### Use the browser

1. In the six-bit workbench, select **±5%**, **Analyze every corner**, then
   **Keep as comparison baseline**.
2. Under **Allocate tolerances**, select **Use current design**. This snapshots
   the reference and nominal values. Catalog options replace the interval
   bounds. Open **Edit tolerances and costs** to change them.
3. Select **Search catalog**. Inspect the groups of selected parts, then
   **Verify and use selected certificate** and **Verify comparison**.

Edits in the main workbench leave the catalog snapshot intact. Select **Use
current design** again to refresh it. **Save catalog** and **Open catalog**
preserve the exact snapshot, options and threshold, including DNL units. The
search limits are separate. The saved file also works with `ladderproof catalog`.

**Load 2-bit example** offers a shorter exercise. At 1 V it requires at least
1/5 V per step, with ±10% or ±1% options. Tightening B1 and S0 costs 2 units
and raises the minimum from 68/409 V to 151/731 V.
[Request file](examples/tolerance-catalog.json) · Earlier workbench views
[desktop](docs/catalog-desktop.jpg) and [phone](docs/catalog-phone.jpg).

### If the search stops

The CLI defaults to 128 candidates. The browser preset admits up to 4,096.
A candidate, corner or time limit gives `unfinished` and no selection.
Retry the CLI with `--max-designs 4096`, or use `--seconds 60` for a longer
deadline. An unfinished CLI search exits 3 and protects existing output files.
Only an exhausted catalog can give `infeasible`.
[Exact limits and report fields](docs/contracts.md#finite-tolerance-catalog).

## Model and limits

Enter an independent resistance interval for each component. The analysis enumerates every admitted interval corner using exact fractions.

This is a small electrical analysis application, with an installed CLI and a local browser interface. It models 2–6 bit voltage-mode ladders with ideal switches, a fixed positive reference and an unloaded output. The result concerns the declared static resistor model. Actual switching glitches, settling, temperature, reference regulation and physical devices are outside it. See [the model and mathematical argument](docs/model.md).

## What the application computes

The nodal solver evaluates exact tridiagonal cofactors at every unique tolerance-box corner. Code steps compare **the same physical resistor assignment** on both sides. Every resistor has its own coordinate; fixed intervals do not add redundant corners. The largest admitted ladder has 12 resistors and 4,096 corners. Per-code voltage bounds and every adjacent-step bound include the lowest-mask endpoint witness that attains them.

The verifier uses independent backward Thevenin reductions. It re-enumerates all corners and recomputes all bounds, nominal values and witnesses. It validates global claims instead of only checking that the single adverse example is attainable. The exported record is a replayable computation certificate, not a succinct formal proof or cryptographic attestation.

The method and DAC architecture are established. The contribution here is bounded exact implementation, explicit component assumptions, inspectable attained transitions, complete independent verification and the usable analysis/edit/export workflow. [Model references](docs/references.md) explain the circuit analysis and exact bounds; this project is not a SPICE replacement.

## Limits and failures

Analysis and verification have an operation deadline, 30 seconds by default and at most 120 seconds. Use `--seconds 60` for an analysis requiring more local time. Cancellation, invalid models and resource refusal have distinct outcomes. No partial result acquires complete certificate status. The admitted bit count, exact-number sizes and JSON size are bounded before solving; see [the contract](docs/contracts.md).

An independent interval box can overstate what a matched or correlated resistor family permits. Do not treat its endpoint witness as an attainable correlated assignment, or interpret it as manufacturing yield. Correlations, arbitrary graph/netlist imports and nonlinear parts are deliberately refused.

## Development checks

```sh
PYTHONPATH=src python3 -m unittest discover -s tests -v
node --test tests/frontend.test.cjs
```

The tests exercise independently derived analytic ladders, the six-bit successful and failing interval cases, nonuniform values, certificate mutation, complete verification, cancellation, hostile inputs and the real CLI save/reopen/compare journey. [Verification notes](docs/verification.md) distinguish executed checks from remaining release checks.

Original code is MIT licensed. No credentials, remote service or hardware is required.
