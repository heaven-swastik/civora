# Research report

## Findings and decisions
| Source | Finding and limitation | Living City decision |
|---|---|---|
| [Grimm et al., ODD protocol, 2020](https://pubs.usgs.gov/publication/70209554) | A structured description supports replication and evaluation of agent models. It does not validate a model by itself. | Publish purpose, entities, schedule, initialization, submodels and evaluation for each engine version. |
| [Grimm et al., pattern-oriented modelling](https://todd.bendor.org/upload/Grimm%20et%20al%202005.pdf) | Multiple observed patterns help constrain model structure and parameters. | Compare travel distributions, service utilization and failure rates against independent observations where available. |
| [Park et al., Generative Agents](https://arxiv.org/abs/2304.03442) | Memory, reflection and planning produced plausible behavior in a small experimental town. Plausibility does not establish predictive accuracy. | Use explicit schedules and bounded decisions for the population. Offer optional model-written explanations for selected residents. |
| [Urban digital twin challenges](https://www.sciencedirect.com/science/article/pii/S0926580522005866) | Interoperability and practical value are significant challenges. | Define identifiers, units, provenance and a specific planning question before expanding coverage. |
| [Luo and Qi, E2SFCA](https://pubmed.ncbi.nlm.nih.gov/19576837/) | Weighted travel zones account for distance decay in access to primary care. Results depend on catchment and supply assumptions. | Offer accessibility as a secondary measure with published weights and sensitivity ranges. |
| [EPA SWMM](https://www.epa.gov/water-research/storm-water-management-model-swmm) and [source](https://github.com/USEPA/Stormwater-Management-Model) | Rainfall-runoff and drainage network modelling supports engineering analysis. It requires catchments, conduits and calibration. | Begin with an explicitly simplified storage balance. Consider SWMM for a later calibrated drainage study. |
| [Eclipse SUMO](https://sumo.dlr.de/hugo/) and [source](https://github.com/eclipse-sumo/sumo) | Microscopic multimodal traffic simulation supports vehicles and pedestrians. Network preparation and demand calibration take work. | Start with graph travel times and capacity proxies. Evaluate SUMO only for a focused traffic question. |
| [OSMnx documentation](https://osmnx.readthedocs.io/en/stable/index.html) and [repository](https://github.com/gboeing/osmnx) | Extracts and analyses OSM networks, including mode-specific graphs. Mapping completeness varies. | Use for offline preparation; preserve source IDs and validate connectivity. Observe [OSM attribution and licence](https://www.openstreetmap.org/copyright). |
| [MapLibre GL JS](https://maplibre.org/projects/gl-js/) and [repository](https://github.com/maplibre/maplibre-gl-js) | Vector maps support extrusions and terrain. Tile availability and terms are separate from the renderer. | Prefer a map with selectable layers and local GeoJSON. Offer optional detailed parcel scenes only after the core workflow works. |
| [Mesa](https://mesa.readthedocs.io/en/stable/) and [repository](https://github.com/mesa/mesa) | Python ABM tools offer scheduling and data collection. A transport graph still needs domain rules. | Compare a small explicit scheduler with Mesa in a prototype. Adopt Mesa if it reduces maintenance. |
| [NetworkX shortest paths](https://networkx.org/documentation/stable/reference/algorithms/shortest_paths.html) | Weighted paths support route selection with nonnegative costs. Large repeated queries can dominate runtime. | Cache paths by graph version, mode and cost state. Benchmark before considering a compiled router. |
| [LangGraph persistence](https://docs.langchain.com/oss/python/langgraph/persistence) and [overview](https://docs.langchain.com/oss/python/langgraph/overview) | Checkpoints and explicit transitions support paused review. Resumption may replay work. | Use a bounded workflow and idempotent writes. A plain state machine is sufficient for the first release. |

## Comparison of approaches
* Rule-based agents are cheap and reproducible. They need carefully designed schedules and can produce overly uniform behavior.
* Language-model agents can vary dialogue and choices. Latency, nondeterminism and invented facts complicate evaluation. Keep model output outside the physical state transition unless validated against allowed actions.
* A map-first digital twin scales to geographic context. A detailed 3D scene conveys individual experiences well but increases asset work and can imply unsupported precision. Use both at different zoom levels.
* SWMM and SUMO are credible specialist engines. Integrating them adds input preparation and coupling work. A bounded proxy is appropriate for teaching and relative scenario exploration when its assumptions are visible.
* Multiple AI roles can organize evidence review. Independent checks, controlled comparisons and human review establish more than a sequence of model opinions.

## Reuse and build boundary
Reuse OSMnx for preparation, MapLibre for maps, NetworkX for initial routing and SQLite for local records. Evaluate the existing parcel balance and route checks against independent fixtures. Implement the run ledger, complaint lifecycle, experiment isolation and evaluation protocol in the project domain. Consider Mesa, SWMM and SUMO as optional adapters after measured need. Check each dependency licence and data attribution before redistribution.

## Evidence limits
These sources establish techniques and implementation options. They do not validate the Behala parcel, its assumed demand, drainage geometry or intervention effectiveness. Obtain survey data and expert review before making real engineering claims. Research consulted on 22 December 2026.
## Additional validation references
[Sargent, Verification and Validation of Simulation Models](https://doi.org/10.1057/jos.2012.20) ties acceptable accuracy to the intended use. Define acceptance ranges before comparing with observations. [Glasserman and Yao, Common Random Numbers](https://business.columbia.edu/sites/default/files-efs/pubfiles/4261/glasserman_yao_guidelines.pdf) explains how paired random inputs can improve comparisons under suitable conditions. Pairing does not remove model bias.
