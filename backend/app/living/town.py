"""Daily lives + hidden problems + scorecard, on top of World. Reporting is the LLM's choice; effects are code."""
import json, math, time
from .engine import World, llm, is_local

PROFILES = [("Riya", 16, "school student", "school"), ("Babul", 45, "shopkeeper", "market"),
            ("Meena", 34, "nurse", "hospital|clinic"), ("Mr. Das", 72, "retired, heart trouble", "hospital|clinic"),
            ("Imran", 26, "delivery rider", "market"), ("Sunita", 31, "parent with a small child", "school")]
KINDS = {"flood": "Water is standing on the road and I am moving very slowly.",
         "crowd": "The road is packed and I am hardly moving.",
         "closed": "I arrived but the gate is locked and nobody is being served.",
         "noise": "A parked van holds me up for a moment."}
FIXES = {"flood": "improve drainage", "crowd": "manage or widen the road", "closed": "keep the service open"}

class Town(World):
    def __init__(self, city, problems=("flood", "closed", "crowd"), n=6, think=llm, seed=1, local=None):
        super().__init__(city, n, think, seed)
        self.local = (think is llm and is_local()) if local is None else local
        names = list(city["places"])
        for p, (name, age, role, key) in zip(self.people, PROFILES):
            duty = next((x for x in names if any(k in x.lower() for k in key.split("|"))), self.rng.choice(names))
            p.update(name=name, age=age, role=role, duty=duty, hunger=2, energy=9, delay=0, missed=0, area=None, busy=0, wait=0, waiting=None, thought="")
        self.queue = []
        self.planted, self.rule, self.calls, self.seconds, self.failures = [], [], 0, 0.0, 0
        used = []  # roads residents are likely to use
        for p in self.people:
            route = [p["home"]] + self.path(p["home"], city["places"][p["duty"]], set())[1]
            used += [frozenset(e) for e in zip(route, route[1:])]
        used = sorted(set(used), key=lambda e: sorted(map(str, e)))
        self.rng.shuffle(used)
        for kind in problems:
            if kind == "closed":
                self.planted.append({"kind": kind, "where": {city["places"][self.rng.choice([p["duty"] for p in self.people])]}})
            elif used:
                self.planted.append({"kind": kind, "where": {used.pop()}})

    def clock(self):
        m = 7 * 60 + self.tick * 30
        return f"Day {1 + m // 1440}, {m // 60 % 24:02d}:{m % 60:02d}"

    def on_duty(self):
        return 8 * 60 <= (7 * 60 + self.tick * 30) % 1440 < 15 * 60

    def ask(self, p, situation):
        """Routine trips need no AI. Everything else waits for one shared call at the end of the step."""
        duty = self.city["places"][p["duty"]]
        if not situation.startswith("!") and self.on_duty() and duty not in (p["at"], None):
            route = self.path(p["at"], duty, p["known"])[1]
            if route:
                p["goal"], p["path"], p["thought"] = duty, route, f"Routine: heading to {p['duty']} (no AI call)"
                return
        self.queue.append((p, situation))

    def road_choices(self, p):
        return ["continue", "detour"] if p["waiting"] and p["waiting"] not in self.closed else []

    def decide_local(self, queue, options):
        """Small local model: one short question per resident, so nobody sees another's details."""
        out, error = {}, "no answer"
        for p, now in queue:
            felt = now.startswith("!")
            props = {"go": {"type": "string", "enum": options + self.road_choices(p)}, "thought": {"type": "string"}}
            if felt:
                props |= {"problem": {"type": "string", "enum": ["none", "flood", "crowd", "closed", "other"]},
                          "report": {"type": "string"}}
            system = (f"You are {p['name']}, {p['age']}, {p['role']} in this city. Choose where to go next. "
                      "thought: the reason for your choice, under 12 words. Never invent events. Answer in JSON."
                      + (" problem: what NOW describes, or none if it is small. report: one short complaint in your own words saying how it affects your day." if felt else ""))
            past = " | ".join(m[:100] for m in p["memory"][-2:]) or "nothing"
            user = (f"NOW: {now}\nTime: {self.clock()}. Work or study place: {p['duty']}. "
                    f"Hunger {p['hunger']}/10, energy {p['energy']}/10.\nMemory: {past}\nChoices: {', '.join(options + self.road_choices(p))}"
                    + (" (continue = push on slowly, detour = another road to the same place)" if self.road_choices(p) else ""))
            self.calls += 1
            try:
                d = self.think(system, user, {"type": "object", "properties": props, "required": list(props)})
                if d.get("problem") in (None, "none"): d["report"] = None
                d["type"] = d.get("problem")
                out[p["id"]] = d
            except Exception as e:
                error = str(e)[:300]
        return out, error

    def flush(self):
        if not self.queue: return
        queue, self.queue = self.queue, []
        options = list(self.city["places"]) + ["home", "wait"]
        start = time.time()
        if self.local:
            out, error = self.decide_local(queue, options)
        else:
            people = {p["id"]: {"who": f"{p['name']}, {p['age']}, {p['role']}", "now": s, "work_or_study": p["duty"],
                                "hunger": p["hunger"], "energy": p["energy"],
                                "memory": [m[:160] for m in [x for x in p["memory"] if "!" in x][-1:] + p["memory"][-1:]]}
                      for p, s in queue}
            system = ("Decide separately for each person, using only that person's own details. Never invent events. "
                      'Return {"<person id>": {"go": one option, "thought": max 12 words, "report": null, "type": null}}. '
                      'Only if that person\'s "now" starts with "!" may "report" be one sentence about it (null if minor), '
                      'with "type" "flood"|"crowd"|"closed"|"other".')
            out, error = None, "no answer"
            for _ in range(2):
                self.calls += 1
                try:
                    out = self.think(system, json.dumps({"time": self.clock(), "duty_hours": self.on_duty(), "options": options, "people": people}))
                    break
                except Exception as e:
                    error = str(e)[:300]
                    if error.startswith("429"): break
        self.seconds += time.time() - start
        for p, situation in queue:
            d = (out or {}).get(p["id"])
            if not isinstance(d, dict):
                self.failures += 1
                self.log.append({"tick": self.tick, "who": p["id"], "failure": error})
                p["thought"], p["busy"] = "AI call failed: " + error, 1
                continue
            go = d.get("go") if d.get("go") in options + self.road_choices(p) else "wait"
            p["thought"] = str(d.get("thought", ""))
            p["memory"].append(f"{self.clock()}: {situation} I chose {go}. {p['thought']}")
            self.log.append({"tick": self.tick, "who": p["id"], "saw": situation, "go": go, "n": len(self.log), "clock": self.clock(), "thought": p["thought"]})
            if situation.startswith("!") and d.get("report"):
                self.reports.append({"tick": self.tick, "who": p["id"], "at": p["at"], "road": p["waiting"],
                                     "type": d.get("type"), "text": str(d["report"])})
            if go == "continue":
                continue
            if go == "detour":
                route = self.path(p["at"], p["goal"], p["known"] | {p["waiting"]})[1]
                if route: p["path"], p["wait"] = route, 0
                else: p["memory"].append(f"{self.clock()}: ! There is no other road.")
                continue
            p["goal"] = None if go == "wait" else p["home"] if go == "home" else self.city["places"][go]
            p["path"] = [] if p["goal"] is None else self.path(p["at"], p["goal"], p["known"])[1]
            if not p["path"]: p["busy"] = 2
            if p["waiting"] and (not p["path"] or frozenset((p["at"], p["path"][0])) != p["waiting"]): p["wait"] = 0

    def step(self):
        self.tick += 1
        for p in self.people:
            p["hunger"] = min(10, p["hunger"] + (self.tick % 3 == 0)); p["energy"] = max(0, p["energy"] - (self.tick % 4 == 0))
            if p["busy"]: p["busy"] -= 1; continue
            if not p["path"]: self.ask(p, "I am deciding what to do next."); continue
            road = frozenset((p["at"], p["path"][0]))
            if road in self.closed:
                p["known"].add(road); p["waiting"] = road
                self.ask(p, "! The road ahead is blocked."); continue
            if p["wait"]:
                p["delay"] += 30; p["wait"] -= 1
                if p["wait"]: continue
            elif p["waiting"] != road:
                kind = next((x["kind"] for x in self.planted if road in x["where"]), "noise" if self.rng.random() < 0.25 else None)
                if kind:
                    p["waiting"], p["wait"] = road, 1 if kind == "noise" else 3
                    self.rule.append({"road": road, "at": p["at"], "tick": self.tick})
                    self.ask(p, "! " + KINDS[kind])
                    if not p["path"] or frozenset((p["at"], p["path"][0])) != road: p["wait"] = 0
                    continue
            walked, stride = 0.0, self.city.get("stride", 0)
            while True:
                walked += math.dist(self.city["pos"][p["at"]], self.city["pos"][p["path"][0]])
                p["at"] = p["path"].pop(0); p["waiting"] = None
                if not p["path"] or walked >= stride: break
                ahead = frozenset((p["at"], p["path"][0]))
                if ahead in self.closed or any(ahead in x["where"] for x in self.planted): break
            for o in self.people:   # neighbours who meet share what they know
                if o is not p and o["at"] == p["at"] and p["known"] - o["known"]:
                    o["known"] |= p["known"]; o["memory"].append(f"! {p['name']} told me about a blocked road.")
            if not p["path"] and p["at"] == p["goal"]:
                if any(x["kind"] == "closed" and p["at"] in x["where"] for x in self.planted):
                    self.rule.append({"road": None, "at": p["at"], "tick": self.tick})
                    p["missed"] += 1
                    self.ask(p, "! " + KINDS["closed"])
                else:
                    p["busy"] = 4
                    if p["at"] == p["home"]: p["energy"] = 10
                    p["hunger"] = max(0, p["hunger"] - 4)
        self.flush()

    def hit(self, r, x):
        return (r["at"] if x["kind"] == "closed" else r["road"]) in x["where"]

    def score(self):
        def first(items, x, typed):
            return next((r["tick"] for r in items if self.hit(r, x) and (not typed or r["type"] == x["kind"])), None)
        real = lambda r, typed: any(self.hit(r, x) and (not typed or r["type"] == x["kind"]) for x in self.planted)
        return {"planted": len(self.planted),
                "planted_problems_anyone_experienced": sum(any(self.hit(r, x) for r in self.rule) for x in self.planted),
                "ai_found": sum(first(self.reports, x, True) is not None for x in self.planted),
                "ai_false_alarms": sum(not real(r, True) for r in self.reports),
                "rule_found_place_only": sum(first(self.rule, x, False) is not None for x in self.planted),
                "rule_false_alarms": sum(not real(r, False) for r in self.rule),
                "first_ai_report_step": min((r["tick"] for r in self.reports), default=None),
                "ai_calls": self.calls, "seconds_per_call": round(self.seconds / max(self.calls, 1), 1), "failed": self.failures}

    def harm(self, problems):
        """Extra road segments and unreachable trips over every home-to-place route."""
        total = 0
        for p in self.people:
            for t in self.city["places"].values():
                d, route = self.path(p["home"], t, self.closed)
                if d == math.inf: total += 20; continue
                edges = {frozenset(e) for e in zip([p["home"]] + route, route)}
                total += sum(20 if x["kind"] == "closed" and t in x["where"] else 3 if x["where"] & edges else 0 for x in problems)
        return total

    plan = None

    def answer(self, question):
        """Answers a judge from this run's records. The same records are shown so the answer can be checked."""
        names = {p["id"]: p["name"] for p in self.people}
        seen = [l for l in self.log if "saw" in l]
        words = question.lower()
        picked = sorted(seen, key=lambda l: (names[l["who"]].lower() in words, l["saw"].startswith("!"), l["n"]))[-8:]
        events = [{"id": l["n"], "time": l["clock"], "who": names[l["who"]], "saw": l["saw"][:70], "chose": l["go"], "thought": l["thought"][:60]} for l in picked]
        system = 'Answer in under 50 words using only EVENTS and PLAN. If they do not say, say you do not know. event_ids = the events you used.'
        schema = [{"type": "object", "required": ["answer", "event_ids"], "properties": {"answer": {"type": "string"},
                   "event_ids": {"type": "array", "items": {"type": "integer"}}}}] if self.local else []
        out = self.think(system + ' Return {"answer": text, "event_ids": [ids]}.',
                         json.dumps({"EVENTS": events, "PLAN": (self.plan or {}).get("message"), "question": question[:200]}), *schema)
        used = out.get("event_ids") or []
        return {"answer": str(out.get("answer", "No answer returned.")), "events": [e for e in events if e["id"] in used]}

    def diagnose(self):
        self.plan = self._diagnose()
        return self.plan

    def _diagnose(self):
        if not self.reports: return {"message": "No complaints yet, so the planner has nothing to act on."}
        spots = {}
        for r in self.reports:
            spots[(r["type"], r["at"] if r["type"] == "closed" else r["road"])] = r
        schema = [{"type": "object", "required": ["cause", "advice"],
                   "properties": {"cause": {"type": "string"}, "advice": {"type": "string"}}}] if self.local else []
        before, items = self.harm(self.planted), []
        self.fixes = []
        for r in list(spots.values())[-3:]:
            out = self.think('You are the city planner. For this one complaint give the likely cause and one practical fix. '
                             'Return {"cause": short text, "advice": short text}.',
                             json.dumps({"type": r["type"], "complaint": r["text"][:120]}), *schema)
            target = [x for x in self.planted if self.hit(r, x)]
            self.fixes.append((self.harm([x for x in self.planted if x not in target]), target, r["road"]))
            items.append({"complaint": r["text"], "message": f"Cause: {out.get('cause')}. Advice: {out.get('advice')}",
                          "tested_fix": FIXES[target[0]["kind"]] if target else "nothing real found at that spot",
                          "harm_before": before, "harm_after": self.harm([x for x in self.planted if x not in target])})
        items.sort(key=lambda i: i["harm_after"])
        return items[0] | {"items": items}

    def disrupt(self, kind, x, y):
        """A judge clicks the map. Residents are not told; they find out when they get there."""
        P = self.city["pos"]
        if kind == "closed":
            self.planted.append({"kind": kind, "where": {min(self.city["places"].values(), key=lambda n: math.dist(P[n], (x, y)))}})
            return
        mid = lambda e: [sum(c) / 2 for c in zip(*(P[n] for n in e))]
        edges = [frozenset((a, b)) for a in self.city["adj"] for b in self.city["adj"][a] if a != b]
        first = min(edges, key=lambda e: math.dist(mid(e), (x, y)))
        area = {e for e in edges if self.city.get("stride") and math.dist(mid(e), mid(first)) < 60} | {first}
        if kind == "block": self.closed |= area
        else: self.planted.append({"kind": kind, "where": area})

    def state(self):
        s = super().state(); P = self.city["pos"]
        s["people"] = [{k: p[k] for k in ("id", "name", "age", "role", "duty", "hunger", "energy", "thought")}
                       | {"xy": P[p["at"]], "memory": p["memory"][-5:]} for p in self.people]
        s["reports"] = [{"who": r["who"], "tick": r["tick"], "text": r["text"]} for r in self.reports]
        for out, p in zip(s["people"], self.people):
            out["route"] = [P[n] for n in [p["at"]] + p["path"]]
        s["truth"] = [{"kind": q["kind"], "line": [P[n] for n in (e if isinstance(e, frozenset) else [e])]} for q in self.planted for e in q["where"]]
        s["origin"] = self.city.get("origin")
        for out, p in zip(s["people"], self.people): out |= {"delay": p["delay"], "missed": p["missed"]}
        return s | {"clock": self.clock(), "score": self.score(), "plan": self.plan}
