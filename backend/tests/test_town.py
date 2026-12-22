from app.living.engine import load_behala
from app.living.town import Town

def test_problems_are_experienced_and_scored():
    def fake(system, user):  # test stub only
        if "city planner" in system: return {"id": 0, "cause": "c", "advice": "a"}
        import json
        out = {}
        for i, d in json.loads(user)["people"].items():
            now = d["now"]
            kind = "flood" if "Water" in now else "crowd" if "packed" in now else "closed" if "locked" in now else None
            out[i] = {"go": d["work_or_study"], "thought": "t", "report": kind, "type": kind}
        return out
    t = Town(load_behala(), think=fake)
    for _ in range(30): t.step()
    s = t.score()
    assert s["ai_found"] >= 1 and s["ai_false_alarms"] == 0 and s["failed"] == 0
    r = t.diagnose(); assert r["harm_after"] <= r["harm_before"]

def test_local_model_path_asks_each_resident_alone():
    def fake(system, user, schema=None):  # test stub only
        props = schema["properties"]
        if "advice" in props: return {"id": 0, "cause": "c", "advice": "a"}
        out = {"go": "home", "thought": "t"}
        if "problem" in props: out |= {"problem": "flood", "report": "water"}
        return out
    t = Town(load_behala(), ("flood",), think=fake, local=True)
    for p in t.people[:2]: t.queue.append((p, "! Water is standing on the road."))
    t.flush()
    assert t.calls == 2 and len(t.reports) == 2 and t.failures == 0
    assert t.diagnose()["message"].startswith("Cause")
