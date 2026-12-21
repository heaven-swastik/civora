"""Real multi-person Household synthesis (Parent-Child escort coupling, Multi-Gen care, Maternal)."""
from __future__ import annotations

import random
from dataclasses import dataclass, field
from typing import Any
from app.schemas.contract import RoleProfile, RoleSwap, StressPack
from app.sim.graph import nearest_node_id


@dataclass
class AgentState:
    idx: int
    agent_id: str
    household_id: str
    home_poi_id: str
    home_node_id: str
    home_lon: float
    home_lat: float
    role_id: str
    role: RoleProfile
    health_cap_min: float
    # Real household coupling links
    parent_agent_id: str | None = None
    child_agent_ids: list[str] = field(default_factory=list)
    caregiver_agent_id: str | None = None
    dependent_agent_ids: list[str] = field(default_factory=list)
    escort_required: bool = False
    trust_scores: dict[str, float] = field(default_factory=dict)
    depart_buffer_min: float = 0.0


@dataclass
class HouseholdRecord:
    household_id: str
    home_poi_id: str
    household_type: str  # nuclear_family | multigenerational | maternal | working_adult | shared_student
    member_ids: list[str]
    combined_budget_inr: float
    escort_links: list[dict[str, str]] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        return {
            "household_id": self.household_id,
            "home_poi_id": self.home_poi_id,
            "household_type": self.household_type,
            "member_ids": self.member_ids,
            "member_count": len(self.member_ids),
            "combined_budget_inr": round(self.combined_budget_inr, 1),
            "escort_links": self.escort_links,
        }


def deploy_population(
    city: dict[str, Any],
    roles_map: dict[str, RoleProfile],
    stress_pack: StressPack,
    num_agents: int = 500,
    seed: int = 42,
    custom_role_swaps: list[RoleSwap] | None = None,
) -> tuple[list[AgentState], list[HouseholdRecord]]:
    rng = random.Random(seed)
    res_pois = [p for p in city["pois"] if p["semantic_type"] == "residential"]
    if not res_pois:
        raise ValueError("City has no residential POIs for agent deployment.")

    weights = [max(int(p.get("population_slots") or 50), 1) for p in res_pois]
    mix_items = list(stress_pack.role_mix.items())
    r_ids = [k for k, _ in mix_items]
    r_wts = [max(float(v), 0.0) for _, v in mix_items]

    total_agents = num_agents + max(stress_pack.extra_residents, 0)
    node_cache: dict[str, str] = {}

    def _node_for(poi: dict[str, Any]) -> str:
        pid = poi["id"]
        if pid not in node_cache:
            node_cache[pid] = nearest_node_id(city, poi["lon"], poi["lat"])
        return node_cache[pid]

    target_poi = None
    if stress_pack.target_poi_id:
        for p in res_pois:
            if p["id"] == stress_pack.target_poi_id:
                target_poi = p
                break

    # 1. Assign base roles first, then group cleanly into realistic households (~2-4 people each)
    role_list = rng.choices(r_ids, weights=r_wts, k=total_agents)
    # Apply deterministic role swaps before household coupling so escort links stay truthful!
    all_swaps: list[dict[str, Any]] = list(city.get("version_role_swaps", []))
    if custom_role_swaps:
        all_swaps.extend([rs.model_dump() for rs in custom_role_swaps])

    # Create raw AgentState objects (household assigned right below)
    agents: list[AgentState] = []
    for i in range(total_agents):
        rid = role_list[i]
        role = roles_map[rid]
        if i >= num_agents and target_poi is not None:
            home_poi = target_poi
        else:
            home_poi = rng.choices(res_pois, weights=weights, k=1)[0]
        j_lon = home_poi["lon"] + rng.uniform(-0.0007, 0.0007)
        j_lat = home_poi["lat"] + rng.uniform(-0.0006, 0.0006)
        cap = role.max_acceptable_health_min
        if stress_pack.health_cap_override_min is not None and role.priority_tier == "vulnerable":
            cap = min(cap, stress_pack.health_cap_override_min)
        agents.append(AgentState(
            idx=i,
            agent_id=f"AGT_{i:04d}",
            household_id="",
            home_poi_id=home_poi["id"],
            home_node_id=_node_for(home_poi),
            home_lon=round(j_lon, 6),
            home_lat=round(j_lat, 6),
            role_id=rid,
            role=role,
            health_cap_min=cap,
        ))

    # Apply swaps (agent_ids or share_pct)
    for sw in all_swaps:
        to_role_id = sw["to_role"]
        if to_role_id not in roles_map:
            continue
        new_role = roles_map[to_role_id]
        if sw.get("agent_ids"):
            id_set = set(sw["agent_ids"])
            for ag in agents:
                if ag.agent_id in id_set:
                    ag.role_id, ag.role, ag.health_cap_min = to_role_id, new_role, new_role.max_acceptable_health_min
        elif sw.get("share_pct"):
            from_role = sw.get("from_role")
            candidates = [ag for ag in agents if not from_role or ag.role_id == from_role]
            k = int(round(len(candidates) * (float(sw["share_pct"]) / 100.0)))
            for ag in candidates[:k]:
                ag.role_id, ag.role, ag.health_cap_min = to_role_id, new_role, new_role.max_acceptable_health_min

    # 2. Couple agents into REAL multi-person households (parent<->child, caregiver<->elderly/maternal)
    buckets: dict[str, list[AgentState]] = {}
    for ag in agents:
        buckets.setdefault(ag.home_poi_id, []).append(ag)

    households: list[HouseholdRecord] = []
    hh_counter = 0

    for home_poi_id, members in buckets.items():
        parents = [a for a in members if a.role_id == "working_parent"]
        children = [a for a in members if a.role_id == "child_student"]
        elders = [a for a in members if a.role_id == "elderly_chronic"]
        maternals = [a for a in members if a.role_id == "maternal_care"]
        adults = [a for a in members if a.role_id in ("daily_wage_commuter", "service_shopkeeper", "student_gig")]
        used: set[str] = set()

        def _register_hh(hh_type: str, group: list[AgentState], links: list[dict[str, str]]):
            nonlocal hh_counter
            hh_id = f"HH_{hh_counter:04d}"
            hh_counter += 1
            for g in group:
                g.household_id = hh_id
                used.add(g.agent_id)
                # Ensure all household members share exact same home coordinate
                g.home_lon, g.home_lat = group[0].home_lon, group[0].home_lat
                g.home_node_id = group[0].home_node_id
            households.append(HouseholdRecord(
                household_id=hh_id,
                home_poi_id=home_poi_id,
                household_type=hh_type,
                member_ids=[g.agent_id for g in group],
                combined_budget_inr=sum(g.role.daily_budget_inr for g in group),
                escort_links=links,
            ))

        # Nuclear / multi-gen family: pair parent + 1-2 children (+ optional elder!)
        for p in parents:
            if p.agent_id in used:
                continue
            group = [p]
            links: list[dict[str, str]] = []
            avail_c = [c for c in children if c.agent_id not in used]
            for c in avail_c[:2]:
                c.parent_agent_id = p.agent_id
                c.escort_required = True
                p.child_agent_ids.append(c.agent_id)
                links.append({"from": p.agent_id, "to": c.agent_id, "kind": "parent_child_escort"})
                group.append(c)
            avail_e = [e for e in elders if e.agent_id not in used]
            hh_type = "nuclear_family"
            if avail_e and rng.random() < 0.55:
                e = avail_e[0]
                e.caregiver_agent_id = p.agent_id
                e.escort_required = rng.random() < 0.65
                p.dependent_agent_ids.append(e.agent_id)
                links.append({"from": p.agent_id, "to": e.agent_id, "kind": "elder_caregiver"})
                group.append(e)
                hh_type = "multigenerational"
            _register_hh(hh_type, group, links)

        # Maternal households paired with an available adult caregiver
        for m in maternals:
            if m.agent_id in used:
                continue
            group = [m]
            links = []
            avail_a = [a for a in adults if a.agent_id not in used]
            if avail_a:
                cg = avail_a[0]
                m.caregiver_agent_id = cg.agent_id
                m.escort_required = True
                cg.dependent_agent_ids.append(m.agent_id)
                links.append({"from": cg.agent_id, "to": m.agent_id, "kind": "maternal_escort"})
                group.append(cg)
            _register_hh("maternal", group, links)

        # Remaining elders paired with adults if available
        for e in elders:
            if e.agent_id in used:
                continue
            group = [e]
            links = []
            avail_a = [a for a in adults if a.agent_id not in used]
            if avail_a:
                cg = avail_a[0]
                e.caregiver_agent_id = cg.agent_id
                e.escort_required = rng.random() < 0.50
                cg.dependent_agent_ids.append(e.agent_id)
                links.append({"from": cg.agent_id, "to": e.agent_id, "kind": "elder_caregiver"})
                group.append(cg)
            _register_hh("multigenerational" if len(group) > 1 else "elder_solo", group, links)

        # Remaining ungrouped agents -> small 1-2 person households
        leftovers = [a for a in members if a.agent_id not in used]
        for idx in range(0, len(leftovers), 2):
            grp = leftovers[idx:idx + 2]
            _register_hh("shared_adult" if len(grp) > 1 else "single_adult", grp, [])

    return agents, households
