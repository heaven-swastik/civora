"""Optional one-time OSMnx extractor to replace schematic lattice with real OSM Behala roads.

Install optional extras first: pip install osmnx geopandas shapely
Run: python scripts/bake_kolkata_osm.py
"""
from pathlib import Path
import json

OUT = Path(__file__).resolve().parent.parent / "data" / "kolkata_behala_seed.json"


def main() -> None:
    try:
        import osmnx as ox  # type: ignore
    except ImportError:
        raise SystemExit("Install optional deps first: pip install osmnx geopandas shapely")

    bbox = (88.2975, 22.4615, 88.3275, 22.5120)  # (west, south, east, north)
    G = ox.graph_from_bbox(bbox=bbox, network_type="walk", simplify=True)

    nodes = [
        {"id": str(nid), "lon": round(float(d["x"]), 6), "lat": round(float(d["y"]), 6)}
        for nid, d in G.nodes(data=True)
    ]
    edges = []
    for i, (u, v, d) in enumerate(G.edges(data=True), start=1):
        hw = d.get("highway", "residential")
        if isinstance(hw, list):
            hw = hw[0]
        arterial = hw in {"primary", "secondary", "trunk"}
        edges.append({
            "id": f"OSM_{i}",
            "from": str(u),
            "to": str(v),
            "length_m": round(float(d.get("length", 50.0)), 1),
            "edge_type": "footpath" if hw in {"footway", "path", "pedestrian"} else "road",
            "capacity_per_15m": 32 if arterial else 16,
            "low_lying": False,
            "is_arterial": arterial,
        })

    existing = json.loads(OUT.read_text(encoding="utf-8")) if OUT.exists() else {"pois": []}
    payload = {
        "city_id": "kolkata_behala_v1",
        "city_name": "Behala Sub-Corridor, Kolkata (OSM Extract)",
        "provenance_note": "Road graph extracted from OpenStreetMap (ODbL). Clinic capacities remain proxy assumptions.",
        "center": {"lon": 88.3130, "lat": 22.4890},
        "bounds": {"min_lon": bbox[0], "max_lon": bbox[2], "min_lat": bbox[1], "max_lat": bbox[3]},
        "nodes": nodes,
        "edges": edges,
        "pois": existing["pois"],
    }
    OUT.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print(f"Baked OSM Behala graph: {len(nodes)} nodes, {len(edges)} edges -> {OUT}")


if __name__ == "__main__":
    main()
