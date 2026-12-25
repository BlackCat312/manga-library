"""Формирует mobile/data.json по демонстрационной базе library.db.

Поля и типы сохраняются по структуре дополнительного задания:
id, title, subject, priority, estimatedHours, completed.
"""

import json
import sqlite3
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DB_PATH = ROOT / "library.db"
OUT_PATH = ROOT / "mobile" / "data.json"

READER_USERNAME = "reader"
MINUTES_PER_PAGE = 2


def build_rows() -> list[dict]:
    connection = sqlite3.connect(DB_PATH)
    connection.row_factory = sqlite3.Row
    try:
        reader = connection.execute(
            "SELECT id FROM users WHERE username = ?",
            (READER_USERNAME,),
        ).fetchone()
        rows = connection.execute(
            """
            SELECT m.id, m.title, m.genre,
                   COALESCE(rd.is_favorite, 0) AS is_favorite,
                   COALESCE(rd.last_chapter, 0) AS last_chapter,
                   (SELECT COUNT(*) FROM chapters c WHERE c.manga_id = m.id) AS chapters_count,
                   COALESCE((SELECT SUM(c.pages_count) FROM chapters c
                             WHERE c.manga_id = m.id), 0) AS pages_count
            FROM manga m
            LEFT JOIN readings rd
                   ON rd.manga_id = m.id AND rd.user_id = ?
            ORDER BY m.id
            """,
            (reader["id"] if reader else 0,),
        ).fetchall()
    finally:
        connection.close()

    result = []
    for row in rows:
        chapters_count = int(row["chapters_count"] or 0)
        last_chapter = int(row["last_chapter"] or 0)
        favorite = bool(row["is_favorite"])
        completed = chapters_count > 0 and last_chapter >= chapters_count
        if favorite:
            priority = 1
        elif last_chapter > 0:
            priority = 2
        else:
            priority = 3
        pages = int(row["pages_count"] or 0)
        estimated_hours = round(max(pages * MINUTES_PER_PAGE / 60, 0.5), 1)
        result.append(
            {
                "id": int(row["id"]),
                "title": row["title"],
                "subject": row["genre"],
                "priority": priority,
                "estimatedHours": estimated_hours,
                "completed": completed,
            }
        )

    result.sort(key=lambda item: (item["priority"], item["id"]))
    return result


if __name__ == "__main__":
    data = build_rows()
    OUT_PATH.write_text(
        json.dumps(data, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"{OUT_PATH}: {len(data)} записей")
