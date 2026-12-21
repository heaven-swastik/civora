"""Parametric Time-of-Day & Weather stress rules (explicitly tagged SCENARIO_PARAM)."""
from __future__ import annotations

from dataclasses import dataclass
from app.schemas.contract import TimeSlot, WeatherMode


@dataclass(frozen=True)
class TimeSlotSpec:
    slot: TimeSlot
    label: str
    start_hour: int
    end_hour: int
    traffic_mult: float
    walk_mult: float
    demand_mult: float
    only_24x7_open: bool
    note: str


@dataclass(frozen=True)
class WeatherSpec:
    mode: WeatherMode
    label: str
    walk_mult: float
    vulnerable_walk_mult: float
    max_walk_mult: float
    road_mult: float
    low_lying_edge_delay: float
    health_demand_mult: float
    is_parametric_proxy: bool
    note: str


TIME_SLOTS: dict[TimeSlot, TimeSlotSpec] = {
    "morning_rush": TimeSlotSpec(
        slot="morning_rush", label="Morning Rush (06:00–10:00)",
        start_hour=6, end_hour=10, traffic_mult=1.25, walk_mult=1.00,
        demand_mult=1.15, only_24x7_open=False,
        note="Standard UPHCs open; peak work/school commute traffic.",
    ),
    "midday": TimeSlotSpec(
        slot="midday", label="Midday (12:00–16:00)",
        start_hour=12, end_hour=16, traffic_mult=0.95, walk_mult=0.95,
        demand_mult=0.95, only_24x7_open=False,
        note="Standard UPHCs open; mild midday heat slow-down.",
    ),
    "evening_peak": TimeSlotSpec(
        slot="evening_peak", label="Evening Peak (17:00–21:00)",
        start_hour=17, end_hour=21, traffic_mult=1.30, walk_mult=0.98,
        demand_mult=1.20, only_24x7_open=True,
        note="Daytime UPHCs close around 17:30; evening surge hits 24x7 facilities.",
    ),
    "night": TimeSlotSpec(
        slot="night", label="Night (21:00–05:00)",
        start_hour=21, end_hour=29, traffic_mult=0.75, walk_mult=0.90,
        demand_mult=0.55, only_24x7_open=True,
        note="ONLY is_24x7 hospitals stay open; exposes nocturnal care deserts.",
    ),
}

WEATHER_MODES: dict[WeatherMode, WeatherSpec] = {
    "clear": WeatherSpec(
        mode="clear", label="Clear Day",
        walk_mult=1.00, vulnerable_walk_mult=1.00, max_walk_mult=1.00,
        road_mult=1.00, low_lying_edge_delay=1.00, health_demand_mult=1.00,
        is_parametric_proxy=False, note="Baseline dry-weather mobility.",
    ),
    "heatwave": WeatherSpec(
        mode="heatwave", label="Summer Heatwave (Proxy)",
        walk_mult=0.80, vulnerable_walk_mult=0.70, max_walk_mult=0.70,
        road_mult=0.95, low_lying_edge_delay=1.00, health_demand_mult=1.15,
        is_parametric_proxy=True,
        note="Parametric friction proxy: slows outdoor walk & raises clinic demand (+15%).",
    ),
    "monsoon_rain": WeatherSpec(
        mode="monsoon_rain", label="Heavy Monsoon Rain (Proxy)",
        walk_mult=0.75, vulnerable_walk_mult=0.68, max_walk_mult=0.78,
        road_mult=0.70, low_lying_edge_delay=1.40, health_demand_mult=1.10,
        is_parametric_proxy=True,
        note="Parametric friction proxy (NOT 2D sewer-flood hydraulics): extra 1.4x delay on low-lying edges.",
    ),
}


def describe_conditions(time_slot: TimeSlot, weather_mode: WeatherMode) -> dict:
    ts = TIME_SLOTS[time_slot]
    wm = WEATHER_MODES[weather_mode]
    return {
        "time_slot": ts.slot,
        "time_label": ts.label,
        "only_24x7_open": ts.only_24x7_open,
        "traffic_mult": ts.traffic_mult,
        "weather_mode": wm.mode,
        "weather_label": wm.label,
        "walk_mult": wm.walk_mult,
        "vulnerable_walk_mult": wm.vulnerable_walk_mult,
        "road_mult": wm.road_mult,
        "low_lying_edge_delay": wm.low_lying_edge_delay,
        "health_demand_mult": wm.health_demand_mult,
        "is_parametric_proxy": wm.is_parametric_proxy,
        "provenance": "SCENARIO_PARAM",
        "disclaimer": wm.note,
    }
