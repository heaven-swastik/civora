"""Live local Ollama resident-mind & neighbor-interaction endpoints (0 cloud API burn!)."""
from __future__ import annotations

import httpx
from fastapi import APIRouter
from pydantic import BaseModel

from app.config import settings

router = APIRouter(prefix="/api/v1/residents", tags=["residents-ai"])


class ResidentThinkRequest(BaseModel):
    name: str
    role: str
    age: int
    household: str
    location: str
    activity: str
    time_slot: str
    weather_mode: str
    problem_context: str = ""
    clinic_24x7_fixed: bool = False


class ResidentInteractRequest(BaseModel):
    speaker_name: str
    speaker_role: str
    listener_name: str
    listener_role: str
    location: str
    situation: str


def _ollama_generate(prompt: str, max_tokens: int = 48) -> tuple[str | None, str]:
    model = settings.ollama_model or "qwen2.5:1.5b"
    try:
        r = httpx.post(
            f"{settings.ollama_base_url.rstrip('/')}/api/generate",
            json={
                "model": model,
                "prompt": prompt,
                "stream": False,
                "options": {"num_predict": max_tokens, "temperature": 0.7},
            },
            timeout=25.0,
        )
        r.raise_for_status()
        txt = (r.json().get("response") or "").strip().replace('"', "").replace("\n", " ")
        if txt:
            return txt[:160], f"ollama:{model}"
    except Exception:
        pass
    return None, "deterministic"


_TIME_LABELS = {
    "morning_rush": "morning rush hour (08:30)",
    "midday": "midday (13:00)",
    "evening_peak": "evening peak (18:30)",
    "night": "late night (22:30)",
}

_WEATHER_LABELS = {
    "clear": "clear dry weather",
    "heatwave": "extreme summer heatwave",
    "monsoon_rain": "heavy Kolkata monsoon rain with waterlogged narrow lanes",
}


@router.post("/think")
def resident_think(req: ResidentThinkRequest):
    time_txt = _TIME_LABELS.get(req.time_slot, req.time_slot.replace("_", " "))
    weather_txt = _WEATHER_LABELS.get(req.weather_mode, req.weather_mode.replace("_", " "))
    clinic_status = (
        "OPEN 24x7 right now (upgraded!)"
        if req.clinic_24x7_fixed
        else (
            "ALREADY CLOSED right now (locked until 10:30 AM tomorrow)"
            if req.time_slot in ("night", "evening_peak")
            else "OPEN right now (closes at 17:30)"
        )
    )
    prompt = (
        f"You are {req.name}, age {req.age}, a {req.role} in {req.household}, Behala, Kolkata. "
        f"Time: {time_txt}. Weather: {weather_txt}. "
        f"Place: {req.location}. Activity: {req.activity}. "
        f"Chabi Medical clinic status: {clinic_status}. "
        f"Problem: {req.problem_context or 'none'}. "
        f"Write ONE realistic first-person thought matching the exact clinic status (max 14 words, plain text, no quotes)."
    )
    txt, provider = _ollama_generate(prompt, max_tokens=36)
    if not txt:
        if req.clinic_24x7_fixed:
            txt = f"Relief! Chabi Medical is open 24x7 now — safe nearby care at {req.location}!"
        elif req.problem_context:
            clean_prob = req.problem_context.lstrip("✖⚠🌧🔥 ").strip().lower()
            txt = f"Struggling: {clean_prob} during {weather_txt}."
        else:
            txt = f"Heading through {req.location} for {req.activity.lower()}."
    return {"thought": txt, "provider": provider, "agent": req.name}


@router.post("/interact")
def resident_interact(req: ResidentInteractRequest):
    prompt = (
        f"Write ONE short realistic street line (max 14 words, no quotes) spoken by {req.speaker_name} "
        f"({req.speaker_role}) to {req.listener_name} ({req.listener_role}) at {req.location} in Behala, Kolkata. "
        f"Situation: {req.situation}."
    )
    txt, provider = _ollama_generate(prompt, max_tokens=36)
    if not txt:
        txt = f"{req.listener_name.split()[0]}, {req.situation.lower()} — we need this fixed soon!"
    return {
        "line": txt,
        "speaker": req.speaker_name,
        "listener": req.listener_name,
        "provider": provider,
    }
