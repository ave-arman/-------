from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
import os

from app.config import settings
from app.database import Base, engine
from app.routers import auth, notes, tags, users


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(
    title="Note API",
    description="REST API для приложения заметок с тегами",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list(),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(users.router)
app.include_router(tags.router)
app.include_router(notes.router)


# Определяем путь до статических файлов фронтенда (корень проекта)
STATIC_DIR = os.path.dirname(os.path.dirname(os.path.dirname(__file__)))

# Монтируем статические файлы
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/")
def serve_index():
    return FileResponse(os.path.join(STATIC_DIR, "index.html"))


@app.get("/{full_path:path}")
def serve_spa(full_path: str):
    # Для SPA (Single Page Application) — всегда возвращаем index.html
    # кроме API путей
    if full_path.startswith("api") or full_path.startswith("auth") or full_path.startswith("users") or full_path.startswith("notes") or full_path.startswith("tags"):
        return {"detail": "Not Found"}
    file_path = os.path.join(STATIC_DIR, full_path)
    if os.path.exists(file_path) and os.path.isfile(file_path):
        return FileResponse(file_path)
    return FileResponse(os.path.join(STATIC_DIR, "index.html"))
