#!/usr/bin/env python3
"""Локальный запуск MANGA LIBRARY в один шаг.

Скрипт создаёт .venv, устанавливает зависимости из requirements.txt,
проверяет демонстрационную базу, запускает Flask и открывает браузер.
Требуется Python 3.10+; при первом запуске нужен доступ к PyPI.
"""

import hashlib
import os
import socket
import sqlite3
import subprocess
import sys
import threading
import time
import urllib.request
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parent
VENV = ROOT / ".venv"
REQUIREMENTS = ROOT / "requirements.txt"
STAMP = VENV / ".requirements.sha256"

MIN_PYTHON = (3, 10)
DEFAULT_PORT = 5000


def fail(message: str) -> None:
    print(f"\nОшибка: {message}\n")
    raise SystemExit(1)


def venv_python() -> Path:
    if os.name == "nt":
        return VENV / "Scripts" / "python.exe"
    return VENV / "bin" / "python"


def ensure_python_version() -> None:
    if sys.version_info < MIN_PYTHON:
        fail(
            "нужен Python 3.10 или новее. "
            "Скачайте установщик с https://www.python.org/downloads/ "
            "и при установке отметьте «Add python.exe to PATH»."
        )


def ensure_venv() -> None:
    vp = venv_python()
    if vp.exists():
        return
    if VENV.exists():
        fail(
            "папка .venv есть, но интерпретатор в ней не найден. "
            "Удалите .venv и запустите start.py ещё раз."
        )
    print("Первый запуск: создаю виртуальное окружение .venv ...")
    try:
        subprocess.check_call([sys.executable, "-m", "venv", str(VENV)])
    except (OSError, subprocess.CalledProcessError) as exc:
        fail(f"не удалось создать .venv: {exc}")


def reexec_in_venv() -> None:
    """Перезапускает скрипт уже внутри .venv."""
    if Path(sys.prefix).resolve() == VENV.resolve():
        return
    vp = venv_python()
    code = subprocess.call([str(vp), str(Path(__file__).resolve())], cwd=str(ROOT))
    raise SystemExit(code)


def dependencies_importable() -> bool:
    try:
        import flask  # noqa: F401
        import flask_cors  # noqa: F401
        import reportlab  # noqa: F401
    except ImportError:
        return False
    return True


def ensure_dependencies() -> None:
    if not REQUIREMENTS.exists():
        fail("не найден requirements.txt рядом со start.py")

    digest = hashlib.sha256(REQUIREMENTS.read_bytes()).hexdigest()
    if STAMP.exists() and STAMP.read_text(encoding="utf-8").strip() == digest:
        if dependencies_importable():
            return

    print("Устанавливаю зависимости из requirements.txt ...")
    if not STAMP.exists():
        subprocess.call(
            [
                sys.executable,
                "-m",
                "pip",
                "install",
                "--disable-pip-version-check",
                "--upgrade",
                "pip",
            ]
        )
    try:
        subprocess.check_call(
            [
                sys.executable,
                "-m",
                "pip",
                "install",
                "--disable-pip-version-check",
                "-r",
                str(REQUIREMENTS),
            ]
        )
    except subprocess.CalledProcessError as exc:
        fail(
            "не удалось установить зависимости. Проверьте интернет и "
            f"выполните команду вручную: {exc}"
        )
    if not dependencies_importable():
        fail("зависимости установлены, но не импортируются. Удалите .venv и повторите запуск.")
    STAMP.write_text(digest, encoding="utf-8")


def database_path() -> Path:
    raw = os.environ.get("MANGA_DB_PATH", "").strip()
    if raw:
        return Path(raw).expanduser().resolve()
    return ROOT / "library.db"


def database_ready(path: Path) -> bool:
    if not path.exists():
        return False
    connection = None
    try:
        connection = sqlite3.connect(path)
        tables = {
            row[0]
            for row in connection.execute(
                "SELECT name FROM sqlite_master WHERE type = 'table'"
            )
        }
        views = {
            row[0]
            for row in connection.execute(
                "SELECT name FROM sqlite_master WHERE type = 'view'"
            )
        }
        columns = {row[1] for row in connection.execute("PRAGMA table_info(manga)")}
        return (
            {"users", "manga", "chapters", "readings", "reviews"} <= tables
            and "manga_ratings" in views
            and "rating" not in columns
            and connection.execute("SELECT COUNT(*) FROM manga").fetchone()[0] > 0
        )
    except sqlite3.DatabaseError:
        return False
    finally:
        if connection is not None:
            connection.close()


def ensure_database() -> None:
    path = database_path()
    if database_ready(path):
        return
    print(f"Инициализирую базу данных {path.name} ...")
    environment = os.environ.copy()
    environment["MANGA_DB_PATH"] = str(path)
    try:
        subprocess.check_call(
            [sys.executable, str(ROOT / "init_db.py")],
            cwd=str(ROOT),
            env=environment,
        )
    except subprocess.CalledProcessError as exc:
        fail(f"не удалось инициализировать базу данных: {exc}")


def find_free_port(start: int) -> int:
    for port in range(start, start + 30):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as probe:
            try:
                probe.bind(("127.0.0.1", port))
            except OSError:
                continue
        return port
    fail(f"не найден свободный порт в диапазоне {start}–{start + 29}")


def open_browser_when_ready(url: str) -> None:
    for _ in range(80):
        try:
            with urllib.request.urlopen(url, timeout=1) as response:
                if response.status < 500:
                    break
        except Exception:
            time.sleep(0.25)
    else:
        print(f"Не удалось автоматически открыть браузер. Откройте вручную: {url}")
        return
    webbrowser.open(url, new=2)


def main() -> None:
    ensure_python_version()
    ensure_venv()
    reexec_in_venv()
    ensure_dependencies()
    ensure_database()

    requested = os.environ.get("PORT", str(DEFAULT_PORT)).strip()
    try:
        preferred = int(requested)
    except ValueError:
        preferred = DEFAULT_PORT
    port = find_free_port(preferred)
    if port != preferred:
        print(f"Порт {preferred} занят — использую {port}.")
    os.environ["PORT"] = str(port)

    url = f"http://127.0.0.1:{port}/"
    print("\nДемонстрационные учётные записи:")
    print("  admin / admin123   — администратор")
    print("  reader / reader123 — читатель")
    print(f"\nОткрываю {url}")
    print("Остановить сервер: Ctrl+C.\n")

    if not os.environ.get("NO_BROWSER"):
        threading.Thread(target=open_browser_when_ready, args=(url,), daemon=True).start()

    from app import app
    try:
        app.run(
            host="127.0.0.1",
            port=port,
            debug=False,
            use_reloader=False,
            threaded=True,
        )
    except KeyboardInterrupt:
        print("\nСервер остановлен.")


if __name__ == "__main__":
    main()
