"""Сборка ER-диаграммы библиотеки в формате draw.io.

Диаграмма использует штатные таблицы draw.io (shape=table/tableRow)
и связи в нотации «воронья лапка». Исходник сохраняется в report/database.drawio.
"""

from pathlib import Path
from xml.sax.saxutils import escape

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "report" / "database.drawio"

ROW_HEIGHT = 26
TABLE_HEADER = 30

TABLES = [
    {
        "id": "users",
        "title": "users",
        "x": 40,
        "y": 170,
        "columns": [55, 130, 145],
        "fields": [
            ("PK", "id", "INTEGER"),
            ("UQ", "username", "TEXT UNIQUE"),
            ("UQ", "email", "TEXT UNIQUE"),
            ("", "password_hash", "TEXT"),
            ("", "role", "TEXT user/admin"),
            ("", "created_at", "TEXT DEFAULT now()"),
        ],
    },
    {
        "id": "manga",
        "title": "manga",
        "x": 760,
        "y": 135,
        "columns": [55, 140, 165],
        "fields": [
            ("PK", "id", "INTEGER"),
            ("", "title", "TEXT"),
            ("", "author", "TEXT"),
            ("", "genre", "TEXT"),
            ("", "year", "INTEGER 1900–2100"),
            ("", "description", "TEXT DEFAULT ''"),
            ("", "cover_url", "TEXT DEFAULT ''"),
            ("", "status", "TEXT CHECK 3"),
            ("", "created_at", "TEXT DEFAULT now()"),
        ],
    },
    {
        "id": "chapters",
        "title": "chapters",
        "x": 760,
        "y": 455,
        "columns": [55, 135, 150],
        "fields": [
            ("PK", "id", "INTEGER"),
            ("FK", "manga_id", "INTEGER → manga.id"),
            ("", "chapter_number", "INTEGER > 0"),
            ("", "title", "TEXT"),
            ("", "pages_count", "INTEGER >= 0"),
            ("", "content_url", "TEXT"),
            ("UQ", "(manga_id, chapter_number)", "UNIQUE"),
        ],
    },
    {
        "id": "readings",
        "title": "readings",
        "x": 380,
        "y": 70,
        "columns": [55, 130, 145],
        "fields": [
            ("PK", "id", "INTEGER"),
            ("FK", "user_id", "INTEGER → users.id"),
            ("FK", "manga_id", "INTEGER → manga.id"),
            ("", "last_chapter", "INTEGER >= 0"),
            ("", "is_favorite", "INTEGER 0/1"),
            ("", "updated_at", "TEXT DEFAULT now()"),
            ("UQ", "(user_id, manga_id)", "UNIQUE"),
        ],
    },
    {
        "id": "reviews",
        "title": "reviews",
        "x": 365,
        "y": 405,
        "columns": [55, 130, 145],
        "fields": [
            ("PK", "id", "INTEGER"),
            ("FK", "user_id", "INTEGER → users.id"),
            ("FK", "manga_id", "INTEGER → manga.id"),
            ("", "rating", "INTEGER 1–5"),
            ("", "text", "TEXT"),
            ("", "created_at", "TEXT DEFAULT now()"),
        ],
    },
]

RELATIONS = [
    {
        "source": "users",
        "target": "readings",
        "exit": (1, 0.25),
        "entry": (0, 0.5),
    },
    {
        "source": "manga",
        "target": "readings",
        "exit": (0, 0.25),
        "entry": (1, 0.5),
    },
    {
        "source": "users",
        "target": "reviews",
        "exit": (1, 0.75),
        "entry": (0, 0.5),
    },
    {
        "source": "manga",
        "target": "reviews",
        "exit": (0, 0.75),
        "entry": (1, 0.5),
    },
    {
        "source": "manga",
        "target": "chapters",
        "exit": (0.5, 1),
        "entry": (0.5, 0),
    },
]


def table_style():
    return (
        "shape=table;startSize=30;container=1;collapsible=1;"
        "childLayout=tableLayout;fixedRows=1;rowLines=1;fontStyle=1;"
        "align=center;resizeLast=1;fillColor=#f3ede0;strokeColor=#383838;"
        "fontColor=#111111;fontSize=13;"
    )


def row_style():
    return (
        "shape=tableRow;horizontal=0;startSize=0;swimlaneHead=0;"
        "swimlaneBody=0;fillColor=#ffffff;collapsible=0;dropTarget=0;"
        "points=[[0,0.5],[1,0.5]];portConstraint=eastwest;fontSize=11;"
        "top=0;left=0;right=0;bottom=0;"
    )


def cell_style(key=False, monospace=False):
    parts = [
        "shape=partialRectangle;connectable=0;fillColor=none;",
        "top=0;left=0;bottom=0;right=0;overflow=hidden;",
        "fontSize=10;",
    ]
    if key:
        parts.append("fontStyle=1;fontColor=#a3261e;")
    if monospace:
        parts.append("fontFamily=Courier New;")
    return "".join(parts)


def row_id(table_id, index):
    return f"tbl_{table_id}_r{index}"


def build():
    lines = [
        '<mxfile host="Electron" modified="2026-12-21T15:45:00.000Z" version="33.0.6">',
        '  <diagram id="database-3nf" name="database (3NF)">',
        '    <mxGraphModel dx="1422" dy="762" grid="1" gridSize="10" guides="1"'
        ' tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1"'
        ' pageWidth="1169" pageHeight="827" math="0" shadow="0">',
        "      <root>",
        '        <mxCell id="0" />',
        '        <mxCell id="1" parent="0" />',
        '        <mxCell id="title" value="Схема базы данных library.db (3НФ)"'
        ' style="text;html=1;strokeColor=none;fillColor=none;align=center;'
        'verticalAlign=middle;whiteSpace=wrap;rounded=0;fontSize=20;fontStyle=1;"'
        ' vertex="1" parent="1">',
        '          <mxGeometry x="230" y="18" width="710" height="32" as="geometry" />',
        "        </mxCell>",
        '        <mxCell id="subtitle" value="5 таблиц · 5 внешних ключей · рейтинг вычисляется представлением manga_ratings"'
        ' style="text;html=1;strokeColor=none;fillColor=none;align=center;'
        'verticalAlign=middle;whiteSpace=wrap;rounded=0;fontSize=11;fontColor=#555555;"'
        ' vertex="1" parent="1">',
        '          <mxGeometry x="230" y="48" width="710" height="20" as="geometry" />',
        "        </mxCell>",
    ]

    for table in TABLES:
        table_id = table["id"]
        width = sum(table["columns"])
        height = TABLE_HEADER + len(table["fields"]) * ROW_HEIGHT
        lines.append(
            f'        <mxCell id="tbl_{table_id}" value="{escape(table["title"])}"'
            f' style="{table_style()}" vertex="1" parent="1">'
        )
        lines.append(
            f'          <mxGeometry x="{table["x"]}" y="{table["y"]}"'
            f' width="{width}" height="{height}" as="geometry" />'
        )
        lines.append("        </mxCell>")

        for index, (key, name, ctype) in enumerate(table["fields"]):
            row = row_id(table_id, index)
            lines.append(
                f'        <mxCell id="{row}" value="" style="{row_style()}"'
                f' vertex="1" parent="tbl_{table_id}">'
            )
            lines.append(
                f'          <mxGeometry y="{TABLE_HEADER + index * ROW_HEIGHT}"'
                f' width="{width}" height="{ROW_HEIGHT}" as="geometry" />'
            )
            lines.append("        </mxCell>")

            for column_index, (value, style) in enumerate(
                [
                    (key, cell_style(key=True)),
                    (name, cell_style()),
                    (ctype, cell_style()),
                ]
            ):
                x = sum(table["columns"][:column_index])
                lines.append(
                    f'        <mxCell id="{row}_c{column_index + 1}"'
                    f' value="{escape(value)}" style="{style}"'
                    f' vertex="1" parent="{row}">'
                )
                lines.append(
                    f'          <mxGeometry x="{x}" width="{table["columns"][column_index]}"'
                    f' height="{ROW_HEIGHT}" as="geometry" />'
                )
                lines.append("        </mxCell>")

    for relation in RELATIONS:
        source = relation["source"]
        target = relation["target"]
        exit_x, exit_y = relation["exit"]
        entry_x, entry_y = relation["entry"]
        lines.append(
            f'        <mxCell id="rel_{source}_{target}" value=""'
            ' style="edgeStyle=none;html=1;'
            'endArrow=ERmany;startArrow=ERone;strokeColor=#555555;'
            'strokeWidth=1.2;rounded=0;'
            f'exitX={exit_x};exitY={exit_y};entryX={entry_x};entryY={entry_y};'
            'exitDx=0;exitDy=0;entryDx=0;entryDy=0;" edge="1" parent="1"'
            f' source="tbl_{source}" target="tbl_{target}">'
        )
        lines.append('          <mxGeometry relative="1" as="geometry" />')
        lines.append("        </mxCell>")

    lines.extend(
        [
            '        <mxCell id="view" value="manga_ratings (VIEW)&#xa;manga_id · rating · reviews_count&#xa;rating = ROUND(AVG(reviews.rating), 2)"'
            ' style="rounded=1;whiteSpace=wrap;html=1;dashed=1;dashPattern=6 4;'
            'fillColor=#fffdf6;strokeColor=#777777;align=left;verticalAlign=middle;'
            'spacingLeft=10;spacingRight=10;fontSize=11;fontColor=#222222;"'
            ' vertex="1" parent="1">',
            '          <mxGeometry x="40" y="650" width="430" height="78" as="geometry" />',
            "        </mxCell>",
            '        <mxCell id="legend" value="PK — первичный ключ&#xa;FK — внешний ключ (ON DELETE CASCADE)&#xa;UQ — уникальная пара&#xa;1:N — воронья лапка"'
            ' style="text;html=1;strokeColor=none;fillColor=none;align=left;'
            'verticalAlign=top;whiteSpace=wrap;rounded=0;fontSize=11;fontColor=#444444;"'
            ' vertex="1" parent="1">',
            '          <mxGeometry x="760" y="690" width="350" height="80" as="geometry" />',
            "        </mxCell>",
            "      </root>",
            "    </mxGraphModel>",
            "  </diagram>",
            "</mxfile>",
        ]
    )
    return "\n".join(lines) + "\n"


if __name__ == "__main__":
    OUT.write_text(build(), encoding="utf-8")
    print(OUT)
