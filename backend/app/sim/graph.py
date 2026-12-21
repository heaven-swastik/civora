"""City graph construction, nearest-node snapping, GeoJSON export & pure CityPatch cloning."""
from __future__ import annotations

import copy
import hashlib
import json
import math
from typing import Any
import networkx as nx
from app.schemas.contract import CityPatch


def haversine_m(lon1: float, lat1: float, lon2: float, lat2: float) -> float:
    r = 6371000.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = math.radians(lat2 - lat1), math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2.0 * r * math.asin(math.sqrt(a))


def compute_config_hash(city_dict: dict[str, Any]) -> str:
    canonical = json.dumps(city_dict, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()[:16]


def nearest_node_id(city: dict[str, Any], lon: float, lat: float) -> str:
    best_id = city["nodes"][0]["id"]
    best_d = float("inf")
    for n in city["nodes"]:
        d = haversine_m(lon, lat, n["lon"], n["lat"])
        if d < best_d:
            best_d = d
            best_id = n["id"]
    return best_id


def build_nx_graph(city: dict[str, Any]) -> nx.Graph:
    g = nx.Graph()
    for n in city["nodes"]:
        g.add_node(n["id"], lon=float(n["lon"]), lat=float(n["lat"]))
    for e in city["edges"]:
        g.add_edge(
            e["from"],
            e["to"],
            id=e["id"],
            length_m=float(e["length_m"]),
            edge_type=e.get("edge_type", "road"),
            capacity_per_15m=float(e.get("capacity_per_15m", 16)),
            low_lying=bool(e.get("low_lying", False)),
            is_arterial=bool(e.get("is_arterial", False)),
        )
    return g


def roads_to_geojson(city: dict[str, Any]) -> dict[str, Any]:
    nmap = {n["id"]: n for n in city["nodes"]}
    features = []
    for e in city["edges"]:
        u, v = nmap[e["from"]], nmap[e["to"]]
        features.append({
            "type": "Feature",
            "properties": {
                "id": e["id"],
                "edge_type": e.get("edge_type", "road"),
                "is_arterial": bool(e.get("is_arterial", False)),
                "low_lying": bool(e.get("low_lying", False)),
                "length_m": e["length_m"],
            },
            "geometry": {
                "type": "LineString",
                "coordinates": [[u["lon"], u["lat"]], [v["lon"], v["lat"]]],
            },
        })
    return {"type": "FeatureCollection", "features": features}


def apply_city_patch(base_city: dict[str, Any], patch: CityPatch) -> dict[str, Any]:
    """Pure functional clone + patch application (never mutates baseline!)."""
    city = copy.deepcopy(base_city)
    poi_map = {p["id"]: p for p in city["pois"]}

    for upd in patch.update_pois:
        if upd.id in poi_map:
            target = poi_map[upd.id]
            for field in ("lon", "lat", "capacity_per_hr", "is_24x7", "population_slots"):
                val = getattr(upd, field)
                if val is not None:
                    target[field] = val
            target["provenance"] = "SCENARIO_PARAM"

    for new_poi in patch.add_pois:
        d = new_poi.model_dump()
        city["pois"].append(d)
        poi_map[d["id"]] = d

    next_edge = len(city["edges"]) + 1
    for lnk in patch.add_links:
        u = nearest_node_id(city, lnk.from_lon, lnk.from_lat)
        v = nearest_node_id(city, lnk.to_lon, lnk.to_lat)
        if u == v:
            continue
        nmap = {n["id"]: n for n in city["nodes"]}
        length_m = round(haversine_m(nmap[u]["lon"], nmap[u]["lat"], nmap[v]["lon"], nmap[v]["lat"]), 1)
        city["edges"].append({
            "id": f"LINK_{next_edge:03d}",
            "from": u,
            "to": v,
            "length_m": max(length_m, 25.0),
            "edge_type": lnk.link_type,
            "capacity_per_15m": 22 if lnk.link_type == "road" else 14,
            "low_lying": False,
            "is_arterial": False,
        })
        next_edge += 1

    # Persist default role swaps attached to this version (if any)
    if patch.role_swaps:
        city.setdefault("version_role_swaps", []).extend(
            [rs.model_dump() for rs in patch.role_swaps]
        )

    return city
