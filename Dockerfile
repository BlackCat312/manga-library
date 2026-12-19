# syntax=docker/dockerfile:1

# Образ для учебного веб-приложения MANGA LIBRARY.
# Запускается через Gunicorn; SQLite хранится в отдельном томе /app/data.
FROM python:3.12-slim-bookworm

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    LANG=C.UTF-8 \
    MANGA_DB_PATH=/app/data/library.db \
    MANGA_COOKIE_SECURE=0 \
    MANGA_PDF_FONT=/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf \
    MANGA_PDF_FONT_BOLD=/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf

# Сначала системные шрифты: ReportLab использует DejaVu Sans для кириллицы
# в PDF-каталоге и «Листе читателя».
RUN apt-get update \
    && apt-get install -y --no-install-recommends fonts-dejavu-core \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Непривилегированный пользователь для запуска приложения.
RUN groupadd --gid 10001 appuser \
    && useradd --uid 10001 --gid appuser --create-home \
       --shell /usr/sbin/nologin appuser

# Сначала зависимости, чтобы слой установки пакетов кешировался отдельно от кода.
COPY requirements.txt .
RUN python -m pip install --no-cache-dir --upgrade pip \
    && python -m pip install --no-cache-dir -r requirements.txt

COPY --chown=appuser:appuser . .
RUN mkdir -p /app/data \
    && chown -R appuser:appuser /app

USER appuser

EXPOSE 5000

# Проверка живости приложения без установки curl.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:5000/api/stats', timeout=3)"

# Entrypoint создаёт демо-базу только если файла ещё нет.
ENTRYPOINT ["sh", "/app/docker-entrypoint.sh"]

# Gunicorn: один воркер и потоки — безопасный режим для SQLite.
CMD ["gunicorn", "--bind", "0.0.0.0:5000", "--worker-class", "gthread", "--workers", "1", "--threads", "4", "--timeout", "60", "--access-logfile", "-", "--error-logfile", "-", "app:app"]
