# UI/UX redesign

## Direction
Use a restrained civic atlas aesthetic. Warm paper surfaces, deep ink typography, muted teal for selected routes and amber for attention. Reserve red for a measured failure. Use clear labels, consistent units and accessible contrast. A quiet map and precise typography carry the identity. Keep decorative motion optional.

## Navigation
Use one application shell with four destinations in order. City, Cases, Experiments and Challenges. Keep the current run, scenario and clock visible in the header. A persistent breadcrumb returns from a case to the map with selection intact. Put source and model notes in an accessible information panel.

## City
The initial screen is a full-width map with a narrow header, a compact left layer control and a bottom playback strip. A right inspector opens only on selection. Layers include roads, facilities, water depth and resident routes. Clicking a resident shows the current activity, constraints, observed conditions and next action. Clicking a road shows depth, status, units and provenance. Use a 2D map by default and an optional 3D parcel view for detail. Provide keyboard-selectable feature lists for every map interaction.

## Cases
Show a sortable list of open complaints with time, location, affected activity and evidence count. Select a case to open a split view. The map locates observations on the left and a chronological evidence trail appears on the right. Separate reported symptoms from hypotheses. Each hypothesis has supporting and conflicting observations, confidence rationale and a test action. Empty states explain how to generate observations.

## Experiments
Present the baseline and candidate in linked map views with synchronized camera, clock and layer scales. A compact outcome table shows affected residents, travel delay, access failures and trade-offs. Highlight regressions as well as improvements. An intervention editor changes specific asset properties with units and bounds. Show pending, running, failed and completed states. Approval requires selecting an immutable result and recording a rationale.

## Challenges
The author form selects a city version, fault families, difficulty, seed set and time budget. During execution show progress and submitted findings without hidden answers. After final submission reveal matching results and missed faults on a separate layer. Provide a comparison with the rule baseline and an exportable score sheet.

## Interaction details
Playback controls include pause, step, speed and a scrubber. Scrubbing reads recorded state. It does not rerun the simulation. Display loading and stale-result indicators when inputs change. Preserve selection across navigation using run and entity IDs. Show timestamps and explicit simulated labels on every chart. Errors explain the failed action and offer retry. Never silently replace a failed model response with a successful-looking narrative.

## Accessibility and responsive behavior
Support keyboard navigation, visible focus, text alternatives for layers and reduced motion. Do not rely on color alone. At narrow widths switch the inspector to a bottom sheet and stack comparisons with linked controls. Provide a table view when WebGL is unavailable. Validate at desktop and tablet widths with keyboard-only and screen-reader checks.

## Screen composition
~~~text
City      Cases      Experiments      Challenges       Run / clock
+-------------------- map and layers -------------------------+
| Layer list         selected feature       Inspector          |
|                    routes and depth       evidence / action   |
+------------------- timeline and playback --------------------+

Case list            Map with selected observations   Hypotheses
Experiment list      Baseline map  | Candidate map    Outcomes
Challenge setup      Run progress  | Findings         Score after reveal
~~~

Keep the selected feature and simulation time in the URL where practical. A case opened from a map returns to that exact selection. A changed scenario marks the previous result as stale until a new run completes. Disable approval for incomplete comparisons. Show a concise explanation beside unavailable controls.
