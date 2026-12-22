"""Run before a demo: python check_llm.py  (uses the model set in .env)"""
import time
from app.living.engine import load_behala, is_local, llm_config, settings
from app.living.town import Town
print("Model:", settings.ollama_model if is_local() else llm_config()[2])
t = Town(load_behala(), ("flood",))
p = t.people[0]; p["waiting"] = None
t.queue = [(p, "! Water is standing on the road and I am moving very slowly.")]
start = time.time(); t.flush()
print(f"Resident call: {time.time() - start:.1f}s, failed: {t.failures}")
print("Thought:", p["thought"]); print("Complaint:", t.reports[0]["text"] if t.reports else "none")
if t.reports:
    start = time.time()
    try:
        print("Planner:", t.diagnose()["message"], f"({time.time() - start:.1f}s)")
    except Exception as e:
        print("Planner failed:", e)
