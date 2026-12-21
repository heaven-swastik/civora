# LIVING CITY — Round 1 Hackathon Pitch Deck Blueprint

> **“We crash-test cities before people have to live in them.”**
> *Human-Centric Urban Design Stress Testing — Behala, Kolkata (Proposed Development 01)*

**Visual Identity:** Obsidian `#111317` · Paper `#EAE5DA` · Signal `#D89B52` · Crimson `#C0392B` (failures only) · Teal `#2A9D8F` (verified fixes)
**Style:** A24 editorial cinema + Apple clarity + Autodesk Forma precision. *(No neon-cyberpunk AI clichés, no cluttered dashboard screenshots.)*

---

## Slide 1 — Hook & Identity
- **Headline:** We crash-test cities before people have to live in them.
- **Subhead:** **LIVING CITY** — Human-Centric Urban Design Stress Testing
- **Visual:** Full-bleed hero screenshot of the 3D Behala architectural masterplan under overcast monsoon light, rain falling, wet asphalt, amber ring on flooded `JUNCTION_002`.
- **Judge Takeaway (5 sec):** This is a wind tunnel / crash-test lab for urban plans — NOT a game, NOT a dashboard.

## Slide 2 — The Real-World Failure
- **Headline:** Cities discover design flaws *after* pouring concrete.
- **3 Bullet Facts (no fluff):**
  - Low-lying drainage saucers turn monsoon cloudbursts into school/ambulance cut-offs.
  - Narrow encroached connector lanes choke emergency vehicles when traffic surges.
  - Daytime-only clinics leave elderly & maternal residents disconnected after 17:30.
- **Closing line:** *"We shouldn't have to wait for a neighbourhood to be built, occupied, and damaged before discovering that its design doesn't work."*

## Slide 3 — Why Current Tools Miss This
- **Compact 3-row matrix:**
  - **Autodesk Forma / ArcGIS Urban:** Model massing, wind, sun, zoning — **not** how a 72-year-old or expecting mother actually gets stranded.
  - **Traffic Sims (SUMO / MATSim):** Model vehicle flows — **not** explainable citizen incident investigation inside a newly proposed 3D parcel.
  - **Generative Toy Worlds:** Look entertaining — **not** grounded in causal physics, real street networks, or reproducible A/B engineering checks.

## Slide 4 — Our Core Innovation (3-Layer Architecture)
- **Layer A — Real Geographic Anchor:** Behala, Kolkata OpenStreetMap network (**1,842 nodes · 1,894 edges · 11 GIS-verified facilities**).
- **Layer B — Editable 3D Masterplan (`masterplan.json`):** Proposed `180 × 140 m` Kolkata parcel — 11 textured PBR buildings, school, clinic, market, plaza, 4 drainage cells, and permanent IDs (`DRAIN_004`, `ROAD_005`, `CLINIC_001`).
- **Layer C — Living Synthetic Residents + Causal Physics:** 16 named residents with schedules, mobility constraints, and coupled households — living *inside* the proposal.

## Slide 5 — Deterministic Physics First, AI Second
- **Key Technical Credibility Rule:** **Zero LLMs compute physics or decide failure truth.**
  - **Drainage Cell Mass-Balance (early-stage proxy):** `ΔV = C·P·A − Q_out − I·A`
  - **Emergency & Pedestrian Routing:** `NetworkX` shortest paths with physical depth thresholds (`0.10 m` pedestrian / `0.20 m` vehicle) and ambulance clearance width (`3.2 m`).
  - **Local Ollama (`qwen2.5:1.5b`, \$0):** Gives affected residents grounded first-person voice & memory explaining the measured disruption.
  - **Groq (`openai/gpt-oss-20b`) + SQLite RAG Memory:** Consults real IPHS / CPHEEO / URDPFI guidelines + past measured `v1 → v2` lessons.

## Slide 6 — Signature Feature: Black-Box Crash Recorder
- **Headline:** The incident itself IS the interface.
- **Visual:** Clean bottom strip screenshot showing:
  - `INC_008 · DAY 01 · 08:42 · CRITICAL · EMERGENCY ACCESS FAILURE`
  - `DEPTH 0.30M / LIMIT 0.20M` · blocked path (crimson dashed) vs. safe detour (teal)
  - Live clickable road closure: *"Hand the mouse to the judge — close ANY road and watch real NetworkX reroute immediately."*

## Slide 7 — Controlled A / B Proof (Real Computed Outputs — Behala Monsoon `88 mm/hr`, `08:42`)
| Metric (Same Residents, Same Weather) | Design A (Initial Flawed) | Design B (Mitigated) | Measured Delta |
|---|---|---|---|
| **Open Incidents** | `13` | `0` | **`-13`** |
| **Peak Water Depth (`DRAIN_004`)** | `0.303 m` (`> 0.20 m` limit) | `0.000 m` | **`-0.303 m`** |
| **Rerouted / Cut-Off Residents** | `10` | `0` | **`-10`** |
| **Total Neighbourhood Detour Delay** | `78.9 min` | `0.0 min` | **`-78.9 min`** |

- **Physical 3D changes shown in Design B:** Stepped emerald **Stormwater Retention Sponge Park** (`DRAIN_004`: `22 m³/min` box-culvert + `1,450 m²` storage), protected **5.2 m ambulance corridor** (`ROAD_005`), and **24×7 illuminated Chabi Health Annex** (`CLINIC_001`).

## Slide 8 — Zero-Cost, Laptop-Friendly, Reproducible
- **Hardware:** Runs smoothly on Intel Core i7-13620H, 16 GB RAM, Intel Iris Xe (**no NVIDIA GPU required**).
- **Cost:** **\$0** — OpenStreetMap (ODbL), CC0 Poly Haven 1K PBR textures, Three.js / React, FastAPI, SQLite, local Ollama (`qwen2.5:1.5b`).
- **No 24×7 laptop required:** Event-driven discrete-time simulation compresses a 7-day schedule into **~2 seconds** and persists every incident & design lesson in SQLite.

## Slide 9 — Honest Limitations & Roadmap
- **Disclosed Honestly (builds judge trust!):**
  - Simplified cell mass-balance drainage is an **early-stage screening proxy**, not a calibrated 2D SWMM/HEC-RAS hydraulic model.
  - Synthetic resident personas & parcel layouts are **test assumptions**, clearly separated from observed Behala OSM GIS data.
  - AI never approves real-world construction — **human planner remains mandatory in the loop.**
- **Roadmap:** Import real CAD/BIM `.glb` masterplans · Plug in SWMM stormwater hydraulics · Multi-ward Kolkata scaling · Municipal consultation exports.

---

## 90-Second Live Demo Script
1. **`0:00–0:15`:** Open `http://127.0.0.1:5173/` (`Design A · Monsoon · 08:42`). Let the pitched aerial camera reveal wet asphalt, rain, Kolkata brick balconies, and the glowing flood pocket at `JUNCTION_002`.
2. **`0:15–0:35`:** Click **`FOCUS`** in the Black-Box Crash Recorder — watch the crimson blocked route vs. teal detour & click **`VOICE`** to hear a live **local Ollama** resident reaction.
3. **`0:35–0:55`:** Click any road in 3D → **`CLOSE ROAD & TEST REROUTE`** — prove live NetworkX physics recalculates in real time (zero slideshow trickery!).
4. **`0:55–1:25`:** Click **`COMPARE A / B`** → show **`13 → 0` incidents, `0.303 m → 0.000 m` depth, `78.9 min → 0.0 min` delay** → click **`APPLY DESIGN B IN 3D →`** to watch the stepped emerald Retention Sponge Park, raised teal ambulance corridor, and 24×7 clinic appear live!
5. **`1:25–1:30`:** *"We crash-test cities before people have to live in them."*
