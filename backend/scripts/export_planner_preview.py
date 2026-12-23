"""Refresh the read-only startup preview from the same masterplan simulator."""
import json
from pathlib import Path

from app.sim.masterplan_engine import load_masterplan, simulate_masterplan

target = Path(__file__).resolve().parents[2] / "civora" / "src" / "city" / "preview.json"
target.write_text(json.dumps({"city": load_masterplan(),
                              "scene": simulate_masterplan(weather="monsoon", time_of_day="morning")},
                             separators=(",", ":")), encoding="utf-8")
print(target)
