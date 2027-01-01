#!/usr/bin/env python3
"""Build the Model Calibration dataset rendered on /track-record.

For every graded pick in results-tracker.md that carries BOTH a published
price and a stated edge (the tracker's Edge column, present from the
Oct 16, 2026 tables on), compute the pick's predicted win% exactly the
way the site displays it (src/lib/winprob.ts convention):

    fair odds   = published american odds - edge_cents
    predicted % = implied probability of the fair odds

then bucket realized win rate (wins / decisions, pushes excluded) by
predicted band: <50, 50-54, 55-59, 60-64, 65+.

It also carries the DISPLAY recalibration mapping: the ADOPTED guarded
2-step fit (optimizer pass Mon 2026-11-30, epoch E10 — see
~/workspace/goals/sports-betting-daily-briefs/hidden_files/optimizer-prep-nov28.md):
raw predicted <= 61.8% -> fitted 43.7%; raw > 61.8% -> fitted 62.5%.
The constants are PINNED by that decision, not re-derived on rerun:
rerunning this script refreshes the bands, n and window from the
current tracker, but the 2-step mapping stays until a future optimizer
pass adopts a new refit and changes the constants deliberately. (The
Nov 8 isotonic fit it replaces put the top step at 75% on n=8 — the
record refutes it: the highest-claimed bets realized 54.5%, n=11.)
src/lib/winprob.ts applies this fit to model probabilities at render
time only — the raw model numbers stay in the feed and drive
gates/sorting/grading untouched. Per-band `meanFitted` is the mean of
the fitted step over the band's picks (what members actually see for
picks in that band).

Pick selection is NOT re-implemented here: this script imports the
canonical verified parser (parse_track_picks.py — the same parse the
optimizer and the epoch scoreboard use), so the numbers reproduce from
the tracker by construction. Bands with n<30 are flagged `thin` and the
page daggers them; no thin band is ever headlined.

Usage:
    build-calibration.py [tracker_path] [parser_path] [out_path]
Defaults:
    tracker  ~/workspace/sports-betting/results-tracker.md
    parser   ~/workspace/sports-betting/parse_track_picks.py
    out      <repo>/src/lib/calibration.json

Epoch freeze (Jan 1, 2027): this dataset is 2026-archive model
evidence. Picks after 2026-12-31 are excluded so the archived table
never silently absorbs 2027 results; lifting the cap is a deliberate
future optimizer decision, like a refit. Rerun after grading days
accumulate within the window; commit the regenerated JSON.
"""
import importlib.util
import json
import os
import re
import sys

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_TRACKER = os.path.expanduser("~/workspace/sports-betting/results-tracker.md")
DEFAULT_PARSER = os.path.expanduser("~/workspace/sports-betting/parse_track_picks.py")
DEFAULT_OUT = os.path.join(REPO, "src", "lib", "calibration.json")

BANDS = [
    ("<50", 0.0, 50.0),
    ("50–54", 50.0, 55.0),
    ("55–59", 55.0, 60.0),
    ("60–64", 60.0, 65.0),
    ("65+", 65.0, 1000.0),
]
THIN_N = 30


def implied_pct(american: int) -> float:
    if american < 0:
        return (-american) / (-american + 100) * 100
    return 100 / (american + 100) * 100


# Adopted guarded 2-step refit (optimizer pass Mon 2026-11-30, epoch
# E10; derivation in optimizer-prep-nov28.md). Raw predicted % at or
# below the break -> LOW_FIT; above it -> HIGH_FIT. Fitted values are
# the realized win% of each side of the break on the full graded
# record (n=143 usable at adoption: 119 below / 24 above). PINNED:
# change these only when a future optimizer pass adopts a new refit.
FIT_BREAK = 61.8
LOW_FIT = 43.7
HIGH_FIT = 62.5
# Decided picks the fit was trained on at adoption — pinned like the
# constants, so the page never claims the fit was trained on the
# larger refreshed archive support.
FIT_ADOPTION_N = 143
# 2026 archive window cap (see docstring).
WINDOW_END_CAP = "2026-12-31"


def guarded_breakpoints(decided):
    """The adopted 2-step display fit as [{upTo, fitted, n}, ...].

    `decided` is a list of {predicted, result} for decided picks.
    The break and fitted values are pinned constants above; only the
    support counts refresh from the current record.
    """
    n_low = sum(1 for u in decided if u["predicted"] <= FIT_BREAK)
    n_high = len(decided) - n_low
    return [
        {"upTo": FIT_BREAK, "fitted": LOW_FIT, "n": n_low},
        {"upTo": 100.0, "fitted": HIGH_FIT, "n": n_high},
    ]


def apply_fit(steps, raw_pct):
    """Evaluate the emitted step function exactly as winprob.ts does."""
    for s in steps:
        if raw_pct <= s["upTo"]:
            return s["fitted"]
    return steps[-1]["fitted"] if steps else raw_pct


def main() -> int:
    tracker = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_TRACKER
    parser_path = sys.argv[2] if len(sys.argv) > 2 else DEFAULT_PARSER
    out_path = sys.argv[3] if len(sys.argv) > 3 else DEFAULT_OUT

    spec = importlib.util.spec_from_file_location("parse_track_picks", parser_path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    picks = mod.parse(tracker)

    usable = []
    skipped = {"no_edge": 0, "no_price": 0, "after_archive_cap": 0}
    for p in picks:
        if p["date"] > WINDOW_END_CAP:
            skipped["after_archive_cap"] += 1
            continue
        m = re.fullmatch(r"(\d+)¢", (p.get("edge") or "").strip())
        if not m:
            skipped["no_edge"] += 1
            continue
        line = (p.get("line") or "").replace("−", "-").strip()
        lm = re.fullmatch(r"([+-]?\d+)", line)
        if not lm:
            skipped["no_price"] += 1
            continue
        odds = int(lm.group(1))
        if abs(odds) < 100:
            skipped["no_price"] += 1
            continue
        fair = odds - int(m.group(1))
        if fair == 0:
            skipped["no_price"] += 1
            continue
        usable.append(
            {
                "date": p["date"],
                "predicted": implied_pct(fair),
                "result": p["result"],
            }
        )

    decided_all = [u for u in usable if u["result"] in ("Win", "Loss")]
    wins_all = sum(1 for u in decided_all if u["result"] == "Win")

    # Adopted guarded 2-step display fit (pinned constants; only the
    # support counts refresh from the current record).
    steps = guarded_breakpoints(decided_all)
    for u in decided_all:
        u["fitted"] = apply_fit(steps, u["predicted"])
    mean_fitted = (
        round(sum(u["fitted"] for u in decided_all) / len(decided_all), 1)
        if decided_all
        else None
    )

    bands = []
    for label, lo, hi in BANDS:
        rows = [u for u in usable if lo <= u["predicted"] < hi]
        wins = sum(1 for u in rows if u["result"] == "Win")
        losses = sum(1 for u in rows if u["result"] == "Loss")
        pushes = sum(1 for u in rows if u["result"] == "Push")
        decided = wins + losses
        rows_decided = [u for u in rows if u["result"] in ("Win", "Loss")]
        bands.append(
            {
                "label": label,
                "n": decided,
                "wins": wins,
                "losses": losses,
                "pushes": pushes,
                "meanPredicted": round(sum(u["predicted"] for u in rows) / len(rows), 1)
                if rows
                else None,
                "meanFitted": round(
                    sum(u["fitted"] for u in rows_decided) / len(rows_decided), 1
                )
                if rows_decided
                else None,
                "realized": round(wins / decided * 100, 1) if decided else None,
                "thin": decided < THIN_N,
            }
        )
    data = {
        "source": "results-tracker.md via parse_track_picks.py (canonical verified parse)",
        "method": (
            "Predicted win% = implied probability of the brief's fair price "
            "(published american odds shifted by the stated edge in cents), "
            "the src/lib/winprob.ts convention. Realized win% excludes pushes."
        ),
        "windowStart": min(u["date"] for u in usable) if usable else None,
        "windowEnd": max(u["date"] for u in usable) if usable else None,
        "n": len(decided_all),
        "pushes": sum(1 for u in usable if u["result"] == "Push"),
        "meanPredicted": round(
            sum(u["predicted"] for u in decided_all) / len(decided_all), 1
        )
        if decided_all
        else None,
        "realized": round(wins_all / len(decided_all) * 100, 1) if decided_all else None,
        "meanFitted": mean_fitted,
        "fit": {
            "method": (
                "Adopted guarded 2-step fit (optimizer pass Mon 2026-11-30, "
                "epoch E10; derivation in optimizer-prep-nov28.md): raw "
                "predicted <= 61.8% -> fitted 43.7% (the realized win% of "
                "that side of the break); raw > 61.8% -> fitted 62.5%. "
                "Step function: the fitted % of the first breakpoint whose "
                "upTo >= the raw %. Pinned — reruns refresh the support "
                "counts, bands, n and window from the current tracker, but "
                "the break and fitted values change only when a future "
                "optimizer pass adopts a new refit. Replaces the Nov 8 "
                "isotonic fit (top step 75%), which the record refuted. "
                "Applied at display time only (src/lib/winprob.ts); raw "
                "model numbers stay in the feed."
            ),
            "n": FIT_ADOPTION_N,
            "breakpoints": steps,
        },
        "bands": bands,
    }
    with open(out_path, "w") as f:
        json.dump(data, f, indent=1)
    print(
        f"wrote {out_path}: n={data['n']} decided "
        f"({data['windowStart']}..{data['windowEnd']}), pushes={data['pushes']}, "
        f"skipped={skipped}"
    )
    for b in bands:
        print(
            f"  {b['label']:>6}: n={b['n']:>3}  model={b['meanPredicted']}  "
            f"fitted={b['meanFitted']}  realized={b['realized']}"
            f"{'  (thin)' if b['thin'] else ''}"
        )
    print(f"  fit: mean raw={data['meanPredicted']} -> mean fitted={mean_fitted} "
          f"(realized={data['realized']})")
    print("  breakpoints: " + ", ".join(
        f"<={s['upTo']}: {s['fitted']}" for s in steps))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
