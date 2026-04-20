from __future__ import annotations

import ctypes
from ctypes import wintypes
from datetime import datetime
from functools import partial
import json
import os
from pathlib import Path
import shutil
from threading import Lock
from typing import Any
from uuid import uuid4

from fastapi import FastAPI, File, Form, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from openpyxl import Workbook, load_workbook
from pydantic import BaseModel, Field
from tinydb import Query as TinyQuery
from tinydb import TinyDB
from tinydb.storages import JSONStorage


BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = Path(os.environ.get("KB_DATA_DIR", BASE_DIR / "data"))
STATIC_DIR = Path(os.environ.get("KB_STATIC_DIR", BASE_DIR / "static"))
EXPORT_DIR = DATA_DIR / "exports"
MEDIA_DIR = DATA_DIR / "media"
DB_PATH = DATA_DIR / "qa_db.json"
MAX_MEDIA_FILE_SIZE = 500 * 1024 * 1024
CF_HDROP = 15
CF_UNICODETEXT = 13
GHND = 0x0042

DATA_DIR.mkdir(exist_ok=True)
EXPORT_DIR.mkdir(exist_ok=True)
MEDIA_DIR.mkdir(exist_ok=True)


def ensure_db_utf8(db_path: Path) -> None:
    if not db_path.exists() or db_path.stat().st_size == 0:
        return

    raw = db_path.read_bytes()
    for encoding in ("utf-8", "utf-8-sig", "gb18030", "gbk"):
        try:
            text = raw.decode(encoding)
            payload = json.loads(text)
            db_path.write_text(json.dumps(payload, ensure_ascii=False, sort_keys=True, indent=2), encoding="utf-8")
            return
        except (UnicodeDecodeError, json.JSONDecodeError):
            continue

    raise RuntimeError(f"无法识别数据库文件编码: {db_path}")


ensure_db_utf8(DB_PATH)

db = TinyDB(DB_PATH, storage=partial(JSONStorage, encoding="utf-8"), ensure_ascii=False, sort_keys=True, indent=2)
table = db.table("qa_pairs")
tag_table = db.table("tags")
settings_table = db.table("settings")
lock = Lock()
cache: list[dict[str, Any]] = []
tag_cache: list[dict[str, str]] = []

DEFAULT_HERO_CONFIG = {
    "text": "只要我够努力，老板迟早会过上他想要的生活。",
    "icon": "😂",
    "font_family": '"Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif',
    "font_size": 16,
    "color": "#71685d",
}


class QAPairIn(BaseModel):
    question: str = Field(..., min_length=1, max_length=500)
    answer: str = Field(..., min_length=1, max_length=5000)
    tags: list[str] = Field(default_factory=list)
    pinned: bool = False
    favorite: bool = False
    media: list[dict[str, str]] = Field(default_factory=list)


class QAPair(QAPairIn):
    id: str
    copy_count: int = 0
    created_at: str
    updated_at: str


class SearchResponse(BaseModel):
    items: list[QAPair]
    total: int
    page: int
    page_size: int


class TagIn(BaseModel):
    name: str = Field(..., min_length=1, max_length=50)


class TagItem(BaseModel):
    id: str
    name: str
    count: int = 0
    visible: bool = True
    sort_order: int = 0


class TagListResponse(BaseModel):
    items: list[TagItem]


class TagConfigEntry(BaseModel):
    id: str
    visible: bool = True
    sort_order: int = 0


class TagConfigPayload(BaseModel):
    items: list[TagConfigEntry] = Field(default_factory=list)


class ImportDetail(BaseModel):
    row: int
    question: str
    action: str
    reason: str = ""


class ImportResponse(BaseModel):
    inserted: int
    updated: int
    skipped: int
    details: list[ImportDetail]


class StatsResponse(BaseModel):
    total: int
    pinned: int
    favorite: int
    tags: int
    updated_today: int
    added_today: int
    recent_questions: list[str]


class HeroConfig(BaseModel):
    text: str = Field(..., min_length=1, max_length=200)
    icon: str = Field("", max_length=8)
    font_family: str = Field(..., min_length=1, max_length=200)
    font_size: int = Field(16, ge=12, le=40)
    color: str = Field(..., min_length=4, max_length=20)


class BatchDeletePayload(BaseModel):
    ids: list[str] = Field(default_factory=list)
    keyword: str = ""
    tag: str = ""


class TagDeleteCheck(BaseModel):
    referenced: int
    unique_only: int
    can_delete_directly: bool


class TagReplaceDeletePayload(BaseModel):
    replacement_tag_id: str = Field(..., min_length=1)


class MediaItem(BaseModel):
    kind: str = Field(..., pattern="^(image|video)$")
    name: str
    path: str
    url: str


class MediaCleanupPayload(BaseModel):
    paths: list[str] = Field(default_factory=list)


class NativeClipboardResponse(BaseModel):
    status: str
    files: int = 0
    text: bool = False


def now_iso() -> str:
    return datetime.now().isoformat(timespec="seconds")


def normalize_text(value: str) -> str:
    return " ".join(value.lower().strip().split())


def normalize_tags(tags: list[str]) -> list[str]:
    seen: set[str] = set()
    result: list[str] = []
    for tag in tags:
        cleaned = tag.strip()
        if not cleaned:
            continue
        key = cleaned.lower()
        if key in seen:
            continue
        seen.add(key)
        result.append(cleaned)
    return result


def ensure_windows() -> None:
    if os.name != "nt":
        raise HTTPException(status_code=400, detail="该功能仅支持 Windows 桌面版")


def qa_item_or_404(item_id: str) -> dict[str, Any]:
    item = table.get(TinyQuery().id == item_id)
    if not item:
        raise HTTPException(status_code=404, detail="记录不存在")
    return serialize(item)


def resolve_media_file_paths(item: dict[str, Any]) -> list[Path]:
    result: list[Path] = []
    for media in normalize_media_list(item.get("media")):
        path = (DATA_DIR / media["path"]).resolve()
        if path.exists() and path.is_file():
            result.append(path)
    return result


def global_memory_from_bytes(payload: bytes, extra_nulls: int = 0) -> int:
    kernel32 = ctypes.windll.kernel32
    kernel32.GlobalAlloc.argtypes = [wintypes.UINT, ctypes.c_size_t]
    kernel32.GlobalAlloc.restype = ctypes.c_void_p
    kernel32.GlobalLock.argtypes = [ctypes.c_void_p]
    kernel32.GlobalLock.restype = ctypes.c_void_p
    kernel32.GlobalUnlock.argtypes = [ctypes.c_void_p]
    kernel32.GlobalFree.argtypes = [ctypes.c_void_p]
    handle = kernel32.GlobalAlloc(GHND, len(payload) + extra_nulls)
    if not handle:
        raise HTTPException(status_code=500, detail="系统剪贴板内存申请失败")
    pointer = kernel32.GlobalLock(handle)
    if not pointer:
        kernel32.GlobalFree(handle)
        raise HTTPException(status_code=500, detail="系统剪贴板内存锁定失败")
    try:
        ctypes.memmove(pointer, payload, len(payload))
        if extra_nulls:
            ctypes.memset(pointer + len(payload), 0, extra_nulls)
    finally:
        kernel32.GlobalUnlock(handle)
    return handle


def build_file_drop_handle(paths: list[Path]) -> int:
    file_list = "\0".join(str(path) for path in paths) + "\0\0"
    header = ctypes.create_string_buffer(20)
    ctypes.memmove(ctypes.addressof(header), ctypes.byref(wintypes.DWORD(20)), 4)
    ctypes.memmove(ctypes.addressof(header) + 16, ctypes.byref(wintypes.BOOL(1)), 4)
    payload = header.raw + file_list.encode("utf-16le")
    return global_memory_from_bytes(payload)


def set_windows_clipboard(paths: list[Path], text: str | None = None) -> None:
    ensure_windows()
    user32 = ctypes.windll.user32
    kernel32 = ctypes.windll.kernel32
    user32.OpenClipboard.argtypes = [wintypes.HWND]
    user32.OpenClipboard.restype = wintypes.BOOL
    user32.EmptyClipboard.restype = wintypes.BOOL
    user32.SetClipboardData.argtypes = [wintypes.UINT, ctypes.c_void_p]
    user32.SetClipboardData.restype = ctypes.c_void_p
    user32.CloseClipboard.restype = wintypes.BOOL
    kernel32.Sleep.argtypes = [wintypes.DWORD]
    kernel32.GlobalFree.argtypes = [ctypes.c_void_p]

    for _ in range(10):
        if user32.OpenClipboard(None):
            break
        kernel32.Sleep(30)
    else:
        raise HTTPException(status_code=500, detail="无法访问系统剪贴板")

    file_handle = 0
    text_handle = 0
    try:
        if not user32.EmptyClipboard():
            raise HTTPException(status_code=500, detail="清空剪贴板失败")
        if text:
            text_handle = global_memory_from_bytes(text.encode("utf-16le"), extra_nulls=2)
            if not user32.SetClipboardData(CF_UNICODETEXT, text_handle):
                raise HTTPException(status_code=500, detail="写入文本到剪贴板失败")
            text_handle = 0
        if paths:
            file_handle = build_file_drop_handle(paths)
            if not user32.SetClipboardData(CF_HDROP, file_handle):
                raise HTTPException(status_code=500, detail="写入附件到剪贴板失败")
            file_handle = 0
    finally:
        user32.CloseClipboard()
        if file_handle:
            kernel32.GlobalFree(file_handle)
        if text_handle:
            kernel32.GlobalFree(text_handle)


def serialize(doc: Any) -> dict[str, Any]:
    return dict(doc)


def get_hero_config() -> dict[str, Any]:
    stored = settings_table.get(TinyQuery().key == "hero_config")
    if not stored:
        settings_table.upsert({"key": "hero_config", "value": DEFAULT_HERO_CONFIG}, TinyQuery().key == "hero_config")
        return DEFAULT_HERO_CONFIG.copy()
    value = stored.get("value", {})
    return {
        "text": str(value.get("text") or DEFAULT_HERO_CONFIG["text"]),
        "icon": str(value.get("icon") or ""),
        "font_family": str(value.get("font_family") or DEFAULT_HERO_CONFIG["font_family"]),
        "font_size": int(value.get("font_size") or DEFAULT_HERO_CONFIG["font_size"]),
        "color": str(value.get("color") or DEFAULT_HERO_CONFIG["color"]),
    }


def refresh_cache() -> None:
    global cache, tag_cache
    rows = []
    for doc in table.all():
        item = serialize(doc)
        item.setdefault("pinned", False)
        item.setdefault("favorite", False)
        item.setdefault("copy_count", 0)
        item["media"] = normalize_media_list(item.get("media"))
        rows.append(item)
    cache = sorted(rows, key=lambda item: item["updated_at"], reverse=True)
    usage: dict[str, int] = {}
    for item in rows:
        for tag in item["tags"]:
            usage[tag] = usage.get(tag, 0) + 1

    tag_rows = []
    for index, doc in enumerate(tag_table.all()):
        item = serialize(doc)
        tag_rows.append(
            {
                **item,
                "count": usage.get(item["name"], 0),
                "visible": item.get("visible", True),
                "sort_order": item.get("sort_order", index),
            }
        )
    tag_cache = sorted(
        tag_rows,
        key=lambda item: (
            item.get("sort_order", 0),
            normalize_text(item["name"]),
        ),
    )


def to_model(item: dict[str, Any]) -> QAPair:
    return QAPair(**item)


def normalize_media(media: dict[str, str] | None) -> dict[str, str] | None:
    if not media:
        return None
    kind = str(media.get("kind") or "").strip().lower()
    name = str(media.get("name") or "").strip()
    path = str(media.get("path") or "").strip()
    url = str(media.get("url") or "").strip()
    if not (kind and name and path and url):
        return None
    if kind not in {"image", "video"}:
        return None
    return {"kind": kind, "name": name, "path": path, "url": url}


def normalize_media_list(media: Any) -> list[dict[str, str]]:
    if not media:
        return []
    if isinstance(media, dict):
        normalized = normalize_media(media)
        return [normalized] if normalized else []
    if not isinstance(media, list):
        return []
    result: list[dict[str, str]] = []
    for item in media:
        normalized = normalize_media(item)
        if normalized:
            result.append(normalized)
    return result


def delete_media_files(media: Any) -> None:
    for item in normalize_media_list(media):
        media_path = DATA_DIR / item["path"]
        if media_path.exists() and media_path.is_file():
            media_path.unlink(missing_ok=True)


def score_item(item: dict[str, Any], keyword: str) -> int:
    if not keyword:
        return 0

    keyword_norm = normalize_text(keyword)
    question = normalize_text(item["question"])
    answer = normalize_text(item["answer"])
    tags_text = normalize_text(" ".join(item["tags"]))

    score = 0
    if question.startswith(keyword_norm):
        score += 120
    if keyword_norm in question:
        score += 80
    if keyword_norm in tags_text:
        score += 50
    if keyword_norm in answer:
        score += 25
    score -= abs(len(question) - len(keyword_norm))
    return score


def parse_tag_filter(tag_value: str) -> list[str]:
    return normalize_tags([part for part in tag_value.split(",") if part.strip()])


def sort_items(items: list[dict[str, Any]], sort_mode: str, keyword: str = "") -> list[dict[str, Any]]:
    ranked = items[:]
    if sort_mode == "copy_desc":
        ranked.sort(
            key=lambda item: (bool(item.get("pinned")), item.get("copy_count", 0), bool(item.get("favorite")), item["updated_at"]),
            reverse=True,
        )
    elif sort_mode == "question_asc":
        ranked.sort(
            key=lambda item: (
                not bool(item.get("pinned")),
                normalize_text(item["question"]),
                not bool(item.get("favorite")),
                item["updated_at"],
            ),
            reverse=False,
        )
    elif sort_mode == "created_desc":
        ranked.sort(
            key=lambda item: (bool(item.get("pinned")), item["created_at"], bool(item.get("favorite"))),
            reverse=True,
        )
    else:
        ranked.sort(
            key=lambda item: (bool(item.get("pinned")), item["updated_at"], bool(item.get("favorite"))),
            reverse=True,
        )

    if keyword.strip():
        ranked.sort(
            key=lambda item: (
                bool(item.get("pinned")),
                score_item(item, keyword),
                bool(item.get("favorite")),
                item["updated_at"],
            ),
            reverse=True,
        )
    return ranked


def find_matches(keyword: str, tags: list[str], sort_mode: str) -> list[dict[str, Any]]:
    keyword_norm = normalize_text(keyword)
    items = sort_items(cache, sort_mode, keyword)
    if tags:
        items = [item for item in items if all(tag in item["tags"] for tag in tags)]
    if not keyword_norm:
        return items

    matched = [
        item
        for item in items
        if keyword_norm in normalize_text(item["question"])
        or keyword_norm in normalize_text(item["answer"])
        or keyword_norm in normalize_text(" ".join(item["tags"]))
    ]
    return sort_items(matched, sort_mode, keyword)


refresh_cache()

app = FastAPI(title="Local Knowledge Base")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")
app.mount("/media", StaticFiles(directory=MEDIA_DIR), name="media")


@app.get("/")
def index() -> FileResponse:
    return FileResponse(STATIC_DIR / "index.html")


@app.get("/api/hero-config", response_model=HeroConfig)
def read_hero_config() -> HeroConfig:
    with lock:
        return HeroConfig(**get_hero_config())


@app.put("/api/hero-config", response_model=HeroConfig)
def update_hero_config(payload: HeroConfig) -> HeroConfig:
    config = payload.model_dump()
    with lock:
        settings_table.upsert({"key": "hero_config", "value": config}, TinyQuery().key == "hero_config")
    return HeroConfig(**config)


@app.post("/api/media", response_model=MediaItem)
async def upload_media(file: UploadFile = File(...)) -> MediaItem:
    content_type = (file.content_type or "").lower()
    if content_type.startswith("image/"):
        kind = "image"
    elif content_type.startswith("video/"):
        kind = "video"
    else:
        raise HTTPException(status_code=400, detail="仅支持图片或视频文件")

    suffix = Path(file.filename or "").suffix.lower()
    if not suffix:
        suffix = ".jpg" if kind == "image" else ".mp4"
    media_id = uuid4().hex
    filename = f"{media_id}{suffix}"
    target = MEDIA_DIR / filename
    total_size = 0
    try:
        with target.open("wb") as handle:
            while True:
                chunk = await file.read(1024 * 1024)
                if not chunk:
                    break
                total_size += len(chunk)
                if total_size > MAX_MEDIA_FILE_SIZE:
                    raise HTTPException(status_code=400, detail="单个图片或视频不能超过 500MB")
                handle.write(chunk)
    except HTTPException:
        target.unlink(missing_ok=True)
        raise
    finally:
        await file.close()

    relative_path = f"media/{filename}"
    return MediaItem(kind=kind, name=file.filename or filename, path=relative_path, url=f"/media/{filename}")


@app.post("/api/media/cleanup")
def cleanup_media(payload: MediaCleanupPayload) -> dict[str, int]:
    deleted = 0
    for path in payload.paths:
        if not path or not path.startswith("media/"):
            continue
        media_path = DATA_DIR / path
        if media_path.exists() and media_path.is_file():
            media_path.unlink(missing_ok=True)
            deleted += 1
    return {"deleted": deleted}


@app.get("/api/qa", response_model=SearchResponse)
def list_qa(
    keyword: str = Query("", max_length=200),
    tag: str = Query("", max_length=200),
    sort: str = Query("copy_desc", pattern="^(copy_desc|updated_desc|question_asc|created_desc)$"),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
) -> SearchResponse:
    matches = find_matches(keyword, parse_tag_filter(tag.strip()), sort)
    start = (page - 1) * page_size
    end = start + page_size
    return SearchResponse(
        items=[to_model(item) for item in matches[start:end]],
        total=len(matches),
        page=page,
        page_size=page_size,
    )


def normalize_tag_name(name: str) -> str:
    cleaned = name.strip()
    if not cleaned:
        raise HTTPException(status_code=400, detail="标签名称不能为空")
    return cleaned


def ensure_tag_exists(name: str) -> None:
    normalized = normalize_tag_name(name)
    query = TinyQuery()
    existing = tag_table.get(query.name.test(lambda value: normalize_text(value) == normalize_text(normalized)))
    if not existing:
        next_order = len(tag_table.all())
        tag_table.insert({"id": uuid4().hex, "name": normalized, "visible": True, "sort_order": next_order})


def normalized_payload_tags(tags: list[str]) -> list[str]:
    normalized = normalize_tags(tags)
    if not normalized:
        raise HTTPException(status_code=400, detail="至少选择一个标签")
    return normalized


def get_tag_delete_stats(tag_name: str) -> dict[str, int]:
    referenced = 0
    unique_only = 0
    for item in table.all():
        if tag_name not in item.get("tags", []):
            continue
        referenced += 1
        if len(item.get("tags", [])) == 1:
            unique_only += 1
    return {"referenced": referenced, "unique_only": unique_only}


@app.get("/api/tags", response_model=TagListResponse)
def list_tags() -> TagListResponse:
    return TagListResponse(items=[TagItem(**item) for item in tag_cache])


@app.post("/api/tags", response_model=TagItem)
def create_tag(payload: TagIn) -> TagItem:
    name = normalize_tag_name(payload.name)
    query = TinyQuery()
    with lock:
        existing = tag_table.get(query.name.test(lambda value: normalize_text(value) == normalize_text(name)))
        if existing:
            raise HTTPException(status_code=400, detail="标签已存在")
        item = {"id": uuid4().hex, "name": name, "visible": True, "sort_order": len(tag_table.all())}
        tag_table.insert(item)
        refresh_cache()
    return TagItem(**item)


@app.put("/api/tags/{tag_id}", response_model=TagItem)
def update_tag(tag_id: str, payload: TagIn) -> TagItem:
    name = normalize_tag_name(payload.name)
    query = TinyQuery()
    with lock:
        current = tag_table.get(query.id == tag_id)
        if not current:
            raise HTTPException(status_code=404, detail="标签不存在")
        duplicate = tag_table.get(
            (query.id != tag_id) & query.name.test(lambda value: normalize_text(value) == normalize_text(name))
        )
        if duplicate:
            raise HTTPException(status_code=400, detail="标签已存在")

        updated_tag = {
            "id": tag_id,
            "name": name,
            "visible": current.get("visible", True),
            "sort_order": current.get("sort_order", 0),
            "count": 0,
        }
        tag_table.update(
            {
                "name": name,
                "visible": current.get("visible", True),
                "sort_order": current.get("sort_order", 0),
            },
            query.id == tag_id,
        )
        for item in table.all():
            tags = [name if tag == current["name"] else tag for tag in item["tags"]]
            table.update({"tags": normalize_tags(tags)}, TinyQuery().id == item["id"])
        refresh_cache()
    for tag in tag_cache:
        if tag["id"] == tag_id:
            updated_tag["count"] = tag.get("count", 0)
            break
    return TagItem(**updated_tag)


@app.delete("/api/tags/{tag_id}")
def delete_tag(tag_id: str) -> dict[str, str]:
    query = TinyQuery()
    with lock:
        current = tag_table.get(query.id == tag_id)
        if not current:
            raise HTTPException(status_code=404, detail="标签不存在")
        stats = get_tag_delete_stats(current["name"])
        if stats["unique_only"] > 0:
            raise HTTPException(status_code=409, detail="该标签是部分问答的唯一标签，请先替换后再删除")
        tag_table.remove(query.id == tag_id)
        for item in table.all():
            if current["name"] in item["tags"]:
                table.update(
                    {"tags": [tag for tag in item["tags"] if tag != current["name"]]},
                    TinyQuery().id == item["id"],
                )
        refresh_cache()
    return {"status": "ok"}


@app.post("/api/tags/{tag_id}/replace-delete")
def replace_and_delete_tag(tag_id: str, payload: TagReplaceDeletePayload) -> dict[str, str]:
    query = TinyQuery()
    with lock:
        current = tag_table.get(query.id == tag_id)
        if not current:
            raise HTTPException(status_code=404, detail="标签不存在")
        replacement = tag_table.get(query.id == payload.replacement_tag_id)
        if not replacement:
            raise HTTPException(status_code=404, detail="替换标签不存在")
        if replacement["id"] == current["id"]:
            raise HTTPException(status_code=400, detail="不能替换成同一个标签")

        for item in table.all():
            if current["name"] not in item.get("tags", []):
                continue
            next_tags = [replacement["name"] if tag == current["name"] else tag for tag in item["tags"]]
            table.update({"tags": normalize_tags(next_tags)}, TinyQuery().id == item["id"])

        tag_table.remove(query.id == tag_id)
        refresh_cache()
    return {"status": "ok"}


@app.put("/api/tags-config", response_model=TagListResponse)
def update_tag_config(payload: TagConfigPayload) -> TagListResponse:
    query = TinyQuery()
    incoming = {item.id: item.model_dump() for item in payload.items}
    with lock:
        for current in tag_table.all():
            config = incoming.get(current["id"])
            if not config:
                continue
            tag_table.update(
                {
                    "visible": bool(config.get("visible", True)),
                    "sort_order": int(config.get("sort_order", 0)),
                },
                query.id == current["id"],
            )
        refresh_cache()
    return TagListResponse(items=[TagItem(**item) for item in tag_cache])


@app.get("/api/tags/{tag_id}/delete-check", response_model=TagDeleteCheck)
def check_tag_delete(tag_id: str) -> TagDeleteCheck:
    query = TinyQuery()
    current = tag_table.get(query.id == tag_id)
    if not current:
        raise HTTPException(status_code=404, detail="标签不存在")
    stats = get_tag_delete_stats(current["name"])
    return TagDeleteCheck(
        referenced=stats["referenced"],
        unique_only=stats["unique_only"],
        can_delete_directly=stats["unique_only"] == 0,
    )


@app.post("/api/qa", response_model=QAPair)
def create_qa(payload: QAPairIn) -> QAPair:
    timestamp = now_iso()
    tags = normalized_payload_tags(payload.tags)
    media = normalize_media_list(payload.media)
    item = QAPair(
        id=uuid4().hex,
        question=payload.question.strip(),
        answer=payload.answer.strip(),
        tags=tags,
        pinned=payload.pinned,
        favorite=payload.favorite,
        media=media,
        copy_count=0,
        created_at=timestamp,
        updated_at=timestamp,
    )
    with lock:
        for tag in tags:
            ensure_tag_exists(tag)
        table.insert(item.model_dump())
        refresh_cache()
    return item


@app.put("/api/qa/{item_id}", response_model=QAPair)
def update_qa(item_id: str, payload: QAPairIn) -> QAPair:
    query = TinyQuery()
    tags = normalized_payload_tags(payload.tags)
    next_media = normalize_media_list(payload.media)
    with lock:
        current = table.get(query.id == item_id)
        if not current:
            raise HTTPException(status_code=404, detail="记录不存在")
        current_media = normalize_media_list(current.get("media"))
        removed_paths = {item["path"] for item in current_media} - {item["path"] for item in next_media}
        if removed_paths:
            delete_media_files([item for item in current_media if item["path"] in removed_paths])
        for tag in tags:
            ensure_tag_exists(tag)
        updated = {
            **current,
            "question": payload.question.strip(),
            "answer": payload.answer.strip(),
            "tags": tags,
            "pinned": payload.pinned,
            "favorite": payload.favorite,
            "media": next_media,
            "copy_count": current.get("copy_count", 0),
            "updated_at": now_iso(),
        }
        table.update(updated, query.id == item_id)
        refresh_cache()
    return QAPair(**updated)


@app.post("/api/qa/{item_id}/copy")
def record_copy(item_id: str) -> dict[str, int | str]:
    query = TinyQuery()
    with lock:
        current = table.get(query.id == item_id)
        if not current:
            raise HTTPException(status_code=404, detail="记录不存在")
        next_count = int(current.get("copy_count", 0)) + 1
        table.update({"copy_count": next_count}, query.id == item_id)
        refresh_cache()
    return {"status": "ok", "copy_count": next_count}


@app.post("/api/qa/{item_id}/native-copy-attachments", response_model=NativeClipboardResponse)
def native_copy_attachments(item_id: str) -> NativeClipboardResponse:
    item = qa_item_or_404(item_id)
    files = resolve_media_file_paths(item)
    if not files:
        raise HTTPException(status_code=400, detail="该问答没有可复制的附件")
    set_windows_clipboard(files)
    return NativeClipboardResponse(status="ok", files=len(files), text=False)


@app.post("/api/qa/{item_id}/native-copy-answer-and-attachments", response_model=NativeClipboardResponse)
def native_copy_answer_and_attachments(item_id: str) -> NativeClipboardResponse:
    item = qa_item_or_404(item_id)
    files = resolve_media_file_paths(item)
    if not files:
        raise HTTPException(status_code=400, detail="该问答没有可复制的附件")
    set_windows_clipboard(files, text=str(item.get("answer") or ""))
    return NativeClipboardResponse(status="ok", files=len(files), text=True)


@app.delete("/api/qa/{item_id}")
def delete_qa(item_id: str) -> dict[str, str]:
    query = TinyQuery()
    with lock:
        current = table.get(query.id == item_id)
        removed = table.remove(query.id == item_id)
        if removed:
            delete_media_files(current.get("media") if current else None)
            refresh_cache()
    if not removed:
        raise HTTPException(status_code=404, detail="记录不存在")
    return {"status": "ok"}


@app.post("/api/qa/batch-delete")
def batch_delete_qa(payload: BatchDeletePayload) -> dict[str, int]:
    query = TinyQuery()
    ids = {item_id for item_id in payload.ids if item_id}
    if not ids and (payload.keyword.strip() or payload.tag.strip()):
        ids = {item["id"] for item in find_matches(payload.keyword.strip(), parse_tag_filter(payload.tag.strip()), "copy_desc")}
    if not ids:
        raise HTTPException(status_code=400, detail="没有可删除的记录")

    with lock:
        current_items = [table.get(query.id == item_id) for item_id in ids]
        removed = table.remove(query.id.test(lambda value: value in ids))
        if removed:
            for item in current_items:
                if item:
                    delete_media_files(item.get("media"))
            refresh_cache()
    return {"deleted": len(removed)}


@app.post("/api/import", response_model=ImportResponse)
async def import_excel(file: UploadFile = File(...)) -> ImportResponse:
    suffix = Path(file.filename or "").suffix.lower()
    if suffix not in {".xlsx", ".xlsm", ".xltx", ".xltm"}:
        raise HTTPException(status_code=400, detail="仅支持 Excel 文件")

    content = await file.read()
    temp_path = DATA_DIR / f"import_{uuid4().hex}.xlsx"
    temp_path.write_bytes(content)

    inserted = 0
    updated = 0
    skipped = 0
    details: list[ImportDetail] = []
    try:
        workbook = load_workbook(temp_path)
        sheet = workbook.active
        query = TinyQuery()
        with lock:
            for row_index, row in enumerate(sheet.iter_rows(min_row=2, values_only=True), start=2):
                question = str(row[0]).strip() if row and row[0] else ""
                answer = str(row[1]).strip() if len(row) > 1 and row[1] else ""
                tags = str(row[2]).strip() if len(row) > 2 and row[2] else ""
                if not question or not answer:
                    skipped += 1
                    details.append(
                        ImportDetail(row=row_index, question=question or "(空问题)", action="skipped", reason="问题或答案为空")
                    )
                    continue

                record = {
                    "question": question,
                    "answer": answer,
                    "tags": normalize_tags([part for part in tags.split(",") if part.strip()]),
                    "pinned": False,
                    "favorite": False,
                    "updated_at": now_iso(),
                }
                for tag in record["tags"]:
                    ensure_tag_exists(tag)

                existing = table.get(query.question == question)
                if existing:
                    table.update({**existing, **record}, query.id == existing["id"])
                    updated += 1
                    details.append(ImportDetail(row=row_index, question=question, action="updated"))
                else:
                    table.insert(
                        {
                            "id": uuid4().hex,
                            "created_at": now_iso(),
                            **record,
                        }
                    )
                    inserted += 1
                    details.append(ImportDetail(row=row_index, question=question, action="inserted"))
            refresh_cache()
    finally:
        temp_path.unlink(missing_ok=True)

    return ImportResponse(inserted=inserted, updated=updated, skipped=skipped, details=details)


@app.get("/api/export")
def export_excel() -> FileResponse:
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "知识库"
    sheet.append(["问题", "答案", "标签"])
    for item in cache:
        sheet.append([item["question"], item["answer"], ", ".join(item["tags"])])

    export_path = EXPORT_DIR / f"knowledge-base-{datetime.now().strftime('%Y%m%d-%H%M%S')}.xlsx"
    workbook.save(export_path)
    return FileResponse(
        export_path,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        filename=export_path.name,
    )


@app.get("/api/export-template")
def export_template() -> FileResponse:
    workbook = Workbook()
    sheet = workbook.active
    sheet.title = "导入模板"
    sheet.append(["问题", "答案", "标签"])
    sheet.append(
        [
            "如何重置密码？",
            "进入系统右上角设置，打开安全中心后点击重置密码。",
            "账号, 常见问题",
        ]
    )

    export_path = EXPORT_DIR / "knowledge-base-template.xlsx"
    workbook.save(export_path)
    return FileResponse(
        export_path,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        filename=export_path.name,
    )


@app.get("/api/stats", response_model=StatsResponse)
def stats() -> StatsResponse:
    today = datetime.now().date()
    updated_today = 0
    added_today = 0
    pinned = 0
    favorite = 0
    for item in cache:
        created_at = datetime.fromisoformat(item["created_at"]).date()
        updated_at = datetime.fromisoformat(item["updated_at"]).date()
        if created_at == today:
            added_today += 1
        if updated_at == today:
            updated_today += 1
        if item.get("pinned"):
            pinned += 1
        if item.get("favorite"):
            favorite += 1
    recent_questions = [item["question"] for item in sort_items(cache, "updated_desc")[:5]]
    return StatsResponse(
        total=len(cache),
        pinned=pinned,
        favorite=favorite,
        tags=len(tag_cache),
        updated_today=updated_today,
        added_today=added_today,
        recent_questions=recent_questions,
    )
