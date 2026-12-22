"""python scorecard.py  -> N seeds (default 1) with problems, N control runs without. Uses your real model."""
import json, sys
SEEDS = int(sys.argv[1]) if len(sys.argv) > 1 else 1
from app.living.engine import load_behala
from app.living.town import Town
for label, problems in (("problems", ("flood", "closed", "crowd")), ("control", ())):
    runs = []
    for seed in range(1, SEEDS + 1):
        t = Town(load_behala(), problems, seed=seed)
        for _ in range(24): t.step()
        runs.append(t.score()); print(label, seed, runs[-1])
    for k in runs[0]:
        v = [r[k] for r in runs if r[k] is not None]
        if v: print(f"  {label} {k}: average {sum(v)/len(v):.2f}, range {min(v)}-{max(v)}")
    json.dump(runs, open(f"score_{label}.json", "w"))
