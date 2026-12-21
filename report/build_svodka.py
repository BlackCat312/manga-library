"""Сборка отдельной сводки документов по учебной практике."""

from datetime import datetime
from pathlib import Path

from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt

ROOT = Path(__file__).resolve().parent.parent
DOCX_OUT = ROOT / "report" / "svodka-dokumentov.docx"
MD_OUT = ROOT / "report" / "svodka-dokumentov.md"

DOCUMENTS = [
    ("1", "Исходное задание к учебной практике (Часть A — приложение, Часть B — материалы отчёта)", "Определяет состав приложения, требования к коду и структуру отчётных разделов", "Выполнено"),
    ("2", "Визуальные референсы ref-01.jpg, ref-02.jpg, ref-03.jpg", "Задают атмосферу, палитру и характер фонового изображения", "Использованы в макетах; ref-03.jpg выбран фоном сайта"),
    ("3", "README.md", "Запуск, Docker, API, структура проекта и сведения об ассетах", "Актуален"),
    ("4", "app.py, init_db.py", "Серверная логика, REST API, PDF, страница чтения и наполнение базы", "Реализовано"),
    ("5", "templates/", "HTML-шаблоны страниц, включая reader.html", "Реализовано"),
    ("6", "static/", "CSS, JavaScript, шрифты, обложки, фон, 54 текста глав", "Реализовано"),
    ("7", "report/otchet.docx, report/otchet.pdf, report/otchet.md", "Отчёт по учебной практике", "Актуален"),
    ("8", "screenshots/", "Финальные экраны для отчёта", "Обновлены"),
    ("9", "design/", "Этапы исследования, референсы и макеты", "Сохранено как история проектирования"),
    ("10", "tools/", "Вспомогательные QA-скрипты, генератор текстов глав и ER-диаграммы", "Используются для проверки"),
    ("11", "manga-library.zip", "Итоговый архив приложения, отчёта и скриншотов", "Собран"),
    ("12", "report/database.drawio, tools/build_database_drawio.py", "ER-диаграмма базы данных в draw.io: 5 таблиц, 3НФ, представление manga_ratings", "Актуальна"),
]

COVERAGE = [
    ("Приложение", "init_db.py, 5 связанных таблиц в 3НФ, представление manga_ratings, 18 произведений, 54 главы, 4 пользователя, 27 отзывов", "Выполнено"),
    ("Приложение", "Flask API, роли user/admin, сессия и Bearer-токен, валидация", "Выполнено"),
    ("Приложение", "CSS3, HTML5, Vanilla JavaScript, адаптивность", "Выполнено"),
    ("Приложение", "PDF-шаблоны ReportLab: «Тираж» и «Лист читателя»", "Выполнено"),
    ("Отчёт", "B1–B8: введение, теория, практика, тестирование, заключение, источники", "Выполнено"),
    ("Дополнительно", "Страница чтения, сохранение прогресса, переходы по главам", "Выполнено"),
    ("Дополнительно", "Четыре варианта hover-глитча, затухание, reduced-motion", "Выполнено"),
    ("Дополнительно", "Демонстрационные обложки, breakcore-фон, локальные шрифты", "Выполнено"),
    ("Ограничение", "Официальные переводы издательств не размещены", "Нужны лицензионные тексты или разрешение правообладателя"),
]


def set_run(run, size=14, bold=False):
    run.font.name = "Times New Roman"
    run.font.size = Pt(size)
    run.bold = bold


def add_page_number(paragraph):
    run = paragraph.add_run()
    begin = OxmlElement("w:fldChar")
    begin.set(qn("w:fldCharType"), "begin")
    run._r.append(begin)

    instruction_run = paragraph.add_run()
    instruction = OxmlElement("w:instrText")
    instruction.set(qn("xml:space"), "preserve")
    instruction.text = " PAGE "
    instruction_run._r.append(instruction)

    end_run = paragraph.add_run()
    end = OxmlElement("w:fldChar")
    end.set(qn("w:fldCharType"), "end")
    end_run._r.append(end)


def add_heading(document, text, level=1):
    paragraph = document.add_paragraph()
    paragraph.paragraph_format.keep_with_next = True
    paragraph.paragraph_format.space_before = Pt(16 if level == 1 else 10)
    paragraph.paragraph_format.space_after = Pt(8)
    run = paragraph.add_run(text)
    set_run(run, 14 if level else 14, True)


def add_table(document, caption, headers, rows, widths):
    cap = document.add_paragraph()
    cap.paragraph_format.space_before = Pt(10)
    cap.paragraph_format.space_after = Pt(4)
    cap.paragraph_format.keep_with_next = True
    run = cap.add_run(caption)
    set_run(run, 12, False)

    table = document.add_table(rows=1, cols=len(headers))
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.style = "Table Grid"
    table.autofit = False

    header_row = table.rows[0]
    tr_pr = header_row._tr.get_or_add_trPr()
    header_flag = OxmlElement("w:tblHeader")
    tr_pr.append(header_flag)

    for cell, text, width in zip(header_row.cells, headers, widths):
        cell.width = Cm(width)
        cell.text = ""
        p = cell.paragraphs[0]
        p.paragraph_format.space_after = Pt(0)
        r = p.add_run(text)
        set_run(r, 11, True)

    for row in rows:
        table_row = table.add_row()
        tr_pr = table_row._tr.get_or_add_trPr()
        tr_pr.append(OxmlElement("w:cantSplit"))
        cells = table_row.cells
        for cell, text, width in zip(cells, row, widths):
            cell.width = Cm(width)
            cell.text = ""
            p = cell.paragraphs[0]
            p.paragraph_format.space_after = Pt(0)
            r = p.add_run(str(text))
            set_run(r, 10, False)
    document.add_paragraph()


def build():
    document = Document()
    document.core_properties.title = "Сводка документов по учебной практике"
    document.core_properties.author = "Гобела Артем Романович"
    document.core_properties.last_modified_by = "Гобела Артем Романович"
    document.core_properties.subject = "ПМ.02. Осуществление интеграции программных модулей"
    document.core_properties.comments = ""
    now = datetime.now()
    document.core_properties.created = now
    document.core_properties.modified = now
    section = document.sections[0]
    section.left_margin = Cm(3)
    section.right_margin = Cm(1.5)
    section.top_margin = Cm(2)
    section.bottom_margin = Cm(2)

    normal = document.styles["Normal"]
    normal.font.name = "Times New Roman"
    normal.font.size = Pt(14)
    normal.paragraph_format.line_spacing = 1.5
    normal.paragraph_format.space_after = Pt(6)

    title = document.add_paragraph()
    title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    title.paragraph_format.space_before = Pt(24)
    title.paragraph_format.space_after = Pt(6)
    title_run = title.add_run("СВОДКА ДОКУМЕНТОВ")
    set_run(title_run, 20, True)

    for text, size in [
        ("по учебной практике УП.02.01", 14),
        ("в рамках профессионального модуля ПМ.02", 14),
        ("«Осуществление интеграции программных модулей»", 14),
        ("Тема: «Онлайн-библиотека манги»", 14),
    ]:
        paragraph = document.add_paragraph()
        paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
        paragraph.paragraph_format.space_after = Pt(2)
        run = paragraph.add_run(text)
        set_run(run, size, text.startswith("Тема"))

    document.add_paragraph()

    intro = document.add_paragraph(
        "Сводка подготовлена по материалам задания к учебной практике и фиксирует "
        "исходные документы, состав программного проекта и итоговые отчётные материалы."
    )
    intro.paragraph_format.first_line_indent = Cm(1.25)
    intro.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY

    add_heading(document, "1. Исходные материалы")
    source_paragraph = document.add_paragraph(
        "В работу приняты исходное задание (Часть A — приложение, Часть B — материалы отчёта) "
        "и три визуальных референса. В финальной версии в качестве фона используется ref-03.jpg; "
        "референсы ref-01.jpg и ref-02.jpg сохраняются в каталоге design/stage-3/assets/reference/."
    )
    source_paragraph.paragraph_format.first_line_indent = Cm(1.25)
    source_paragraph.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY

    add_heading(document, "2. Состав документов проекта")
    add_table(
        document,
        "Таблица 1 – Исходные и итоговые документы",
        ["№", "Документ", "Назначение", "Состояние"],
        DOCUMENTS,
        [0.9, 5.2, 6.1, 4.3],
    )

    add_heading(document, "3. Соответствие исходному заданию")
    add_table(
        document,
        "Таблица 2 – Соответствие требованиям задания",
        ["Часть задания", "Требование", "Результат"],
        COVERAGE,
        [3.0, 8.3, 5.2],
    )

    add_heading(document, "4. Примечание о текстах глав")
    note = document.add_paragraph(
        "В учебной версии 54 главы заполнены оригинальными краткими пересказами, "
        "созданными для демонстрации маршрута чтения, навигации и сохранения прогресса. "
        "Официальные переводы издательств не включены, поскольку являются объектами "
        "авторского права. Для лицензионных текстов достаточно заменить файлы в "
        "static/chapters/ и убрать пометку о демонстрационном характере; архитектура "
        "читалки не меняется."
    )
    note.paragraph_format.first_line_indent = Cm(1.25)
    note.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY

    footer = section.footer.paragraphs[0]
    footer.alignment = WD_ALIGN_PARAGRAPH.CENTER
    add_page_number(footer)

    document.save(DOCX_OUT)

    lines = [
        "# СВОДКА ДОКУМЕНТОВ",
        "",
        "по учебной практике УП.02.01 в рамках ПМ.02 «Осуществление интеграции программных модулей»",
        "",
        "Тема: «Онлайн-библиотека манги»",
        "",
        "Сводка подготовлена по материалам задания к учебной практике и фиксирует исходные документы, состав программного проекта и итоговые отчётные материалы.",
        "",
        "## 1. Исходные материалы",
        "",
        "В работу приняты исходное задание (Часть A — приложение, Часть B — материалы отчёта) и три визуальных референса. В финальной версии в качестве фона используется ref-03.jpg; ref-01.jpg и ref-02.jpg сохраняются в каталоге design/stage-3/assets/reference/.",
        "",
        "## 2. Состав документов проекта",
        "",
        "| № | Документ | Назначение | Состояние |",
        "|---|---|---|---|",
    ]
    for row in DOCUMENTS:
        lines.append("| " + " | ".join(row) + " |")
    lines += [
        "",
        "## 3. Соответствие исходному заданию",
        "",
        "| Часть задания | Требование | Результат |",
        "|---|---|---|",
    ]
    for row in COVERAGE:
        lines.append("| " + " | ".join(row) + " |")
    lines += [
        "",
        "## 4. Примечание о текстах глав",
        "",
        "В учебной версии 54 главы заполнены оригинальными краткими пересказами, созданными для демонстрации маршрута чтения, навигации и сохранения прогресса. Официальные переводы издательств не включены, поскольку являются объектами авторского права. Для лицензионных текстов достаточно заменить файлы в static/chapters/ и убрать пометку о демонстрационном характере; архитектура читалки не меняется.",
        "",
    ]
    MD_OUT.write_text("\n".join(lines), encoding="utf-8")
    print(DOCX_OUT)
    print(MD_OUT)


if __name__ == "__main__":
    build()
