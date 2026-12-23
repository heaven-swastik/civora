"""FastAPI entrypoint for Living City Backend v3.0."""
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import Response

from app.api.demo_ml import router as demo_ml_router
from app.api.judge_events import router as judge_router
from app.api.masterplan import router as masterplan_router
from app.api.resident_life import router as life_router
from app.api.residents import router as residents_router
from app.living.api import router as living_router
from app.agent_lab.api import router as agent_lab_router
from app.planning.api import router as planning_router
from app.api.routes import router
from app.config import settings
from app.db.database import init_db
from app.db.repo import migrate_existing_db, seed_if_empty


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    migrate_existing_db()
    seed_if_empty(settings.seed_data_dir)
    yield


app = FastAPI(
    title="Living City — Urban Plan QA Backend",
    version="3.0.0",
    description=(
        "Multi-domain urban impact stress-testing API for Behala, Kolkata: coupled parent-child "
        "households, escort cascades, Day/Night & Weather stress, 7-domain problem discovery "
        "(healthcare, empty shells, ambulance narrow lanes, school capacity, CPHEEO 135 LPCD water), "
        "and a 6-node cyclic LangGraph multi-agent loop with persistent Human Review Gate."
    ),
    lifespan=lifespan,
)

app.add_middleware(GZipMiddleware, minimum_size=500)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(router)
app.include_router(residents_router)
app.include_router(judge_router)
app.include_router(masterplan_router)
app.include_router(life_router)
app.include_router(demo_ml_router)
app.include_router(agent_lab_router)
app.include_router(planning_router)


@app.get("/favicon.ico", include_in_schema=False)
def favicon():
    return Response(status_code=204)

app.include_router(living_router)
