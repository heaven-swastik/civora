import React, { useEffect, useRef } from "react";
import maplibregl from "maplibre-gl";
import { api } from "../api/client";
import { useCityStore } from "../store/useCityStore";

interface Props {
  frameIndex: number;
}

// Scattered named residents pinned across real Behala coordinates (HH_01 .. HH_04)
const REAL_SPOTLIGHT_CAST = [
  { name: "Bimal Roy", role: "Elderly Chronic-Care", age: 72, hh: "HH_01", lon: 88.3082, lat: 22.4926, color: "#ef4444" },
  { name: "Aarav Roy", role: "Child Student", age: 8, hh: "HH_01", lon: 88.3114, lat: 22.4910, color: "#ec4899" },
  { name: "Priya Roy", role: "Working Parent", age: 36, hh: "HH_01", lon: 88.3136, lat: 22.4902, color: "#14b8a6" },
  { name: "Ananya Das", role: "Maternal Care", age: 29, hh: "HH_02", lon: 88.3072, lat: 22.4858, color: "#f59e0b" },
  { name: "Vikram Das", role: "Ambulance Driver", age: 34, hh: "HH_02", lon: 88.3161, lat: 22.4876, color: "#3b82f6" },
  { name: "Kamala Devi", role: "Elderly Solo", age: 76, hh: "HH_04", lon: 88.3186, lat: 22.4832, color: "#e11d48" },
  { name: "Meera Sen", role: "Working Parent", age: 38, hh: "HH_03", lon: 88.3125, lat: 22.4968, color: "#06b6d4" },
  { name: "Tapan Ghosh", role: "Shopkeeper", age: 51, hh: "HH_04", lon: 88.3174, lat: 22.4930, color: "#22c55e" },
];

export const CityMap3D: React.FC<Props> = ({ frameIndex }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const readyRef = useRef(false);

  const city = useCityStore((s) => s.city);
  const heatmap = useCityStore((s) => s.heatmap);
  const bottlenecks = useCityStore((s) => s.bottlenecks);
  const activeIncident = useCityStore((s) => s.activeIncident);
  const clearActiveIncident = useCityStore((s) => s.clearActiveIncident);
  const flyTarget = useCityStore((s) => s.flyTarget);
  const frames = useCityStore((s) => s.frames);
  const roleLegend = useCityStore((s) => s.roleLegend);
  const satelliteOn = useCityStore((s) => s.satelliteOn);
  const bottlenecksOn = useCityStore((s) => s.bottlenecksOn);
  const timeSlot = useCityStore((s) => s.timeSlot);
  const weatherMode = useCityStore((s) => s.weatherMode);
  const editTool = useCityStore((s) => s.editTool);
  const inspectAgent = useCityStore((s) => s.inspectAgent);
  const placeSandboxPOI = useCityStore((s) => s.placeSandboxPOI);

  const editToolRef = useRef(editTool);
  editToolRef.current = editTool;
  const placeRef = useRef(placeSandboxPOI);
  placeRef.current = placeSandboxPOI;
  const inspectRef = useRef(inspectAgent);
  inspectRef.current = inspectAgent;
  const timeRef = useRef(timeSlot);
  timeRef.current = timeSlot;
  const weatherRef = useRef(weatherMode);
  weatherRef.current = weatherMode;

  // Initialize MapLibre once city is loaded
  useEffect(() => {
    if (!containerRef.current || !city || mapRef.current) return;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: "https://tiles.openfreemap.org/styles/bright",
      center: [city.center.lon, city.center.lat],
      zoom: 14.7,
      pitch: 52,
      bearing: -16,
      antialias: true,
    });
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "bottom-right");
    mapRef.current = map;

    map.on("load", () => {
      // Free Esri World Imagery satellite layer (no API key; attribution kept visible)
      map.addSource("esri-sat", {
        type: "raster",
        tiles: ["https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"],
        tileSize: 256,
        attribution: "Esri, Maxar, Earthstar Geographics, GIS User Community",
      });
      const firstId = map.getStyle().layers[0]?.id;
      map.addLayer(
        { id: "sat-layer", type: "raster", source: "esri-sat", layout: { visibility: "none" } },
        firstId
      );

      // Real 3D extruded buildings from OpenFreeMap (coalesce avoids null warnings!)
      if (!map.getSource("ofm-planet")) {
        map.addSource("ofm-planet", { type: "vector", url: "https://tiles.openfreemap.org/planet" });
      }
      map.addLayer({
        id: "3d-buildings",
        source: "ofm-planet",
        "source-layer": "building",
        type: "fill-extrusion",
        minzoom: 13.5,
        paint: {
          "fill-extrusion-color": [
            "interpolate",
            ["linear"],
            ["coalesce", ["get", "render_height"], 10],
            0, "#cbd5e1",
            25, "#94a3b8",
            60, "#64748b",
          ],
          "fill-extrusion-height": ["coalesce", ["get", "render_height"], 8],
          "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
          "fill-extrusion-opacity": 0.78,
        },
      });

      // E2SFCA Heatmap polygons underneath buildings
      map.addSource("heatmap", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addLayer(
        {
          id: "heatmap-fill",
          type: "fill",
          source: "heatmap",
          paint: {
            "fill-color": ["match", ["get", "qa_band"], "PASS", "#22c55e", "WARN", "#f59e0b", "#ef4444"],
            "fill-opacity": 0.25,
          },
        },
        "3d-buildings"
      );

      // Real Behala OSM roads overlay
      map.addSource("behala-roads", { type: "geojson", data: city.roads_geojson });
      map.addLayer({
        id: "roads-line",
        type: "line",
        source: "behala-roads",
        paint: {
          "line-color": ["case", ["get", "low_lying"], "#f59e0b", ["get", "is_arterial"], "#0f766e", "#475569"],
          "line-width": ["case", ["get", "is_arterial"], 2.8, 1.2],
          "line-opacity": 0.65,
        },
      });

      // Narrow-lane ambulance bottlenecks
      map.addSource("bottlenecks", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addLayer({
        id: "bottlenecks-line",
        type: "line",
        source: "bottlenecks",
        layout: { visibility: "none" },
        paint: { "line-color": "#ef4444", "line-width": 4.8, "line-opacity": 0.92 },
      });

      // Healthcare POIs
      map.addSource("pois", {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: city.pois
            .filter((p) => p.semantic_type === "hospital" || p.semantic_type === "clinic")
            .map((p) => ({
              type: "Feature",
              properties: { name: p.name, is_24x7: p.is_24x7, cap: p.capacity_per_hr || 14 },
              geometry: { type: "Point", coordinates: [p.lon, p.lat] },
            })),
        },
      });
      map.addLayer({
        id: "pois-circle",
        type: "circle",
        source: "pois",
        paint: {
          "circle-radius": ["case", ["get", "is_24x7"], 10.5, 7.5],
          "circle-color": ["case", ["get", "is_24x7"], "#14b8a6", "#0ea5e9"],
          "circle-stroke-width": 2.4,
          "circle-stroke-color": "#ffffff",
        },
      });

      map.on("click", "pois-circle", (e) => {
        if (editToolRef.current !== "none") return;
        const p = e.features?.[0]?.properties;
        if (!p) return;
        new maplibregl.Popup()
          .setLngLat(e.lngLat)
          .setHTML(
            `<div class="space-y-1">
              <div class="font-bold text-teal-700">${p.name}</div>
              <div>${p.is_24x7 ? "🟢 24×7 Open" : "🟡 Daytime UPHC (~10:30–17:30)"} • Cap ~${p.cap}/hr</div>
            </div>`
          )
          .addTo(map);
      });

      // Healthcare & Key Facility Labels
      map.addLayer({
        id: "pois-labels",
        type: "symbol",
        source: "pois",
        layout: {
          "text-field": ["get", "name"],
          "text-size": 10.5,
          "text-offset": [0, 1.3],
          "text-anchor": "top",
          "text-optional": true,
        },
        paint: {
          "text-color": "#0f172a",
          "text-halo-color": "#ffffff",
          "text-halo-width": 1.6,
        },
      });

      // Live Judge / Archived Fault Zone Overlay (Drainage Flood, Gridlock, Hospital Disconnect, Architect Surge)
      map.addSource("fault-zone", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addLayer({
        id: "fault-zone-fill",
        type: "fill",
        source: "fault-zone",
        filter: ["==", ["get", "kind"], "fault_zone"],
        paint: {
          "fill-color": ["coalesce", ["get", "color"], "#ef4444"],
          "fill-opacity": 0.28,
        },
      });
      map.addLayer({
        id: "fault-zone-outline",
        type: "line",
        source: "fault-zone",
        filter: ["==", ["get", "kind"], "fault_zone"],
        paint: {
          "line-color": ["coalesce", ["get", "color"], "#ef4444"],
          "line-width": 3,
          "line-dasharray": [2, 2],
        },
      });
      map.addLayer({
        id: "fault-edges-line",
        type: "line",
        source: "fault-zone",
        filter: ["==", ["get", "kind"], "fault_edge"],
        paint: {
          "line-color": ["coalesce", ["get", "color"], "#ef4444"],
          "line-width": 5,
          "line-opacity": 0.95,
        },
      });
      map.addLayer({
        id: "fault-pin-circle",
        type: "circle",
        source: "fault-zone",
        filter: ["==", ["get", "kind"], "fault_pin"],
        paint: {
          "circle-radius": 11,
          "circle-color": ["coalesce", ["get", "color"], "#ef4444"],
          "circle-stroke-width": 3,
          "circle-stroke-color": "#fef08a",
        },
      });

      // Scattered Named Spotlight Residents (click any pin for live local Ollama thought!)
      REAL_SPOTLIGHT_CAST.forEach((res) => {
        const el = document.createElement("button");
        el.type = "button";
        el.style.cssText = `
          display:flex;align-items:center;gap:4px;padding:2px 6px;border-radius:999px;
          background:rgba(15,23,42,0.92);border:1.5px solid ${res.color};color:#f8fafc;
          font-size:10px;font-weight:700;white-space:nowrap;cursor:pointer;
          box-shadow:0 4px 10px rgba(0,0,0,0.45);
        `;
        el.innerHTML = `<span style="width:7px;height:7px;border-radius:999px;background:${res.color};display:inline-block"></span>${res.name.split(" ")[0]}`;
        el.addEventListener("click", async (ev) => {
          ev.stopPropagation();
          const popupEl = document.createElement("div");
          popupEl.style.cssText = "font-size:11px;max-width:210px;color:#f8fafc;line-height:1.35";
          popupEl.innerHTML = `
            <div style="font-weight:800;color:${res.color}">${res.name} (Age ${res.age})</div>
            <div style="color:#cbd5e1">${res.role} • ${res.hh}</div>
            <div id="pop-thought" style="margin-top:6px;padding:5px;border-radius:6px;background:#0f172a;border:1px solid #334155;color:#12795d">
              Thinking locally via Ollama...
            </div>
          `;
          new maplibregl.Popup({ offset: 14 }).setLngLat([res.lon, res.lat]).setDOMContent(popupEl).addTo(map);
          try {
            const resp = await api.residentThink({
              name: res.name,
              role: res.role,
              age: res.age,
              household: res.hh,
              location: "Behala, Kolkata",
              activity: `Living & commuting in ${timeRef.current.replace("_", " ")}`,
              time_slot: timeRef.current,
              weather_mode: weatherRef.current,
              problem_context: timeRef.current === "night" ? "Chabi Medical closed at night" : "",
              clinic_24x7_fixed: false,
            });
            const box = popupEl.querySelector("#pop-thought");
            if (box) box.textContent = `"${resp.thought}" — (${resp.provider})`;
          } catch {
            const box = popupEl.querySelector("#pop-thought");
            if (box) box.textContent = "Local Ollama offline — run Think from Story World.";
          }
        });
        new maplibregl.Marker({ element: el, anchor: "bottom" }).setLngLat([res.lon, res.lat]).addTo(map);
      });

      // Moving 500 agents layer
      map.addSource("agents", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      map.addLayer({
        id: "agents-circle",
        type: "circle",
        source: "agents",
        paint: {
          "circle-radius": 4.4,
          "circle-color": ["case", ["==", ["get", "state"], 4], "#ef4444", ["get", "color"]],
          "circle-opacity": 0.94,
          "circle-stroke-width": 0.7,
          "circle-stroke-color": "#0f172a",
        },
      });

      map.on("click", "agents-circle", (e) => {
        if (editToolRef.current !== "none") return;
        const p = e.features?.[0]?.properties;
        if (p) inspectRef.current(Number(p.idx), String(p.role), Number(p.state));
      });
      map.on("mouseenter", "agents-circle", () => {
        if (editToolRef.current === "none") map.getCanvas().style.cursor = "pointer";
      });
      map.on("mouseleave", "agents-circle", () => {
        if (editToolRef.current === "none") map.getCanvas().style.cursor = "";
      });

      // Click-on-map sandbox placement (+Clinic / +Tower)
      map.on("click", (e) => {
        if (editToolRef.current !== "none") {
          placeRef.current(e.lngLat.lng, e.lngLat.lat);
        }
      });

      readyRef.current = true;
    });

    return () => {
      readyRef.current = false;
      map.remove();
      mapRef.current = null;
    };
  }, [city]);

  // Cursor hint during sandbox edit mode
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.getCanvas().style.cursor = editTool !== "none" ? "crosshair" : "";
  }, [editTool]);

  // Toggle satellite
  useEffect(() => {
    const map = mapRef.current;
    if (map && readyRef.current && map.getLayer("sat-layer")) {
      map.setLayoutProperty("sat-layer", "visibility", satelliteOn ? "visible" : "none");
    }
  }, [satelliteOn]);

  // Toggle bottlenecks
  useEffect(() => {
    const map = mapRef.current;
    if (map && readyRef.current && map.getLayer("bottlenecks-line")) {
      map.setLayoutProperty("bottlenecks-line", "visibility", bottlenecksOn ? "visible" : "none");
    }
  }, [bottlenecksOn]);

  // Push heatmap updates
  useEffect(() => {
    const map = mapRef.current;
    const src = map?.getSource("heatmap") as maplibregl.GeoJSONSource | undefined;
    if (src && heatmap) src.setData(heatmap);
  }, [heatmap]);

  // Push bottlenecks updates
  useEffect(() => {
    const map = mapRef.current;
    const src = map?.getSource("bottlenecks") as maplibregl.GeoJSONSource | undefined;
    if (src && bottlenecks) src.setData(bottlenecks);
  }, [bottlenecks]);

  // Push live fault-zone overlay
  useEffect(() => {
    const map = mapRef.current;
    const src = map?.getSource("fault-zone") as maplibregl.GeoJSONSource | undefined;
    if (!src) return;
    src.setData(
      activeIncident?.zone_geojson?.features?.length
        ? activeIncident.zone_geojson
        : { type: "FeatureCollection", features: [] }
    );
  }, [activeIncident]);

  // Smooth camera glide to injected or replayed incident
  useEffect(() => {
    const map = mapRef.current;
    if (map && flyTarget) {
      map.flyTo({
        center: [flyTarget.lon, flyTarget.lat],
        zoom: flyTarget.zoom || 15.5,
        pitch: 56,
        duration: 1200,
      });
    }
  }, [flyTarget]);

  // Push live agent frame positions
  useEffect(() => {
    const map = mapRef.current;
    const src = map?.getSource("agents") as maplibregl.GeoJSONSource | undefined;
    if (!src || !frames.length) return;
    const f = frames[Math.min(frameIndex, frames.length - 1)];
    if (!f) return;
    src.setData({
      type: "FeatureCollection",
      features: f.agents.map((a) => ({
        type: "Feature",
        properties: {
          idx: a[0],
          state: a[3],
          color: roleLegend[a[4]]?.color_hex || "#38bdf8",
          role: roleLegend[a[4]]?.label || "Resident",
        },
        geometry: { type: "Point", coordinates: [a[1], a[2]] },
      })),
    });
  }, [frameIndex, frames, roleLegend]);

  // Functional atmospheric tint overlay
  const overlayBg =
    timeSlot === "night"
      ? "rgba(8, 15, 38, 0.38)"
      : weatherMode === "monsoon_rain"
      ? "rgba(15, 45, 70, 0.20)"
      : weatherMode === "heatwave"
      ? "rgba(180, 83, 9, 0.13)"
      : "rgba(0,0,0,0)";

  return (
    <div className="relative h-full w-full">
      <div ref={containerRef} className="h-full w-full" />
      <div
        className="pointer-events-none absolute inset-0 transition-colors duration-300"
        style={{ background: overlayBg }}
      />
      {editTool !== "none" && (
        <div className="pointer-events-none absolute left-1/2 top-20 z-20 -translate-x-1/2 rounded-full border border-teal-400/60 bg-slate-900/95 px-4 py-1.5 text-xs font-semibold text-teal-700 shadow-lg">
          Click anywhere on Behala map to place{" "}
          {editTool === "add_clinic" ? "a new 24×7 Clinic" : "a proposed 200-Flat Tower"}
        </div>
      )}
      {activeIncident && editTool === "none" && (
        <div className="absolute left-3 top-[60px] z-20 flex max-w-[380px] items-start gap-2 rounded-xl border border-red-400/60 bg-slate-900/95 p-2.5 text-[11px] shadow-2xl backdrop-blur-md">
          <div className="flex-1">
            <div className="flex items-center gap-1.5 font-extrabold text-red-700">
              <span>{activeIncident.title}</span>
              <span className="rounded bg-red-950 px-1.5 py-0.5 font-mono text-[9px] text-red-700">
                {activeIncident.severity}
              </span>
            </div>
            <div className="mt-0.5 text-[10px] text-amber-700">
              {activeIncident.sim_time_label} • Reported by {activeIncident.reporter_name}
            </div>
            <div className="mt-1 leading-snug text-slate-600">{activeIncident.cause_summary}</div>
          </div>
          <button
            onClick={clearActiveIncident}
            className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-slate-600 hover:bg-slate-700"
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
};
