# Product blueprint

## Purpose and audience
Living City is a local planning laboratory for exploring how a proposed infrastructure change affects synthetic residents. The primary user is a student planner. A reviewer must be able to reproduce a result without relying on narration. A municipal reviewer is a future audience requiring calibrated data and additional validation.

## First release
Use one bounded Behala neighborhood, a versioned road graph, a few facilities, drainage cells and 20–100 synthetic residents. Support walking, a vehicle travel proxy, facility hours, one rainfall event and three intervention types. Include a small city context map. Show provenance and uncertainty for every key input. Begin with drainage storage, road availability and service hours. Wider traffic dynamics, live city feeds, detailed hydraulic modelling and unrestricted city generation remain future work.

## Main journey
1. Open the workbench on a neighborhood map with a scenario summary and a visible simulation clock. Start a prepared scenario or duplicate it with changed rainfall and hours.
2. Run a seeded baseline. Inspect a resident's scheduled trip, encountered conditions, route choice and outcome. A report can be filed only from an observation the resident experienced.
3. Open a complaint in the case list. Parent AI groups related reports and requests evidence. Show linked observations, competing explanations and missing data. The user can request another test.
4. Review feasible interventions. Each is a typed patch to assets with assumptions, estimated cost band and trade-offs. Parent AI presents a recommendation with citations and limitations. A human selects, edits or rejects it.
5. Run baseline and candidate with the same population, weather and random streams. Compare outcomes at the same time and scale. Highlight improvements and regressions by group.
6. Save the decision and export a reproducibility bundle. The reviewer can replay the run and inspect the input manifest and evidence chain.

## Citizen behavior
Each synthetic person has a home, destinations, mobility constraints, available travel modes and a daily schedule. Household links constrain escort trips where configured. The scheduler selects a feasible activity and route using time, cost and known conditions. An encounter updates limited local knowledge. A report is optional and records the observed effect. Citizens can share a report with household members at a defined encounter. Do not infer real demographic traits from a role label.

## Parent AI
Parent AI is an advisory workflow. It triages reports, retrieves evidence, proposes hypotheses and tests candidate patches. The deterministic engine computes effects. Distinguish observed symptoms, inferred causes and counterfactual results. If evidence is insufficient, mark the case unresolved. Human approval records a decision and never changes the baseline.

## Blind Challenge
A challenge author creates a versioned scenario with hidden faults, matched controls and a fixed observation budget. Participants see normal city inputs and observations. Run both a rule baseline and the proposed investigation policy on matched seeds. Freeze submitted findings before revealing ground truth. Display precision, recall, missed faults, false findings, time to detection and the fraction of faults actually encountered. A reviewer can inspect matching decisions after reveal.

## Acceptance stories
* A planner can trace one flooded crossing to a time-stamped observation, route change and complaint.
* A reviewer can see why a drainage change improved one route and whether another group lost access.
* A challenge with no faults can produce zero findings and a meaningful false-positive count.
* A run can complete without a language model or internet connection.
* An unsupported intervention is rejected with an explanation before execution.
