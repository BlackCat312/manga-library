# MANGA LIBRARY — онлайн-библиотека манги

**Автор:** Гобела Артем Романович, группа О-П 924/2.

Учебный проект по ПМ.02 «Осуществление интеграции программных модулей»:
веб-приложение для каталогизации манги, чтения глав, читательского
прогресса, отзывов, статистики и экспорта PDF. Оформление — «библиотека
первым»: каталог и обложки на первом плане, тёмная типографика, лексика
2ch (No., OP, номера отзывов), четыре варианта hover-глитча и фоновый
breakcore-кадр. Страница чтения оформлена как бумажный лист. Кислотно-зелёный
акцент из интерфейса исключён; цвет работает как сигнал, а не как заливка.

## Документы для проверки

- [Отчёт по учебной практике (PDF)](report/otchet.pdf) — 50 страниц, 15 рисунков, 9 таблиц, приложение «Сводка документов».
- [ER-диаграмма базы данных (draw.io)](report/database.drawio) — 5 таблиц, 3НФ, представление `manga_ratings`.
- [Сводка исходных и итоговых документов (PDF)](report/svodka-dokumentov.pdf).
- [Редактируемая версия отчёта (DOCX)](report/otchet.docx).
- [Скриншоты](screenshots/) — финальные экраны сайта.
- [Этапы дизайна](design/) — референсы, макеты и история проектирования.
- [Итоговый архив (Releases)](https://github.com/BlackCat312/manga-library/releases/latest).

<details>
<summary>Превью интерфейса</summary>

![Каталог манги](screenshots/final-home.png)

![Страница чтения](screenshots/final-reader.png)

</details>

## Стек

- Python 3, Flask 3, Flask-CORS, Gunicorn (в Docker-контейнере);
- SQLite (`library.db`), 5 связанных таблиц в 3НФ, внешние ключи с `ON DELETE CASCADE`, индексы по FK;
- средний рейтинг не хранится в `manga`, а вычисляется представлением `manga_ratings` по отзывам;
- HTML5, CSS3, Vanilla JavaScript (без фреймворков);
- ReportLab — «Тираж» (PDF-каталог) и персональный «Лист читателя»;
- пароли — PBKDF2-HMAC-SHA256 (120 000 итераций, случайная соль);
- аутентификация — cookie-сессия и подписанный Bearer-токен, роли `user` и `admin`.

## Быстрый старт

Требуется Python 3.10+.

```bash
python -m venv .venv
# Windows: .venv\Scripts\activate
# Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
python init_db.py
python app.py
```

Сайт: <http://127.0.0.1:5000>. Демонстрационные учётные записи перечислены ниже.

## Запуск через Docker

Требуется Docker Desktop (Windows/macOS) или Docker Engine с плагином
`docker compose` (Linux). Docker-образ основан на `python:3.12-slim-bookworm`,
содержит шрифты DejaVu для кириллицы в PDF и запускает приложение через
Gunicorn от непривилегированного пользователя.

Сборка и запуск в фоне:

```bash
docker compose up --build -d
```

Первый запуск занимает больше времени: собираются зависимости, создаётся
именованный том и один раз выполняется `init_db.py`. Проверить состояние:

```bash
docker compose ps
docker compose logs -f web
```

В `docker compose ps` контейнер должен перейти в состояние `healthy`.
Открыть сайт: <http://127.0.0.1:5000>.

Остановка без потери данных:

```bash
docker compose down
```

База данных хранится в именованном томе `manga_data`, а не внутри образа.
Если нужно полностью пересоздать базу с демо-данными:

```bash
docker compose down -v
docker compose up --build -d
```

> Команда `down -v` удаляет том и все внесённые изменения. Использовать её
> только для сброса демонстрационной базы.

Параметры запуска можно изменить через файл `.env`:

```powershell
Copy-Item .env.example .env
notepad .env
```

Основные переменные: `MANGA_PORT` (порт на хосте), `MANGA_SECRET_KEY`,
`MANGA_COOKIE_SECURE` (для HTTPS) и `MANGA_CORS_ORIGINS`. По умолчанию
сайт доступен только с этого компьютера: порт опубликован как
`127.0.0.1:5000`. Для доступа из локальной сети замените в
`docker-compose.yml` строку порта на `"5000:5000"`.

Если порт 5000 занят, укажите в `.env`:

```dotenv
MANGA_PORT=5001
```

и откройте <http://127.0.0.1:5001>.

## Локальный запуск без Docker

```bash
pip install -r requirements.txt
python init_db.py
python app.py
```

Открыть: <http://127.0.0.1:5000>.

`python init_db.py` пересоздаёт таблицы и наполняет базу демонстрационными
данными (18 произведений, 54 главы, 27 отзывов, 4 пользователя). Тексты
глав хранятся в `static/chapters/` — по файлу на главу.
Повторный запуск удаляет предыдущие данные. В Docker-режиме этот же скрипт
вызывается автоматически только при отсутствии файла базы.

## Демонстрационные учётные записи

| Логин | Пароль | Роль |
|---|---|---|
| `admin` | `admin123` | администратор |
| `reader` | `reader123` | читатель |
| `otaku` | `otaku123` | читатель |
| `sensei` | `sensei123` | читатель |

Пароли приведены только для локального учебного запуска. В рабочей
эксплуатации необходимо задать собственный `MANGA_SECRET_KEY`, включить
HTTPS (`MANGA_COOKIE_SECURE=1`) и ограничить `MANGA_CORS_ORIGINS`.

## Структура

```text
├── app.py                     Flask, REST API, PDF, страница чтения и SVG-заглушки
├── init_db.py                 DDL, индексы, представление manga_ratings, данные
├── library.db                 база SQLite (создаётся init_db.py)
├── requirements.txt
├── Dockerfile                 образ Python 3.12 + Gunicorn + DejaVu
├── docker-compose.yml         сервис web, порт и том manga_data
├── docker-entrypoint.sh       инициализация БД только при первом запуске
├── .dockerignore
├── .env.example               пример переменных окружения
├── templates/
│   ├── base.html              общий каркас
│   ├── index.html             каталог
│   ├── manga.html             страница тайтла
│   ├── reader.html            страница чтения главы
│   ├── login.html             вход
│   ├── register.html          регистрация
│   ├── profile.html           личный кабинет
│   ├── admin.html             CRUD-панель
│   └── error.html             403/404/405/413/500
├── static/
│   ├── css/style.css          интерфейс, варианты hover-глитча, адаптивность
│   ├── css/reader.css         бумажная страница чтения
│   ├── js/main.js             каталог, формы, читалка, прогресс, админка
│   ├── fonts/                 Oswald, PT Sans, IBM Plex Mono, DotGothic16, PT Serif
│   ├── images/                breakcore-фон, шум, favicon
│   ├── covers/                демонстрационные обложки
│   └── chapters/              54 текста глав
├── design/                    этапы исследования и макеты
├── tools/                     QA-скрипты, генератор текстов и ER-диаграммы
├── report/                    исходник, database.drawio и готовый отчёт
├── screenshots/               скриншоты для отчёта
└── README.md
```

## API

Формат ошибок: `{"errors": {"поле": "сообщение"}}`.
Коды: `200`, `201`, `400`, `401`, `403`, `404`.

| Метод | Маршрут | Назначение |
|---|---|---|
| POST | `/api/register` | регистрация |
| POST | `/api/login` | вход, cookie-сессия + токен |
| POST | `/api/logout` | выход |
| GET | `/api/me` | текущий пользователь |
| GET | `/api/manga` | каталог, `q`, `genre`, `page`, `per_page` |
| POST | `/api/manga` | создание манги (admin) |
| GET | `/api/manga/<id>` | тайтл с главами и отзывами |
| PUT | `/api/manga/<id>` | изменение манги (admin) |
| DELETE | `/api/manga/<id>` | удаление манги (admin) |
| POST | `/api/readings` | прогресс/закладки (`is_favorite`) |
| GET | `/api/readings/my` | читательский список |
| POST | `/api/reviews` | отзыв; рейтинг вычисляется представлением |
| GET | `/api/stats` | статистика и топ-5 |
| GET | `/api/export/catalog.pdf` | «Тираж» — PDF-каталог |
| GET | `/api/export/my-reading.pdf` | PDF «Лист читателя» (нужен вход) |
| GET | `/cover/<id>.svg` | встроенная SVG-обложка |

API также принимает токен в заголовке `Authorization: Bearer <token>`,
который возвращают `/api/login` и `/api/register`.

## Страницы чтения

| Метод | Маршрут | Назначение |
|---|---|---|
| GET | `/read/<chapter_id>` | страница чтения главы; требуется вход |
| GET | `/read/manga/<manga_id>/<chapter_number>` | переход к главе по номеру внутри тайтла |

При открытии главы её номер записывается в `readings.last_chapter`. Текст
берётся из файла, указанного в `chapters.content_url`. Если файла нет,
выводится сообщение об отсутствии текста.

## Доступ к PDF

- `GET /api/export/catalog.pdf` — публичный «Тираж» (PDF-каталог);
- `GET /api/export/my-reading.pdf` — персональный «Лист читателя», требуется сессия или токен.

Для кириллицы ReportLab автоматически ищет Arial / DejaVu Sans / Vera.
При необходимости путь к шрифту задаётся переменными
`MANGA_PDF_FONT` и `MANGA_PDF_FONT_BOLD`.

## Графические материалы

- **Фон сайта** — присланный заказчиком breakcore-кадр `static/images/breakcore-bg.jpg`.
- **Обложки каталога** — демонстрационные изображения из AniList. Права остаются
  у правообладателей. Для публичного запуска их нужно заменить или получить
  разрешение; при отсутствии файла приложение использует встроенную SVG-заглушку
  `/cover/<id>.svg`.
- **Шрифты** — SIL Open Font License; файлы лицензий лежат в `static/fonts/`.
- **Тексты глав** — 54 оригинальных кратких пересказа в `static/chapters/`.
  Это не официальные переводы издательств. Для лицензионных текстов достаточно
  заменить файлы и убрать пометку о демонстрационном характере: маршрут
  чтения и интерфейс при этом не меняются.
- Присланные референсы используются только в макетах и `design/`, не как
  контент библиотеки.

## Отчёт

- `report/otchet.docx` — отчёт по ГОСТ 7.32-2017 (Times New Roman 14 пт,
  полуторный интервал, поля 30/15/20/20 мм, таблицы и рисунки);
- `report/otchet.pdf` — PDF-версия отчёта;
- `report/otchet.md` — текстовая версия с метками `[СКРИНШОТ: ...]`;
- `report/source.md` и `report/build_report.py` — исходник и сборщик отчёта;
- `report/svodka-dokumentov.docx`, `report/svodka-dokumentov.pdf` и
  `report/svodka-dokumentov.md` — отдельная сводка исходных и итоговых документов;
- приложение отчёта «Сводка документов» перечисляет исходные материалы,
  программные модули, отчётность, скриншоты и итоговый архив.
