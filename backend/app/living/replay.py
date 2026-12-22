"""Real re-runs with the model: same residents and seed, only the fix differs."""
from .town import Town

def run(city, planted, closed, think, local, steps=14, seed=1):
    t = Town(city, (), n=4, think=think, local=local, seed=seed)
    t.planted, t.closed, frames = planted, set(closed), []
    for _ in range(steps):
        t.step(); frames.append([city["pos"][p["at"]] for p in t.people])
    return t, frames

def compare(w):
    if not getattr(w, "fixes", None): raise ValueError("Press Investigate first, so there is a fix to test.")
    _, target, road = min(w.fixes, key=lambda f: f[0])
    sides = {}
    for label, planted, closed in (("before", list(w.planted), w.closed),
                                   ("after", [x for x in w.planted if x not in target], w.closed - {road})):
        t, frames = run(w.city, planted, closed, w.think, w.local)
        sides[label] = {"frames": frames, "complaints": len(t.reports), "failed": t.failures,
                        "people": [{"name": p["name"], "delay": p["delay"], "missed": p["missed"]} for p in t.people]}
    return sides

def benchmark(w, repeats=3):
    """Problems vs control, several seeds, AI against the simple rule."""
    totals = {}
    for label in ("with problems", "no problems"):
        rows = []
        for seed in range(1, repeats + 1):
            names = ("flood", "closed", "crowd") if label == "with problems" else ()
            t = Town(w.city, names, n=4, think=w.think, local=w.local, seed=seed)
            for _ in range(12): t.step()
            rows.append(t.score())
        totals[label] = {k: sum(r[k] for r in rows) for k in ("planted", "planted_problems_anyone_experienced", "ai_found",
                         "ai_false_alarms", "rule_found_place_only", "rule_false_alarms", "failed")}
    return {"repeats": repeats, "totals": totals}
