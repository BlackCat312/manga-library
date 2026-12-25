"""
Онлайн-библиотека манги «MANGA LIBRARY».

Flask-приложение предоставляет REST API, серверную отрисовку страниц,
аутентификацию по сессии или Bearer-токену, роли user/admin, а также
генерацию PDF-документов средствами ReportLab.

Запуск:
    pip install flask flask-cors reportlab
    python init_db.py
    python app.py
"""

import hashlib
import hmac
import html
import io
import math
import os
import re
import secrets
import sqlite3
from datetime import datetime, timedelta
from functools import wraps
from urllib.parse import urlparse

from flask import (
    Flask,
    Response,
    abort,
    g,
    jsonify,
    redirect,
    render_template,
    request,
    send_file,
    send_from_directory,
    session,
    url_for,
)
from flask_cors import CORS
from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer
from reportlab import __file__ as reportlab_file
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

# ---------------------------------------------------------------------------
# Конфигурация приложения
# ---------------------------------------------------------------------------

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
MOBILE_DIST = os.path.join(BASE_DIR, "mobile", "dist")
DB_PATH = os.environ.get("MANGA_DB_PATH", os.path.join(BASE_DIR, "library.db"))

app = Flask(__name__)
app.config["SECRET_KEY"] = os.environ.get(
    "MANGA_SECRET_KEY", "manga-library-development-secret-key-change-me"
)
app.config["SESSION_COOKIE_HTTPONLY"] = True
app.config["SESSION_COOKIE_SAMESITE"] = "Lax"
app.config["SESSION_COOKIE_SECURE"] = os.environ.get("MANGA_COOKIE_SECURE") == "1"
app.config["PERMANENT_SESSION_LIFETIME"] = timedelta(days=7)
app.config["MAX_CONTENT_LENGTH"] = 1024 * 1024  # 1 МБ на один запрос
app.json.ensure_ascii = False

# CORS нужен для возможности обращаться к API из отдельного клиента.
# По умолчанию разрешены только локальные origin фронтенда; для эксплуатации
# задайте MANGA_CORS_ORIGINS через запятую.
DEFAULT_CORS_ORIGINS = [
    "http://127.0.0.1:5000",
    "http://localhost:5000",
]
for _port in range(4173, 4223):
    DEFAULT_CORS_ORIGINS.append(f"http://127.0.0.1:{_port}")
    DEFAULT_CORS_ORIGINS.append(f"http://localhost:{_port}")

CORS_ORIGINS = [
    origin.strip()
    for origin in os.environ.get(
        "MANGA_CORS_ORIGINS",
        ",".join(DEFAULT_CORS_ORIGINS),
    ).split(",")
    if origin.strip()
]
CORS(
    app,
    resources={r"/api/*": {"origins": CORS_ORIGINS}},
    supports_credentials=True,
)

# Серверный подписанный токен. Он дополняет cookie-сессию и позволяет
# авторизоваться в API через заголовок Authorization: Bearer <token>.
token_serializer = URLSafeTimedSerializer(
    app.config["SECRET_KEY"], salt="manga-library-auth-token"
)

STATUS_LABELS = {
    "ongoing": "Выходит",
    "completed": "Завершено",
    "hiatus": "Приостановлено",
}
STATUS_VALUES = tuple(STATUS_LABELS)
PASSWORD_ITERATIONS = 120_000
TOKEN_MAX_AGE = 7 * 24 * 60 * 60  # 7 суток

# ---------------------------------------------------------------------------
# Работа с базой данных
# ---------------------------------------------------------------------------


def get_db() -> sqlite3.Connection:
    """Возвращает соединение SQLite, привязанное к текущему запросу."""
    if "db" not in g:
        connection = sqlite3.connect(DB_PATH)
        connection.row_factory = sqlite3.Row
        connection.execute("PRAGMA foreign_keys = ON")
        connection.execute("PRAGMA busy_timeout = 5000")
        g.db = connection
    return g.db


@app.teardown_appcontext
def close_db(exception=None) -> None:
    """Закрывает соединение после завершения обработки запроса."""
    connection = g.pop("db", None)
    if connection is not None:
        connection.close()


# ---------------------------------------------------------------------------
# Безопасность: хеширование паролей, сессии и токены
# ---------------------------------------------------------------------------


def hash_password(password: str) -> str:
    """Хеширует пароль через PBKDF2-HMAC-SHA256 со случайной солью.

    Формат хранения: pbkdf2_sha256$<итерации>$<соль>$<хеш>.
    Открытый пароль в базу данных не попадает.
    """
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        bytes.fromhex(salt),
        PASSWORD_ITERATIONS,
    ).hex()
    return f"pbkdf2_sha256${PASSWORD_ITERATIONS}${salt}${digest}"


def verify_password(password: str, stored: str) -> bool:
    """Проверяет пароль по сохранённому хешу, используя сравнение без утечки времени."""
    try:
        scheme, iterations_raw, salt, expected = stored.split("$", 3)
        if scheme != "pbkdf2_sha256":
            return False
        iterations = int(iterations_raw)
        actual = hashlib.pbkdf2_hmac(
            "sha256",
            password.encode("utf-8"),
            bytes.fromhex(salt),
            iterations,
        ).hex()
    except (ValueError, TypeError):
        return False
    return hmac.compare_digest(actual, expected)


def create_token(user_id: int) -> str:
    """Создаёт подписанный токен пользователя."""
    return token_serializer.dumps({"uid": user_id})


def get_current_user():
    """Возвращает пользователя из сессии или Bearer-токена либо None."""
    if "current_user" in g:
        return g.current_user

    user = None
    session_user_id = session.get("user_id")
    if session_user_id:
        row = get_db().execute(
            "SELECT id, username, email, role, created_at FROM users WHERE id = ?",
            (session_user_id,),
        ).fetchone()
        if row is not None:
            user = row
        else:
            session.clear()

    if user is None:
        header = request.headers.get("Authorization", "")
        if header.lower().startswith("bearer "):
            token = header[7:].strip()
            try:
                payload = token_serializer.loads(token, max_age=TOKEN_MAX_AGE)
                user_id = payload.get("uid") if isinstance(payload, dict) else None
                if isinstance(user_id, int):
                    user = get_db().execute(
                        "SELECT id, username, email, role, created_at FROM users WHERE id = ?",
                        (user_id,),
                    ).fetchone()
            except (BadSignature, SignatureExpired):
                user = None

    g.current_user = user
    return user


def _login_session(user) -> None:
    """Открывает постоянную cookie-сессию для пользователя."""
    session.clear()
    session["user_id"] = user["id"]
    session.permanent = True


def api_login_required(view):
    """Декоратор API: требует аутентификации, иначе возвращает 401."""

    @wraps(view)
    def wrapper(*args, **kwargs):
        if get_current_user() is None:
            return api_errors({"auth": "Требуется авторизация"}, 401)
        return view(*args, **kwargs)

    return wrapper


def api_admin_required(view):
    """Декоратор API: требует роль admin, иначе возвращает 401 или 403."""

    @wraps(view)
    def wrapper(*args, **kwargs):
        user = get_current_user()
        if user is None:
            return api_errors({"auth": "Требуется авторизация"}, 401)
        if user["role"] != "admin":
            return api_errors(
                {"role": "Недостаточно прав: требуется роль администратора"}, 403
            )
        return view(*args, **kwargs)

    return wrapper


# ---------------------------------------------------------------------------
# Вспомогательные функции API
# ---------------------------------------------------------------------------


def api_errors(errors, status: int = 400):
    """Возвращает ошибки в едином формате {"errors": {поле: сообщение}}."""
    if isinstance(errors, str):
        errors = {"error": errors}
    return jsonify({"errors": errors}), status


def request_data():
    """Читает JSON-тело (или данные формы) и проверяет, что это объект."""
    if request.is_json:
        data = request.get_json(silent=True)
    else:
        data = request.form.to_dict(flat=True) if request.form else None
    return data if isinstance(data, dict) else None


def to_int(value):
    """Преобразует значение в целое число, не принимая bool и дроби."""
    if isinstance(value, bool):
        return None
    if isinstance(value, int):
        return value
    if isinstance(value, float):
        return int(value) if value.is_integer() else None
    if isinstance(value, str) and re.fullmatch(r"[+-]?\d+", value.strip()):
        return int(value.strip())
    return None


def to_bool(value):
    """Разбирает логическое значение из JSON или строки."""
    if isinstance(value, bool):
        return value
    if value in (0, 1):
        return bool(value)
    if isinstance(value, str):
        lowered = value.strip().lower()
        if lowered in ("1", "true", "yes"):
            return True
        if lowered in ("0", "false", "no"):
            return False
    return None


def public_user(row) -> dict:
    """Отдаёт безопасное представление пользователя без хеша пароля."""
    return {
        "id": row["id"],
        "username": row["username"],
        "email": row["email"],
        "role": row["role"],
        "created_at": row["created_at"],
    }


def clean_text(value):
    """Возвращает строку без пробелов по краям или None, если это не строка."""
    if not isinstance(value, str):
        return None
    return value.strip()


def validate_manga_payload(data, existing=None):
    """Проверяет поля манги и возвращает (очищенные данные, ошибки).

    existing передаётся при обновлении: отсутствующие в запросе поля
    сохраняют прежние значения. Такой подход поддерживает как полный PUT,
    так и частичное обновление.
    """
    is_update = existing is not None
    errors = {}

    def value_of(key, default=None):
        if key in data:
            return data[key]
        if is_update:
            return existing[key]
        return default

    title = clean_text(value_of("title", ""))
    if title is None:
        errors["title"] = "Название должно быть строкой"
    elif not title:
        errors["title"] = "Введите название манги"
    elif len(title) > 200:
        errors["title"] = "Название не должно превышать 200 символов"

    author = clean_text(value_of("author", ""))
    if author is None:
        errors["author"] = "Автор должен быть строкой"
    elif not author:
        errors["author"] = "Укажите автора"
    elif len(author) > 150:
        errors["author"] = "Имя автора не должно превышать 150 символов"

    genre = clean_text(value_of("genre", ""))
    if genre is None:
        errors["genre"] = "Жанр должен быть строкой"
    elif not genre:
        errors["genre"] = "Укажите жанр"
    elif len(genre) > 80:
        errors["genre"] = "Жанр не должен превышать 80 символов"

    year_raw = value_of("year")
    year = to_int(year_raw)
    current_year = datetime.now().year
    max_year = current_year + 1
    if year is None:
        errors["year"] = "Год должен быть целым числом"
    elif year < 1900 or year > max_year:
        errors["year"] = f"Год должен быть в диапазоне 1900–{max_year}"

    status = value_of("status", "ongoing")
    if not isinstance(status, str) or status not in STATUS_VALUES:
        errors["status"] = "Допустимые статусы: ongoing, completed, hiatus"
        status = "ongoing"

    description = value_of("description", "")
    if description is None:
        description = ""
    if not isinstance(description, str):
        errors["description"] = "Описание должно быть строкой"
        description = ""
    else:
        description = description.strip()
        if len(description) > 3000:
            errors["description"] = "Описание не должно превышать 3000 символов"

    cover = value_of("cover_url", "")
    if cover is None:
        cover = ""
    if not isinstance(cover, str):
        errors["cover_url"] = "Ссылка на обложку должна быть строкой"
        cover = ""
    else:
        cover = cover.strip()
        if len(cover) > 500:
            errors["cover_url"] = "Ссылка на обложку не должна превышать 500 символов"
        elif cover:
            parsed = urlparse(cover)
            is_external = parsed.scheme in ("http", "https") and bool(parsed.netloc)
            is_local = cover.startswith("/") and not cover.startswith("//")
            if not is_external and not is_local:
                errors["cover_url"] = (
                    "Укажите путь, начинающийся с /, или адрес http(s)://"
                )

    if errors:
        return None, errors

    return (
        {
            "title": title,
            "author": author,
            "genre": genre,
            "year": year,
            "status": status,
            "description": description,
            "cover_url": cover,
        },
        {},
    )


MANGA_SELECT = """
    SELECT m.*,
           COALESCE(mr.rating, 0) AS rating,
           (SELECT COUNT(*) FROM chapters c WHERE c.manga_id = m.id) AS chapters_count,
           COALESCE(mr.reviews_count, 0) AS reviews_count
    FROM manga m
    LEFT JOIN manga_ratings mr ON mr.manga_id = m.id
"""


def serialize_manga(row) -> dict:
    """Преобразует строку manga в JSON-совместимый словарь."""
    result = dict(row)
    result["rating"] = round(float(result.get("rating") or 0), 2)
    result["chapters_count"] = int(result.get("chapters_count") or 0)
    result["reviews_count"] = int(result.get("reviews_count") or 0)
    result["status_label"] = STATUS_LABELS.get(result.get("status"), result.get("status"))
    return result


def fetch_manga(manga_id: int):
    """Возвращает одну мангу с вычисленными счётчиками или None."""
    return get_db().execute(
        MANGA_SELECT + " WHERE m.id = ?", (manga_id,)
    ).fetchone()


CHAPTER_CONTENT_ROOT = os.path.realpath(os.path.join(BASE_DIR, "static", "chapters"))


def chapter_content_path(content_url: str):
    """Возвращает безопасный путь к локальному тексту главы или None."""
    if not content_url or not isinstance(content_url, str):
        return None
    if not content_url.startswith("/static/chapters/"):
        return None
    relative = content_url[len("/static/chapters/"):].replace("\\", "/")
    candidate = os.path.realpath(os.path.join(CHAPTER_CONTENT_ROOT, relative))
    try:
        if os.path.commonpath([CHAPTER_CONTENT_ROOT, candidate]) != CHAPTER_CONTENT_ROOT:
            return None
    except ValueError:
        return None
    return candidate


def load_chapter_paragraphs(content_url: str):
    """Читает текст главы и возвращает список абзацев."""
    path = chapter_content_path(content_url)
    if not path or not os.path.isfile(path):
        return []
    try:
        with open(path, encoding="utf-8") as stream:
            raw = stream.read().replace("\r\n", "\n").replace("\r", "\n").strip()
    except OSError:
        return []
    return [
        paragraph.strip()
        for paragraph in re.split(r"\n\s*\n", raw)
        if paragraph.strip()
    ]


def reading_rows(user_id: int):
    """Возвращает элементы читательского списка с прогрессом."""
    rows = get_db().execute(
        """
        SELECT m.id AS manga_id, m.title, m.author, m.genre, m.year,
               m.cover_url, m.status, COALESCE(mr.rating, 0) AS rating,
               rd.last_chapter, rd.is_favorite, rd.updated_at,
               (SELECT COUNT(*) FROM chapters c WHERE c.manga_id = m.id) AS chapters_count,
               (SELECT COALESCE(MAX(c.chapter_number), 0) FROM chapters c
                 WHERE c.manga_id = m.id) AS max_chapter,
               (SELECT c.title FROM chapters c
                 WHERE c.manga_id = m.id AND c.chapter_number = rd.last_chapter
                 LIMIT 1) AS last_chapter_title
        FROM readings rd
        JOIN manga m ON m.id = rd.manga_id
        LEFT JOIN manga_ratings mr ON mr.manga_id = m.id
        WHERE rd.user_id = ?
        ORDER BY rd.updated_at DESC, rd.id DESC
        """,
        (user_id,),
    ).fetchall()

    items = []
    for row in rows:
        max_chapter = int(row["max_chapter"] or 0)
        last_chapter = int(row["last_chapter"] or 0)
        if max_chapter > 0:
            percent = min(100.0, round(last_chapter / max_chapter * 100, 1))
        else:
            percent = 0.0
        items.append(
            {
                "manga_id": row["manga_id"],
                "title": row["title"],
                "author": row["author"],
                "genre": row["genre"],
                "year": row["year"],
                "cover_url": row["cover_url"],
                "status": row["status"],
                "status_label": STATUS_LABELS.get(row["status"], row["status"]),
                "rating": round(float(row["rating"] or 0), 2),
                "last_chapter": last_chapter,
                "last_chapter_title": row["last_chapter_title"],
                "chapters_count": int(row["chapters_count"] or 0),
                "max_chapter": max_chapter,
                "progress_percent": percent,
                "is_completed": max_chapter > 0 and last_chapter >= max_chapter,
                "is_favorite": bool(row["is_favorite"]),
                "updated_at": row["updated_at"],
            }
        )
    return items


def reading_stats(items) -> dict:
    """Считает сводные показатели читательского списка."""
    total = len(items)
    favorites = sum(1 for item in items if item["is_favorite"])
    completed = sum(1 for item in items if item["is_completed"])
    in_progress = sum(
        1
        for item in items
        if not item["is_completed"] and item["last_chapter"] > 0
    )
    not_started = total - completed - in_progress
    average = round(
        sum(item["progress_percent"] for item in items) / total, 1
    ) if total else 0.0
    return {
        "total": total,
        "favorite_count": favorites,
        "completed_count": completed,
        "in_progress_count": in_progress,
        "not_started_count": not_started,
        "average_progress": average,
    }


# ---------------------------------------------------------------------------
# PDF: общие функции и шрифты с поддержкой кириллицы
# ---------------------------------------------------------------------------

_PDF_FONT_REGULAR = None
_PDF_FONT_BOLD = None


def _register_pdf_fonts() -> None:
    """Ищет и регистрирует TrueType-шрифт с кириллицей для ReportLab.

    Сначала используются шрифты из переменных окружения MANGA_PDF_FONT и
    MANGA_PDF_FONT_BOLD, затем системные Arial/DejaVu Sans/Vera.
    """
    global _PDF_FONT_REGULAR, _PDF_FONT_BOLD
    if _PDF_FONT_REGULAR is not None:
        return

    reportlab_fonts = os.path.join(os.path.dirname(reportlab_file), "fonts")
    candidates = [
        (
            os.environ.get("MANGA_PDF_FONT"),
            os.environ.get("MANGA_PDF_FONT_BOLD"),
        ),
        ("C:/Windows/Fonts/arial.ttf", "C:/Windows/Fonts/arialbd.ttf"),
        ("C:/Windows/Fonts/segoeui.ttf", "C:/Windows/Fonts/segoeuib.ttf"),
        (
            "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        ),
        (
            "/usr/share/fonts/dejavu/DejaVuSans.ttf",
            "/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf",
        ),
        ("/Library/Fonts/Arial.ttf", "/Library/Fonts/Arial Bold.ttf"),
        (
            "/System/Library/Fonts/Supplemental/Arial.ttf",
            "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
        ),
        (
            os.path.join(reportlab_fonts, "Vera.ttf"),
            os.path.join(reportlab_fonts, "VeraBd.ttf"),
        ),
    ]

    for regular_path, bold_path in candidates:
        if not regular_path or not os.path.isfile(regular_path):
            continue
        if not bold_path or not os.path.isfile(bold_path):
            bold_path = regular_path
        try:
            pdfmetrics.registerFont(TTFont("MangaLibrary", regular_path))
            pdfmetrics.registerFont(TTFont("MangaLibrary-Bold", bold_path))
        except Exception:
            # Повреждённый или несовместимый шрифт пропускаем и пробуем следующий.
            continue
        _PDF_FONT_REGULAR = "MangaLibrary"
        _PDF_FONT_BOLD = "MangaLibrary-Bold"
        return

    # Резервный вариант: стандартный шрифт ReportLab. Если в системе не найдено
    # ни одного TrueType-шрифта с кириллицей, кириллица в PDF может не отобразиться.
    _PDF_FONT_REGULAR = "Helvetica"
    _PDF_FONT_BOLD = "Helvetica-Bold"


def _pdf_styles():
    """Создаёт набор стилей документов PDF."""
    regular = _PDF_FONT_REGULAR
    bold = _PDF_FONT_BOLD
    styles = getSampleStyleSheet()

    return {
        "eyebrow": ParagraphStyle(
            "Eyebrow",
            parent=styles["Normal"],
            fontName=bold,
            fontSize=8.5,
            leading=10,
            textColor=colors.HexColor("#ff4238"),
            spaceAfter=2,
        ),
        "title": ParagraphStyle(
            "PdfTitle",
            parent=styles["Title"],
            fontName=bold,
            fontSize=25,
            leading=29,
            textColor=colors.HexColor("#0a0a0a"),
            alignment=TA_LEFT,
            spaceAfter=4,
        ),
        "lead": ParagraphStyle(
            "PdfLead",
            parent=styles["Normal"],
            fontName=regular,
            fontSize=9.5,
            leading=13,
            textColor=colors.HexColor("#333333"),
        ),
        "section": ParagraphStyle(
            "PdfSection",
            parent=styles["Heading2"],
            fontName=bold,
            fontSize=11,
            leading=14,
            textColor=colors.HexColor("#0a0a0a"),
            spaceBefore=8,
            spaceAfter=5,
        ),
        "table_head": ParagraphStyle(
            "PdfTableHead",
            parent=styles["Normal"],
            fontName=bold,
            fontSize=8.5,
            leading=10,
            textColor=colors.HexColor("#f1ebde"),
            alignment=TA_LEFT,
        ),
        "cell": ParagraphStyle(
            "PdfCell",
            parent=styles["Normal"],
            fontName=regular,
            fontSize=8.5,
            leading=10.5,
            textColor=colors.HexColor("#0a0a0a"),
        ),
        "cell_center": ParagraphStyle(
            "PdfCellCenter",
            parent=styles["Normal"],
            fontName=regular,
            fontSize=8.5,
            leading=10.5,
            textColor=colors.HexColor("#0a0a0a"),
            alignment=TA_CENTER,
        ),
        "stat_value": ParagraphStyle(
            "PdfStatValue",
            parent=styles["Normal"],
            fontName=bold,
            fontSize=19,
            leading=21,
            textColor=colors.HexColor("#ff4238"),
            alignment=TA_CENTER,
        ),
        "stat_label": ParagraphStyle(
            "PdfStatLabel",
            parent=styles["Normal"],
            fontName=regular,
            fontSize=7.5,
            leading=9,
            textColor=colors.HexColor("#e8e8e8"),
            alignment=TA_CENTER,
        ),
    }


def _draw_pdf_header_footer(canvas, doc, document_label: str) -> None:
    """Рисует верхний колонтитул и нижний колонтитул на каждой странице."""
    regular = _PDF_FONT_REGULAR
    bold = _PDF_FONT_BOLD
    width, height = A4
    canvas.saveState()

    # Верхняя чёрная полоса с красной маркировкой.
    canvas.setFillColor(colors.HexColor("#0a0a0a"))
    canvas.rect(0, height - 12 * mm, width, 12 * mm, fill=1, stroke=0)
    canvas.setFillColor(colors.HexColor("#ff4238"))
    canvas.setFont(bold, 8)
    canvas.drawString(15 * mm, height - 7.6 * mm, "MANGA LIBRARY // ONLINE")
    canvas.setFillColor(colors.HexColor("#ffffff"))
    canvas.setFont(regular, 7)
    canvas.drawRightString(width - 15 * mm, height - 7.6 * mm, document_label)

    canvas.setStrokeColor(colors.HexColor("#ff4238"))
    canvas.setLineWidth(0.7)
    canvas.line(15 * mm, 14 * mm, width - 15 * mm, 14 * mm)

    canvas.setFillColor(colors.HexColor("#555555"))
    canvas.setFont(regular, 7)
    canvas.drawString(
        15 * mm,
        9.4 * mm,
        "Онлайн-библиотека манги • library.db",
    )
    canvas.drawRightString(
        width - 15 * mm,
        9.4 * mm,
        f"Страница {doc.page}",
    )
    canvas.restoreState()


def _pdf_table_style(header_bg: str = "#0a0a0a") -> TableStyle:
    """Базовый стиль таблиц PDF в духе брейккор-верстки."""
    return TableStyle(
        [
            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor(header_bg)),
            ("TEXTCOLOR", (0, 0), (-1, 0), colors.HexColor("#f1ebde")),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("GRID", (0, 0), (-1, -1), 0.35, colors.HexColor("#bdbdbd")),
            ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f3ede0")]),
            ("LEFTPADDING", (0, 0), (-1, -1), 4),
            ("RIGHTPADDING", (0, 0), (-1, -1), 4),
            ("TOPPADDING", (0, 0), (-1, -1), 4),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ]
    )


def _make_stat_strip(values, styles) -> Table:
    """Формирует декоративную строку из показателей для PDF."""
    numbers = [Paragraph(value, styles["stat_value"]) for value, _ in values]
    labels = [Paragraph(label, styles["stat_label"]) for _, label in values]
    table = Table([numbers, labels], colWidths=[180 / len(values) * mm] * len(values))
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#0a0a0a")),
                ("LINEBELOW", (0, 1), (-1, 1), 1.2, colors.HexColor("#ff4238")),
                ("TOPPADDING", (0, 0), (-1, 0), 7),
                ("BOTTOMPADDING", (0, 0), (-1, 0), 1),
                ("TOPPADDING", (0, 1), (-1, 1), 1),
                ("BOTTOMPADDING", (0, 1), (-1, 1), 7),
                ("LEFTPADDING", (0, 0), (-1, -1), 3),
                ("RIGHTPADDING", (0, 0), (-1, -1), 3),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
            ]
        )
    )
    return table


def build_catalog_pdf() -> bytes:
    """Генерирует PDF-каталог всех манги с сортировкой по жанру."""
    _register_pdf_fonts()
    styles = _pdf_styles()
    db = get_db()

    rows = db.execute(
        """
        SELECT title, author, genre, year
        FROM manga
        ORDER BY genre COLLATE NOCASE, year DESC, title COLLATE NOCASE
        """
    ).fetchall()
    summary = db.execute(
        """
        SELECT COUNT(*) AS total_manga,
               COUNT(DISTINCT m.author) AS authors_count,
               COUNT(DISTINCT m.genre) AS genres_count,
               ROUND(AVG(COALESCE(mr.rating, 0)), 2) AS avg_rating
        FROM manga m
        LEFT JOIN manga_ratings mr ON mr.manga_id = m.id
        """
    ).fetchone()

    buffer = io.BytesIO()
    document = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=15 * mm,
        rightMargin=15 * mm,
        topMargin=22 * mm,
        bottomMargin=19 * mm,
        title="Тираж — MANGA LIBRARY",
        author="MANGA LIBRARY",
        subject="Печатный каталог онлайн-библиотеки манги",
    )

    story = [
        Paragraph("PDF-КАТАЛОГ / ТИРАЖ", styles["eyebrow"]),
        Paragraph("Тираж", styles["title"]),
        Paragraph(
            "Полный перечень тайтлов онлайн-библиотеки манги. "
            "Записи упорядочены по жанру, году выпуска и названию.",
            styles["lead"],
        ),
        Spacer(1, 5 * mm),
    ]

    total = int(summary["total_manga"] or 0)
    avg_rating = summary["avg_rating"] or 0
    story.append(
        _make_stat_strip(
            [
                (str(total), "ТАЙТЛОВ"),
                (str(summary["authors_count"] or 0), "АВТОРОВ"),
                (str(summary["genres_count"] or 0), "ЖАНРОВ"),
                (f"{float(avg_rating):.2f}", "СРЕДНИЙ РЕЙТИНГ"),
            ],
            styles,
        )
    )
    story.append(Spacer(1, 6 * mm))
    story.append(Paragraph("ТАБЛИЦА 1 — КАТАЛОГ МАНГИ", styles["section"]))

    table_data = [
        [
            Paragraph("№", styles["table_head"]),
            Paragraph("НАЗВАНИЕ", styles["table_head"]),
            Paragraph("АВТОР", styles["table_head"]),
            Paragraph("ЖАНР", styles["table_head"]),
            Paragraph("ГОД", styles["table_head"]),
        ]
    ]
    for index, row in enumerate(rows, start=1):
        table_data.append(
            [
                Paragraph(str(index), styles["cell_center"]),
                Paragraph(html.escape(str(row["title"])), styles["cell"]),
                Paragraph(html.escape(str(row["author"])), styles["cell"]),
                Paragraph(html.escape(str(row["genre"])), styles["cell"]),
                Paragraph(str(row["year"]), styles["cell_center"]),
            ]
        )

    table = Table(
        table_data,
        colWidths=[10 * mm, 62 * mm, 43 * mm, 40 * mm, 25 * mm],
        repeatRows=1,
    )
    table.setStyle(_pdf_table_style())
    story.append(table)

    story.append(Spacer(1, 4 * mm))
    story.append(
        Paragraph(
            "Источник: library.db. Документ сформирован автоматически "
            "средствами ReportLab.",
            styles["lead"],
        )
    )

    page_callback = lambda canvas, doc: _draw_pdf_header_footer(
        canvas, doc, "CATALOG / PDF"
    )
    document.build(story, onFirstPage=page_callback, onLaterPages=page_callback)
    return buffer.getvalue()


def build_reading_sheet_pdf(user, items) -> bytes:
    """Генерирует PDF «Лист читателя» с прогрессом и статистикой."""
    _register_pdf_fonts()
    styles = _pdf_styles()
    stats = reading_stats(items)

    buffer = io.BytesIO()
    document = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=15 * mm,
        rightMargin=15 * mm,
        topMargin=22 * mm,
        bottomMargin=19 * mm,
        title=f"Лист читателя — {user['username']}",
        author="MANGA LIBRARY",
        subject="Читательский прогресс",
    )

    story = [
        Paragraph("DOCUMENT 02 / READER SHEET", styles["eyebrow"]),
        Paragraph("Лист читателя", styles["title"]),
        Paragraph(
            f"Пользователь: <b>{html.escape(user['username'])}</b> · "
            f"{html.escape(user['email'])} · роль: {html.escape(user['role'])}",
            styles["lead"],
        ),
        Paragraph(
            f"Дата формирования: {datetime.now().strftime('%d.%m.%Y')}",
            styles["lead"],
        ),
        Spacer(1, 5 * mm),
    ]

    story.append(
        _make_stat_strip(
            [
                (str(stats["total"]), "В СПИСКЕ"),
                (str(stats["favorite_count"]), "ИЗБРАННЫХ"),
                (str(stats["completed_count"]), "ЗАВЕРШЕНО"),
                (f"{stats['average_progress']:.0f}%", "СРЕДНИЙ ПРОГРЕСС"),
            ],
            styles,
        )
    )
    story.append(Spacer(1, 6 * mm))
    story.append(Paragraph("ТАБЛИЦА 1 — ПРОГРЕСС ЧТЕНИЯ", styles["section"]))

    if items:
        table_data = [
            [
                Paragraph("№", styles["table_head"]),
                Paragraph("НАЗВАНИЕ", styles["table_head"]),
                Paragraph("АВТОР", styles["table_head"]),
                Paragraph("ГЛАВА", styles["table_head"]),
                Paragraph("ПРОГРЕСС", styles["table_head"]),
                Paragraph("ИЗБР.", styles["table_head"]),
            ]
        ]
        for index, item in enumerate(items, start=1):
            table_data.append(
                [
                    Paragraph(str(index), styles["cell_center"]),
                    Paragraph(html.escape(item["title"]), styles["cell"]),
                    Paragraph(html.escape(item["author"]), styles["cell"]),
                    Paragraph(
                        f"{item['last_chapter']} / {item['max_chapter']}",
                        styles["cell_center"],
                    ),
                    Paragraph(f"{item['progress_percent']:.0f}%", styles["cell_center"]),
                    Paragraph("да" if item["is_favorite"] else "нет", styles["cell_center"]),
                ]
            )

        table = Table(
            table_data,
            colWidths=[8 * mm, 52 * mm, 40 * mm, 25 * mm, 35 * mm, 20 * mm],
            repeatRows=1,
        )
        table.setStyle(_pdf_table_style())
        story.append(table)
    else:
        story.append(
            Paragraph(
                "Список читаемого пока пуст. Добавьте тайтлы из каталога, "
                "чтобы отслеживать прогресс.",
                styles["lead"],
            )
        )

    story.append(Spacer(1, 4 * mm))
    story.append(
        Paragraph(
            "Прогресс рассчитывается как отношение последней прочитанной главы "
            "к общему числу глав тайтла и ограничен значением 100%.",
            styles["lead"],
        )
    )

    page_callback = lambda canvas, doc: _draw_pdf_header_footer(
        canvas, doc, "READER SHEET / PDF"
    )
    document.build(story, onFirstPage=page_callback, onLaterPages=page_callback)
    return buffer.getvalue()


# ---------------------------------------------------------------------------
# Обложки: динамические SVG-файлы для демонстрационных записей
# ---------------------------------------------------------------------------


def _wrap_cover_title(title: str, width: int = 15):
    """Разбивает длинное название на строки для SVG-обложки."""
    words = title.split()
    lines = []
    current = ""
    for word in words:
        candidate = f"{current} {word}".strip()
        if len(candidate) <= width:
            current = candidate
        else:
            if current:
                lines.append(current)
            current = word
    if current:
        lines.append(current)
    return lines[:4]


@app.route("/cover/<int:manga_id>.svg")
def cover_svg(manga_id: int):
    """Создаёт брейккор-обложку по данным манги в виде SVG."""
    row = get_db().execute(
        """
        SELECT m.id, m.title, m.author, m.genre,
               COALESCE(mr.rating, 0) AS rating
        FROM manga m
        LEFT JOIN manga_ratings mr ON mr.manga_id = m.id
        WHERE m.id = ?
        """,
        (manga_id,),
    ).fetchone()
    if row is None:
        abort(404)

    palettes = [
        ("#ff4238", "#61d7e4"),
        ("#61d7e4", "#ff2e9a"),
        ("#ff2e9a", "#e7d7a2"),
        ("#e7d7a2", "#ff4238"),
    ]
    primary, secondary = palettes[int(row["id"]) % len(palettes)]
    title_lines = _wrap_cover_title(str(row["title"]))
    author = html.escape(str(row["author"]))
    genre = html.escape(str(row["genre"]))
    rating = float(row["rating"] or 0)
    number = f"{int(row['id']):02d}"

    title_svg = []
    for index, line in enumerate(title_lines):
        y = 255 + index * 42
        title_svg.append(
            f'<text x="30" y="{y}" fill="{secondary}" opacity=".55" '
            f'font-size="34" font-weight="700" font-family="Courier New, monospace">'
            f"{html.escape(line)}</text>"
        )
        title_svg.append(
            f'<text x="26" y="{y}" fill="#f5fff2" '
            f'font-size="34" font-weight="700" font-family="Courier New, monospace">'
            f"{html.escape(line)}</text>"
        )

    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" width="420" height="600" viewBox="0 0 420 600" role="img" aria-labelledby="coverTitle coverDesc">
  <title id="coverTitle">Обложка: {html.escape(str(row['title']))}</title>
  <desc id="coverDesc">Демонстрационная обложка манги {html.escape(str(row['title']))}, автор {author}, жанр {genre}.</desc>
  <defs>
    <pattern id="scanlines" width="4" height="4" patternUnits="userSpaceOnUse">
      <rect width="4" height="2" fill="#000000" opacity=".28"/>
    </pattern>
    <linearGradient id="shade" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#101010"/>
      <stop offset="1" stop-color="#050505"/>
    </linearGradient>
  </defs>
  <rect width="420" height="600" fill="url(#shade)"/>
  <rect x="12" y="12" width="396" height="576" fill="none" stroke="{primary}" stroke-width="3"/>
  <rect x="150" y="0" width="80" height="24" fill="{secondary}" opacity=".85"/>
  <rect x="0" y="446" width="420" height="6" fill="{secondary}"/>
  <rect x="0" y="455" width="300" height="2" fill="{primary}"/>
  <rect x="0" y="0" width="420" height="600" fill="url(#scanlines)"/>
  <text x="26" y="58" fill="{primary}" font-size="15" font-weight="700" letter-spacing="3" font-family="Courier New, monospace">MANGA LIBRARY</text>
  <text x="388" y="58" fill="#8a8a8a" font-size="13" text-anchor="end" font-family="Courier New, monospace">#{number}</text>
  <text x="390" y="212" fill="{primary}" opacity=".18" font-size="205" font-weight="700" text-anchor="end" font-family="Courier New, monospace">{number}</text>
  {''.join(title_svg)}
  <text x="27" y="410" fill="#9dff9d" font-size="13" letter-spacing="2" font-family="Courier New, monospace">// {author[:30]}</text>
  <text x="27" y="435" fill="#bdbdbd" font-size="11" letter-spacing="1" font-family="Courier New, monospace">{genre[:42]}</text>
  <text x="27" y="492" fill="{primary}" font-size="14" letter-spacing="2" font-family="Courier New, monospace">RATING</text>
  <text x="27" y="532" fill="#ffffff" font-size="38" font-weight="700" font-family="Courier New, monospace">{rating:.1f}<tspan font-size="16" fill="#8a8a8a"> / 5</tspan></text>
  <text x="395" y="552" fill="{secondary}" font-size="11" text-anchor="end" letter-spacing="2" font-family="Courier New, monospace">BREAKCORE EDITION</text>
  <rect x="14" y="570" width="110" height="4" fill="{primary}"/>
  <rect x="130" y="570" width="42" height="4" fill="{secondary}"/>
</svg>"""
    response = Response(svg, mimetype="image/svg+xml")
    # Обложка содержит текущий рейтинг, поэтому не кешируем её надолго:
    # после нового отзыва пользователь сразу увидит актуальное значение.
    response.headers["Cache-Control"] = "no-cache, max-age=0"
    return response


# ---------------------------------------------------------------------------
# Страницы интерфейса
# ---------------------------------------------------------------------------


def safe_next(target):
    """Проверяет, что адрес возврата является локальным путём."""
    if not target or not isinstance(target, str):
        return None
    if not target.startswith("/") or target.startswith("//"):
        return None
    return target


@app.context_processor
def inject_current_user():
    """Передаёт текущего пользователя во все шаблоны."""
    return {"current_user": get_current_user()}


@app.after_request
def add_security_headers(response):
    """Добавляет базовые защитные HTTP-заголовки."""
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    return response


@app.route("/")
def index_page():
    """Главная страница: каталог, поиск, фильтр и пагинация."""
    return render_template("index.html", active_page="catalog")


@app.get("/mobile")
@app.get("/mobile/")
def mobile_page():
    """Отдаёт собранную Expo Web-версию мобильного приложения."""
    if not os.path.isfile(os.path.join(MOBILE_DIST, "index.html")):
        abort(404)
    response = send_from_directory(MOBILE_DIST, "index.html")
    response.headers["Cache-Control"] = "no-store"
    return response


@app.get("/_expo/<path:filename>")
def mobile_expo(filename: str):
    """Статика Expo Web-сборки (JS, ассеты)."""
    return send_from_directory(os.path.join(MOBILE_DIST, "_expo"), filename)


@app.get("/assets/<path:filename>")
def mobile_assets(filename: str):
    """Иконки и ассеты React Navigation из Expo Web-сборки."""
    return send_from_directory(os.path.join(MOBILE_DIST, "assets"), filename)


@app.get("/favicon.ico")
def mobile_favicon():
    return send_from_directory(MOBILE_DIST, "favicon.ico")


@app.get("/metadata.json")
def mobile_metadata():
    return send_from_directory(MOBILE_DIST, "metadata.json")


@app.route("/manga/<int:manga_id>")
def manga_page(manga_id: int):
    """Страница отдельного тайтла."""
    if fetch_manga(manga_id) is None:
        abort(404)
    return render_template(
        "manga.html", active_page="manga", manga_id=manga_id
    )


@app.route("/read/<int:chapter_id>")
def reader_page(chapter_id: int):
    """Страница чтения главы; требуется вход для сохранения прогресса."""
    if get_current_user() is None:
        return redirect(url_for("login_page", next=request.path))

    db = get_db()
    chapter = db.execute(
        """
        SELECT c.id, c.manga_id, c.chapter_number, c.title, c.pages_count,
               c.content_url, m.title AS manga_title, m.author AS manga_author,
               m.cover_url
        FROM chapters c
        JOIN manga m ON m.id = c.manga_id
        WHERE c.id = ?
        """,
        (chapter_id,),
    ).fetchone()
    if chapter is None:
        abort(404)

    chapter = dict(chapter)
    manga_id = int(chapter["manga_id"])
    chapter_count = db.execute(
        "SELECT COUNT(*) FROM chapters WHERE manga_id = ?", (manga_id,)
    ).fetchone()[0]
    previous_chapter = db.execute(
        """
        SELECT id, chapter_number, title
        FROM chapters
        WHERE manga_id = ? AND chapter_number < ?
        ORDER BY chapter_number DESC
        LIMIT 1
        """,
        (manga_id, chapter["chapter_number"]),
    ).fetchone()
    next_chapter = db.execute(
        """
        SELECT id, chapter_number, title
        FROM chapters
        WHERE manga_id = ? AND chapter_number > ?
        ORDER BY chapter_number ASC
        LIMIT 1
        """,
        (manga_id, chapter["chapter_number"]),
    ).fetchone()

    paragraphs = load_chapter_paragraphs(chapter.get("content_url") or "")
    word_count = sum(len(paragraph.split()) for paragraph in paragraphs)
    reading_minutes = max(1, round(word_count / 180)) if word_count else 0

    return render_template(
        "reader.html",
        active_page="reader",
        chapter=chapter,
        paragraphs=paragraphs,
        word_count=word_count,
        reading_minutes=reading_minutes,
        chapter_count=chapter_count,
        previous_chapter=previous_chapter,
        next_chapter=next_chapter,
    )


@app.route("/read/manga/<int:manga_id>/<int:chapter_number>")
def reader_page_by_number(manga_id: int, chapter_number: int):
    """Переадресует к главе по номеру внутри тайтла."""
    chapter = get_db().execute(
        "SELECT id FROM chapters WHERE manga_id = ? AND chapter_number = ?",
        (manga_id, chapter_number),
    ).fetchone()
    if chapter is None:
        abort(404)
    return redirect(url_for("reader_page", chapter_id=chapter["id"]))


@app.route("/login")
def login_page():
    """Страница входа."""
    user = get_current_user()
    if user is not None:
        target = safe_next(request.args.get("next"))
        return redirect(target or url_for("profile_page"))
    return render_template("login.html", active_page="login")


@app.route("/register")
def register_page():
    """Страница регистрации."""
    if get_current_user() is not None:
        return redirect(url_for("profile_page"))
    return render_template("register.html", active_page="register")


@app.route("/profile")
def profile_page():
    """Личный кабинет; требуется вход."""
    if get_current_user() is None:
        return redirect(url_for("login_page", next=request.path))
    return render_template("profile.html", active_page="profile")


@app.route("/admin")
def admin_page():
    """Панель администратора; доступна только роли admin."""
    user = get_current_user()
    if user is None:
        return redirect(url_for("login_page", next=request.path))
    if user["role"] != "admin":
        abort(403)
    return render_template("admin.html", active_page="admin")


# ---------------------------------------------------------------------------
# Аутентификация API
# ---------------------------------------------------------------------------


@app.post("/api/register")
def api_register():
    """Регистрирует нового читателя и открывает сессию."""
    data = request_data()
    if data is None:
        return api_errors({"json": "Ожидается корректный JSON-объект"}, 400)

    errors = {}
    username = clean_text(data.get("username"))
    if username is None:
        errors["username"] = "Логин должен быть строкой"
    elif not username:
        errors["username"] = "Введите логин"
    elif len(username) < 3 or len(username) > 32:
        errors["username"] = "Логин должен содержать от 3 до 32 символов"
    elif not re.fullmatch(r"[\w-]+", username, flags=re.UNICODE):
        errors["username"] = "Логин может содержать буквы, цифры, дефис и подчёркивание"

    email = clean_text(data.get("email"))
    if email is None:
        errors["email"] = "Email должен быть строкой"
    elif not email:
        errors["email"] = "Введите email"
    elif len(email) > 254:
        errors["email"] = "Email слишком длинный"
    elif not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]{2,}", email):
        errors["email"] = "Введите корректный email"
    else:
        email = email.lower()

    password = data.get("password")
    if not isinstance(password, str) or not password:
        errors["password"] = "Введите пароль"
    elif len(password) < 6:
        errors["password"] = "Пароль должен содержать минимум 6 символов"
    elif len(password) > 128:
        errors["password"] = "Пароль не должен превышать 128 символов"

    if not errors:
        db = get_db()
        if db.execute(
            "SELECT 1 FROM users WHERE LOWER(username) = LOWER(?)", (username,)
        ).fetchone():
            errors["username"] = "Такой логин уже занят"
        if db.execute(
            "SELECT 1 FROM users WHERE LOWER(email) = LOWER(?)", (email,)
        ).fetchone():
            errors["email"] = "Пользователь с таким email уже зарегистрирован"

    if errors:
        return api_errors(errors, 400)

    try:
        cursor = get_db().execute(
            "INSERT INTO users (username, email, password_hash, role) VALUES (?, ?, ?, 'user')",
            (username, email, hash_password(password)),
        )
        user_id = cursor.lastrowid
        get_db().commit()
    except sqlite3.IntegrityError:
        get_db().rollback()
        return api_errors(
            {"username": "Логин или email уже используются"}, 400
        )

    user = get_db().execute(
        "SELECT id, username, email, role, created_at FROM users WHERE id = ?",
        (user_id,),
    ).fetchone()
    _login_session(user)
    return (
        jsonify(
            {
                "message": "Регистрация выполнена",
                "user": public_user(user),
                "token": create_token(user["id"]),
            }
        ),
        201,
    )


@app.post("/api/login")
def api_login():
    """Проверяет логин и пароль, открывает сессию и выдаёт токен."""
    data = request_data()
    if data is None:
        return api_errors({"json": "Ожидается корректный JSON-объект"}, 400)

    identifier = data.get("username", data.get("login", data.get("email")))
    password = data.get("password")
    errors = {}
    if identifier is None or (isinstance(identifier, str) and not identifier.strip()):
        errors["username"] = "Введите логин или email"
    elif not isinstance(identifier, str):
        errors["username"] = "Логин должен быть строкой"
    if not isinstance(password, str) or not password:
        errors["password"] = "Введите пароль"
    if errors:
        return api_errors(errors, 400)

    identifier = identifier.strip()
    user = get_db().execute(
        """
        SELECT id, username, email, password_hash, role, created_at
        FROM users
        WHERE LOWER(username) = LOWER(?) OR LOWER(email) = LOWER(?)
        LIMIT 1
        """,
        (identifier, identifier),
    ).fetchone()
    if user is None or not verify_password(password, user["password_hash"]):
        return api_errors({"password": "Неверный логин или пароль"}, 401)

    _login_session(user)
    return jsonify(
        {
            "message": "Вход выполнен",
            "user": public_user(user),
            "token": create_token(user["id"]),
        }
    )


@app.post("/api/logout")
def api_logout():
    """Закрывает текущую cookie-сессию."""
    session.clear()
    return jsonify({"message": "Вы вышли из аккаунта"})


@app.get("/api/me")
@api_login_required
def api_me():
    """Возвращает данные текущего пользователя."""
    return jsonify({"user": public_user(get_current_user())})


# ---------------------------------------------------------------------------
# API каталога манги
# ---------------------------------------------------------------------------


@app.get("/api/manga")
def api_manga_list():
    """Каталог с поиском, фильтром по жанру и пагинацией."""
    q = request.args.get("q", "").strip()
    genre = request.args.get("genre", "").strip()
    page_raw = request.args.get("page", "1")
    per_page_raw = request.args.get("per_page", "12")

    errors = {}
    if len(q) > 100:
        errors["q"] = "Поисковая строка не должна превышать 100 символов"
    if len(genre) > 80:
        errors["genre"] = "Жанр не должен превышать 80 символов"
    page = to_int(page_raw)
    per_page = to_int(per_page_raw)
    if page is None or page < 1:
        errors["page"] = "page должно быть целым числом не меньше 1"
    if per_page is None or per_page < 1 or per_page > 100:
        errors["per_page"] = "per_page должно быть целым числом от 1 до 100"
    if errors:
        return api_errors(errors, 400)

    where = []
    params = []
    if q:
        where.append("(m.title LIKE ? OR m.author LIKE ?)")
        params.extend([f"%{q}%", f"%{q}%"])
    if genre:
        where.append("m.genre = ?")
        params.append(genre)
    where_sql = f"WHERE {' AND '.join(where)}" if where else ""

    db = get_db()
    total = db.execute(
        f"SELECT COUNT(*) AS count FROM manga m {where_sql}", params
    ).fetchone()["count"]
    pages = math.ceil(total / per_page) if total else 0
    offset = (page - 1) * per_page

    rows = db.execute(
        MANGA_SELECT
        + f"""
        {where_sql}
        ORDER BY COALESCE(mr.rating, 0) DESC, m.title COLLATE NOCASE ASC
        LIMIT ? OFFSET ?
        """,
        params + [per_page, offset],
    ).fetchall()

    genres = [
        row["genre"]
        for row in db.execute(
            "SELECT DISTINCT genre FROM manga ORDER BY genre COLLATE NOCASE"
        ).fetchall()
    ]

    return jsonify(
        {
            "items": [serialize_manga(row) for row in rows],
            "total": int(total),
            "page": page,
            "per_page": per_page,
            "pages": pages,
            "genres": genres,
        }
    )


@app.get("/api/manga/<int:manga_id>")
def api_manga_detail(manga_id: int):
    """Возвращает тайтл вместе с главами и отзывами."""
    row = fetch_manga(manga_id)
    if row is None:
        return api_errors({"manga": "Манга не найдена"}, 404)

    db = get_db()
    chapters = db.execute(
        """
        SELECT id, manga_id, chapter_number, title, pages_count, content_url
        FROM chapters
        WHERE manga_id = ?
        ORDER BY chapter_number ASC
        """,
        (manga_id,),
    ).fetchall()
    reviews = db.execute(
        """
        SELECT r.id, r.user_id, u.username, r.manga_id, r.rating, r.text, r.created_at
        FROM reviews r
        JOIN users u ON u.id = r.user_id
        WHERE r.manga_id = ?
        ORDER BY r.created_at DESC, r.id DESC
        """,
        (manga_id,),
    ).fetchall()
    average = db.execute(
        "SELECT ROUND(AVG(rating), 2) AS average_rating, COUNT(*) AS count "
        "FROM reviews WHERE manga_id = ?",
        (manga_id,),
    ).fetchone()
    average_rating = (
        float(average["average_rating"])
        if average["average_rating"] is not None
        else round(float(row["rating"] or 0), 2)
    )

    return jsonify(
        {
            "manga": serialize_manga(row),
            "chapters": [dict(chapter) for chapter in chapters],
            "reviews": [dict(review) for review in reviews],
            "average_rating": average_rating,
            "reviews_count": int(average["count"] or 0),
        }
    )


@app.get("/api/chapters/<int:chapter_id>")
@api_login_required
def api_chapter_detail(chapter_id: int):
    """Возвращает главу с текстом для мобильного читателя."""
    db = get_db()
    chapter = db.execute(
        """
        SELECT c.id, c.manga_id, c.chapter_number, c.title, c.pages_count,
               c.content_url, m.title AS manga_title, m.author AS manga_author,
               m.cover_url
        FROM chapters c
        JOIN manga m ON m.id = c.manga_id
        WHERE c.id = ?
        """,
        (chapter_id,),
    ).fetchone()
    if chapter is None:
        return api_errors({"chapter": "Глава не найдена"}, 404)

    chapter = dict(chapter)
    manga_id = int(chapter["manga_id"])
    chapter_count = db.execute(
        "SELECT COUNT(*) FROM chapters WHERE manga_id = ?", (manga_id,)
    ).fetchone()[0]
    previous_chapter = db.execute(
        """
        SELECT id, chapter_number, title
        FROM chapters
        WHERE manga_id = ? AND chapter_number < ?
        ORDER BY chapter_number DESC
        LIMIT 1
        """,
        (manga_id, chapter["chapter_number"]),
    ).fetchone()
    next_chapter = db.execute(
        """
        SELECT id, chapter_number, title
        FROM chapters
        WHERE manga_id = ? AND chapter_number > ?
        ORDER BY chapter_number ASC
        LIMIT 1
        """,
        (manga_id, chapter["chapter_number"]),
    ).fetchone()

    paragraphs = load_chapter_paragraphs(chapter.get("content_url") or "")
    word_count = sum(len(paragraph.split()) for paragraph in paragraphs)

    return jsonify(
        {
            "chapter": chapter,
            "paragraphs": paragraphs,
            "word_count": word_count,
            "reading_minutes": max(1, round(word_count / 180)) if word_count else 0,
            "chapter_count": int(chapter_count or 0),
            "previous_chapter": dict(previous_chapter) if previous_chapter else None,
            "next_chapter": dict(next_chapter) if next_chapter else None,
        }
    )


@app.post("/api/manga")
@api_admin_required
def api_manga_create():
    """Создаёт мангу; доступно только администратору."""
    data = request_data()
    if data is None:
        return api_errors({"json": "Ожидается корректный JSON-объект"}, 400)

    cleaned, errors = validate_manga_payload(data)
    if errors:
        return api_errors(errors, 400)

    db = get_db()
    try:
        cursor = db.execute(
            """
            INSERT INTO manga
                (title, author, genre, year, description, cover_url, status)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                cleaned["title"],
                cleaned["author"],
                cleaned["genre"],
                cleaned["year"],
                cleaned["description"],
                cleaned["cover_url"],
                cleaned["status"],
            ),
        )
        manga_id = cursor.lastrowid
        if not cleaned["cover_url"]:
            db.execute(
                "UPDATE manga SET cover_url = ? WHERE id = ?",
                (f"/cover/{manga_id}.svg", manga_id),
            )
        db.commit()
    except sqlite3.DatabaseError:
        db.rollback()
        return api_errors({"database": "Не удалось сохранить мангу"}, 400)

    return (
        jsonify(
            {
                "message": "Манга добавлена",
                "manga": serialize_manga(fetch_manga(manga_id)),
            }
        ),
        201,
    )


@app.put("/api/manga/<int:manga_id>")
@api_admin_required
def api_manga_update(manga_id: int):
    """Обновляет мангу; доступно только администратору."""
    existing = fetch_manga(manga_id)
    if existing is None:
        return api_errors({"manga": "Манга не найдена"}, 404)

    data = request_data()
    if data is None:
        return api_errors({"json": "Ожидается корректный JSON-объект"}, 400)
    cleaned, errors = validate_manga_payload(data, existing=existing)
    if errors:
        return api_errors(errors, 400)

    db = get_db()
    try:
        db.execute(
            """
            UPDATE manga
            SET title = ?, author = ?, genre = ?, year = ?, description = ?,
                cover_url = ?, status = ?
            WHERE id = ?
            """,
            (
                cleaned["title"],
                cleaned["author"],
                cleaned["genre"],
                cleaned["year"],
                cleaned["description"],
                cleaned["cover_url"],
                cleaned["status"],
                manga_id,
            ),
        )
        if not cleaned["cover_url"]:
            db.execute(
                "UPDATE manga SET cover_url = ? WHERE id = ?",
                (f"/cover/{manga_id}.svg", manga_id),
            )
        db.commit()
    except sqlite3.DatabaseError:
        db.rollback()
        return api_errors({"database": "Не удалось обновить мангу"}, 400)

    return jsonify(
        {
            "message": "Манга обновлена",
            "manga": serialize_manga(fetch_manga(manga_id)),
        }
    )


@app.delete("/api/manga/<int:manga_id>")
@api_admin_required
def api_manga_delete(manga_id: int):
    """Удаляет мангу; связанные главы, отзывы и закладки удаляются каскадно."""
    existing = fetch_manga(manga_id)
    if existing is None:
        return api_errors({"manga": "Манга не найдена"}, 404)

    db = get_db()
    try:
        db.execute("DELETE FROM manga WHERE id = ?", (manga_id,))
        db.commit()
    except sqlite3.DatabaseError:
        db.rollback()
        return api_errors({"database": "Не удалось удалить мангу"}, 400)

    return jsonify({"message": "Манга удалена", "id": manga_id})


# ---------------------------------------------------------------------------
# API читательского прогресса
# ---------------------------------------------------------------------------


@app.get("/api/readings/my")
@api_login_required
def api_readings_my():
    """Возвращает читательский список текущего пользователя."""
    user = get_current_user()
    items = reading_rows(user["id"])
    return jsonify({"items": items, "stats": reading_stats(items)})


@app.post("/api/readings")
@api_login_required
def api_readings_update():
    """Создаёт или обновляет запись о прогрессе и избранном."""
    data = request_data()
    if data is None:
        return api_errors({"json": "Ожидается корректный JSON-объект"}, 400)

    errors = {}
    manga_id = to_int(data.get("manga_id"))
    if manga_id is None or manga_id < 1:
        errors["manga_id"] = "manga_id должен быть положительным целым числом"

    has_chapter = "last_chapter" in data
    has_favorite = "is_favorite" in data
    if not has_chapter and not has_favorite:
        errors["request"] = "Укажите last_chapter или is_favorite"

    last_chapter_value = None
    if has_chapter:
        last_chapter_value = to_int(data.get("last_chapter"))
        if last_chapter_value is None or last_chapter_value < 0:
            errors["last_chapter"] = "Номер главы должен быть целым числом не меньше 0"

    is_favorite_value = None
    if has_favorite:
        is_favorite_value = to_bool(data.get("is_favorite"))
        if is_favorite_value is None:
            errors["is_favorite"] = "is_favorite должен быть true/false или 1/0"

    if errors:
        return api_errors(errors, 400)

    db = get_db()
    manga = db.execute("SELECT id FROM manga WHERE id = ?", (manga_id,)).fetchone()
    if manga is None:
        return api_errors({"manga_id": "Манга не найдена"}, 404)

    max_chapter = db.execute(
        "SELECT COALESCE(MAX(chapter_number), 0) AS max_chapter "
        "FROM chapters WHERE manga_id = ?",
        (manga_id,),
    ).fetchone()["max_chapter"]
    if has_chapter and last_chapter_value > max_chapter:
        if max_chapter:
            message = f"Номер главы должен быть от 0 до {max_chapter}"
        else:
            message = "У этого тайтла пока нет глав, допустимо значение 0"
        return api_errors({"last_chapter": message}, 400)

    existing = db.execute(
        "SELECT * FROM readings WHERE user_id = ? AND manga_id = ?",
        (get_current_user()["id"], manga_id),
    ).fetchone()

    new_last = last_chapter_value if has_chapter else (existing["last_chapter"] if existing else 0)
    new_favorite = (
        is_favorite_value
        if has_favorite
        else (bool(existing["is_favorite"]) if existing else False)
    )
    created = existing is None

    try:
        if existing:
            db.execute(
                """
                UPDATE readings
                SET last_chapter = ?, is_favorite = ?, updated_at = datetime('now')
                WHERE id = ?
                """,
                (new_last, int(new_favorite), existing["id"]),
            )
        else:
            db.execute(
                """
                INSERT INTO readings (user_id, manga_id, last_chapter, is_favorite)
                VALUES (?, ?, ?, ?)
                """,
                (
                    get_current_user()["id"],
                    manga_id,
                    new_last,
                    int(new_favorite),
                ),
            )
        db.commit()
    except sqlite3.DatabaseError:
        db.rollback()
        return api_errors({"database": "Не удалось сохранить прогресс"}, 400)

    row = db.execute(
        "SELECT manga_id, last_chapter, is_favorite, updated_at "
        "FROM readings WHERE user_id = ? AND manga_id = ?",
        (get_current_user()["id"], manga_id),
    ).fetchone()
    return (
        jsonify(
            {
                "message": "Прогресс сохранён" if has_chapter else "Избранное обновлено",
                "reading": {
                    "manga_id": row["manga_id"],
                    "last_chapter": row["last_chapter"],
                    "is_favorite": bool(row["is_favorite"]),
                    "updated_at": row["updated_at"],
                },
            }
        ),
        201 if created else 200,
    )


# ---------------------------------------------------------------------------
# API отзывов
# ---------------------------------------------------------------------------


@app.post("/api/reviews")
@api_login_required
def api_review_create():
    """Добавляет отзыв; средний рейтинг вычисляется представлением."""
    data = request_data()
    if data is None:
        return api_errors({"json": "Ожидается корректный JSON-объект"}, 400)

    errors = {}
    manga_id = to_int(data.get("manga_id"))
    if manga_id is None or manga_id < 1:
        errors["manga_id"] = "manga_id должен быть положительным целым числом"

    rating = to_int(data.get("rating"))
    if rating is None or rating < 1 or rating > 5:
        errors["rating"] = "Оценка должна быть целым числом от 1 до 5"

    text = data.get("text")
    if not isinstance(text, str):
        errors["text"] = "Текст отзыва должен быть строкой"
    else:
        text = text.strip()
        if len(text) < 3:
            errors["text"] = "Текст отзыва должен содержать минимум 3 символа"
        elif len(text) > 1000:
            errors["text"] = "Текст отзыва не должен превышать 1000 символов"

    if errors:
        return api_errors(errors, 400)

    db = get_db()
    if db.execute("SELECT 1 FROM manga WHERE id = ?", (manga_id,)).fetchone() is None:
        return api_errors({"manga_id": "Манга не найдена"}, 404)

    user = get_current_user()
    try:
        cursor = db.execute(
            "INSERT INTO reviews (user_id, manga_id, rating, text) VALUES (?, ?, ?, ?)",
            (user["id"], manga_id, rating, text),
        )
        avg = db.execute(
            "SELECT ROUND(AVG(rating), 2) AS avg_rating FROM reviews WHERE manga_id = ?",
            (manga_id,),
        ).fetchone()["avg_rating"]
        db.commit()
    except sqlite3.DatabaseError:
        db.rollback()
        return api_errors({"database": "Не удалось сохранить отзыв"}, 400)

    review = db.execute(
        """
        SELECT r.id, r.user_id, u.username, r.manga_id, r.rating, r.text, r.created_at
        FROM reviews r JOIN users u ON u.id = r.user_id
        WHERE r.id = ?
        """,
        (cursor.lastrowid,),
    ).fetchone()
    return (
        jsonify(
            {
                "message": "Отзыв опубликован",
                "review": dict(review),
                "average_rating": float(avg),
            }
        ),
        201,
    )


# ---------------------------------------------------------------------------
# Статистика
# ---------------------------------------------------------------------------


@app.get("/api/stats")
def api_stats():
    """Возвращает сводную статистику по каталогу и топ-5 по рейтингу."""
    db = get_db()
    row = db.execute(
        """
        SELECT COUNT(*) AS total_manga,
               ROUND(AVG(m.year), 1) AS avg_year,
               MIN(m.year) AS min_year,
               MAX(m.year) AS max_year,
               COUNT(DISTINCT m.author) AS authors_count,
               ROUND(AVG(COALESCE(mr.rating, 0)), 2) AS avg_rating
        FROM manga m
        LEFT JOIN manga_ratings mr ON mr.manga_id = m.id
        """
    ).fetchone()
    top = db.execute(
        """
        SELECT m.id, m.title, m.author, m.genre, m.year, m.cover_url,
               COALESCE(mr.rating, 0) AS rating, m.status
        FROM manga m
        LEFT JOIN manga_ratings mr ON mr.manga_id = m.id
        ORDER BY COALESCE(mr.rating, 0) DESC, m.title COLLATE NOCASE ASC
        LIMIT 5
        """
    ).fetchall()
    counts = db.execute(
        """
        SELECT (SELECT COUNT(*) FROM users) AS total_users,
               (SELECT COUNT(*) FROM reviews) AS total_reviews,
               (SELECT COUNT(*) FROM chapters) AS total_chapters,
               (SELECT COUNT(DISTINCT genre) FROM manga) AS total_genres
        """
    ).fetchone()

    return jsonify(
        {
            "total_manga": int(row["total_manga"] or 0),
            "avg_year": float(row["avg_year"]) if row["avg_year"] is not None else None,
            "min_year": row["min_year"],
            "max_year": row["max_year"],
            "authors_count": int(row["authors_count"] or 0),
            "avg_rating": float(row["avg_rating"]) if row["avg_rating"] is not None else 0.0,
            "top_5": [
                {
                    "id": item["id"],
                    "title": item["title"],
                    "author": item["author"],
                    "genre": item["genre"],
                    "year": item["year"],
                    "rating": round(float(item["rating"] or 0), 2),
                    "cover_url": item["cover_url"],
                    "status": item["status"],
                }
                for item in top
            ],
            "total_users": int(counts["total_users"] or 0),
            "total_reviews": int(counts["total_reviews"] or 0),
            "total_chapters": int(counts["total_chapters"] or 0),
            "total_genres": int(counts["total_genres"] or 0),
        }
    )


# ---------------------------------------------------------------------------
# Экспорт PDF
# ---------------------------------------------------------------------------


@app.get("/api/export/catalog.pdf")
def api_export_catalog():
    """Отдаёт PDF-каталог всех манги."""
    pdf = build_catalog_pdf()
    return send_file(
        io.BytesIO(pdf),
        mimetype="application/pdf",
        as_attachment=True,
        download_name="manga_catalog.pdf",
        max_age=0,
    )


@app.get("/api/export/my-reading.pdf")
@api_login_required
def api_export_my_reading():
    """Отдаёт PDF «Лист читателя» для текущего пользователя."""
    user = get_current_user()
    items = reading_rows(user["id"])
    pdf = build_reading_sheet_pdf(user, items)
    safe_username = re.sub(r"[^A-Za-z0-9_-]", "", user["username"]) or "reader"
    return send_file(
        io.BytesIO(pdf),
        mimetype="application/pdf",
        as_attachment=True,
        download_name=f"my_reading_{safe_username}.pdf",
        max_age=0,
    )


# ---------------------------------------------------------------------------
# Обработчики ошибок
# ---------------------------------------------------------------------------


def wants_json() -> bool:
    """Определяет, относится ли запрос к JSON API."""
    return request.path.startswith("/api/")


@app.errorhandler(400)
def error_bad_request(error):
    if wants_json():
        return api_errors({"request": "Некорректный запрос"}, 400)
    return render_template(
        "error.html",
        code=400,
        title="Некорректный запрос",
        message="Сервер не смог обработать запрос.",
        active_page="",
    ), 400


@app.errorhandler(403)
def error_forbidden(error):
    if wants_json():
        return api_errors({"role": "Доступ запрещён"}, 403)
    return render_template(
        "error.html",
        code=403,
        title="Доступ запрещён",
        message="У текущего пользователя нет прав на просмотр этой страницы.",
        active_page="",
    ), 403


@app.errorhandler(404)
def error_not_found(error):
    if wants_json():
        return api_errors({"route": "Ресурс не найден"}, 404)
    return render_template(
        "error.html",
        code=404,
        title="Страница не найдена",
        message="Запрошенный адрес не существует или был перемещён.",
        active_page="",
    ), 404


@app.errorhandler(405)
def error_method_not_allowed(error):
    if wants_json():
        return api_errors({"method": "Метод не поддерживается для этого адреса"}, 405)
    return render_template(
        "error.html",
        code=405,
        title="Метод не поддерживается",
        message="Для этого адреса нельзя использовать выбранный HTTP-метод.",
        active_page="",
    ), 405


@app.errorhandler(413)
def error_payload_too_large(error):
    if wants_json():
        return api_errors({"request": "Размер запроса превышает допустимый предел"}, 413)
    return render_template(
        "error.html",
        code=413,
        title="Запрос слишком большой",
        message="Размер переданных данных превышает ограничение 1 МБ.",
        active_page="",
    ), 413


@app.errorhandler(500)
def error_internal(error):
    if wants_json():
        return api_errors({"server": "Внутренняя ошибка сервера"}, 500)
    return render_template(
        "error.html",
        code=500,
        title="Внутренняя ошибка",
        message="Произошла непредвиденная ошибка. Проверьте файл library.db.",
        active_page="",
    ), 500


# ---------------------------------------------------------------------------
# Точка входа
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    app.run(
        host="127.0.0.1",
        port=int(os.environ.get("PORT", "5000")),
        debug=os.environ.get("FLASK_DEBUG") == "1",
    )
