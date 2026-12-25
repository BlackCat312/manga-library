"""Сборка отчёта по этапу 1 дополнительного задания (React Native)."""

from pathlib import Path

from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.shared import Cm, Pt

from build_report import (
    add_caption,
    add_code_block,
    add_footer,
    add_table,
    set_run_font,
    setup_document,
)

ROOT = Path(__file__).resolve().parent.parent
OUT_DOCX = ROOT / "report" / "mobile-stage-1.docx"
SHOTS = ROOT / "screenshots" / "mobile"


def add_title_page(document):
    lines = [
        ("Автономная некоммерческая организация профессионального образования", True),
        ("«Колледж мировой экономики и передовых технологий»", True),
        ("", False),
        ("", False),
        ("О Т Ч Ё Т", True),
        ("по дополнительному заданию", True),
        ("УП.02.01 УЧЕБНАЯ ПРАКТИКА", False),
        ("", False),
        ("в рамках освоения ПМ.02", False),
        ("«Осуществление интеграции программных модулей»", False),
        ("", False),
        ("Этап 1. От структуры JSON к первому экрану приложения", True),
        ("", False),
        ("Мобильное приложение «Манга-полка»", True),
        ("", False),
        ("", False),
        ("", False),
    ]
    for text, bold in lines:
        paragraph = document.add_paragraph()
        paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
        paragraph.paragraph_format.first_line_indent = Cm(0)
        paragraph.paragraph_format.line_spacing = 1.15
        paragraph.paragraph_format.space_before = Pt(0)
        paragraph.paragraph_format.space_after = Pt(0)
        if text:
            run = paragraph.add_run(text)
            set_run_font(run, "Times New Roman", 14, bold=bold)

    for text, size in [
        ("Гобела Артем Романович, О-П 924/2", 14),
        ("(ФИО, группа, подпись)", 12),
    ]:
        paragraph = document.add_paragraph()
        paragraph.alignment = WD_ALIGN_PARAGRAPH.LEFT
        paragraph.paragraph_format.left_indent = Cm(5.7)
        paragraph.paragraph_format.first_line_indent = Cm(0)
        paragraph.paragraph_format.line_spacing = 1.15
        paragraph.paragraph_format.space_before = Pt(0)
        paragraph.paragraph_format.space_after = Pt(0)
        run = paragraph.add_run(text)
        set_run_font(run, "Times New Roman", size)

    paragraph = document.add_paragraph()
    paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
    paragraph.paragraph_format.first_line_indent = Cm(0)
    paragraph.paragraph_format.line_spacing = 1.15
    paragraph.paragraph_format.space_before = Pt(330)
    paragraph.paragraph_format.space_after = Pt(0)
    run = paragraph.add_run("Москва – 2026")
    set_run_font(run, "Times New Roman", 14)


def add_paragraph(document, text):
    paragraph = document.add_paragraph()
    run = paragraph.add_run(text)
    set_run_font(run, "Times New Roman", 14)
    return paragraph


def add_figure(document, filename, caption, width_cm):
    paragraph = document.add_paragraph()
    paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
    paragraph.paragraph_format.first_line_indent = Cm(0)
    paragraph.paragraph_format.keep_with_next = True
    run = paragraph.add_run()
    run.add_picture(str(SHOTS / filename), width=Cm(width_cm))
    add_caption(document, caption)


def build():
    document = setup_document()
    document.core_properties.title = "Мобильное приложение «Манга-полка» — этап 1"
    document.core_properties.author = "Гобела Артем Романович"
    document.core_properties.last_modified_by = "Гобела Артем Романович"
    document.core_properties.subject = "Дополнительное задание. Этап 1"
    document.core_properties.comments = ""

    add_footer(document)
    add_title_page(document)

    document.add_heading("1 Предметная область и назначение приложения", level=1)

    document.add_heading("1.1 Предметная область", level=2)
    add_paragraph(
        document,
        "Основной проект «Онлайн-библиотека манги» предназначен для каталогизации "
        "манги, чтения глав, ведения читательского прогресса и отзывов. Его "
        "веб-часть работает на Flask и SQLite и содержит демонстрационный каталог "
        "из 18 произведений, 54 глав и 27 отзывов.",
    )
    add_paragraph(
        document,
        "Дополнительное задание развивает эту предметную область в мобильном "
        "направлении. Приложение «Манга-полка» представляет личный список чтения "
        "читателя: произведение, его жанр, приоритет чтения, плановое время и "
        "отметку о завершении. Данные мобильной версии хранятся локально в "
        "data.json, поэтому первый экран не зависит от сервера и доступен без сети.",
    )

    document.add_heading("1.2 Назначение, цель и задачи", level=2)
    add_paragraph(
        document,
        "Мобильное приложение предназначено для читателя, который ведёт личный "
        "список манги и хочет контролировать, что уже прочитано, а что только "
        "находится в планах. Оно помогает видеть жанр, приоритет и плановое время "
        "чтения, а также отмечать завершённые произведения.",
    )
    add_paragraph(
        document,
        "Цель этапа — спроектировать структуру локальных данных и реализовать "
        "первый экран React Native-приложения со списком записей и отдельной "
        "карточкой.",
    )
    add_paragraph(document, "Задачи этапа:")
    for text in [
        "1) описать предметную область и назначение приложения;",
        "2) спроектировать JSON-файл и подготовить не менее 12 записей;",
        "3) спроектировать главный экран и одну карточку;",
        "4) реализовать FlatList, отдельный компонент карточки, счётчик и пустое состояние;",
        "5) проверить количество записей, прокрутку, длинное название и пустой массив.",
    ]:
        add_paragraph(document, text)

    document.add_heading("2 Структура JSON-файла", level=1)

    document.add_heading("2.1 Поля и ограничения", level=2)
    add_paragraph(
        document,
        "Файл mobile/data.json представляет собой массив объектов. Имена и типы "
        "полей сохранены по выданной структуре; семантика адаптирована под мангу: "
        "subject означает жанр, priority — приоритет чтения, estimatedHours — "
        "плановое время чтения, completed — признак прочитанного произведения.",
    )
    add_table(
        document,
        "Таблица 1 – Структура одной записи data.json",
        [
            ["Поле", "Тип", "Ограничение", "Назначение"],
            ["id", "целое число", "Уникальное положительное", "Идентификатор тайтла"],
            ["title", "строка", "Непустая, до 100 символов", "Название манги"],
            ["subject", "строка", "Непустая", "Жанр (в задании — дисциплина)"],
            ["priority", "целое число", "От 1 до 3", "Приоритет чтения"],
            ["estimatedHours", "число", "Больше 0", "Плановое время чтения, ч"],
            ["completed", "логическое", "true или false", "Произведение прочитано"],
        ],
    )

    document.add_heading("2.2 Набор данных", level=2)
    add_paragraph(
        document,
        "Подготовлено 18 записей. Они охватывают 12 жанров, содержат оба значения "
        "completed (2 прочитанных и 16 запланированных), все три приоритета "
        "(2 записи с приоритетом 1, 2 — с приоритетом 2, 14 — с приоритетом 3) и "
        "плановое время от 3,2 до 4,3 часа. Идентификаторы уникальны.",
    )
    add_paragraph(
        document,
        "Источником названий и жанров послужил демонстрационный каталог "
        "веб-приложения. Приоритет и отметка о прочтении связаны с прогрессом "
        "демонстрационного читателя, а плановое время рассчитано по суммарному "
        "числу страниц глав. Записи упорядочены по приоритету, затем по id.",
    )
    add_paragraph(document, "Пример записи:")
    add_code_block(
        document,
        [
            "[",
            "  {",
            '    "id": 1,',
            '    "title": "Berserk",',
            '    "subject": "Тёмное фэнтези",',
            '    "priority": 1,',
            '    "estimatedHours": 3.6,',
            '    "completed": true',
            "  }",
            "]",
        ],
    )

    document.add_heading("2.3 Подключение JSON к проекту", level=2)
    add_paragraph(
        document,
        "Файл data.json расположен рядом с App.js. В проекте используется "
        "стандартный импорт JSON средствами Expo/Metro:",
    )
    add_code_block(document, ["import initialData from './data.json';"])
    add_paragraph(
        document,
        "После импорта initialData является массивом из 18 объектов. Именно его "
        "длина используется для счётчика, а элементы передаются в карточки.",
    )

    document.add_heading("3 Проектирование главного экрана", level=1)

    document.add_heading("3.1 Главный экран", level=2)
    add_paragraph(
        document,
        "Экран построен по принципу «библиотека первым»: тёмный фон, крупная "
        "типографика, бумажные и красно-циановые акценты. В верхней части "
        "расположены служебная строка MANGA SHELF / 01, заголовок «МАНГА-ПОЛКА», "
        "подзаголовок и три показателя: общее число тайтлов, прочитанные и "
        "запланированные. Ниже начинается список карточек, который прокручивается "
        "до последней записи.",
    )
    add_paragraph(
        document,
        "Общее число вычисляется как initialData.length, число прочитанных — "
        "фильтрацией массива по completed. На демонстрационном наборе экран "
        "показывает 18 тайтлов, 2 прочитанных и 16 запланированных.",
    )
    add_figure(
        document,
        "mobile-main.png",
        "Рисунок 1 – Главный экран приложения «Манга-полка»",
        6.4,
    )

    document.add_heading("3.2 Карточка", level=2)
    add_paragraph(
        document,
        "Карточка вынесена в отдельный компонент MangaCard и получает запись через "
        "props. Слева показана цветная полоса приоритета, в верхней строке — id "
        "записи и метка P1–P3, затем жанр, название, плановое время и статус. "
        "Прочитанные произведения отмечены бумажной плашкой «ПРОЧИТАНО», "
        "запланированные — контурной плашкой «В ПЛАНАХ».",
    )
    add_figure(
        document,
        "mobile-card.png",
        "Рисунок 2 – Карточка записи Berserk",
        11.5,
    )

    document.add_heading("4 Реализация", level=1)

    document.add_heading("4.1 FlatList и счётчик", level=2)
    add_paragraph(
        document,
        "Главный экран использует FlatList. Счётчик берётся из длины массива, "
        "остальные показатели рассчитываются по тем же данным:",
    )
    add_code_block(
        document,
        [
            "const total = initialData.length;",
            "const completed = initialData.filter((item) => item.completed).length;",
            "",
            "<FlatList",
            "  data={initialData}",
            "  keyExtractor={(item) => String(item.id)}",
            "  renderItem={({ item }) => <MangaCard item={item} />}",
            "  ListHeaderComponent={<Header total={total} completed={completed} />}",
            "  ListEmptyComponent={<EmptyList />}",
            "/>",
        ],
    )

    document.add_heading("4.2 Карточка через props", level=2)
    add_paragraph(
        document,
        "Компонент MangaCard получает объект item и не зависит от глобального "
        "массива. Это позволяет позже переиспользовать карточку в фильтрах, "
        "избранном и других экранах:",
    )
    add_code_block(
        document,
        [
            "export default function MangaCard({ item }) {",
            "  const accent = priorityColors[item.priority] || colors.dim;",
            "  return (",
            "    <View style={[styles.card, { borderLeftColor: accent }]}>",
            "      <Text>{item.subject.toUpperCase()}</Text>",
            "      <Text numberOfLines={2} ellipsizeMode=\"tail\">",
            "        {item.title}",
            "      </Text>",
            "      <Text>{item.estimatedHours.toFixed(1)} ч</Text>",
            "      <Text>{item.completed ? '✓ ПРОЧИТАНО' : 'В ПЛАНАХ'}</Text>",
            "    </View>",
            "  );",
            "}",
        ],
    )

    document.add_heading("4.3 Пустое состояние", level=2)
    add_paragraph(
        document,
        "Для пустого массива предусмотрен ListEmptyComponent. Он выводит "
        "крупный номер 00, заголовок «СПИСОК ПУСТ» и подсказку добавить записи в "
        "data.json. Заголовок и счётчики при этом остаются на экране и показывают "
        "нулевые значения.",
    )

    document.add_heading("5 Проверка результата", level=1)

    document.add_heading("5.1 Данные", level=2)
    add_paragraph(
        document,
        "Проверка data.json выполняется командой npm run validate:data. Скрипт "
        "подтвердил 18 записей, 12 категорий subject, 2 прочитанных и 16 "
        "запланированных записей, уникальность id, допустимые типы и ограничения "
        "полей, а также наличие обоих значений completed.",
    )

    document.add_heading("5.2 Список и длинные названия", level=2)
    add_paragraph(
        document,
        "В собранном web-варианте приложения отображаются 18 карточек, счётчик "
        "показывает 18 тайтлов. Список прокручивается до последней записи No. 18 "
        "Nausicaa of the Valley of the Wind; длинное название переносится на две "
        "строки и не выходит за пределы карточки. После последней записи виден "
        "служебный футер.",
    )
    add_figure(
        document,
        "mobile-bottom.png",
        "Рисунок 3 – Последняя запись после прокрутки списка",
        6.2,
    )

    document.add_heading("5.3 Пустой массив", level=2)
    add_paragraph(
        document,
        "Для проверки пустого состояния содержимое data.json временно заменялось "
        "на []. Приложение показало 0 тайтлов, 0 прочитанных, 0 запланированных и "
        "сообщение «СПИСОК ПУСТ». Затем исходные 18 записей были возвращены, "
        "проверка данных и сборка повторены.",
    )
    add_figure(
        document,
        "mobile-empty-main.png",
        "Рисунок 4 – Состояние пустого списка",
        6.4,
    )

    document.add_heading("ЗАКЛЮЧЕНИЕ", level=1)
    add_paragraph(
        document,
        "На этапе 1 спроектирован массив из 18 записей с полями id, title, subject, "
        "priority, estimatedHours и completed, подготовлен первый экран на "
        "React Native с FlatList и отдельной карточкой, реализованы счётчик и "
        "пустое состояние. Данные проверены скриптом, список прокручивается до "
        "конца, длинное название обрабатывается, пустой массив отображается "
        "корректно.",
    )
    add_paragraph(
        document,
        "Структура данных готова к следующим этапам: фильтрации по жанру и "
        "приоритету, сортировке, поиску и редактированию отметки о прочтении.",
    )

    document.add_heading("СПИСОК ИСПОЛЬЗОВАННЫХ ИСТОЧНИКОВ", level=1)
    for text in [
        "1. React Native. FlatList : [сайт]. — URL: https://reactnative.dev/docs/flatlist (дата обращения: 24.12.2026).",
        "2. Expo. Documentation : [сайт]. — URL: https://docs.expo.dev/ (дата обращения: 24.12.2026).",
        "3. JSON. RFC 8259 : [сайт]. — URL: https://www.rfc-editor.org/rfc/rfc8259 (дата обращения: 24.12.2026).",
    ]:
        source_paragraph = add_paragraph(document, text)
        source_paragraph.alignment = WD_ALIGN_PARAGRAPH.LEFT

    document.save(OUT_DOCX)
    print(OUT_DOCX)


if __name__ == "__main__":
    build()
