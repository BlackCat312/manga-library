#!/bin/sh
# Инициализация базы данных при первом запуске контейнера.
# При следующих запусках существующий library.db сохраняется.
set -eu

DB_PATH="${MANGA_DB_PATH:-/app/data/library.db}"

mkdir -p "$(dirname "$DB_PATH")"

if [ ! -s "$DB_PATH" ]; then
    echo "[entrypoint] База данных не найдена — создаём и заполняем демо-данными..."
    python init_db.py
else
    echo "[entrypoint] Используется существующая база данных: $DB_PATH"
fi

exec "$@"
