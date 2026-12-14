# Verification evidence

The admitted mathematics, core implementation and application failure paths received separate local reviews. The result is bounded to the ideal static unloaded R-2R model in [model.md](model.md); neither review nor numerical agreement establishes physical-device behavior.

## Six-bit catalog

For [the six-bit request](../examples/six-bit-catalog.json), the exact cost
order reaches the first feasible design at position 764 of 4,096. The initial
and winning candidates each require two passes over 4,096 corners. The 763
subsequent candidates each incur a two-solve witness check, including the
inconclusive one on the winner. The total is **17,910 reserved corner solves**.
Complete enumeration of every candidate through the same position would
reserve **6,258,688**. That second figure is arithmetic, not a timed run.
The CLI's maximum permitted corner budget is 2,097,152.

[The regression test](../tests/test_exact_search.py) also solves the circuit
by propagating current from the output toward the termination. For every
cheaper or earlier tied assignment it checks a negative 31 → 32 step at
the upper endpoints for B0, S3, S4 and T and lower endpoints elsewhere.
The two independent certificate passes verify all bounds on the winner.
The same test file checks the two archived certificates field by field and
nonuniform rational intervals across all supported bit counts.

### Reproduce the timing comparison

Local CPython 3.14.7 on arm64 macOS, three runs per revision, no profiler.
The table gives median process CPU seconds for the archived six-bit ±5%
design. Each pair used fresh interpreters with alternating revision order.
CPU time excludes time waiting for resources on a shared machine.

| Operation | [Earlier revision](https://github.com/nazeeh111/LadderProof/commit/4548e0a04b386f5f6f75edc8f5d0a4317477b59f) | Integer kernels |
| --- | ---: | ---: |
| Analyze | 2.951 s | 0.209 s |
| Independently verify | 2.701 s | 0.405 s |

Run once per trial in each source checkout. Use the same Python version.

```sh
PYTHONPATH=src python3 - <<'PY'
import json, time
from pathlib import Path
from ladderproof import analyze, verify, Budget
saved = json.loads(Path("examples/six-bit-five-percent.certificate.json").read_text())
for operation, value in [(analyze, saved["design"]), (verify, saved)]:
    start = time.process_time()
    result = operation(value, budget=Budget(seconds=120))
    print(operation.__name__, time.process_time() - start)
    if operation is analyze:
        assert result == saved
    else:
        assert result["worst_transition"] == saved["results"]["worst_transition"]
PY
```

The earlier search hit the default 30-second deadline during its first
candidate on this host. The new [six-bit search](../README.md#run-the-six-bit-search)
completed in a local run in 7.9 seconds of wall time. Timings depend on
hardware and load. Different catalogs can need more complete passes.

The production client passed DOM-adapter tests for the six-bit defaults,
selection grouping and option focus. The HTTP handler processed recorded
in-memory requests with real spawned workers for analysis, catalog selection,
independent replay and comparison. Local TCP binding was denied and the
browser could not render this revision. The screenshots and hosted runs
below refer to earlier revisions.

## Executed checks for 0.1.0

- **Python 3.14.7 source suite:** all 22 tests passed with real loopback HTTP and spawned workers. The suite covers exact analytic and nonuniform ladders, six-bit positive/decreasing interval cases, same-assignment witnesses, complete independent verification, forged/missing/type-spoofed claims, strict bounded inputs, cancellation/deadlines, atomic CLI exports, strict JSON imports and the actual analyze/verify/compare service journey.
- **Node 24.14.0 frontend suite:** all 15 tests passed against production JavaScript. They exercise displayed bound/witness values, exact interval editing, stale and refused responses, delayed initialization/defaults/file imports, generation invalidation and duplicate-field preservation. These are asynchronous behavior tests with a small DOM adapter, rather than rendered-browser accessibility tests.
- **Fresh installed wheel outside the checkout:** Python 3.14.7 imported the installed distribution with isolated interpreter mode and no runtime dependencies. The six-bit create/edit/analyze/save/reopen/verify/tighten/compare journey passed. Its exact minima were −269227/7660721 V at independent ±5% and 186147971/34016602567 V at ±1%, for a 1 V reference.
- **Installed application service:** the installed CLI started the actual loopback server outside the checkout. HTML, JavaScript and CSS responses matched source bytes. A real spawned analysis and independent verification completed through HTTP; the owned server stopped afterward.
- **Artifact identity:** wheel runtime modules/assets and source-archive deliverable files were compared byte for byte against final source, including the README, screenshot, model/contracts/references, examples, tests, CI and installed-smoke script. Offline builds used existing bundled Python 3.12.14 and setuptools 84.0.0. No new local build dependency or remote service was needed.
- **Desktop browser:** edit/analyze/open/verify/compare interactions were observed on the actual 1280-pixel desktop browser surface. The [workbench screenshot](workbench.jpg) records an analyzed state. Browser export was requested, but the download event timed out and no saved file path or bytes were captured. The installed CLI export/reopen checks above provide separate artifact evidence.

## Browser follow-up for 0.1.1

On October 2, 2026, Chromium 151 on macOS captured the actual certificate download from the local application. The saved JSON was reopened through the browser file chooser, and the application independently recomputed all 4,096 corners and 63 transitions. The six-bit ±5% certificate retained its exact minimum of −269227/7660721 V and attaining 31→32 transition. Editing before reopening disabled export of the stale result.

The rendered application was checked at 390 and 1,440 pixels. At phone width, result panels now shrink within the page while the circuit diagram and chart scroll inside their own containers. Chart labels retain at least their 10-pixel design size. Analysis, import, export and keyboard chart selection remained usable; the page had no horizontal overflow or observed runtime errors in this workflow. This is source-application evidence, separate from the earlier installed-wheel and native-browser checks.

That release used exact Gaussian elimination. The verifier independently reconstructs the ladder using backward Thevenin reductions, then re-enumerates every admitted corner and computes every code/transition bound. They share only the declared-input contract and resource limits, so this is independent circuit/result reconstruction rather than wholly independent input policy. No ngspice or physical comparison was run.

## Post-tag current-main CI evidence (2026-10-24)

The `v0.1.1` release tag points to [`43f3ea69`](https://github.com/nazeeh111/LadderProof/commit/43f3ea691a832faec0a6fc15083a8b915f2ad414); current `main` is later, at [`0475111c`](https://github.com/nazeeh111/LadderProof/commit/0475111c96d2e77eb3c7031571da8110aa5fa340). The results below describe the post-tag source and do not imply that the published tag contains later changes. [Exact-main GitHub Actions run](https://github.com/nazeeh111/LadderProof/actions/runs/40044395428) passed all jobs:

- Python 3.11 and 3.14 source suites: 22 tests passed on each.
- Node 24 frontend suite: 15 tests passed.
- Distribution job: wheel and source archive built; the wheel installed outside the checkout with no runtime dependencies; the installed CLI completed create/edit/analyze/reopen/verify/tighten/compare, served assets matched source, and spawned analysis plus independent verification passed.
- The latest main source includes a larger left chart margin for narrow-screen axis labels. This CI run did not include a rendered screenshot comparison of that specific margin change; the separate October 2 visual check predates it.

## Reproduce

```sh
PYTHONPATH=src python3 -m unittest discover -s tests -v
node --test tests/frontend.test.cjs
```

To test an installed wheel outside the checkout, use a fresh virtual environment at an external path, install with `pip install --no-index --no-deps path/to/ladderproof-0.1.1-py3-none-any.whl`, then run that environment's Python with `-I scripts/installed_smoke.py --source /absolute/path/to/checkout`. The script refuses an import from inside the source checkout and performs real CLI and served-asset/worker checks.

The [September 30, 2026 hosted run for release commit `67925bd`](https://github.com/nazeeh111/LadderProof/actions/runs/36784796139) completed successfully: Python 3.11/3.14 source tests, Node 24 frontend tests and the fresh installed-wheel journey. Python 3.11 was unavailable locally; its pass is hosted evidence. Actions are pinned to verified immutable official release commits, the token has only repository-content read permission, and checkout does not persist credentials. Weekly Dependabot updates cover Actions only.

## Remaining limits

The earlier native-browser viewport override was unavailable; the follow-up above establishes a real 390-pixel Chromium layout check. Other browsers, screen-reader behavior, comprehensive WCAG conformance, a standalone offline HTML-file experience and physical hardware were not verified. The validated application uses its local server and bundled assets. File export/import and inspection evidence cover the admitted model, not arbitrary SPICE circuits, correlations, dynamic switching, yield or real-world measurement uncertainty.
