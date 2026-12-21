"""Compiled 6-node cyclic LangGraph StateGraph with SqliteSaver checkpointing."""
from __future__ import annotations

import sqlite3
import threading
from pathlib import Path
from typing import Any
from langgraph.checkpoint.sqlite import SqliteSaver
from langgraph.graph import END, START, StateGraph
from langgraph.types import Command

from app.agents.nodes import (
    AgentGraphState,
    critic_validator_node,
    equity_specialist_node,
    human_gate_node,
    route_after_critic,
    supervisor_node,
    triage_analyst_node,
    urban_planner_node,
)
from app.config import settings


class PlanningWorkflow:
    def __init__(self, checkpoint_path: str | None = None):
        cp = Path(checkpoint_path or settings.checkpoint_db)
        cp.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.Lock()
        self._conn = sqlite3.connect(str(cp), check_same_thread=False)
        self.checkpointer = SqliteSaver(self._conn)

        builder = StateGraph(AgentGraphState)
        builder.add_node("supervisor", supervisor_node)
        builder.add_node("analyst", triage_analyst_node)
        builder.add_node("equity", equity_specialist_node)
        builder.add_node("planner", urban_planner_node)
        builder.add_node("critic", critic_validator_node)
        builder.add_node("human_gate", human_gate_node)

        builder.add_edge(START, "supervisor")
        builder.add_edge("supervisor", "analyst")
        builder.add_edge("analyst", "equity")
        builder.add_edge("equity", "planner")
        builder.add_edge("planner", "critic")
        builder.add_conditional_edges("critic", route_after_critic, {"planner": "planner", "human_gate": "human_gate"})
        builder.add_edge("human_gate", END)

        self.graph = builder.compile(checkpointer=self.checkpointer)

    def start_investigation(self, thread_id: str, initial_state: AgentGraphState) -> dict[str, Any]:
        config = {"configurable": {"thread_id": thread_id}}
        with self._lock:
            self.graph.invoke(initial_state, config=config)
            return dict(self.graph.get_state(config).values)

    def resume_with_approval(self, thread_id: str, decision_payload: dict[str, Any]) -> dict[str, Any]:
        config = {"configurable": {"thread_id": thread_id}}
        with self._lock:
            self.graph.invoke(Command(resume=decision_payload), config=config)
            return dict(self.graph.get_state(config).values)

    def is_paused(self, thread_id: str) -> bool:
        config = {"configurable": {"thread_id": thread_id}}
        with self._lock:
            return bool(self.graph.get_state(config).next)

    def close(self) -> None:
        with self._lock:
            self._conn.close()
