"""Precomputed reverse-Dijkstra routing trees + BPR congestion delay."""
from __future__ import annotations

from typing import Any
import networkx as nx
from app.sim.conditions import TimeSlotSpec, WeatherSpec
from app.sim.graph import nearest_node_id


def bpr_travel_time(free_flow_min: float, volume: float, capacity: float, alpha: float = 0.15, beta: float = 4.0) -> float:
    cap = max(capacity, 1.0)
    # Clamp V/C ratio to realistic urban saturation cap (prevents unphysical quartic blow-up)
    vc = min(max(volume, 0.0) / cap, 2.2)
    return free_flow_min * (1.0 + alpha * (vc ** beta))


class RoutingIndex:
    """Computes shortest path distances from every graph node to every POI once per simulation."""

    def __init__(self, graph: nx.Graph, city: dict[str, Any], ts: TimeSlotSpec, wm: WeatherSpec):
        self.graph = graph
        self.city = city
        self.ts = ts
        self.wm = wm
        self.poi_nodes: dict[str, str] = {
            p["id"]: nearest_node_id(city, p["lon"], p["lat"]) for p in city["pois"]
        }
        # Effective edge weight in meters (monsoon low_lying_edge_delay inflates perceived impedance)
        for u, v, d in self.graph.edges(data=True):
            low_mult = wm.low_lying_edge_delay if d.get("low_lying") else 1.0
            d["eff_len_m"] = float(d["length_m"]) * low_mult

        self.dist_to_poi: dict[str, dict[str, float]] = {}
        self.paths_to_poi: dict[str, dict[str, list[str]]] = {}
        for p in city["pois"]:
            pid = p["id"]
            if p["semantic_type"] == "residential":
                continue
            target_node = self.poi_nodes[pid]
            dists, paths = nx.single_source_dijkstra(self.graph, source=target_node, weight="eff_len_m")
            self.dist_to_poi[pid] = dists
            self.paths_to_poi[pid] = paths

        # Track real physical length along shortest path for grounded routing checks
        self.node_coords: dict[str, tuple[float, float]] = {
            n: (float(d["lon"]), float(d["lat"])) for n, d in self.graph.nodes(data=True)
        }

    def physical_route_length_m(self, orig_node: str, poi_id: str) -> float:
        path = self.paths_to_poi.get(poi_id, {}).get(orig_node)
        if not path or len(path) < 2:
            return 0.0
        total = 0.0
        for i in range(len(path) - 1):
            total += float(self.graph[path[i]][path[i + 1]]["length_m"])
        return total

    def edge_ids_on_route(self, orig_node: str, poi_id: str) -> list[str]:
        path = self.paths_to_poi.get(poi_id, {}).get(orig_node)
        if not path or len(path) < 2:
            return []
        return [self.graph[path[i]][path[i + 1]]["id"] for i in range(len(path) - 1)]

    def waypoints(self, orig_node: str, poi_id: str) -> list[tuple[float, float]]:
        path = self.paths_to_poi.get(poi_id, {}).get(orig_node)
        if not path:
            return [self.node_coords[orig_node]]
        # Path is stored dest -> orig, so reverse to orig -> dest
        return [self.node_coords[n] for n in reversed(path)]

    def estimate_mode_trip(
        self,
        orig_node: str,
        poi_id: str,
        walk_speed_mps: float,
        max_walk_m: float,
        is_vulnerable: bool,
        edge_volume: dict[str, float] | None = None,
    ) -> dict[str, dict[str, float]]:
        """Return travel_min & cost_inr for feasible modes."""
        phys_m = self.physical_route_length_m(orig_node, poi_id)
        if phys_m == 0.0 and orig_node != self.poi_nodes.get(poi_id):
            return {}
        eff_m = self.dist_to_poi.get(poi_id, {}).get(orig_node, phys_m)
        w_mult = (self.wm.vulnerable_walk_mult if is_vulnerable else self.wm.walk_mult) * self.ts.walk_mult
        road_mult = self.wm.road_mult
        cong_ratio = 1.0
        if edge_volume:
            eids = self.edge_ids_on_route(orig_node, poi_id)
            if eids:
                avg_v = sum(edge_volume.get(eid, 0.0) for eid in eids) / len(eids)
                cong_ratio = bpr_travel_time(1.0, avg_v * self.ts.traffic_mult, 16.0)

        modes: dict[str, dict[str, float]] = {}
        eff_max_walk = max_walk_m * self.wm.max_walk_mult
        if eff_m <= eff_max_walk:
            speed_m_per_min = max(walk_speed_mps * w_mult, 0.35) * 60.0
            modes["walk"] = {"travel_min": round(eff_m / speed_m_per_min, 2), "cost_inr": 0.0, "phys_m": phys_m}

        # E-rickshaw / auto proxy (common in Behala!)
        erik_speed_m_per_min = (14.0 * road_mult * 1000.0) / 60.0  # ~14 km/h dry
        modes["erickshaw_proxy"] = {
            "travel_min": round((eff_m / max(erik_speed_m_per_min, 80.0)) * cong_ratio + 2.0, 2),
            "cost_inr": round(10.0 + (phys_m / 1000.0) * 6.0, 1),
            "phys_m": phys_m,
        }
        # Bus/Transit corridor proxy
        transit_speed_m_per_min = (18.0 * road_mult * 1000.0) / 60.0
        modes["transit_proxy"] = {
            "travel_min": round((eff_m / max(transit_speed_m_per_min, 100.0)) * cong_ratio + 5.0, 2),
            "cost_inr": 10.0 if phys_m <= 2500 else 15.0,
            "phys_m": phys_m,
        }
        return modes
