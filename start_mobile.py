#!/usr/bin/env python3
"""Локальный запуск мобильного приложения «Манга-полка» в браузере.

Скрипт обслуживает уже собранную Expo Web-версию из mobile/dist.
Node.js и npm для просмотра не нужны; требуется только Python 3.10+.
"""

import functools
import os
import socket
import sys
import threading
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DIST = ROOT / "mobile" / "dist"
DEFAULT_PORT = 4173
MIN_PYTHON = (3, 10)


def fail(message: str) -> None:
    print(f"\nОшибка: {message}\n")
    raise SystemExit(1)


def ensure_python_version() -> None:
    if sys.version_info < MIN_PYTHON:
        fail(
            "нужен Python 3.10 или новее. "
            "Скачайте установщик с https://www.python.org/downloads/ "
            "и при установке отметьте «Add python.exe to PATH»."
        )


def ensure_build() -> None:
    if not (DIST / "index.html").is_file():
        fail(
            "не найдена собранная версия mobile/dist. "
            "Она должна идти в комплекте проекта. "
            "Для пересборки из исходников выполните:\n"
            "  cd mobile\n"
            "  npm install\n"
            "  npm run export:web"
        )


def find_free_port(preferred: int) -> int:
    for port in range(preferred, preferred + 50):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as probe:
            try:
                probe.bind(("127.0.0.1", port))
            except OSError:
                continue
            return port
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as probe:
        probe.bind(("127.0.0.1", 0))
        return probe.getsockname()[1]


class MobileWebHandler(SimpleHTTPRequestHandler):
    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, format, *args) -> None:
        return


def main() -> None:
    ensure_python_version()
    ensure_build()

    preferred = int(os.environ.get("MOBILE_PORT", DEFAULT_PORT))
    port = find_free_port(preferred)
    handler = functools.partial(MobileWebHandler, directory=str(DIST))
    server = ThreadingHTTPServer(("127.0.0.1", port), handler)
    url = f"http://127.0.0.1:{port}/"

    print("Манга-полка — мобильное приложение (Expo Web)")
    print(url)
    print("Для входа, каталога и чтения нужен сайт: http://127.0.0.1:5000")
    print("Остановить сервер: Ctrl+C")
    print()

    if os.environ.get("NO_BROWSER") != "1":
        threading.Timer(0.4, lambda: webbrowser.open(url)).start()

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nСервер остановлен.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
