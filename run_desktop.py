from __future__ import annotations

import os
import shutil
import socket
import subprocess
import sys
import threading
import time
import webbrowser
from pathlib import Path

import uvicorn


PORT = 8000
PID_FILE_NAME = "launcher.pid"
APP_DIR_NAME = "KnowledgeBase"


def app_root() -> Path:
    if getattr(sys, "frozen", False):
        return Path(sys.executable).resolve().parent
    return Path(__file__).resolve().parent


def bundle_root() -> Path:
    if getattr(sys, "frozen", False) and hasattr(sys, "_MEIPASS"):
        return Path(getattr(sys, "_MEIPASS"))
    return Path(__file__).resolve().parent


def persistent_root() -> Path:
    local_app_data = os.environ.get("LOCALAPPDATA")
    if local_app_data:
        return Path(local_app_data) / APP_DIR_NAME
    app_data = os.environ.get("APPDATA")
    if app_data:
        return Path(app_data) / APP_DIR_NAME
    return app_root()


def persistent_data_dir() -> Path:
    return persistent_root() / "data"


def copy_data_tree(source: Path, target: Path) -> None:
    target.mkdir(parents=True, exist_ok=True)
    for item in source.iterdir():
        destination = target / item.name
        if item.is_dir():
            shutil.copytree(item, destination, dirs_exist_ok=True)
        else:
            shutil.copy2(item, destination)


def migrate_legacy_data(root: Path, target: Path) -> None:
    if (target / "qa_db.json").exists():
        return

    candidates: list[Path] = []
    current_dir_data = root / "data"
    if (current_dir_data / "qa_db.json").exists():
        candidates.append(current_dir_data)

    parent = root.parent
    if parent.exists():
        for sibling in parent.iterdir():
            sibling_data = sibling / "data"
            if sibling == root or not sibling.is_dir():
                continue
            if (sibling_data / "qa_db.json").exists():
                candidates.append(sibling_data)

    if not candidates:
        return

    latest = max(candidates, key=lambda path: (path / "qa_db.json").stat().st_mtime)
    copy_data_tree(latest, target)


def wait_until_ready(port: int, timeout: float = 15.0) -> bool:
    deadline = time.time() + timeout
    while time.time() < deadline:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
            if sock.connect_ex(("127.0.0.1", port)) == 0:
                return True
        time.sleep(0.2)
    return False


def pid_file(root: Path) -> Path:
    return root / PID_FILE_NAME


def kill_pid(pid: int) -> None:
    if pid <= 0 or pid == os.getpid():
        return
    subprocess.run(
        ["taskkill", "/PID", str(pid), "/T", "/F"],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        check=False,
        creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
    )


def kill_previous_instance(root: Path) -> None:
    record = pid_file(root)
    if not record.exists():
        return
    try:
        old_pid = int(record.read_text(encoding="utf-8").strip())
    except (OSError, ValueError):
        old_pid = 0
    kill_pid(old_pid)
    record.unlink(missing_ok=True)


def kill_port_listener(port: int) -> None:
    result = subprocess.run(
        ["netstat", "-ano", "-p", "tcp"],
        capture_output=True,
        text=True,
        check=False,
        creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
    )
    if result.returncode != 0:
        return

    for line in result.stdout.splitlines():
        if f":{port}" not in line or "LISTENING" not in line.upper():
            continue
        parts = line.split()
        if len(parts) < 5:
            continue
        try:
            pid = int(parts[-1])
        except ValueError:
            continue
        kill_pid(pid)


def main() -> None:
    root = app_root()
    assets = bundle_root()
    data_dir = persistent_data_dir()
    migrate_legacy_data(root, data_dir)
    data_dir.mkdir(parents=True, exist_ok=True)
    (data_dir / "exports").mkdir(exist_ok=True)

    os.environ["KB_DATA_DIR"] = str(data_dir)
    os.environ["KB_STATIC_DIR"] = str(assets / "static")

    kill_previous_instance(root)
    kill_port_listener(PORT)
    pid_file(root).write_text(str(os.getpid()), encoding="utf-8")

    import app as kb_app

    config = uvicorn.Config(
        kb_app.app,
        host="127.0.0.1",
        port=PORT,
        log_level="warning",
        log_config=None,
        access_log=False,
    )
    server = uvicorn.Server(config)

    thread = threading.Thread(target=server.run, daemon=False)
    thread.start()

    try:
        if wait_until_ready(PORT):
            webbrowser.open(f"http://127.0.0.1:{PORT}")
        thread.join()
    finally:
        pid_file(root).unlink(missing_ok=True)


if __name__ == "__main__":
    main()
