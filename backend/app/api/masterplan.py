"""API routes for the Living City Masterplan Crash-Test Engine (Design A vs Design B + Live Ollama Voices)."""
from __future__ import annotations

from fastapi import APIRouter
from pydantic import BaseModel

from app.api.residents import _ollama_generate
from app.sim.masterplan_engine import compare_designs, load_masterplan, simulate_masterplan

router = APIRouter(prefix="/api/v1/masterplan", tags=["masterplan-crash-test"])


class SimRequest(BaseModel):
    design_id: str = "design_a"
    weather: str = "monsoon"
    time_of_day: str = "morning"
    blocked_road_ids: list[str] = []
    rain_duration_min: int = 35


class ResidentVoiceRequest(BaseModel):
    resident_name: str
    resident_role: str
    age: int = 35
    incident_headline: str
    delay_min: float = 0.0
    weather: str = "monsoon"
    design_id: str = "design_a"


@router.get("")
def get_masterplan():
    return load_masterplan()


@router.post("/simulate")
def post_simulate(req: SimRequest):
    return simulate_masterplan(
        design_id=req.design_id,
        weather=req.weather,
        time_of_day=req.time_of_day,
        blocked_road_ids=req.blocked_road_ids,
        rain_duration_min=req.rain_duration_min,
    )


@router.post("/compare")
def post_compare(req: SimRequest):
    return compare_designs(
        weather=req.weather,
        time_of_day=req.time_of_day,
        blocked_road_ids=req.blocked_road_ids,
    )


@router.post("/resident-voice")
def post_resident_voice(req: ResidentVoiceRequest):
    prompt = (
        f"You are {req.resident_name}, age {req.age}, a {req.resident_role} in Behala, Kolkata. "
        f"Weather: {req.weather}. Problem: {req.incident_headline}. Extra delay: {req.delay_min:.1f} min. "
        f"Start with 'I ' and say ONE short natural spoken line (max 12 words, plain text, no quotes)."
    )
    txt, provider = _ollama_generate(prompt, max_tokens=28)
    if not txt:
        if req.delay_min > 0.5:
            txt = f"I can't get through here. I'll have to take the longer route — about {req.delay_min:.0f} minutes late."
        else:
            txt = "The path is clear today — everything works smoothly."
    return {"quote": txt, "provider": provider, "resident": req.resident_name}
