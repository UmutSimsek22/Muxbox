from __future__ import annotations

import shutil
from pathlib import Path
from urllib.parse import quote

import httpx
from fastapi import BackgroundTasks, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles

from .downloader import MEDIA_HEADERS, execute_download, get_ffmpeg_path
from .extractors import inspect_url
from .models import DownloadRequest, InspectRequest, InspectResponse
from .platform_detector import is_allowed_thumbnail_url

app = FastAPI(title="Muxbox API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["Content-Disposition"],
)


def _cleanup_dir(path: Path) -> None:
    shutil.rmtree(path, ignore_errors=True)


@app.get("/api/health")
def health_check() -> dict:
    ffmpeg_path = get_ffmpeg_path()
    return {
        "status": "ok",
        "ffmpeg": bool(ffmpeg_path),
    }


@app.post("/api/inspect", response_model=InspectResponse)
def api_inspect(payload: InspectRequest) -> InspectResponse:
    try:
        return inspect_url(payload.url)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Beklenmeyen hata: {exc}") from exc


@app.get("/api/thumbnail")
def api_thumbnail(url: str = Query(..., min_length=8, max_length=2048)) -> Response:
    if not is_allowed_thumbnail_url(url):
        raise HTTPException(status_code=400, detail="İzin verilmeyen görsel kaynağı.")

    try:
        with httpx.Client(follow_redirects=True, timeout=15.0, headers=MEDIA_HEADERS) as client:
            resp = client.get(url)
            resp.raise_for_status()
            content_type = resp.headers.get("content-type", "image/jpeg")
            if not content_type.startswith("image/"):
                raise HTTPException(status_code=400, detail="Geçersiz görsel yanıtı.")
            return Response(
                content=resp.content,
                media_type=content_type,
                headers={"Cache-Control": "public, max-age=1800"},
            )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Önizleme alınamadı: {exc}") from exc


@app.post("/api/download")
def api_download(payload: DownloadRequest, background_tasks: BackgroundTasks) -> FileResponse:
    try:
        file_path, filename, temp_dir = execute_download(payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"İndirme başarısız: {exc}") from exc

    background_tasks.add_task(_cleanup_dir, temp_dir)
    ascii_fallback = filename.encode("ascii", "ignore").decode("ascii") or "muxbox_download"
    encoded_name = quote(filename)

    return FileResponse(
        path=str(file_path),
        media_type="application/octet-stream",
        headers={
            "Content-Disposition": (
                f'attachment; filename="{ascii_fallback}"; '
                f"filename*=UTF-8''{encoded_name}"
            )
        },
    )


# Optional: serve built frontend when running single-port production mode
FRONTEND_DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"
if FRONTEND_DIST.is_dir():
    app.mount("/", StaticFiles(directory=str(FRONTEND_DIST), html=True), name="frontend")
