"""Evidence-grounded agents and bounded design experiments."""
from __future__ import annotations

import json
import random
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from threading import Lock
from uuid import uuid4

import httpx
from pydantic import BaseModel, Field

from app.config import settings
from app.sim.masterplan_engine import load_masterplan, simulate_masterplan

ROLES = {
    "resident": "Decide whether the observed trip disruption warrants a report, monitoring, or deferral. Represent this resident's priorities.",
    "mobility": "Investigate pedestrian and emergency access. Distinguish route delay from complete cutoff.",
    "environment": "Investigate water accumulation and drainage. Separate observed depth from causal hypotheses.",
    "equity": "Investigate uneven impacts on people with limited mobility and access to health services.",
    "parent": "Coordinate the specialists. Prioritize the most consequential supported issue and select a design direction.",
    "engineer": "Select a feasible design package or choose custom and assemble supported components. Consider cost and residual risk.",
    "auditor": "Independently assess the measured before/after results and limitations. Request revision if evidence is insufficient.",
    "planner": "Recommend a tested design or request revision. Respect the independent audit and explain remaining risks.",
    "predictor": "Identify the most likely injected road closure from the observed road conditions. Choose one road ID.",
    "survey_classifier": (
        "Classify the supplied street survey. Apply these rules in order. "
        "If closed is true, choose closure. Otherwise, if mode is Ambulance and width_m is below 3.2, choose width. "
        "Otherwise, if water_mm is at least 180 for Ambulance or at least 100 for Walking, choose flood. "
        "Otherwise choose clear. Set evidence_ids to [SURVEY]. Explain the first matching rule briefly."
    ),
}

PACKAGES = {
    "opt_b1_tactical": {"name": "Tactical relief", "items": [
        ("Drain desilting", 2, 180000, "Two drain cells receive capacity improvements"),
        ("Lane clearance", 1, 240000, "Clear the clinic lane"),
        ("Extended clinic staffing setup", 1, 90000, "Prepare extended operating hours")]},
    "opt_b2_balanced": {"name": "Sponge park and access", "items": [
        ("Retention and drainage works", 2, 1250000, "Upgrade two drain cells and storage"),
        ("Raised crossing and lane works", 1, 920000, "Protect the crossing and clear the emergency lane"),
        ("Clinic staffing setup", 1, 180000, "Prepare 24-hour operation")]},
    "opt_b3_heavy_grey": {"name": "Heavy civil works", "items": [
        ("Culvert and pumping works", 2, 2600000, "Upgrade two drainage cells"),
        ("Lane widening and setbacks", 140, 12000, "Acquire and improve the assumed setback area"),
        ("Clinic staffing setup", 1, 180000, "Prepare 24-hour operation")]},
}


def cost_breakdown(key: str) -> dict:
    rows = [{"item": name, "quantity": qty, "unit_rate_inr": rate,
             "total_inr": qty * rate, "reason": reason}
            for name, qty, rate, reason in PACKAGES[key]["items"]]
    return {"items": rows, "total_inr": sum(r["total_inr"] for r in rows),
            "basis": "Illustrative assumed capital rates in INR, excluding recurring staffing, taxes and contingency. Obtain local quantity surveys before budgeting."}


def runtime_status() -> dict:
    base = settings.ollama_base_url.rstrip("/")
    try:
        response = httpx.get(base + "/api/tags", timeout=3)
        response.raise_for_status()
        names = [m["name"] for m in response.json().get("models", [])]
        model = settings.ollama_model
        return {"reachable": True, "model": model, "installed": model in names or model + ":latest" in names,
                "models": names, "provider": "ollama"}
    except (httpx.HTTPError, ValueError, KeyError):
        return {"reachable": False, "model": settings.ollama_model, "installed": False,
                "models": [], "provider": "ollama"}


class Decision(BaseModel):
    action: str
    summary: str = Field(max_length=500)
    evidence_ids: list[str]
    uncertainty: str = Field(max_length=300)
    components: list[str] = Field(default_factory=list)


COMPONENTS = {
    "drain_upgrade": ("Drainage and retention", 2500000, "Increase storage and outflow at two cells"),
    "raised_crossing": ("Raised crossing", 620000, "Protect pedestrian access at the low crossing"),
    "clinic_lane": ("Clinic lane clearance", 300000, "Increase the usable width of the emergency lane"),
    "clinic_24h": ("Clinic staffing setup", 180000, "Enable round-the-clock clinic operation"),
}


def custom_patch(components: list[str]) -> dict:
    balanced = load_masterplan()["design_presets"]["opt_b2_balanced"]
    patch = {"id": "custom", "label": "Agent-designed package", "description": "Selected intervention components",
             "capex_tier": "CUSTOM", "recurring_opex": "HIGH" if "clinic_24h" in components else "LOW",
             "residual_risk_note": "Conceptual interventions require engineering and cost validation."}
    if "drain_upgrade" in components:
        patch["drain_overrides"] = balanced["drain_overrides"]
        patch["plaza_loss_pct"] = balanced["plaza_loss_pct"]
    if "raised_crossing" in components:
        patch["boardwalk_enabled"] = True
    if "clinic_lane" in components:
        patch["road_overrides"] = balanced["road_overrides"]
        patch["elevated_corridor"] = True
    if "clinic_24h" in components:
        patch["clinic_hours"] = "24x7"
    return patch


def custom_cost(components: list[str]) -> dict:
    rows = [{"item": COMPONENTS[c][0], "quantity": 1, "unit_rate_inr": COMPONENTS[c][1],
             "total_inr": COMPONENTS[c][1], "reason": COMPONENTS[c][2]} for c in components]
    return {"items": rows, "total_inr": sum(r["total_inr"] for r in rows),
            "basis": "Illustrative component allowances in INR. Excludes recurring staffing, taxes and contingency."}


class LocalModel:
    def decide(self, role: str, context: dict, actions: list[str], evidence: list[str]) -> tuple[Decision, dict]:
        schema = Decision.model_json_schema()
        schema["properties"]["action"] = {"type": "string", "enum": actions}
        schema["properties"]["summary"]["maxLength"] = 180
        schema["properties"]["uncertainty"]["maxLength"] = 120
        schema["properties"]["evidence_ids"] = {"type": "array", "items": {"type": "string", "enum": evidence}, "maxItems": 3}
        if role == "engineer":
            schema["properties"]["components"] = {"type": "array", "items": {"type": "string", "enum": list(COMPONENTS)}, "maxItems": 4}
        started = time.monotonic()
        messages = [
            {"role": "system", "content": ROLES[role] + " Return only schema JSON. Use at most 20 words for summary, 10 for uncertainty, and 3 evidence IDs. Use only supplied observations."},
            {"role": "user", "content": json.dumps({"context": context, "actions": actions, "evidence_ids": evidence})},
        ]
        for attempt in range(2):
            response = httpx.post(settings.ollama_base_url.rstrip("/") + "/api/chat", timeout=180, json={
                "model": settings.ollama_model, "stream": False, "format": schema,
                "options": {"temperature": 0.1, "num_predict": 800 + attempt * 400, "num_ctx": 8192},
                "messages": messages})
            response.raise_for_status()
            data = response.json()
            try:
                decision = Decision.model_validate_json(data["message"]["content"])
                break
            except ValueError:
                if attempt:
                    raise
                messages = messages + [{"role": "user", "content": "The response was invalid. Return a shorter complete JSON object with all required fields."}]
        if decision.action not in actions or not set(decision.evidence_ids) <= set(evidence):
            raise ValueError("Model returned an unsupported action or evidence ID")
        if role == "engineer" and decision.action == "custom" and (
            not decision.components or not set(decision.components) <= set(COMPONENTS)
        ):
            raise ValueError("Custom design requires supported intervention components")
        return decision, {"provider": "ollama", "model": settings.ollama_model,
                          "latency_ms": round((time.monotonic() - started) * 1000),
                          "output_tokens": data.get("eval_count")}


class DemoModel:
    """Explicit deterministic demonstration policy. Never presented as model inference."""
    def decide(self, role: str, context: dict, actions: list[str], evidence: list[str]) -> tuple[Decision, dict]:
        if role == "resident":
            action = "report"
            summary = "The observed disruption affects my trip and should be recorded."
        elif role == "engineer":
            action = "opt_b2_balanced"
            summary = "Test the balanced package for access and drainage improvements."
        elif role == "auditor":
            action = "accept" if context["comparison"]["chosen"]["total_delay_min"] <= context["comparison"]["baseline"]["total_delay_min"] else "revise"
            summary = "Compare measured delay and remaining risks under the same conditions."
        elif role == "planner":
            action = "recommend" if context.get("audit_action") == "accept" else "revise"
            summary = "Submit the audited package for human review."
        else:
            action = actions[0]
            summary = "Review the supplied observations for the highest-priority disruption."
        return Decision(action=action, summary=summary, evidence_ids=evidence[:2],
                        uncertainty="Conceptual simulation and illustrative costs."), {"provider": "deterministic demo", "latency_ms": 0}


def observations(sim: dict) -> dict:
    items = {}
    for inc in sim["incidents"]:
        items[inc["id"]] = {k: inc.get(k) for k in (
            "type", "severity", "resident_id", "resident_name", "node_id", "water_depth_m", "delay_min", "headline")}
    for cell in sim["drain_cells"]:
        items[cell["id"]] = {k: cell.get(k) for k in ("name", "water_depth_m", "outflow_m3_per_min", "ped_threshold_m")}
    for road in sim["roads"]:
        if road.get("status") != "CLEAR" or road.get("blocked_manual") or road.get("ambulance_width_fail"):
            items[road["id"]] = {k: road.get(k) for k in ("name", "width_m", "status", "water_depth_m", "blocked_manual")}
    items["CLINIC_001"] = {"open": sim["metrics"]["clinic_open"], "time": sim["sim_clock"]}
    return items


def scoped(role: str, evidence: dict) -> dict:
    if role == "environment":
        return {k: v for k, v in evidence.items() if k.startswith("DRAIN") or "water_depth_m" in v and k.startswith("INC")}
    if role == "mobility":
        return {k: v for k, v in evidence.items() if k.startswith(("ROAD", "INC"))}
    if role == "equity":
        return {k: v for k, v in evidence.items() if k.startswith(("INC", "CLINIC"))}
    return evidence


def run_workflow(request: dict, emit, model=None, memory=None, revision=None) -> dict:
    model = model or (DemoModel() if request["mode"] == "demo" else LocalModel())
    weather, clock = request["weather"], request["time_of_day"]
    # The challenge closure is withheld as a label from agents. Observed road states remain visible.
    hidden = random.Random(request["seed"]).choice(["ROAD_004", "ROAD_005", "ROAD_006"]) if request["challenge"] else None
    blocked = [hidden] if hidden else []
    baseline = simulate_masterplan(weather=weather, time_of_day=clock, blocked_road_ids=blocked)
    evidence = observations(baseline)
    trace = []
    emit("simulation", "Baseline simulation complete", {"metrics": baseline["metrics"]})

    def ask(role, agent_id, context, actions, ids):
        if not ids:
            raise ValueError("No observations available for " + agent_id)
        emit("agent_start", agent_id + " is evaluating", {"agent": agent_id})
        history = (memory or {}).get(agent_id, [])
        if history:
            context = {**context, "historical_context_unverified": history}
        if revision and role in ("parent", "engineer", "planner"):
            context = {**context, "human_revision_request": revision}
        decision, meta = model.decide(role, context, actions, ids)
        entry = {"agent": agent_id, "role": role, **decision.model_dump(), **meta, "memory_reads": len(history)}
        trace.append(entry)
        emit("agent_decision", agent_id + " completed", entry)
        return entry

    reports = []
    # One representative per incident type, capped to keep local inference practical.
    seen = set()
    for inc in baseline["incidents"]:
        if inc["type"] in seen or len(reports) >= 3:
            continue
        seen.add(inc["type"])
        person = next((p for p in baseline["residents"] if p["id"] == inc["resident_id"]), {})
        context = {"resident": {k: person.get(k) for k in ("name", "role", "mobility", "decision_priority", "report_threshold")},
                   "observation": evidence[inc["id"]], "time": baseline["sim_clock"]}
        entry = ask("resident", inc["resident_id"], context, ["report", "monitor", "defer"], [inc["id"]])
        if entry["action"] == "report":
            reports.append(entry)

    specialist = []
    tool_prefixes = {
        "mobility": {"inspect_routes": ("INC",), "inspect_roads": ("ROAD",)},
        "environment": {"inspect_depths": ("DRAIN",), "inspect_flood_reports": ("INC",)},
        "equity": {"inspect_vulnerable_trips": ("INC",), "inspect_clinic": ("CLINIC",)},
    }
    for role, tools in tool_prefixes.items():
        view = scoped(role, evidence)
        tools = {name: prefix for name, prefix in tools.items() if any(k.startswith(prefix) for k in view)}
        choice = ask(role, role + "_tool", {"available_tools": list(tools), "resident_reports": reports},
                     list(tools), list(view))
        prefix = tools[choice["action"]]
        tool_result = {k: v for k, v in view.items() if k.startswith(prefix)}
        if role == "equity" and choice["action"] == "inspect_vulnerable_trips":
            vulnerable = {r["id"] for r in baseline["residents"] if r.get("mobility") not in ("standard", "adult")}
            tool_result = {k: v for k, v in tool_result.items() if v.get("resident_id") in vulnerable} or tool_result
        emit("tool_result", role + " retrieved " + choice["action"], {"observations": tool_result})
        specialist.append(ask(role, role, {"tool": choice["action"], "observations": tool_result,
                                          "resident_reports": reports}, ["investigate", "monitor"], list(tool_result)))

    prediction = None
    if hidden:
        roads = {k: v for k, v in evidence.items() if k.startswith("ROAD_")}
        if roads:
            prediction = ask("predictor", "blind_prediction", {"observed_roads": roads}, list(roads), list(roads))["action"]
    parent = ask("parent", "parent_brief", {"specialists": specialist, "observations": evidence,
                 "resident_reports": reports}, ["access", "drainage", "equity"], list(evidence))
    engineer = ask("engineer", "engineering", {"priority": parent, "specialists": specialist,
                   "custom_components": COMPONENTS,
                   "packages": {k: {"description": v["description"], "cost": cost_breakdown(k)}
                                for k, v in load_masterplan()["design_presets"].items() if k in PACKAGES}},
                   list(PACKAGES) + ["custom"], list(evidence))
    selected = engineer["action"]
    tested = {}
    for key in PACKAGES:
        result = simulate_masterplan(design_id=key, weather=weather, time_of_day=clock, blocked_road_ids=blocked)
        stress = simulate_masterplan(design_id=key, weather="extreme_storm", time_of_day=clock, blocked_road_ids=blocked)
        tested[key] = {"metrics": result["metrics"], "extreme": stress["metrics"], "tradeoffs": result["tradeoffs"],
                       "cost": cost_breakdown(key)}
    if selected == "custom":
        components = list(dict.fromkeys(engineer["components"]))
        patch = custom_patch(components)
        result = simulate_masterplan(weather=weather, time_of_day=clock, blocked_road_ids=blocked, intervention_patch=patch)
        stress = simulate_masterplan(weather="extreme_storm", time_of_day=clock, blocked_road_ids=blocked, intervention_patch=patch)
        tested["custom"] = {"metrics": result["metrics"], "extreme": stress["metrics"], "tradeoffs": result["tradeoffs"],
                            "cost": custom_cost(components), "components": components}
    comparison = {"baseline": baseline["metrics"], "chosen": tested[selected]["metrics"]}
    budget = request.get("budget_inr", 5000000)
    total = tested[selected]["cost"]["total_inr"]
    budget_check = {"budget_inr": budget, "estimated_inr": total, "remaining_inr": budget - total,
                    "within_budget": total <= budget}
    emit("experiment", "Three design packages tested under matched conditions", {"selected": selected, "comparison": comparison})
    audit = ask("auditor", "independent_audit", {"comparison": comparison, "extreme": tested[selected]["extreme"],
                "tradeoffs": tested[selected]["tradeoffs"], "cost": tested[selected]["cost"], "budget_check": budget_check,
                "limitations": "Conceptual mass balance and shortest paths; uncalibrated costs."},
                ["accept", "revise"], ["SIM_BASELINE", "SIM_CHOSEN", "SIM_EXTREME"])
    planner = ask("planner", "parent_recommendation", {"priority": parent, "engineering": engineer,
                  "audit_action": audit["action"], "audit": audit, "comparison": comparison,
                  "cost": tested[selected]["cost"], "budget_check": budget_check, "extreme": tested[selected]["extreme"]},
                  ["recommend", "revise"], ["SIM_BASELINE", "SIM_CHOSEN", "SIM_EXTREME"])
    # The predictor never receives the hidden label. Its action is frozen in the result.
    return {"trace": trace, "evidence": evidence, "reports": reports, "priority": parent,
            "selected": selected, "tested": tested, "baseline": baseline["metrics"], "audit": audit,
            "recommendation": planner, "budget_check": budget_check, "_challenge_truth": hidden,
            "challenge_prediction": {"road_id": prediction, "basis": "Dedicated predictor selected from observed roads"} if hidden else None,
            "metrics": {"model_calls": sum(t["provider"] == "ollama" for t in trace),
                        "decisions": len(trace), "reports": len(reports)}}

