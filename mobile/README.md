# Манга-полка — мобильное приложение

Дополнительное задание к проекту «Онлайн-библиотека манги», этапы 1–4:
от структуры JSON к первому экрану приложения, затем поиск, фильтры и
сортировка, сохранение изменений в AsyncStorage и навигация по карточкам.
Отчёт по этапу 1:
[PDF](../report/mobile-stage-1.pdf) и [DOCX](../report/mobile-stage-1.docx).
Приложение показывает личный список чтения, приоритеты, плановое время и
отметку о прочтении. Начальные данные берутся из `data.json`; после первого
изменения используется локальное хранилище. Сеть и сервер не используются.

## Этап 2: поиск, фильтры и сортировка

Главный экран дополнен блоком управления:

- поиск по части названия манги — без учёта регистра и с обрезкой пробелов по краям;
- фильтр по категории: «Все категории» и 12 уникальных жанров из `data.json`;
- фильтр по статусу: «Все», «Прочитано», «Не прочитано»;
- пять режимов сортировки: исходный порядок, название А–Я, название Я–А,
  время чтения по возрастанию и по убыванию;
- счётчик «Найдено: X из Y»;
- кнопка «Сбросить», возвращающая поиск, оба фильтра и исходный порядок;
- отдельные сообщения «Список пуст» для пустого массива и «Ничего не найдено»
  для запроса без совпадений.

Числовое поле сортировки — `estimatedHours`, в интерфейсе оно подписано
«Время чтения». `sort()` применяется к копии результата `filter()`, поэтому
исходный массив не меняется.

Скриншоты этапа 2:

- [Все записи после сброса](../screenshots/mobile/stage-2-all.png)
- [Поиск, категория, статус и сортировка](../screenshots/mobile/stage-2-filtered.png)

## Этап 3: сохранение в AsyncStorage

Полный список хранится в хуке `useBooks` (`books`); `FlatList` получает
видимый список после поиска, фильтров и сортировки. Начальные записи
загружаются из `data.json`, если ключа `practice:manga-shelf:v1` ещё нет.

- `AsyncStorage.getItem` читает сохранённый массив; пустой массив `[]`
  сохраняется и загружается как пустой список.
- `saveBooks(nextBooks)` записывает весь массив, обновляет `books` и возвращает
  `true` только после успешной записи.
- `MangaFormModal` добавляет новую запись с уникальным `id`; редактирование
  перенесено на экран `DetailsScreen`.
- Удаление фильтрует полный список по `id`, поэтому скрытые фильтром записи
  не затрагиваются.
- На время сохранения кнопки, форма и экран подробностей отключаются; ошибка
  сохранения выводится рядом со списком и на экране подробностей.

Сценарии этапа 3:

- [Фильтр включён, видна одна запись](../screenshots/mobile/stage-3-filter-active.png)
- [Форма редактирования поверх фильтра](../screenshots/mobile/stage-3-filter-edit.png)
- [Форма добавления](../screenshots/mobile/stage-3-add-form.png)
- [Добавленная запись после перезапуска](../screenshots/mobile/stage-3-added-after-restart.png)
- [Правка и остальные записи после перезапуска](../screenshots/mobile/stage-3-after-restart.png)
- [Список с сохранённой правкой и соседними записями](../screenshots/mobile/stage-3-after-restart-list.png)
- [Удалённая запись отсутствует после перезапуска](../screenshots/mobile/stage-3-deleted-after-restart.png)
- [Пустой список после удаления всех записей](../screenshots/mobile/stage-3-empty.png)

## Этап 4: навигация Home → Details

Для переходов установлены `@react-navigation/native`, `@react-navigation/stack`,
`react-native-screens`, `react-native-safe-area-context`,
`react-native-gesture-handler` и `@react-native-masked-view/masked-view`.
В `App.js` стек объявлен через `createStackNavigator`, `GestureHandlerRootView`
и `NavigationContainer`.

- `HomeScreen` получает полный список `books` из `useBooks` и передаёт в
  `FlatList` только видимый результат поиска, фильтров и сортировки.
- Основная часть карточки и кнопка «Подробнее» открывают
  `Details` с параметром `{ id: item.id }`.
- `DetailsScreen` находит запись по `id`; форма позволяет менять название,
  категорию, приоритет, время чтения и статус `completed`.
- Пустое название или категория не сохраняются; выводится сообщение
  «Укажите название и категорию.». После успешного сохранения показывается
  «Изменения сохранены.».
- Подтверждённые изменения сохраняются в общем хуке `useBooks`, а значит — в
  AsyncStorage и в списке Home.
- Возврат доступен кнопкой «Назад» в заголовке стека, кнопкой внизу экрана и
  свайпом вправо от левого края (`gestureEnabled: true`,
  `gestureDirection: 'horizontal'`). На web JS-стек свайп не поддерживает.
- Поиск, фильтр и сортировка остаются в состоянии `HomeScreen`, поэтому после
  возврата продолжают действовать. Добавление и удаление остались на главном
  экране.

Сценарии этапа 4:

- [Поиск + «Прочитано» + сортировка, видны две записи](../screenshots/mobile/stage-4-home-filtered.png)
- [Подробности Berserk](../screenshots/mobile/stage-4-details-berserk.png)
- [Berserk после сохранения](../screenshots/mobile/stage-4-details-berserk-saved.png)
- [Возврат: поиск, фильтр и сортировка сохранились](../screenshots/mobile/stage-4-home-after-berserk.png)
- [Подробности Monster](../screenshots/mobile/stage-4-details-monster.png)
- [Monster после сохранения](../screenshots/mobile/stage-4-details-monster-saved.png)
- [Monster со статусом false скрыт фильтром «Прочитано»](../screenshots/mobile/stage-4-home-after-monster.png)
- [После сброса снова 18 записей](../screenshots/mobile/stage-4-home-reset.png)
- [Обе изменённые записи и остальные карточки](../screenshots/mobile/stage-4-home-reset-list.png)
- [После перезапуска правки восстановлены](../screenshots/mobile/stage-4-after-restart.png)
- [Проверка обязательного поля](../screenshots/mobile/stage-4-validation.png)

## Запуск

### Быстрый просмотр без Node.js

В корне проекта:

- Windows: двойной щелчок `start-mobile.bat`;
- macOS/Linux: `bash start-mobile.sh`.

Запускается готовая сборка `mobile/dist` на локальном Python-сервере и
открывается браузер. Это Expo Web-версия React Native-приложения; Node.js,
npm и интернет для просмотра не нужны. Для проверки свайпа нужно приложение
на телефоне или Android/iOS-эмуляторе.

### Из исходников

Нужен Node.js 20+.

```bash
cd mobile
npm install
npm run web
```

Полная сборка статической версии:

```bash
npm run export:web
```

Она обновляет `mobile/dist`, который затем отдаёт `start_mobile.py`.

Для Android/iOS используется Expo:

```bash
npm run android
npm run ios
```

`npm run ios` доступен только на macOS или через Expo Go.

## Проверка данных

```bash
npm run validate:data
```

Скрипт проверяет количество записей, уникальность `id`, типы и ограничения
полей, наличие минимум трёх категорий и обоих значений `completed`.

## Структура

```text
mobile/
├── App.js                   React Navigation, загрузка, updateBook и стек Home → Details
├── HomeScreen.js            поиск, фильтры, сортировка, добавление и удаление
├── DetailsScreen.js         просмотр и редактирование выбранной записи
├── useBooks.js              AsyncStorage, loadError, retryLoad, saveBooks
├── components/FilterBar.js  поиск, категория, статус, сортировка и сброс
├── components/MangaCard.js  карточка записи, получает item через props
├── components/MangaFormModal.js форма добавления записи
├── data.json                18 записей: поля id, title, subject, priority, estimatedHours, completed
├── theme.js                 цвета и шрифты
├── scripts/validate-data.js проверка JSON
├── dist/                    готовая Expo Web-сборка для start_mobile.py
└── assets/                  иконки Expo
```

## Соответствие структуре задания

Имена и типы полей сохранены по выданной структуре и адаптированы к манге:

| Поле | В задании | В проекте |
|---|---|---|
| `id` | идентификатор | идентификатор тайтла |
| `title` | название | название манги |
| `subject` | дисциплина | жанр |
| `priority` | приоритет 1–3 | приоритет чтения 1–3 |
| `estimatedHours` | плановое время | плановое время чтения |
| `completed` | отметка о выполнении | тайтл прочитан |

Хук `useBooks` импортирует `initialData` из `data.json`, читает AsyncStorage и
отдаёт общий список `books`. `App.js` передаёт его в `HomeScreen` и
`DetailsScreen`, а обновление одной записи выполняет через `updateBook` и
`saveBooks`. Главный экран использует `FlatList`, отдельный компонент
`MangaCard`, `useState` для строки поиска, категории, статуса и сортировки, а
также `useMemo` для вычисления видимой выборки. Счётчик «Найдено» строится по
длине этой выборки, верхние показатели — по полному списку. Ключ хранилища —
`practice:manga-shelf:v1`; при отсутствии ключа загружается `data.json`.
