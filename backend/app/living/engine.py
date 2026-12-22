"""LLM residents on any city's road graph. The LLM decides; graph maths checks it. No scripted fallback."""
import heapq, json, math, os, random, time
import httpx
from pathlib import Path
from app.config import settings
from app.sim.masterplan_engine import load_masterplan

def llm_config():
    """Uses the project's own .env. LLM_BASE_URL overrides everything."""
    s = settings
    if os.getenv("LLM_BASE_URL"):
        return os.environ["LLM_BASE_URL"].rstrip("/"), os.getenv("LLM_API_KEY", "none"), os.environ["LLM_MODEL"]
    p = s.llm_provider.lower()
    if p == "gemini" and s.gemini_api_key:
        return "https://generativelanguage.googleapis.com/v1beta/openai", s.gemini_api_key, s.llm_model
    if p != "ollama" and s.groq_api_key:
        return "https://api.groq.com/openai/v1", s.groq_api_key, s.llm_model or "openai/gpt-oss-20b"
    return s.ollama_base_url.rstrip("/") + "/v1", "ollama", s.ollama_model

def load_behala() -> dict:
    """Bundled masterplan, so the demo works without internet maps."""
    m = load_masterplan()
    pos = {n["id"]: (n["x"], -n["z"]) for n in m["nodes"]}
    adj: dict = {n: set() for n in pos}
    for r in m["roads"]:
        adj[r["from"]].add(r["to"]); adj[r["to"]].add(r["from"])
    places = {n["label"]: n["id"] for n in m["nodes"] if n.get("label")}
    return {"pos": pos, "adj": {k: v for k, v in adj.items() if v}, "places": dict(list(places.items())[:8])}

_next = [0.0]

def is_local() -> bool:
    return settings.llm_provider.lower() == "ollama" and not os.getenv("LLM_BASE_URL")

def ollama(system: str, user: str, schema: dict | None) -> dict:
    """Native Ollama call. The schema restricts a small model to valid JSON and valid choices."""
    r = httpx.post(settings.ollama_base_url.rstrip("/") + "/api/chat", timeout=180, json={
        "model": settings.ollama_model, "stream": False, "format": schema or "json", "keep_alive": "30m",
        "options": {"temperature": 0.4, "seed": 7, "num_predict": 300, "num_ctx": 4096},
        "messages": [{"role": "system", "content": system}, {"role": "user", "content": user}]})
    if r.status_code >= 400:
        raise RuntimeError(f"{r.status_code}: {r.text[:300]}")
    return json.loads(r.json()["message"]["content"])

def llm(system: str, user: str, schema: dict | None = None) -> dict:
    """Any OpenAI-compatible API (Groq, Ollama /v1, etc)."""
    if is_local():
        return ollama(system, user, schema)
    base, key, model = llm_config()
    body = {"model": model, "temperature": 0.7, "max_tokens": 1800, "response_format": {"type": "json_object"},
            "messages": [{"role": "system", "content": system + " Reply in JSON only."},
                         {"role": "user", "content": user}]}
    if "gpt-oss" in model:
        body["reasoning_effort"] = "low"
    time.sleep(max(0.0, min(60.0, _next[0] - time.time())))   # pace by tokens actually used
    for attempt in range(3):   # on a rate limit, wait as long as the server asks
        r = httpx.post(base + "/chat/completions", headers={"Authorization": f"Bearer {key}"}, json=body, timeout=120)
        if r.status_code != 429 or attempt == 2:
            break
        wait = float(r.headers.get("retry-after", 10))
        if wait > 60:
            break
        time.sleep(wait)
    if r.status_code >= 400:
        raise RuntimeError(f"{r.status_code}: {r.text[:300]}")
    data = r.json()
    tpm = float(os.getenv("LLM_TPM", "7000" if "groq" in base else "0"))
    if tpm:
        _next[0] = time.time() + 60 * data.get("usage", {}).get("total_tokens", 1500) / tpm
    return json.loads(data["choices"][0]["message"]["content"])

def load_osm(lat: float, lon: float, radius: int = 450) -> dict:
    """Real streets. Saved after the first download so later demos work without the map server."""
    cache = Path(__file__).with_name(f"osm_{lat}_{lon}_{radius}.json")
    if cache.exists():
        els = json.loads(cache.read_text())
    else:
        els = _download(lat, lon, radius)
        cache.write_text(json.dumps(els))
    return _build(els, lat, lon)

def _download(lat, lon, radius):
    q = (f'[out:json];(way[highway](around:{radius},{lat},{lon});'
         f'node[amenity~"school|hospital|clinic|pharmacy|marketplace"](around:{radius},{lat},{lon}););(._;>;);out;')
    r = httpx.post("https://overpass-api.de/api/interpreter", data={"data": q},
                   headers={"User-Agent": "living-city"}, timeout=90)
    r.raise_for_status()
    return r.json()["elements"]

def _build(els, lat, lon):
    k = math.cos(math.radians(lat)) * 111320
    pos = {e["id"]: ((e["lon"] - lon) * k, (e["lat"] - lat) * 111320) for e in els if e["type"] == "node"}
    adj: dict = {}
    for w in (e for e in els if e["type"] == "way"):
        for a, b in zip(w["nodes"], w["nodes"][1:]):
            adj.setdefault(a, set()).add(b); adj.setdefault(b, set()).add(a)
    seen, best = set(), set()   # keep the largest connected road network
    for n in adj:
        if n in seen: continue
        comp, stack = {n}, [n]
        while stack:
            for m in adj[stack.pop()]:
                if m not in comp: comp.add(m); stack.append(m)
        seen |= comp
        if len(comp) > len(best): best = comp
    if not best: raise ValueError("No roads found here")
    places = {}
    for e in els:
        kind = e.get("tags", {}).get("amenity")
        if kind and e["id"] in pos:
            name = e["tags"].get("name", kind)
            places[f"{name} ({kind}) #{len(places)}"] = min(best, key=lambda n: math.dist(pos[n], pos[e["id"]]))
    places = dict(list(places.items())[:8])
    if not places: raise ValueError("No schools, clinics or markets mapped here; try a bigger radius")
    return {"origin": [lat, lon], "stride": 220, "pos": {n: pos[n] for n in best}, "adj": {n: adj[n] for n in best}, "places": places}

ROLES = ["school student", "shopkeeper", "nurse", "elderly person with heart trouble",
         "delivery rider", "parent with a small child"]

class World:
    def __init__(self, city: dict, n: int = 6, think=llm, seed: int = 1):
        self.city, self.think, self.rng = city, think, random.Random(seed)
        self.closed: set = set(); self.reports: list = []; self.log: list = []; self.tick = 0
        nodes = list(city["adj"])
        self.people = [{"id": f"R{i+1}", "role": ROLES[i % len(ROLES)], "home": (h := self.rng.choice(nodes)),
                        "at": h, "path": [], "goal": None, "memory": [], "known": set()} for i in range(n)]

    def path(self, a, b, closed):
        heap, seen = [(0.0, 0, a, [])], set()
        c = 0
        while heap:
            d, _, x, p = heapq.heappop(heap)
            if x == b: return d, p
            if x in seen: continue
            seen.add(x)
            for y in self.city["adj"][x]:
                if frozenset((x, y)) not in closed:
                    c += 1
                    heapq.heappush(heap, (d + math.dist(self.city["pos"][x], self.city["pos"][y]), c, y, p + [y]))
        return math.inf, []

    def ask(self, p, situation):
        options = list(self.city["places"]) + ["home", "wait"]
        out = self.think(
            f"You are {p['id']}, a {p['role']} living here. Decide for yourself from what you know. "
            'Return {"go": <one option>, "thought": <why, one sentence>, "report": <complaint to the city, or null>}.',
            json.dumps({"tick": self.tick, "situation": situation, "memory": p["memory"][-6:], "options": options}))
        go = out.get("go") if out.get("go") in options else "wait"
        p["memory"].append(f"t{self.tick}: {situation} I chose {go}. {out.get('thought', '')}")
        self.log.append({"tick": self.tick, "who": p["id"], "situation": situation, "go": go, "thought": out.get("thought", "")})
        if out.get("report"):
            self.reports.append({"tick": self.tick, "who": p["id"], "role": p["role"], "at": p["at"], "text": str(out["report"])})
        p["goal"] = None if go == "wait" else p["home"] if go == "home" else self.city["places"][go]
        p["path"] = []
        if p["goal"] is not None:
            d, p["path"] = self.path(p["at"], p["goal"], p["known"])
            if d == math.inf:
                p["memory"].append(f"t{self.tick}: I know of no open route to {go}.")

    def step(self):
        self.tick += 1
        for p in self.people:
            if not p["path"]:
                self.ask(p, "I am free to decide what to do next.")
            for _ in range(1):   # one road segment per time step, so journeys are visible
                if not p["path"]: break
                road = frozenset((p["at"], p["path"][0]))
                if road in self.closed:
                    p["known"].add(road)
                    self.ask(p, "The road ahead of me is blocked.")
                    break
                p["at"] = p["path"].pop(0)

    def block_on_route(self):
        """Judge's button: close a road that someone is about to use."""
        walking = [p for p in self.people if p["path"]]
        if not walking: raise ValueError("No one is on the road. Press Let residents live first.")
        p = self.rng.choice(walking)
        route = [p["at"]] + p["path"]
        i = len(route) // 2
        self.closed.add(frozenset((route[i - 1], route[i])))

    def access(self, closed):
        d = [self.path(p["home"], t, closed)[0] for p in self.people for t in self.city["places"].values()]
        ok = [x for x in d if x < math.inf]
        return {"unreachable_trips": len(d) - len(ok), "average_trip_m": round(sum(ok) / len(ok)) if ok else 0}

    def diagnose(self):
        roads = list(self.closed)
        if not roads: return {"message": "No blocked roads to fix."}
        before = self.access(self.closed)
        options = [{"id": i, **self.access(self.closed - {r})} for i, r in enumerate(roads)]
        out = self.think('You are the city planning agent. Pick the one blocked road to repair or raise first. '
                         'Return {"id": <number>, "reason": <plain English>}.',
                         json.dumps({"complaints": self.reports[-20:], "now": before, "if_fixed": options}))
        pick = next((o for o in options if str(o["id"]) == str(out.get("id"))), None)
        if not pick: return {"message": "The planner gave an invalid answer; run it again."}
        return {"message": out.get("reason", ""), "before": before, "after": pick,
                "road": [self.city["pos"][n] for n in roads[pick["id"]]]}

    def state(self):
        P = self.city["pos"]
        return {"tick": self.tick,
                "roads": [[*P[a], *P[b], frozenset((a, b)) in self.closed] for a in self.city["adj"] for b in self.city["adj"][a] if a < b],
                "places": [[*P[n], name] for name, n in self.city["places"].items()],
                "people": [{"id": p["id"], "role": p["role"], "xy": P[p["at"]], "memory": p["memory"][-5:]} for p in self.people],
                "reports": self.reports, "log": self.log}
