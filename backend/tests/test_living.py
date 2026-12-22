from app.living.engine import World

def test_residents_adapt_and_planner_is_checked():
    pos = {0: (0, 0), 1: (10, 0), 2: (20, 0), 3: (10, 10)}
    adj = {0: {1, 3}, 1: {0, 2}, 2: {1, 3}, 3: {0, 2}}
    def fake(system, user):  # test stub only
        return {"id": 0} if "planning agent" in system else {"go": "clinic", "thought": "t", "report": "blocked"}
    w = World({"pos": pos, "adj": adj, "places": {"clinic": 2}}, n=1, think=fake)
    p = w.people[0]; p.update(at=0, home=0, goal=2, path=[1, 2])
    w.closed.add(frozenset((1, 2)))
    w.step(); w.step()
    assert w.reports and frozenset((1, 2)) in p["known"] and p["path"] == [0, 3, 2]
    assert w.diagnose()["after"]["unreachable_trips"] == 0
