import asyncio

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware

from . import tts
from .classroom import router_api as classroom_api_router
from .classroom import router_ws as classroom_ws_router
from .config import FRONTEND_ORIGINS
from .db import init_db
from .routes import router as api_router
from .teacher import router as teacher_router
from .tts import router as tts_router
from .ws import router as ws_router

app = FastAPI(title="EchoCare AI API", version="1.0.0")
_warmup_task: asyncio.Task | None = None

app.add_middleware(GZipMiddleware, minimum_size=1024)
app.add_middleware(
    CORSMiddleware,
    allow_origins=FRONTEND_ORIGINS,
    # Production frontend deployments on Vercel (custom domains + preview URLs).
    allow_origin_regex=r"https://([a-z0-9-]+\.)*vercel\.app",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router)
app.include_router(teacher_router)
app.include_router(classroom_api_router)
app.include_router(tts_router)
app.include_router(ws_router)
app.include_router(classroom_ws_router)


@app.on_event("startup")
async def startup() -> None:
    global _warmup_task
    init_db()
    _warmup_task = asyncio.create_task(tts.warmup())


@app.get("/")
async def root():
    return {"name": "EchoCare AI API", "tagline": "Understand Every Lecture"}