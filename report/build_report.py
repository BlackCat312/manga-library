"""Сборка отчёта по ГОСТ 7.32-2017 из report/source.md.

Скрипт формирует DOCX и Markdown-версию. Для DOCX используются
Times New Roman 14 пт, полуторный интервал, поля 30/15/20/20 мм,
абзацный отступ 1,25 см, таблицы, подписи и изображения.

Запуск:
    python report/build_report.py --pages report/pages.json
"""

import argparse
import json
import re
from datetime import datetime
from pathlib import Path

from docx import Document
from docx.enum.style import WD_STYLE_TYPE
from docx.enum.table import WD_ALIGN_VERTICAL, WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_LINE_SPACING, WD_TAB_ALIGNMENT, WD_TAB_LEADER
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Mm, Pt, RGBColor
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "report" / "source.md"
DOCX_OUT = ROOT / "report" / "otchet.docx"
MD_OUT = ROOT / "report" / "otchet.md"
PAGES_FILE = ROOT / "report" / "pages.json"

TITLE_PAGE = [
    ("Автономная некоммерческая организация профессионального образования", True, 14),
    ("«Колледж мировой экономики и передовых технологий»", True, 14),
    ("", False, 14),
    ("", False, 14),
    ("О Т Ч Ё Т", True, 14),
    ("", False, 14),
    ("о прохождении учебной (по профилю специальности) практики", True, 14),
    ("УП.02.01 УЧЕБНАЯ ПРАКТИКА", False, 14),
    ("", False, 14),
    ("Информационная система «Онлайн-библиотека манги»", False, 14),
    ("", False, 14),
    ("в рамках освоения ПМ.02", False, 14),
    ("«Осуществление интеграции программных модулей»", False, 14),
    ("", False, 14),
    ("", False, 14),
    ("", False, 14),
    ("", False, 14),
]


def set_run_font(run, name="Times New Roman", size=14, bold=None, color=None):
    run.font.name = name
    run.font.size = Pt(size)
    if bold is not None:
        run.bold = bold
    if color is not None:
        run.font.color.rgb = color


def set_style_font(style, name="Times New Roman", size=14, bold=False, color=RGBColor(0, 0, 0)):
    style.font.name = name
    style.font.size = Pt(size)
    style.font.bold = bold
    style.font.color.rgb = color


def add_shading(paragraph, fill):
    p_pr = paragraph._p.get_or_add_pPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), fill)
    p_pr.append(shd)


def add_cell_shading(cell, fill):
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), fill)
    tc_pr.append(shd)


def add_page_number_field(paragraph):
    begin_run = paragraph.add_run()
    begin = OxmlElement("w:fldChar")
    begin.set(qn("w:fldCharType"), "begin")
    begin_run._r.append(begin)

    instruction_run = paragraph.add_run()
    instruction = OxmlElement("w:instrText")
    instruction.set(qn("xml:space"), "preserve")
    instruction.text = " PAGE "
    instruction_run._r.append(instruction)

    separate_run = paragraph.add_run()
    separate = OxmlElement("w:fldChar")
    separate.set(qn("w:fldCharType"), "separate")
    separate_run._r.append(separate)

    result_run = paragraph.add_run("1")
    set_run_font(result_run, "Times New Roman", 14)

    end_run = paragraph.add_run()
    end = OxmlElement("w:fldChar")
    end.set(qn("w:fldCharType"), "end")
    end_run._r.append(end)


def get_or_add_paragraph_style(document, name):
    try:
        return document.styles[name]
    except KeyError:
        return document.styles.add_style(name, WD_STYLE_TYPE.PARAGRAPH)


def add_inline_bold(paragraph, text, size=14):
    parts = re.split(r"(\*\*.*?\*\*)", text)
    for part in parts:
        if not part:
            continue
        if part.startswith("**") and part.endswith("**"):
            run = paragraph.add_run(part[2:-2])
            run.bold = True
        else:
            run = paragraph.add_run(part)
        set_run_font(run, "Times New Roman", size)


def make_picture_paragraph(document, path, width_cm):
    image_path = ROOT / path
    if not image_path.exists():
        raise FileNotFoundError(image_path)
    with Image.open(image_path) as image:
        width, height = image.size
    height_cm = width_cm * height / width
    max_height = 21.5
    if height_cm > max_height:
        width_cm = width_cm * max_height / height_cm
    document.add_picture(str(image_path), width=Cm(width_cm))
    paragraph = document.paragraphs[-1]
    paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
    paragraph.paragraph_format.first_line_indent = Cm(0)
    paragraph.paragraph_format.space_before = Pt(0)
    paragraph.paragraph_format.space_after = Pt(0)
    paragraph.paragraph_format.keep_with_next = True
    return paragraph


def add_caption(document, text, style="Caption"):
    paragraph = document.add_paragraph(style=style)
    paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = paragraph.add_run(text)
    set_run_font(run, "Times New Roman", 14)
    return paragraph


def add_code_block(document, lines):
    paragraph = document.add_paragraph(style="Code Block")
    for index, line in enumerate(lines):
        run = paragraph.add_run(line)
        set_run_font(run, "Courier New", 8.5)
        if index < len(lines) - 1:
            run.add_break()
    return paragraph


def set_repeat_table_header(row):
    tr_pr = row._tr.get_or_add_trPr()
    header = OxmlElement("w:tblHeader")
    header.set(qn("w:val"), "true")
    tr_pr.append(header)


def set_row_cant_split(row):
    tr_pr = row._tr.get_or_add_trPr()
    cant_split = OxmlElement("w:cantSplit")
    tr_pr.append(cant_split)


def add_table(document, caption, rows):
    caption_paragraph = document.add_paragraph(style="Table Caption")
    run = caption_paragraph.add_run(caption)
    set_run_font(run, "Times New Roman", 14)
    caption_paragraph.paragraph_format.keep_with_next = True

    header = rows[0]
    data_rows = rows[1:]
    table = document.add_table(rows=1, cols=len(header))
    table.style = "Table Grid"
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False

    if len(header) == 4:
        widths_cm = [4.5, 2.8, 5.6, 3.0]
    elif len(header) == 6:
        widths_cm = [0.8, 2.4, 4.2, 3.7, 3.6, 1.3]
    else:
        widths_cm = [16.0 / len(header)] * len(header)

    for column_index, text in enumerate(header):
        cell = table.rows[0].cells[column_index]
        cell.width = Cm(widths_cm[column_index])
        cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
        add_cell_shading(cell, "D9D9D9")
        paragraph = cell.paragraphs[0]
        paragraph.paragraph_format.first_line_indent = Cm(0)
        paragraph.paragraph_format.space_before = Pt(0)
        paragraph.paragraph_format.space_after = Pt(0)
        paragraph.paragraph_format.line_spacing = 1.0
        paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
        cell_run = paragraph.add_run(text)
        set_run_font(cell_run, "Times New Roman", 9, bold=True)

    set_repeat_table_header(table.rows[0])
    set_row_cant_split(table.rows[0])

    for row_values in data_rows:
        row = table.add_row()
        set_row_cant_split(row)
        for column_index, text in enumerate(row_values):
            cell = row.cells[column_index]
            cell.width = Cm(widths_cm[column_index])
            cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
            paragraph = cell.paragraphs[0]
            paragraph.paragraph_format.first_line_indent = Cm(0)
            paragraph.paragraph_format.space_before = Pt(0)
            paragraph.paragraph_format.space_after = Pt(0)
            paragraph.paragraph_format.line_spacing = 1.0
            paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER if column_index in (0, 5) else WD_ALIGN_PARAGRAPH.LEFT
            cell_run = paragraph.add_run(text)
            set_run_font(cell_run, "Times New Roman", 9)

    spacer = document.add_paragraph()
    spacer.paragraph_format.first_line_indent = Cm(0)
    spacer.paragraph_format.space_after = Pt(0)
    return table


def setup_document():
    document = Document()

    section = document.sections[0]
    section.page_width = Mm(210)
    section.page_height = Mm(297)
    section.left_margin = Mm(30)
    section.right_margin = Mm(15)
    section.top_margin = Mm(20)
    section.bottom_margin = Mm(20)
    section.header_distance = Mm(10)
    section.footer_distance = Mm(10)
    section.different_first_page_header_footer = True

    normal = document.styles["Normal"]
    set_style_font(normal, "Times New Roman", 14)
    normal.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    normal.paragraph_format.first_line_indent = Cm(1.25)
    normal.paragraph_format.line_spacing = 1.5
    normal.paragraph_format.space_before = Pt(0)
    normal.paragraph_format.space_after = Pt(0)

    heading_1 = document.styles["Heading 1"]
    set_style_font(heading_1, "Times New Roman", 14, bold=True)
    heading_1.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.CENTER
    heading_1.paragraph_format.first_line_indent = Cm(0)
    heading_1.paragraph_format.line_spacing = 1.5
    heading_1.paragraph_format.page_break_before = True
    heading_1.paragraph_format.keep_with_next = True
    heading_1.paragraph_format.space_before = Pt(0)
    heading_1.paragraph_format.space_after = Pt(0)

    heading_2 = document.styles["Heading 2"]
    set_style_font(heading_2, "Times New Roman", 14, bold=True)
    heading_2.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.LEFT
    heading_2.paragraph_format.first_line_indent = Cm(1.25)
    heading_2.paragraph_format.line_spacing = 1.5
    heading_2.paragraph_format.keep_with_next = True
    heading_2.paragraph_format.space_before = Pt(0)
    heading_2.paragraph_format.space_after = Pt(0)

    heading_3 = document.styles["Heading 3"]
    set_style_font(heading_3, "Times New Roman", 14, bold=True)
    heading_3.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.LEFT
    heading_3.paragraph_format.first_line_indent = Cm(1.25)
    heading_3.paragraph_format.line_spacing = 1.5
    heading_3.paragraph_format.keep_with_next = True
    heading_3.paragraph_format.space_before = Pt(0)
    heading_3.paragraph_format.space_after = Pt(0)

    caption_style = get_or_add_paragraph_style(document, "Caption")
    caption_style.base_style = document.styles["Normal"]
    set_style_font(caption_style, "Times New Roman", 14)
    caption_style.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.CENTER
    caption_style.paragraph_format.first_line_indent = Cm(0)
    caption_style.paragraph_format.line_spacing = 1.5
    caption_style.paragraph_format.space_before = Pt(0)
    caption_style.paragraph_format.space_after = Pt(0)

    table_caption_style = get_or_add_paragraph_style(document, "Table Caption")
    table_caption_style.base_style = document.styles["Normal"]
    set_style_font(table_caption_style, "Times New Roman", 14)
    table_caption_style.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.LEFT
    table_caption_style.paragraph_format.first_line_indent = Cm(0)
    table_caption_style.paragraph_format.line_spacing = 1.5
    table_caption_style.paragraph_format.space_before = Pt(6)
    table_caption_style.paragraph_format.space_after = Pt(3)

    code_style = get_or_add_paragraph_style(document, "Code Block")
    code_style.base_style = document.styles["Normal"]
    set_style_font(code_style, "Courier New", 8.5)
    code_style.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.LEFT
    code_style.paragraph_format.first_line_indent = Cm(0)
    code_style.paragraph_format.line_spacing = 1.0
    code_style.paragraph_format.space_before = Pt(4)
    code_style.paragraph_format.space_after = Pt(6)

    toc_style = get_or_add_paragraph_style(document, "TOC Entry")
    toc_style.base_style = document.styles["Normal"]
    set_style_font(toc_style, "Times New Roman", 14)
    toc_style.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.LEFT
    toc_style.paragraph_format.first_line_indent = Cm(0)
    toc_style.paragraph_format.line_spacing = 1.5
    toc_style.paragraph_format.space_before = Pt(0)
    toc_style.paragraph_format.space_after = Pt(0)
    toc_style.paragraph_format.tab_stops.add_tab_stop(
        Cm(16.4), WD_TAB_ALIGNMENT.RIGHT, WD_TAB_LEADER.DOTS
    )

    toc_heading_style = get_or_add_paragraph_style(document, "TOC Heading")
    toc_heading_style.base_style = document.styles["Normal"]
    set_style_font(toc_heading_style, "Times New Roman", 14, bold=True)
    toc_heading_style.paragraph_format.alignment = WD_ALIGN_PARAGRAPH.CENTER
    toc_heading_style.paragraph_format.first_line_indent = Cm(0)
    toc_heading_style.paragraph_format.line_spacing = 1.5
    toc_heading_style.paragraph_format.space_after = Pt(14)

    return document


def add_title_page(document):
    for index, (text, bold, size) in enumerate(TITLE_PAGE):
        paragraph = document.add_paragraph()
        paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
        paragraph.paragraph_format.first_line_indent = Cm(0)
        paragraph.paragraph_format.line_spacing = 1.15
        paragraph.paragraph_format.space_before = Pt(0)
        paragraph.paragraph_format.space_after = Pt(0)
        if text:
            run = paragraph.add_run(text)
            set_run_font(run, "Times New Roman", size, bold=bold)

    details = [
        ("Гобела Артем Романович, О-П 924/2", 14),
        ("(ФИО, группа, подпись)", 12),
        ("", 14),
        ("Руководитель практики от предприятия", 14),
        ("Ершов П.В., начальник отдела ИС и ПО", 14),
        ("________________________________________", 14),
        ("(ФИО, должность, подпись)", 12),
        ("", 14),
        ("Допущен к защите ______________________", 14),
        ("(Дата)", 12),
        ("Гладких Ю.П. __________________________", 14),
        ("(ФИО, подпись)", 12),
        ("", 14),
        ("Оценка по практике ____________________", 14),
        ("(ФИО, подпись, дата)", 12),
    ]
    for line, size in details:
        paragraph = document.add_paragraph()
        paragraph.alignment = WD_ALIGN_PARAGRAPH.LEFT
        paragraph.paragraph_format.left_indent = Cm(5.7)
        paragraph.paragraph_format.first_line_indent = Cm(0)
        paragraph.paragraph_format.line_spacing = 1.15
        paragraph.paragraph_format.space_before = Pt(0)
        paragraph.paragraph_format.space_after = Pt(0)
        if line:
            run = paragraph.add_run(line)
            set_run_font(run, "Times New Roman", size)

    for text in ["", "Москва – 2026"]:
        paragraph = document.add_paragraph()
        paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
        paragraph.paragraph_format.first_line_indent = Cm(0)
        paragraph.paragraph_format.line_spacing = 1.15
        paragraph.paragraph_format.space_before = Pt(0)
        paragraph.paragraph_format.space_after = Pt(0)
        if text:
            run = paragraph.add_run(text)
            set_run_font(run, "Times New Roman", 14)

    document.add_page_break()


def add_toc(document, headings, pages):
    heading = document.add_paragraph(style="TOC Heading")
    run = heading.add_run("СОДЕРЖАНИЕ")
    set_run_font(run, "Times New Roman", 14, bold=True)

    for level, text in headings:
        paragraph = document.add_paragraph(style="TOC Entry")
        if level == 2:
            paragraph.paragraph_format.left_indent = Cm(0.8)
        elif level == 3:
            paragraph.paragraph_format.left_indent = Cm(1.6)
        page = pages.get(normalize_for_search(text), "00")
        run = paragraph.add_run(text)
        set_run_font(run, "Times New Roman", 14, bold=(level == 1))
        tab_run = paragraph.add_run("\t" + str(page))
        set_run_font(tab_run, "Times New Roman", 14, bold=(level == 1))


def add_footer(document):
    section = document.sections[0]
    footer = section.footer
    paragraph = footer.paragraphs[0]
    paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
    paragraph.paragraph_format.first_line_indent = Cm(0)
    add_page_number_field(paragraph)
    # Титульный лист не нумеруется; остальные страницы получают номер.
    section.first_page_footer.paragraphs[0].text = ""


def normalize_for_search(text):
    return re.sub(r"\s+", " ", text).strip().lower()


def parse_source(text):
    blocks = []
    lines = text.splitlines()
    index = 0
    while index < len(lines):
        line = lines[index].rstrip()
        if not line.strip():
            index += 1
            continue

        if line.startswith("```"):
            language = line[3:].strip()
            code_lines = []
            index += 1
            while index < len(lines) and not lines[index].startswith("```"):
                code_lines.append(lines[index].rstrip("\n"))
                index += 1
            index += 1
            blocks.append(("code", language, code_lines))
            continue

        if line.startswith("### "):
            blocks.append(("h3", line[4:].strip()))
            index += 1
            continue
        if line.startswith("## "):
            blocks.append(("h2", line[3:].strip()))
            index += 1
            continue
        if line.startswith("# "):
            blocks.append(("h1", line[2:].strip()))
            index += 1
            continue

        match = re.fullmatch(r"\[\[CAPTION:\s*(.+?)\]\]", line)
        if match:
            blocks.append(("caption", match.group(1).strip()))
            index += 1
            continue

        match = re.fullmatch(r"\[\[TABLE_CAPTION:\s*(.+?)\]\]", line)
        if match:
            blocks.append(("table_caption", match.group(1).strip()))
            index += 1
            continue

        match = re.fullmatch(r"\[\[SCREENSHOT:\s*(.+?)\s*\]\]", line)
        if match:
            parts = [part.strip() for part in match.group(1).split("|")]
            blocks.append(("screenshot", parts))
            index += 1
            continue

        if line.startswith("|"):
            table_rows = []
            while index < len(lines) and lines[index].strip().startswith("|"):
                row = [cell.strip() for cell in lines[index].strip().strip("|").split("|")]
                if not all(re.fullmatch(r":?-{3,}:?", cell) for cell in row):
                    table_rows.append(row)
                index += 1
            blocks.append(("table", table_rows))
            continue

        if re.match(r"^\d+\.\s+", line):
            items = []
            while index < len(lines) and re.match(r"^\d+\.\s+", lines[index].strip()):
                items.append(lines[index].strip())
                index += 1
            blocks.append(("ol", items))
            continue

        if line.startswith("- "):
            items = []
            while index < len(lines) and lines[index].strip().startswith("- "):
                items.append(lines[index].strip()[2:].strip())
                index += 1
            blocks.append(("ul", items))
            continue

        blocks.append(("p", line.strip()))
        index += 1

    return blocks


def collect_headings(blocks):
    headings = []
    for block in blocks:
        if block[0] == "h1":
            headings.append((1, block[1]))
        elif block[0] == "h2":
            headings.append((2, block[1]))
        elif block[0] == "h3":
            headings.append((3, block[1]))
    return headings


def build_docx(blocks, pages):
    document = setup_document()
    document.core_properties.title = "Информационная система «Онлайн-библиотека манги» — отчёт по учебной практике"
    document.core_properties.author = "Гобела Артем Романович"
    document.core_properties.last_modified_by = "Гобела Артем Романович"
    document.core_properties.subject = "ПМ.02. Осуществление интеграции программных модулей"
    document.core_properties.keywords = "Flask, SQLite, ReportLab, манга, веб-приложение"
    document.core_properties.comments = ""
    now = datetime.now()
    document.core_properties.created = now
    document.core_properties.modified = now

    add_title_page(document)
    add_toc(document, collect_headings(blocks), pages)
    add_footer(document)

    for block_index, block in enumerate(blocks):
        kind = block[0]
        if kind == "h1":
            paragraph = document.add_paragraph(block[1], style="Heading 1")
            for run in paragraph.runs:
                set_run_font(run, "Times New Roman", 14, bold=True)
        elif kind == "h2":
            paragraph = document.add_paragraph(block[1], style="Heading 2")
            for run in paragraph.runs:
                set_run_font(run, "Times New Roman", 14, bold=True)
        elif kind == "h3":
            paragraph = document.add_paragraph(block[1], style="Heading 3")
            for run in paragraph.runs:
                set_run_font(run, "Times New Roman", 14, bold=True)
        elif kind == "p":
            paragraph = document.add_paragraph(style="Normal")
            add_inline_bold(paragraph, block[1])
        elif kind == "caption":
            add_caption(document, block[1])
        elif kind == "table_caption":
            # Подпись создаётся внутри add_table; здесь ничего не добавляем.
            continue
        elif kind == "table":
            # Подпись идёт непосредственно перед таблицей в исходнике.
            caption = next(
                (blocks[candidate][1]
                 for candidate in range(block_index - 1, -1, -1)
                 if blocks[candidate][0] == "table_caption"),
                "Таблица",
            )
            add_table(document, caption, block[1])
        elif kind == "code":
            add_code_block(document, block[2])
        elif kind == "ol":
            for item in block[1]:
                paragraph = document.add_paragraph(style="Normal")
                paragraph.alignment = WD_ALIGN_PARAGRAPH.LEFT
                paragraph.paragraph_format.left_indent = Cm(1.25)
                paragraph.paragraph_format.first_line_indent = Cm(-0.65)
                add_inline_bold(paragraph, item)
        elif kind == "ul":
            for item in block[1]:
                paragraph = document.add_paragraph(style="Normal")
                paragraph.alignment = WD_ALIGN_PARAGRAPH.LEFT
                paragraph.paragraph_format.left_indent = Cm(1.25)
                paragraph.paragraph_format.first_line_indent = Cm(-0.65)
                add_inline_bold(paragraph, "• " + item)
        elif kind == "screenshot":
            parts = block[1]
            if len(parts) == 4:
                marker, path, caption, width = parts
                make_picture_paragraph(document, path, float(width))
                add_caption(document, caption)

    document.save(DOCX_OUT)


def build_markdown(blocks, headings, pages):
    lines = []
    lines.append("Автономная некоммерческая организация профессионального образования")
    lines.append("")
    lines.append("«Колледж мировой экономики и передовых технологий»")
    lines.append("")
    lines.append("**О Т Ч Ё Т**")
    lines.append("")
    lines.append("**о прохождении учебной (по профилю специальности) практики**")
    lines.append("")
    lines.append("УП.02.01 УЧЕБНАЯ ПРАКТИКА")
    lines.append("")
    lines.append("Информационная система «Онлайн-библиотека манги»")
    lines.append("")
    lines.append("в рамках освоения ПМ.02 «Осуществление интеграции программных модулей»")
    lines.append("")
    lines.append("Гобела Артем Романович, О-П 924/2")
    lines.append("")
    lines.append("Руководитель практики от предприятия: Ершов П.В., начальник отдела ИС и ПО")
    lines.append("")
    lines.append("Допущен к защите: Гладких Ю.П.")
    lines.append("")
    lines.append("Оценка по практике: ____________________")
    lines.append("")
    lines.append("Москва – 2026")
    lines.append("")
    lines.append("---")
    lines.append("")
    lines.append("## СОДЕРЖАНИЕ")
    lines.append("")
    for level, text in headings:
        prefix = "  " if level == 2 else ("    " if level == 3 else "")
        lines.append(f"{prefix}- {text} — {pages.get(normalize_for_search(text), '00')}")
    lines.append("")
    lines.append("---")
    lines.append("")

    for block in blocks:
        kind = block[0]
        if kind == "h1":
            lines.append(f"# {block[1]}")
            lines.append("")
        elif kind == "h2":
            lines.append(f"## {block[1]}")
            lines.append("")
        elif kind == "h3":
            lines.append(f"### {block[1]}")
            lines.append("")
        elif kind == "p":
            lines.append(block[1])
            lines.append("")
        elif kind == "caption":
            lines.append(f"*{block[1]}*")
            lines.append("")
        elif kind == "table_caption":
            lines.append(f"**{block[1]}**")
            lines.append("")
        elif kind == "table":
            for row_index, row in enumerate(block[1]):
                lines.append("| " + " | ".join(row) + " |")
                if row_index == 0:
                    lines.append("|" + "|".join(["---"] * len(row)) + "|")
            lines.append("")
        elif kind == "code":
            lines.append(f"```{block[1]}")
            lines.extend(block[2])
            lines.append("```")
            lines.append("")
        elif kind == "ol":
            for item in block[1]:
                lines.append(item)
            lines.append("")
        elif kind == "ul":
            for item in block[1]:
                lines.append(f"- {item}")
            lines.append("")
        elif kind == "screenshot":
            marker, path, caption, width = block[1]
            lines.append(f"[СКРИНШОТ: {marker}]")
            lines.append("")
            lines.append(f"*{caption}*")
            lines.append("")
            lines.append(f"Файл: [{path}]({path})")
            lines.append("")

    MD_OUT.write_text("\n".join(lines).rstrip() + "\n", encoding="utf-8")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--pages", default=str(PAGES_FILE))
    args = parser.parse_args()

    pages_path = Path(args.pages)
    pages = {}
    if pages_path.exists():
        pages = json.loads(pages_path.read_text(encoding="utf-8"))

    blocks = parse_source(SOURCE.read_text(encoding="utf-8"))
    headings = collect_headings(blocks)
    build_docx(blocks, pages)
    build_markdown(blocks, headings, pages)
    print(f"DOCX: {DOCX_OUT}")
    print(f"Markdown: {MD_OUT}")
    print(f"Headings: {len(headings)}; page mapping: {len(pages)}")


if __name__ == "__main__":
    main()
