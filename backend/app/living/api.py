import threading
from pathlib import Path
from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse
from .town import Town
from . import replay
from .engine import World, llm_config, load_behala, load_osm

router = APIRouter(prefix="/living", tags=["living"])
W: World | None = None
LOCK = threading.Lock()

def run(fn):
    with LOCK:
        try:
            return fn()
        except HTTPException:
            raise
        except KeyError as e:
            raise HTTPException(400, f"Missing setting or data: {e}")
        except Exception as e:
            raise HTTPException(502, str(e))

def world() -> World:
    if W is None: raise HTTPException(400, "Load a city first")
    return W

@router.get("")
def page(): return FileResponse(Path(__file__).with_name("index.html"))

@router.get("/status")
def status():
    base, _, model = llm_config()
    return {"model": model, "server": base}

@router.post("/behala")
def behala(problem: str = "all"):
    def go():
        global W
        W = Town(load_behala(), n=4, problems={"all": ("flood", "closed", "crowd"), "none": ()}.get(problem, (problem,)))
        return W.state()
    return run(go)

@router.post("/load")
def load(lat: float, lon: float, problem: str = "all"):
    def go():
        global W
        W = Town(load_osm(lat, lon), n=4, problems={"all": ("flood", "closed", "crowd"), "none": ()}.get(problem, (problem,)))
        return W.state()
    return run(go)

@router.post("/step")
def step(): return run(lambda: (world().step(), world().state())[1])

@router.post("/block")
def block(): return run(lambda: (world().block_on_route(), world().state())[1])

@router.post("/disrupt")
def disrupt(kind: str, x: float, y: float): return run(lambda: (world().disrupt(kind, x, y), world().state())[1])

@router.post("/compare")
def compare(): return run(lambda: replay.compare(world()))

@router.post("/benchmark")
def benchmark(): return run(lambda: replay.benchmark(world()))

@router.post("/diagnose")
def diagnose(): return run(lambda: (world().diagnose(), world().state())[1])

@router.post("/ask")
def ask(q: str): return run(lambda: world().answer(q))
