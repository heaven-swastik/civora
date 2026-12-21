"""6-node cyclic LangGraph specialist workflow with real Critic->Planner revision & Human Challenge loop."""
from __future__ import annotations

from typing import Any, Literal, TypedDict
from langgraph.types import Command, interrupt

from app.agents.fallback_rules import (
    equity_impact_analysis,
    rule_based_diagnosis,
    rule_based_proposals,
    validate_proposals_hard_rules,
)
from app.agents.llm_provider import call_free_llm_json
from app.agents.tools import tool_check_iphs_and_lpcd_norms, tool_get_run_snapshot, verify_citations
from app.schemas.contract import DiagnosisReport, InterventionProposal

MAX_REVISIONS = 2


class AgentGraphState(TypedDict, total=False):
    run_id: str
    problem: dict[str, Any]
    city: dict[str, Any]
    conditions: dict[str, Any]
    clinic_loads: dict[str, Any]
    edge_bottlenecks: list[dict[str, Any]]
    utility_report: dict[str, Any]
    summary_metrics: dict[str, Any]
    human_note: str
    mode: str
    revision_round: int
    revision_history: list[str]
    needs_revision: bool
    diagnosis: dict[str, Any]
    equity_findings: list[str]
    proposals: list[dict[str, Any]]
    critic_summary: str
    fallback_used: bool
    llm_provider_used: str
    human_decision: dict[str, Any]
    final_status: str


def supervisor_node(state: AgentGraphState) -> dict[str, Any]:
    hist = list(state.get("revision_history", []))
    hist.append(f"Supervisor dispatched problem {state['problem']['problem_id']} (round {state.get('revision_round', 0) + 1}).")
    return {"revision_round": state.get("revision_round", 0), "revision_history": hist}


def triage_analyst_node(state: AgentGraphState) -> dict[str, Any]:
    problem = state["problem"]
    conditions = state["conditions"]
    clinic_loads = state["clinic_loads"]
    force_det = state.get("mode") == "deterministic"
    snap = tool_get_run_snapshot(state["run_id"])
    norms = tool_check_iphs_and_lpcd_norms()

    base_diag = rule_based_diagnosis(
        problem, conditions, clinic_loads,
        edge_bottlenecks=state.get("edge_bottlenecks"),
        utility_report=state.get("utility_report"),
        human_note=state.get("human_note", ""),
    )
    if force_det:
        return {"diagnosis": base_diag.model_dump(), "fallback_used": True, "llm_provider_used": "deterministic"}

    llm_json, used, fb = call_free_llm_json(
        system_prompt=(
            "You are a senior urban planning diagnostician for Kolkata. "
            "Output JSON: {root_causes: str[], cited_event_ids: str[], uncertainty_notes: str[]}. "
            "Only cite event IDs that appear verbatim in the prompt."
        ),
        user_prompt=f"Problem: {problem}\nRun snapshot: {snap}\nNorms: {norms}\nHuman note: {state.get('human_note', '')}",
        force_deterministic=force_det,
    )
    if llm_json and isinstance(llm_json.get("root_causes"), list):
        raw_cites = [str(x) for x in llm_json.get("cited_event_ids", [])]
        verified, rejected = verify_citations(state["run_id"], raw_cites)
        unc = [str(x) for x in llm_json.get("uncertainty_notes", [])]
        if rejected:
            unc.append(f"Guardrail stripped {len(rejected)} unverified event citation(s).")
        if not verified:
            verified = problem.get("linked_event_ids", [])[:5]
        diag = DiagnosisReport(
            problem_id=problem["problem_id"],
            root_causes=[str(x) for x in llm_json["root_causes"][:4]],
            cited_event_ids=verified,
            uncertainty_notes=unc,
        )
        return {"diagnosis": diag.model_dump(), "fallback_used": fb, "llm_provider_used": used}

    return {"diagnosis": base_diag.model_dump(), "fallback_used": True, "llm_provider_used": used}


def equity_specialist_node(state: AgentGraphState) -> dict[str, Any]:
    findings = equity_impact_analysis(state["problem"], state.get("summary_metrics"))
    hist = list(state.get("revision_history", []))
    hist.append(f"Equity Specialist flagged {len(findings)} disparity/vulnerability note(s).")
    return {"equity_findings": findings, "revision_history": hist}


def urban_planner_node(state: AgentGraphState) -> dict[str, Any]:
    from app.db import repo

    rnd = state.get("revision_round", 0) + 1
    proposals = rule_based_proposals(
        state["problem"], state["city"], state["conditions"], state["clinic_loads"], revision_round=rnd
    )
    past_lessons = repo.list_planner_lessons(domain=str(state["problem"].get("metrics", {}).get("domain", "")), limit=5)
    lesson_hint = "\n".join(f"- [L{x['id']}|{x['verdict']}] {x['title']}: {x['lesson_text']}" for x in past_lessons[:4])
    hist = list(state.get("revision_history", []))
    hist.append(f"Urban Planner consulted {len(past_lessons)} design lesson(s)/guideline(s) & drafted {len(proposals)} intervention(s) (round {rnd}).")

    if not state.get("fallback_used", True):
        llm_json, used, fb = call_free_llm_json(
            system_prompt="Refine planning rationales concisely using the retrieved urban planning memory in JSON: {rationales: [str, str, str]}.",
            user_prompt=(
                f"Diagnosis: {state['diagnosis']}\nEquity: {state.get('equity_findings', [])}\n"
                f"Retrieved Lessons:\n{lesson_hint}\nProposals: {[p.title for p in proposals]}"
            ),
            force_deterministic=False,
        )
        if llm_json and isinstance(llm_json.get("rationales"), list):
            for p, new_rat in zip(proposals, llm_json["rationales"]):
                p.rationale = str(new_rat)
            return {
                "proposals": [p.model_dump() for p in proposals],
                "revision_round": rnd,
                "revision_history": hist,
                "fallback_used": fb,
                "llm_provider_used": used,
            }
    return {"proposals": [p.model_dump() for p in proposals], "revision_round": rnd, "revision_history": hist}


def critic_validator_node(state: AgentGraphState) -> dict[str, Any]:
    rnd = state.get("revision_round", 1)
    props = [InterventionProposal(**p) for p in state["proposals"]]
    checked, needs_rev, summary = validate_proposals_hard_rules(props, state["city"], revision_round=rnd)
    hist = list(state.get("revision_history", []))
    hist.append(summary)
    can_revise = bool(needs_rev and rnd < MAX_REVISIONS)
    return {
        "proposals": [p.model_dump() for p in checked],
        "needs_revision": can_revise,
        "critic_summary": summary,
        "revision_history": hist,
    }


def route_after_critic(state: AgentGraphState) -> Literal["planner", "human_gate"]:
    return "planner" if state.get("needs_revision") else "human_gate"


def human_gate_node(state: AgentGraphState) -> Command[Literal["supervisor", "__end__"]]:
    """Persistent interrupt() in SqliteSaver. Supports CHALLENGE_AND_REINVESTIGATE loop!"""
    decision = interrupt({
        "question": "Review diagnosis, equity findings, critic flags & proposals. Approve, edit, reject, or challenge.",
        "problem_id": state["problem"]["problem_id"],
        "proposals": state["proposals"],
        "critic_summary": state["critic_summary"],
    })
    action = str(decision.get("decision", "REJECT"))
    if action == "CHALLENGE_AND_REINVESTIGATE":
        note = str(decision.get("rationale", "Human requested deeper re-investigation."))
        hist = list(state.get("revision_history", []))
        hist.append(f"Human challenged AI analysis: '{note[:100]}' — re-entering supervisor.")
        return Command(
            update={"human_note": note, "revision_history": hist, "human_decision": decision},
            goto="supervisor",
        )
    return Command(
        update={"human_decision": decision, "final_status": f"HUMAN_{action}"},
        goto="__end__",
    )
