# LIVING CITY — Frontend Developer Handoff (v4.0 Architectural Crash-Test Edition)

> **Core Product:** *“We crash-test cities before people have to live in them.”*
> Single-screen **Editorial Architectural 3D Investigation System** built with React 18 + TypeScript + Vite + Three.js / React Three Fiber + CC0 1K PBR textures (Poly Haven). Zero paid APIs, runs cleanly on Intel Iris Xe integrated graphics.

---

## 1. Visual Design System — Obsidian / Paper / Signal
- **Background / Frame:** Obsidian `#111317` (glass panels `bg-[#111317]/88 backdrop-blur-md`)
- **Primary Typography:** Paper `#EAE5DA` + monospace condensed technical metadata
- **Incident Highlight:** Signal Amber `#D89B52`
- **Critical Failure ONLY:** Deep Crimson `#C0392B`
- **Verified Safe / Design B Fix:** Muted Teal `#2A9D8F` & Emerald `#2D6A4F`
- **Avoid:** Neon cyberpunk colors, 16-button toolbars, permanent 5-tab sidebars, blocky voxels.

---

## 2. Hero 4-Zone Layout (`frontend/src/crash/`)
| File | Responsibility |
|---|---|
| `types.ts` | TypeScript interfaces matching `/api/v1/masterplan/*` |
| `textures.ts` | Singleton loader for 15 CC0 1K PBR maps in `public/textures/` (`asphalt`, `concrete`, `brick`, `plaster`, `grass`) |
| `ArchBuildings.tsx` | Multi-tier Kolkata residential blocks (recessed balconies, window bands, parapets, water tanks), school, market awning, 24×7 clinic canopy, roads with curbs & zebra crossings, tropical trees, streetlamps with soft amber decals, **Design B stepped emerald Retention Sponge Park** & **raised teal emergency corridor** |
| `WeatherAndWater.tsx` | Custom GLSL animated puddle/floodwater shader (2 ripple layers, organic edge mask, depth-driven rise) + `InstancedMesh` angled 3D rain streaks |
| `LivingResidents.tsx` | 16 smooth capsule/cylindrical architectural humans + detailed 3D ambulance driving real NetworkX polylines, blocked (crimson dashed) vs. detour (teal) route lines, pulsing amber node marker |
| `MasterplanScene.tsx` | Full-bleed R3F `<Canvas>` with ACES Filmic tone mapping, dynamic overcast/evening/night lighting, wet asphalt roughness (`0.86 → 0.36`), OrbitControls + `CameraDirector` (`Aerial` / `Street` / `Incident`) |
| `CrashTestApp.tsx` | **Top identity strip** · **Left contextual inspector** (appears only on click: drain depth bar, road close/reopen, building stats, resident + live Ollama voice) · **Bottom Black-Box Crash Recorder** + **6 clean controls** (`Design A/B`, `Weather`, `Time`, `Play/Speed`, `Camera`, `Compare A/B` modal) + secondary **`CITY GIS ↗`** button |

---

## 3. Secondary Context View (`CITY GIS ↗`)
Links directly to the existing real Behala OpenStreetMap **MapLibre 3D** view (`src/components/CityMap3D.tsx`) with 1,842 real nodes, 1,894 edges, 500 agents, 7-day fast-forward SQLite incident archive, and Groq-backed self-improving Planner Memory.

---

## 4. API Endpoints Consumed (`VITE_API_BASE_URL=http://127.0.0.1:8000/api/v1`)
- `GET /masterplan` — permanent parcel IDs, buildings, nodes, roads, drain cells, residents, Design A/B presets
- `POST /masterplan/simulate` — deterministic `{ design_id, weather, time_of_day, blocked_road_ids }` → live depths, road states, resident routes, Black-Box incidents
- `POST /masterplan/compare` — controlled Design A vs. Design B comparison with identical residents/weather
- `POST /masterplan/resident-voice` — live local **Ollama `qwen2.5:1.5b`** grounded first-person quote (`$0` API burn)

---

## 5. Run Commands
```powershell
cd frontend
npm install
npm run dev      # http://127.0.0.1:5173/
npm run build    # tsc -b && vite build (production check)
```

## 6. Performance Targets (Intel Iris Xe / No Dedicated GPU)
- `dpr={[1, 1.5]}`, `2048` directional shadow map, `InstancedMesh` rain, fake ground light-pool decals instead of 10 real point lights.
- Keep all CC0 textures at `1K` JPG (`~10 MB` total under `frontend/public/textures/`).
- No heavy screen-space raytracing, SSR, or bloom post-processing passes.
