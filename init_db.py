"""
Инициализация базы данных онлайн-библиотеки манги.

Скрипт создаёт пять связанных таблиц, индексы по внешним ключам и
наполняет базу демонстрационными данными: пользователями, мангу, главами,
записями о прочтении и отзывами. Повторный запуск пересоздаёт базу.

Запуск:
    python init_db.py
"""

import os
import sqlite3

from app import DB_PATH, hash_password

# ---------------------------------------------------------------------------
# DDL-скрипт
# ---------------------------------------------------------------------------

SCHEMA_SQL = """
-- Пользователи системы. Роль определяет доступ к управлению каталогом.
CREATE TABLE users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    username      TEXT    NOT NULL UNIQUE,
    email         TEXT    NOT NULL UNIQUE,
    password_hash TEXT    NOT NULL,
    role          TEXT    NOT NULL DEFAULT 'user'
                          CHECK (role IN ('user', 'admin')),
    created_at    TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- Каталог манги. rating хранит агрегированную оценку по шкале 1–5.
CREATE TABLE manga (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    title       TEXT    NOT NULL,
    author      TEXT    NOT NULL,
    genre       TEXT    NOT NULL,
    year        INTEGER NOT NULL CHECK (year BETWEEN 1900 AND 2100),
    description TEXT    NOT NULL DEFAULT '',
    cover_url   TEXT    NOT NULL DEFAULT '',
    rating      REAL    NOT NULL DEFAULT 0 CHECK (rating BETWEEN 0 AND 5),
    status      TEXT    NOT NULL DEFAULT 'ongoing'
                        CHECK (status IN ('ongoing', 'completed', 'hiatus')),
    created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- Главы, принадлежащие одному тайтлу.
CREATE TABLE chapters (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    manga_id       INTEGER NOT NULL,
    chapter_number INTEGER NOT NULL CHECK (chapter_number > 0),
    title          TEXT    NOT NULL,
    pages_count    INTEGER NOT NULL DEFAULT 0 CHECK (pages_count >= 0),
    content_url    TEXT    NOT NULL DEFAULT '',
    FOREIGN KEY (manga_id) REFERENCES manga (id) ON DELETE CASCADE,
    UNIQUE (manga_id, chapter_number)
);

-- Читательский прогресс и избранное. Пара (user_id, manga_id) уникальна.
CREATE TABLE readings (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id      INTEGER NOT NULL,
    manga_id     INTEGER NOT NULL,
    last_chapter INTEGER NOT NULL DEFAULT 0 CHECK (last_chapter >= 0),
    is_favorite  INTEGER NOT NULL DEFAULT 0 CHECK (is_favorite IN (0, 1)),
    updated_at   TEXT    NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    FOREIGN KEY (manga_id) REFERENCES manga (id) ON DELETE CASCADE,
    UNIQUE (user_id, manga_id)
);

-- Отзывы с оценкой от 1 до 5.
CREATE TABLE reviews (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER NOT NULL,
    manga_id   INTEGER NOT NULL,
    rating     INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
    text       TEXT    NOT NULL,
    created_at TEXT    NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    FOREIGN KEY (manga_id) REFERENCES manga (id) ON DELETE CASCADE
);

-- Индексы по внешним ключам для ускорения соединений и проверок каскадов.
CREATE INDEX idx_chapters_manga  ON chapters (manga_id);
CREATE INDEX idx_readings_user   ON readings (user_id);
CREATE INDEX idx_readings_manga  ON readings (manga_id);
CREATE INDEX idx_reviews_user    ON reviews (user_id);
CREATE INDEX idx_reviews_manga   ON reviews (manga_id);

-- Дополнительный индекс для фильтра каталога по жанру.
CREATE INDEX idx_manga_genre ON manga (genre);
"""

DROP_SQL = """
DROP TABLE IF EXISTS reviews;
DROP TABLE IF EXISTS readings;
DROP TABLE IF EXISTS chapters;
DROP TABLE IF EXISTS manga;
DROP TABLE IF EXISTS users;
"""

# ---------------------------------------------------------------------------
# Демонстрационные данные
# ---------------------------------------------------------------------------

# Пароли приведены открыто только для учебного демонстрационного наполнения.
# В базе хранятся только их PBKDF2-HMAC-SHA256-хеши.
USERS = [
    ("admin", "admin@mangalibrary.ru", "admin123", "admin"),
    ("reader", "reader@mangalibrary.ru", "reader123", "user"),
    ("otaku", "otaku@mangalibrary.ru", "otaku123", "user"),
    ("sensei", "sensei@mangalibrary.ru", "sensei123", "user"),
]

MANGA = [
    (
        "Berserk",
        "Kentaro Miura",
        "Тёмное фэнтези",
        1989,
        "История о наёмнике Гатсе, который ищет смысл жизни в мире, где люди и демоны живут рядом. Тёмное фэнтези, ставшее ориентиром для жанра.",
        4.9,
        "ongoing",
    ),
    (
        "Vagabond",
        "Takehiko Inoue",
        "Историческая драма",
        1998,
        "Художественная биография Миямото Мусаси — мастера меча, который проходит путь от безрассудного юноши до философа. Медитативная историческая драма.",
        4.8,
        "hiatus",
    ),
    (
        "Monster",
        "Naoki Urasawa",
        "Психологический триллер",
        1994,
        "Нейрохирург Кэндзо Тэнма спасает ребёнка и спустя годы обнаруживает, что его поступок связан с серией убийств. Напряжённый психологический триллер.",
        4.9,
        "completed",
    ),
    (
        "Vinland Saga",
        "Makoto Yukimura",
        "Историческое приключение",
        2005,
        "Сага о Торфинне, сыне воина, который пытается отомстить за отца и найти свой путь. История о войне, мести и духовном взрослении.",
        4.8,
        "ongoing",
    ),
    (
        "Chainsaw Man",
        "Tatsuki Fujimoto",
        "Экшен",
        2018,
        "Дэндзи мечтает о простой жизни, но становится обладателем силы бензопилы и попадает в мир охотников на демонов. Динамичный экшен с чёрным юмором.",
        4.7,
        "ongoing",
    ),
    (
        "One Piece",
        "Eiichiro Oda",
        "Приключения",
        1997,
        "Монки Д. Луффи собирает команду и отправляется на поиски легендарного сокровища. Приключенческая эпопея о дружбе и свободе.",
        4.8,
        "ongoing",
    ),
    (
        "Naruto",
        "Masashi Kishimoto",
        "Сёнэн",
        1999,
        "Наруто Удзумаки мечтает стать Хокаге и добиться признания односельчан. История о взрослении, соперничестве и ответственности.",
        4.5,
        "completed",
    ),
    (
        "Bleach",
        "Tite Kubo",
        "Сёнэн",
        2001,
        "Ичиго Куросаки получает силу синигами и берёт на себя защиту города от опасных духов. Боевая история о долге и выборе.",
        4.4,
        "completed",
    ),
    (
        "Attack on Titan",
        "Hajime Isayama",
        "Тёмное фэнтези",
        2009,
        "Человечество живёт за стенами, скрываясь от титанов. Эрен Йегер и его друзья узнают, что мир устроен сложнее, чем казалось.",
        4.8,
        "completed",
    ),
    (
        "Death Note",
        "Tsugumi Ohba",
        "Психологический триллер",
        2003,
        "Школьник находит тетрадь, которая убивает любого, чьё имя в неё вписано. Интеллектуальное противостояние с детективом L.",
        4.7,
        "completed",
    ),
    (
        "Fullmetal Alchemist",
        "Hiromu Arakawa",
        "Сёнэн",
        2001,
        "Братья Элрики ищут философский камень, чтобы вернуть потерянные тела. Приключения, алхимия и размышления о цене ошибок.",
        4.9,
        "completed",
    ),
    (
        "Steins;Gate",
        "5pb. / Nitroplus",
        "Научная фантастика",
        2009,
        "Окабэ Ринтаро обнаруживает способ отправлять сообщения в прошлое. Научная фантастика о времени, последствиях и ответственности.",
        4.7,
        "completed",
    ),
    (
        "Cowboy Bebop",
        "Hajime Yatate",
        "Космический вестерн",
        1998,
        "Экипаж «Бибопа» колесит по Солнечной системе, охотясь за головами. Космический вестерн с джазом и меланхолией.",
        4.6,
        "completed",
    ),
    (
        "Neon Genesis Evangelion",
        "Yoshiyuki Sadamoto",
        "Меха",
        1994,
        "Синдзи Икари и другие пилоты сражаются с Ангелами, управляя биомеханическими Евангелионами. Психологическая драма о взрослении и одиночестве.",
        4.7,
        "completed",
    ),
    (
        "Ghost in the Shell",
        "Masamune Shirow",
        "Киберпанк",
        1989,
        "Мотоко Кусанаги служит в спецподразделении, расследующем преступления в кибернетическом обществе. Киберпанк о природе личности.",
        4.8,
        "completed",
    ),
    (
        "Akira",
        "Katsuhiro Otomo",
        "Киберпанк",
        1982,
        "В Нэо-Токио, восстановленном после катастрофы, пробуждается опасная сила. Культовый киберпанк о власти и человеческой цене прогресса.",
        4.8,
        "completed",
    ),
    (
        "20th Century Boys",
        "Naoki Urasawa",
        "Психологический триллер",
        1999,
        "Кэндзи вспоминает детскую игру, которая начинает превращаться в реальные события. Многоплановая история о памяти, дружбе и предсказании.",
        4.8,
        "completed",
    ),
    (
        "Nausicaa of the Valley of the Wind",
        "Hayao Miyazaki",
        "Фэнтези",
        1982,
        "Принцесса Навсикая живёт в мире, отравленном загрязнением, и ищет способ примирить людей и природу. Экологическое фэнтези.",
        4.7,
        "completed",
    ),
]

# Демонстрационные обложки лежат в static/covers. Для новых записей без своей
# обложки приложение по-прежнему создаёт встроенную SVG-заглушку /cover/<id>.svg.
COVER_FILES = {
    "Berserk": "berserk.jpg",
    "Vagabond": "vagabond.jpg",
    "Monster": "monster.jpg",
    "Vinland Saga": "vinland-saga.jpg",
    "Chainsaw Man": "chainsaw-man.jpg",
    "One Piece": "one-piece.jpg",
    "Naruto": "naruto.jpg",
    "Bleach": "bleach.jpg",
    "Attack on Titan": "attack-on-titan.jpg",
    "Death Note": "death-note.jpg",
    "Fullmetal Alchemist": "fullmetal-alchemist.jpg",
    "Steins;Gate": "steins-gate.jpg",
    "Cowboy Bebop": "cowboy-bebop.jpg",
    "Neon Genesis Evangelion": "neon-genesis-evangelion.jpg",
    "Ghost in the Shell": "ghost-in-the-shell.jpg",
    "Akira": "akira.jpg",
    "20th Century Boys": "20th-century-boys.jpg",
    "Nausicaa of the Valley of the Wind": "nausicaa.jpg",
}

CHAPTER_TITLES = {
    "Berserk": ["Чёрный мечник", "Золотой век", "Затмение"],
    "Vagabond": ["Демон", "Путь меча", "Поединок"],
    "Monster": ["Доктор Тэнма", "Пропавшая девочка", "Следы"],
    "Vinland Saga": ["Война и месть", "Путешествие", "Новый берег"],
    "Chainsaw Man": ["Сделка", "Охотники на демонов", "Кровь"],
    "One Piece": ["Романтика рассвета", "Оранжевый город", "Остров сокровищ"],
    "Naruto": ["Наруто Удзумаки", "Экзамен", "Клятва"],
    "Bleach": ["Синигами", "Душа", "Сообщество душ"],
    "Attack on Titan": ["Падение стены", "Курс подготовки", "Титаны"],
    "Death Note": ["Тетрадь", "Правила", "L"],
    "Fullmetal Alchemist": ["Братья", "Философский камень", "Огонь"],
    "Steins;Gate": ["Лаборатория", "Сдвиг", "Временная петля"],
    "Cowboy Bebop": ["Астероид", "Венера", "Прошлое"],
    "Neon Genesis Evangelion": ["Ангел", "Ева-01", "Синдзи"],
    "Ghost in the Shell": ["Призрак", "Кусанаги", "Сеть"],
    "Akira": ["Нэо-Токио", "Акира", "Катастрофа"],
    "20th Century Boys": ["Друг", "Пророчество", "2014"],
    "Nausicaa of the Valley of the Wind": ["Долина ветров", "Ому", "Лес"],
}

# (логин, название манги, последняя прочитанная глава, избранное)
READINGS = [
    ("reader", "Berserk", 3, 1),
    ("reader", "Monster", 3, 1),
    ("reader", "Chainsaw Man", 2, 0),
    ("reader", "Steins;Gate", 1, 0),
    ("otaku", "One Piece", 3, 1),
    ("otaku", "Naruto", 3, 1),
    ("otaku", "Akira", 2, 0),
    ("otaku", "Vinland Saga", 1, 1),
    ("sensei", "Vagabond", 2, 1),
    ("sensei", "Ghost in the Shell", 3, 1),
    ("sensei", "20th Century Boys", 1, 0),
    ("admin", "Berserk", 2, 1),
]

# (логин, название манги, оценка, текст)
REVIEWS = [
    ("reader", "Berserk", 5, "Тёмная атмосфера и детальная графика создают один из самых цельных фэнтезийных миров."),
    ("otaku", "Berserk", 5, "История держит напряжение от первой до последней главы; особенно сильна проработка персонажей."),
    ("sensei", "Vagabond", 5, "Философская история о пути воина, в которой действие уступает место внутреннему росту героя."),
    ("reader", "Vagabond", 4, "Медитативный темп и сильная рисовка; некоторые главы кажутся затянутыми."),
    ("reader", "Monster", 5, "Триллер, в котором зло раскрывается через психологию, а не через внешние эффекты."),
    ("admin", "Monster", 5, "Продуманный сюжет и реалистичные характеры делают произведение образцом жанра."),
    ("otaku", "Vinland Saga", 5, "Историческая сага сочетает масштабные сражения с размышлениями о мести и свободе."),
    ("reader", "Chainsaw Man", 4, "Быстрый темп и неожиданные повороты; стиль может показаться резким, но он соответствует замыслу."),
    ("otaku", "Chainsaw Man", 4, "Динамичный экшен и запоминающиеся персонажи, хотя середина теряет часть темпа."),
    ("otaku", "One Piece", 5, "Масштабный мир и длинная история, в которой приключение не теряет энергии."),
    ("sensei", "One Piece", 4, "Сильная система персонажей и тем, хотя объём повествования требует терпения."),
    ("reader", "Naruto", 4, "Понятная история о взрослении и соперничестве; ближе к финалу темп становится неровным."),
    ("otaku", "Bleach", 3, "Выразительные бои и дизайн, но сюжетным аркам не хватает последовательности."),
    ("reader", "Attack on Titan", 5, "Постепенное раскрытие мира превращает историю о выживании в сложную драму."),
    ("sensei", "Attack on Titan", 4, "Смелая композиция и сильные повороты; отдельные решения выглядят спорными."),
    ("admin", "Death Note", 5, "Интеллектуальное противостояние построено на правилах, которые работают без нарушений."),
    ("reader", "Death Note", 4, "Напряжение сохраняется долго, хотя вторая половина уступает первой."),
    ("reader", "Fullmetal Alchemist", 5, "Алхимия здесь не декорация, а основа сюжета и моральных вопросов."),
    ("sensei", "Fullmetal Alchemist", 5, "Цельная история с ясной целью и убедительной развязкой."),
    ("reader", "Steins;Gate", 5, "Идея временных петель раскрыта последовательно, а цена ошибок становится главной темой."),
    ("admin", "Steins;Gate", 4, "Начало кажется медленным, но затем сюжет собирается в напряжённую конструкцию."),
    ("sensei", "Cowboy Bebop", 4, "Атмосфера космического вестерна и музыкальный ритм важнее непрерывного сюжета."),
    ("otaku", "Neon Genesis Evangelion", 4, "Психологическая глубина и смелые решения; финал допускает разные трактовки."),
    ("admin", "Ghost in the Shell", 5, "Киберпанк, который ставит вопросы о сознании и теле, не теряя детективной интриги."),
    ("sensei", "Akira", 5, "Монументальная графика и масштабная катастрофа; классика, задавшая язык жанра."),
    ("reader", "20th Century Boys", 5, "Многослойный сюжет о памяти и ответственности, где прошлое постоянно меняет настоящее."),
    ("admin", "Nausicaa of the Valley of the Wind", 4, "Экологическая тема раскрыта через сильный визуальный мир и неоднозначные решения героев."),
]


def init_db(path: str = DB_PATH) -> None:
    """Пересоздаёт схему и наполняет базу демонстрационными данными."""
    parent = os.path.dirname(path)
    if parent:
        os.makedirs(parent, exist_ok=True)

    connection = sqlite3.connect(path)
    connection.execute("PRAGMA foreign_keys = ON")
    try:
        connection.executescript(DROP_SQL)
        connection.executescript(SCHEMA_SQL)

        # Пользователи.
        user_ids = {}
        for username, email, password, role in USERS:
            cursor = connection.execute(
                """
                INSERT INTO users (username, email, password_hash, role)
                VALUES (?, ?, ?, ?)
                """,
                (username, email, hash_password(password), role),
            )
            user_ids[username] = cursor.lastrowid

        # Манга, обложки и главы.
        manga_ids = {}
        for (
            title,
            author,
            genre,
            year,
            description,
            rating,
            status,
        ) in MANGA:
            cursor = connection.execute(
                """
                INSERT INTO manga
                    (title, author, genre, year, description, cover_url, rating, status)
                VALUES (?, ?, ?, ?, ?, '', ?, ?)
                """,
                (title, author, genre, year, description, rating, status),
            )
            manga_id = cursor.lastrowid
            manga_ids[title] = manga_id
            cover_file = COVER_FILES.get(title)
            cover_url = (
                f"/static/covers/{cover_file}"
                if cover_file
                else f"/cover/{manga_id}.svg"
            )
            connection.execute(
                "UPDATE manga SET cover_url = ? WHERE id = ?",
                (cover_url, manga_id),
            )

            for chapter_number, chapter_title in enumerate(
                CHAPTER_TITLES[title], start=1
            ):
                pages = 22 + ((manga_id * 7 + chapter_number * 13) % 28)
                content_url = f"/static/chapters/{manga_id}-{chapter_number}.txt"
                connection.execute(
                    """
                    INSERT INTO chapters
                        (manga_id, chapter_number, title, pages_count, content_url)
                    VALUES (?, ?, ?, ?, ?)
                    """,
                    (manga_id, chapter_number, chapter_title, pages, content_url),
                )

        # Читательский прогресс.
        for username, title, last_chapter, is_favorite in READINGS:
            connection.execute(
                """
                INSERT INTO readings (user_id, manga_id, last_chapter, is_favorite)
                VALUES (?, ?, ?, ?)
                """,
                (
                    user_ids[username],
                    manga_ids[title],
                    last_chapter,
                    is_favorite,
                ),
            )

        # Отзывы.
        for username, title, rating, text in REVIEWS:
            connection.execute(
                """
                INSERT INTO reviews (user_id, manga_id, rating, text)
                VALUES (?, ?, ?, ?)
                """,
                (user_ids[username], manga_ids[title], rating, text),
            )

        # Средний рейтинг тайтла приводится к средней оценке отзывов.
        connection.execute(
            """
            UPDATE manga
            SET rating = COALESCE(
                (SELECT ROUND(AVG(rating), 2) FROM reviews
                 WHERE reviews.manga_id = manga.id),
                rating
            )
            """
        )
        connection.commit()

        users_count = connection.execute("SELECT COUNT(*) FROM users").fetchone()[0]
        manga_count = connection.execute("SELECT COUNT(*) FROM manga").fetchone()[0]
        chapters_count = connection.execute("SELECT COUNT(*) FROM chapters").fetchone()[0]
        readings_count = connection.execute("SELECT COUNT(*) FROM readings").fetchone()[0]
        reviews_count = connection.execute("SELECT COUNT(*) FROM reviews").fetchone()[0]
    finally:
        connection.close()

    print(f"База данных создана: {path}")
    print(
        "Записей: "
        f"пользователей — {users_count}, "
        f"манги — {manga_count}, "
        f"глав — {chapters_count}, "
        f"записей чтения — {readings_count}, "
        f"отзывов — {reviews_count}."
    )
    print("Демонстрационные учётные записи:")
    for username, _, password, role in USERS:
        print(f"  {username:<8} / {password:<9} ({role})")


if __name__ == "__main__":
    init_db()
