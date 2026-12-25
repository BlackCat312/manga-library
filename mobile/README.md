# Манга-полка — мобильное приложение

Дополнительное задание к проекту «Онлайн-библиотека манги», этапы 1–4 и
интеграция с сайтом. Отчёт по этапу 1:
[PDF](../report/mobile-stage-1.pdf) и [DOCX](../report/mobile-stage-1.docx).
Приложение показывает личный список чтения, приоритеты, плановое время и
отметку о прочтении. Начальные данные полки берутся из `data.json`; после
первого изменения используется локальное хранилище. Для разделов сайта
(аккаунт, каталог, чтение, профиль, админка) приложение обращается к API
Flask-сайта.

## Связь с сайтом

Один аккаунт работает и на сайте, и в приложении:

- вход и регистрация идут через `/api/login` и `/api/register`;
- токен хранится в AsyncStorage под ключом
  `practice:manga-shelf:token`;
- профиль, роль, email и дата регистрации отдаются `/api/me` и
  показываются в разделе «Профиль»;
- роль `admin` видит раздел «Админка» и может создавать, изменять и удалять
  мангу через `/api/manga` — эти же изменения сразу видны на сайте;
- роль `user` не видит админку;
- каталог, тайтл, главы, отзывы, избранное и прогресс чтения берутся с сайта;
  чтение главы через `/api/chapters/<id>` обновляет `last_chapter` в
  `/api/readings`, поэтому прогресс виден в профиле сайта;
- «Манга-полка» с полями `priority`, `estimatedHours`, `completed` остаётся
  локальной, как и было выбрано для этого проекта;
- в шапке главного экрана и в профиле доступны «Сменить аккаунт» и «Выйти»:
  смена аккаунта выходит из текущего и открывает отдельное окно входа, после
  чего можно войти под другим пользователем; локальная полка при этом
  сохраняется.

Адрес API по умолчанию — `http://127.0.0.1:5000`. Его можно изменить в
форме входа в разделе «Настройки подключения»; для телефона укажите
`http://<IP компьютера>:5000`. В `app.py` разрешены CORS-origins
`http://127.0.0.1:4173–4222` и `http://localhost:4173–4222`.

Сценарии интеграции:

- [Гостевой главный экран](../screenshots/mobile/integration-home-guest.png)
- [Регистрация общего аккаунта](../screenshots/mobile/integration-auth.png)
- [Профиль обычного пользователя](../screenshots/mobile/integration-profile-user.png)
- [Каталог сайта](../screenshots/mobile/integration-catalog.png)
- [Тайтл и главы](../screenshots/mobile/integration-manga.png)
- [Чтение главы](../screenshots/mobile/integration-reader.png)
- [Профиль с прогрессом чтения](../screenshots/mobile/integration-profile-reading.png)
- [Главный экран администратора](../screenshots/mobile/integration-home-admin.png)
- [Админка каталога](../screenshots/mobile/integration-admin.png)
- [Форма добавления манги](../screenshots/mobile/integration-admin-form.png)
- [Смена аккаунта и выход в шапке](../screenshots/mobile/integration-home-account-actions.png)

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

Самый простой способ — запустить сайт (`start.bat` / `bash start.sh`) и
открыть **http://127.0.0.1:5000/mobile/**. Сайт отдаёт `mobile/dist` и API с
одного адреса; ссылка «Приложение» есть в меню сайта. Node.js, npm и интернет
для просмотра не нужны.

Можно запустить оба сервера вместе (`start-all.bat` / `bash start-all.sh`)
или только приложение (`start-mobile.bat` / `bash start-mobile.sh`).
Для проверки свайпа нужно приложение на телефоне или Android/iOS-эмуляторе.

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
├── App.js                   стек Home → Details + Auth, Profile, Catalog, Manga, Reader, Admin
├── HomeScreen.js            поиск, фильтры, сортировка, добавление, удаление и блок аккаунта
├── DetailsScreen.js         просмотр и редактирование локальной записи полки
├── AuthScreen.js            вход, регистрация и адрес API
├── ProfileScreen.js         общий профиль и чтения с сайта
├── CatalogScreen.js         каталог сайта с поиском и жанрами
├── MangaScreen.js           тайтл, главы, отзывы, избранное
├── ReaderScreen.js          чтение главы и сохранение прогресса
├── AdminScreen.js           управление каталогом для роли admin
├── api.js                   HTTP-клиент, токен и адрес сайта
├── useAuth.js               загрузка/вход/регистрация/выход
├── Wallpaper.js             обои всех экранов: cover, затемнение и лёгкое размытие
├── useBooks.js              локальная полка, AsyncStorage, loadError, retryLoad, saveBooks
├── components/AdminMangaFormModal.js форма манги для админки
├── components/FilterBar.js  поиск, категория, статус, сортировка и сброс
├── components/MangaCard.js  карточка записи, получает item через props
├── components/MangaFormModal.js форма добавления локальной записи
├── data.json                18 записей полки: id, title, subject, priority, estimatedHours, completed
├── theme.js                 цвета и шрифты
├── scripts/validate-data.js проверка JSON
├── dist/                    готовая Expo Web-сборка для start_mobile.py
└── assets/                  иконки Expo и wallpaper.jpg (обои приложения)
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

Для сайтовых разделов `App.js` получает состояние из `useAuth`, а экраны
используют `apiRequest` и `api.js`. Токен и адрес API сохраняются отдельно;
выход из приложения очищает токен, но не удаляет локальную «Манга-полку».

## Обои приложения

Загруженная картинка лежит в `assets/wallpaper.jpg` и подключается через
`Wallpaper.js` на всех экранах. Используется `resizeMode="cover"`, поэтому
изображение не растягивается; поверх него наложено затемнение и лёгкое
размытие, чтобы текст, кнопки и карточки каталога оставались читаемыми.

Обои привязаны к прокрутке: экран передаёт `onScroll` в `useWallpaperScroll`,
а `Wallpaper` сдвигает картинку с параллаксом `0.35` от содержимого. Ход
ограничен нижним краем изображения: после него картинка останавливается и
дальше не движется, фон не зацикливается. Файл попадает в `mobile/dist` при
`npm run export:web`; проверка — [прокрутка](../screenshots/mobile/integration-wallpaper-scrolled.png)
и [край картинки](../screenshots/mobile/integration-wallpaper-end.png).
