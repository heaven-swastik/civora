"""Reproducible scheduled journeys and evidence on the masterplan coordinate system."""
from __future__ import annotations

import hashlib
import json
import math
from collections import defaultdict

import networkx as nx

from app.sim.masterplan_engine import load_masterplan, simulate_masterplan

SLOTS = (("morning", 420, 660), ("midday", 660, 960),
         ("evening", 960, 1200), ("night", 1200, 1440))


def stable_id(*parts: object) -> str:
    return hashlib.sha256(json.dumps(parts, sort_keys=True).encode()).hexdigest()[:16]


def road_graph(city: dict, roads: list[dict], vehicle: bool, live: bool) -> nx.Graph:
    nodes = {n["id"]: n for n in city["nodes"]}
    graph = nx.Graph()
    graph.add_nodes_from(nodes)
    for road in roads:
        narrow = vehicle and road.get("kind") == "narrow_lane"
        if not road.get("amb_allowed" if vehicle else "ped_allowed", True) and not narrow:
            continue
        if live and (narrow and not road.get("amb_allowed", True) or road.get("blocked_manual") or
                     (road.get("flooded_veh") or road.get("ambulance_width_fail") if vehicle
                      else road.get("flooded_ped"))):
            continue
        a, b = nodes[road["from"]], nodes[road["to"]]
        graph.add_edge(a["id"], b["id"], weight=math.hypot(a["x"]-b["x"], a["z"]-b["z"]), road=road)
    return graph


def shortest(graph: nx.Graph, start: str, end: str) -> list[str]:
    try:
        return nx.shortest_path(graph, start, end, weight="weight")
    except (nx.NetworkXNoPath, nx.NodeNotFound):
        return []


def preferred_graph(graph: nx.Graph, resident: dict) -> nx.Graph:
    """Apply a transparent wet-road penalty after physical constraints are removed."""
    factor = {"LOW": 4.0, "MEDIUM": 1.5, "HIGH": 0.0}.get(resident.get("risk_tolerance"), 1.5)
    if not factor:
        return graph
    preferred = graph.copy()
    for _, _, edge in preferred.edges(data=True):
        depth = max(0.0, float(edge["road"].get("water_depth_m") or 0))
        edge["weight"] *= 1 + factor * depth
    return preferred


def constraint(road: dict, vehicle: bool) -> str | None:
    if road.get("blocked_manual"):
        return "closure"
    if vehicle and road.get("ambulance_width_fail"):
        return "width"
    if road.get("flooded_veh" if vehicle else "flooded_ped"):
        return "flood"
    return None


def issue_key(slot: str, asset: str, kind: str) -> str:
    return stable_id("issue", slot, asset, kind)


def build_scenario(weather: str, design_id: str = "design_a") -> dict:
    city = load_masterplan()
    nodes = {n["id"]: n for n in city["nodes"]}
    people = {r["id"]: r for r in city["residents"]}
    positions = {rid: r["home_node"] for rid, r in people.items()}
    legs, observations, truth = [], [], {}
    for slot, start, end in SLOTS:
        sim = simulate_masterplan(design_id=design_id, weather=weather, time_of_day=slot)
        roads = sim["roads"]
        drains = {c["id"]: c for c in sim["drain_cells"]}
        # Independent scenario reference, including constraints no scheduled trip encounters.
        for road in roads:
            for vehicle in (False, True):
                if not road.get("amb_allowed" if vehicle else "ped_allowed", True) and not (
                    vehicle and road.get("kind") == "narrow_lane"
                ):
                    continue
                kind = constraint(road, vehicle)
                if kind:
                    key = issue_key(slot, road["id"], kind)
                    truth[key] = {"severity": "Critical" if kind == "width" else "High",
                                  "kind": kind, "slot": slot}
        if not sim["metrics"]["clinic_open"]:
            truth[issue_key(slot, "CLINIC_001", "availability")] = {
                "severity": "High", "kind": "availability", "slot": slot}
        graphs = {v: (road_graph(city, roads, v, False), road_graph(city, roads, v, True)) for v in (False, True)}
        for index, resident in enumerate(sim["residents"]):
            rid = resident["id"]
            origin, destination = positions[rid], resident["destination"]
            vehicle = resident["mode"] == "ambulance"
            dry, live = graphs[vehicle]
            usual = shortest(dry, origin, destination)
            route = shortest(preferred_graph(live, resident), origin, destination)
            risk = resident.get("risk_tolerance", "MEDIUM")
            route_basis = ("Passable roads are weighted by distance and water exposure."
                           if risk != "HIGH" else "The shortest passable route is preferred.")
            obstruction = None
            for index_on_route, (a, b) in enumerate(zip(usual, usual[1:])):
                road = dry[a][b]["road"]
                kind = constraint(road, vehicle)
                if kind:
                    obstruction = (road, kind, a)
                    # Travel to the first blocked junction, then recalculate
                    # the passable route from that junction.
                    onward = shortest(preferred_graph(live, resident), a, destination)
                    route = usual[:index_on_route+1] + (onward[1:] if onward else [])
                    break
            stopped = not route or (bool(obstruction) and route[-1] != destination)
            route = route or [origin]
            points = [[nodes[n]["x"], nodes[n]["z"]] for n in route]
            length = sum(math.dist(a, b) for a, b in zip(points, points[1:]))
            departure = start + index * 7 % 27
            speed = 7.0 if vehicle else max(0.7, resident["walk_speed_mps"])
            arrival = min(end, departure + length / (speed * 60) * 1.25)
            event_id = None
            event = None
            if obstruction:
                road, kind, junction = obstruction
                asset = road["id"]
                prefix = route[:route.index(junction)+1]
                approach = sum(math.hypot(nodes[a]["x"]-nodes[b]["x"], nodes[a]["z"]-nodes[b]["z"])
                               for a, b in zip(prefix, prefix[1:]))
                at = min(arrival, departure + approach / (speed * 60) * 1.25)
                key = issue_key(slot, asset, kind)
                x, z = nodes[junction]["x"], nodes[junction]["z"]
                severity = "Critical" if vehicle or stopped else "High"
                title = {"flood": "Water blocks access", "width": "Emergency lane is too narrow",
                         "closure": "Road connection is closed"}[kind]
                detail = {"asset_name": road["name"], "water_depth_m": road.get("water_depth_m", 0),
                          "width_m": road.get("width_m"), "kind": kind}
                if kind == "flood":
                    cell = drains.get(road.get("drain_cell_id"), {})
                    limit = cell.get("veh_threshold_m" if vehicle else "ped_threshold_m")
                    detection = {"rule": "Water reaches the modeled crossing limit",
                                 "measurement": road.get("water_depth_m"), "limit": limit, "unit": "m"}
                elif kind == "width":
                    detection = {"rule": "Emergency access is disabled on this narrow lane",
                                 "measurement": road.get("width_m"), "limit": 3.2, "unit": "m"}
                else:
                    detection = {"rule": "The road is marked closed in the scenario"}
                event = dict(issue_id=key, asset_id=asset, kind=kind, title=title,
                             location=road["name"], x=x, z=z, severity=severity, facts=detail,
                             detection=detection,
                             cause=f"Simulated {kind} constraint on {road['name']}.",
                             impact="Trip interrupted" if stopped else "Detour required")
            elif resident.get("clinic_rerouted"):
                asset, kind = "CLINIC_001", "availability"
                key = issue_key(slot, asset, kind)
                n = nodes["N_EAST_N"]
                at = departure
                event = dict(issue_id=key, asset_id=asset, kind=kind, title="Local clinic is closed",
                             location="Chabi Primary Health Annex", x=n["x"], z=n["z"], severity="High",
                             detection={"rule": "The clinic is closed when the trip is planned"},
                             facts={"open": False, "kind": kind}, cause="Clinic opening hours exclude this period.",
                             impact="Alternate hospital required")
            if event:
                event_id = stable_id("observation", slot, rid, event["issue_id"])
                observations.append({**event, "id": event_id, "resident_id": rid, "name": resident["name"],
                                     "role": resident["role"], "slot": slot, "minute": round(at, 2),
                                     "reported": True, "destination": resident.get("destination_label", destination),
                                     "report_basis": "A scheduled journey meets a modeled access constraint.",
                                     "decision_basis": route_basis, "risk_tolerance": risk,
                                     "route": points, "usual_route": [[nodes[n]["x"], nodes[n]["z"]] for n in usual]})
            legs.append(dict(resident_id=rid, start=departure, arrival=round(arrival, 2), path=points,
                             destination=resident.get("destination_label", destination), destination_id=destination,
                             stopped=stopped, observation_id=event_id, slot=slot,
                             decision_basis=route_basis,
                             activity="At home" if destination == resident["origin"] else resident["role"]))
            positions[rid] = route[-1]
    observations.sort(key=lambda o: (o["minute"], o["id"]))
    return {"city_id": city["masterplan_id"], "weather": weather, "residents": list(people.values()),
            "legs": legs, "observations": observations, "truth": truth}


def collect_issues(scenario: dict, minute: float) -> list[dict]:
    grouped: dict[str, list] = defaultdict(list)
    for observation in scenario["observations"]:
        if observation["minute"] <= minute and observation["reported"]:
            grouped[observation["issue_id"]].append(observation)
    return [{**{k: rows[0][k] for k in ("issue_id", "asset_id", "kind", "title", "location", "x", "z",
                                       "severity", "facts", "cause", "slot")},
             "id": key, "resident_ids": sorted({r["resident_id"] for r in rows}),
             "observation_ids": [r["id"] for r in rows], "status": "reported"}
            for key, rows in grouped.items()]


def score_findings(scenario: dict, findings: list[str], slot: str | None = None) -> dict:
    truth = {k: v for k, v in scenario["truth"].items() if slot is None or v["slot"] == slot}
    predicted = set(findings)
    correct, false, missed = predicted & truth.keys(), predicted - truth.keys(), truth.keys() - predicted
    weight = {"Critical": 3, "High": 2, "Medium": 1}
    score = sum(weight[truth[k]["severity"]] for k in correct) - 2*len(false) - sum(weight[truth[k]["severity"]] for k in missed)
    return {"true_positives": len(correct), "false_positives": len(false), "missed": len(missed),
            "precision": len(correct)/len(predicted) if predicted else None,
            "recall": len(correct)/len(truth) if truth else None, "score": score,
            "formula": "Correct severity weights − 2 per false finding − missed severity weights",
            "scope": slot or "all periods", "truth_count": len(truth)}
