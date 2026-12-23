"""Bounded, evidence-based investigation and matched intervention experiments."""
from __future__ import annotations

from app.agent_lab.workflow import Decision, DemoModel, LocalModel, PACKAGES, cost_breakdown
from app.sim.masterplan_engine import simulate_masterplan


def changes(before: dict, after: dict) -> list[dict]:
    result = []
    for collection, fields in (("roads", ("width_m", "ped_allowed", "amb_allowed")),
                               ("drain_cells", ("outflow_m3_per_min", "storage_area_m2", "infiltration_mm_hr"))):
        old = {row["id"]: row for row in before[collection]}
        for row in after[collection]:
            prior = old.get(row["id"], {})
            delta = {field: {"before": prior.get(field), "after": row.get(field)}
                     for field in fields if prior.get(field) != row.get(field)}
            if delta:
                name = row["name"].split(" (")[0]
                result.append({"asset_id": row["id"], "name": name, "changes": delta})
    clinic_delta = {}
    if before["metrics"]["clinic_open"] != after["metrics"]["clinic_open"]:
        clinic_delta["open"] = {"before": before["metrics"]["clinic_open"], "after": after["metrics"]["clinic_open"]}
    if before["preset_visuals"]["clinic_hours"] != after["preset_visuals"]["clinic_hours"]:
        clinic_delta["clinic_hours"] = {"before": before["preset_visuals"]["clinic_hours"], "after": after["preset_visuals"]["clinic_hours"]}
    if clinic_delta:
        result.append({"asset_id": "CLINIC_001", "name": "Chabi Primary Health Annex",
                       "changes": clinic_delta})
    for key, label in (("retention_park", "Retention park"), ("boardwalk_enabled", "Raised pedestrian crossing"),
                       ("elevated_corridor", "Emergency access corridor")):
        old, new = before["preset_visuals"][key], after["preset_visuals"][key]
        if old != new:
            result.append({"asset_id": key, "name": label, "changes": {"enabled": {"before": old, "after": new}}})
    return result


def describe_plan(sim: dict) -> str:
    features = sim["preset_visuals"]
    parts = ["Increase drainage capacity"]
    if features["retention_park"]:
        parts.append("add a retention park")
    if features["boardwalk_enabled"]:
        parts.append("raise the pedestrian crossing")
    if features["elevated_corridor"]:
        parts.append("improve the emergency corridor")
    hours = {"24x7": "round-the-clock hours", "extended_20": "extended hours", "daytime": "daytime hours"}
    parts.append("set clinic hours to " + hours.get(features["clinic_hours"], features["clinic_hours"]))
    return ". ".join(part.capitalize() for part in parts) + "."


def investigate(session: dict, issue: dict, mode: str, emit, revision: str = "") -> dict:
    model = LocalModel() if mode == "live" else DemoModel()
    trace = []
    observations = [o for o in session["scenario"]["observations"] if o["id"] in issue["observation_ids"]]
    evidence = {o["id"]: {k: o[k] for k in ("name", "role", "destination", "impact", "slot", "facts")}
                for o in observations}
    evidence[issue["asset_id"]] = {"location": issue["location"], "facts": issue["facts"],
                                     "verification": "Constraint confirmed in the simulated environment"}

    def ask(role: str, context: dict, actions: list[str], ids: list[str]) -> dict:
        emit("stage", {"role": role})
        # A clinic-hours report contains no street measurement. Avoid asking a
        # drainage model to infer a physical cause from unrelated evidence.
        if role == "environment" and issue["kind"] == "availability":
            decision = Decision(action="monitor", summary="This report concerns clinic hours; no street condition was measured.",
                                evidence_ids=[issue["asset_id"]], uncertainty="Street conditions were not assessed.")
            meta = {"provider": "scope check"}
        else:
            decision, meta = model.decide(role, {
                **context, "revision_request": revision,
                "evidence_limit": "Use only the supplied facts. Do not infer water, delays or causes that were not measured."
            }, actions, ids)
        row = {"role": role, **decision.model_dump(), **meta}
        trace.append(row)
        emit("decision", row)
        return row

    context = {"issue": issue, "observations": evidence, "scope": "Selected simulated issue"}
    specialists = []
    for role in ("mobility", "environment", "equity"):
        specialists.append(ask(role, context, ["investigate", "monitor"], list(evidence)))
    parent = ask("parent", {**context, "specialists": specialists}, ["prioritize", "defer"], list(evidence))
    if parent["action"] == "defer":
        return {"trace": trace, "evidence": evidence, "deferred": True}
    design = ask("engineer", {**context, "priority": parent,
                 "packages": {k: {"name": v["name"], "cost": cost_breakdown(k)} for k, v in PACKAGES.items()}},
                 list(PACKAGES), list(evidence))
    baseline = simulate_masterplan(weather=session["weather"], time_of_day=issue["slot"])
    proposals = {}
    for key, package in PACKAGES.items():
        sim = simulate_masterplan(design_id=key, weather=session["weather"], time_of_day=issue["slot"])
        proposals[key] = {"id": key, "name": package["name"], "description": describe_plan(sim),
                          "metrics": sim["metrics"], "cost": cost_breakdown(key),
                          "changes": changes(baseline, sim), "tradeoffs": sim["tradeoffs"]}
    emit("experiments", {"count": len(proposals)})
    chosen = proposals[design["action"]]
    comparison = {"baseline": baseline["metrics"], "chosen": chosen["metrics"]}
    audit = ask("auditor", {"comparison": comparison, "cost": chosen["cost"],
                "limitations": "Conceptual model and illustrative costs", "issue": issue},
                ["accept", "revise"], ["SIM_BASELINE", "SIM_CHOSEN"])
    recommendation = ask("planner", {"comparison": comparison, "audit_action": audit["action"],
                          "audit": audit, "design": design, "issue": issue},
                         ["recommend", "revise"], ["SIM_BASELINE", "SIM_CHOSEN"])
    return {"trace": trace, "evidence": evidence, "deferred": False, "selected": design["action"],
            "proposals": proposals, "baseline": baseline["metrics"], "audit": audit,
            "recommendation": recommendation}


def apply_proposal(weather: str, slot: str, design: str) -> dict:
    """Recalculate the approved conceptual design from the same inputs."""
    before = simulate_masterplan(weather=weather, time_of_day=slot)
    after = simulate_masterplan(design_id=design, weather=weather, time_of_day=slot)
    return {"design_id": design, "slot": slot, "before": before["metrics"], "after": after["metrics"],
            "changes": changes(before, after), "remaining_incidents": after["incidents"],
            "tradeoffs": after["tradeoffs"]}
