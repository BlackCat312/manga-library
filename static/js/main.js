/**
 * MANGA LIBRARY — клиентская логика.
 *
 * Содержит fetch-обёртку, рендер каталога, валидацию форм, работу с
 * читательским прогрессом, личным кабинетом и CRUD-панелью администратора.
 * Фреймворки не используются: только DOM API и fetch.
 */

(() => {
    'use strict';

    // -----------------------------------------------------------------------
    // Базовые утилиты
    // -----------------------------------------------------------------------

    const $ = (selector, root = document) => root.querySelector(selector);
    const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

    const STATUS_LABELS = {
        ongoing: 'Выходит',
        completed: 'Завершено',
        hiatus: 'Приостановлено',
    };

    const ESCAPE_MAP = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
    };

    function escapeHtml(value) {
        return String(value ?? '').replace(/[&<>"']/g, (char) => ESCAPE_MAP[char]);
    }

    function debounce(callback, delay) {
        let timer = null;
        return (...args) => {
            clearTimeout(timer);
            timer = setTimeout(() => callback(...args), delay);
        };
    }

    function formatDate(value) {
        if (!value) return '';
        const date = new Date(String(value).replace(' ', 'T') + 'Z');
        if (Number.isNaN(date.getTime())) return String(value);
        return new Intl.DateTimeFormat('ru-RU', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
        }).format(date);
    }

    function formatRating(value) {
        return Number(value || 0).toFixed(1);
    }

    function pluralize(number, forms) {
        const abs = Math.abs(Number(number)) % 100;
        const last = abs % 10;
        if (abs > 10 && abs < 20) return forms[2];
        if (last > 1 && last < 5) return forms[1];
        if (last === 1) return forms[0];
        return forms[2];
    }

    function safeNext(defaultPath = '/profile') {
        const next = new URLSearchParams(window.location.search).get('next');
        if (!next || !next.startsWith('/') || next.startsWith('//')) {
            return defaultPath;
        }
        return next;
    }

    function redirectToLogin() {
        const current = window.location.pathname + window.location.search;
        window.location.href = `/login?next=${encodeURIComponent(current)}`;
    }

    function coverFor(item) {
        return item.cover_url || `/cover/${item.id || item.manga_id}.svg`;
    }

    function statusLabel(status) {
        return STATUS_LABELS[status] || status || '';
    }

    class AppError extends Error {
        constructor(message, status = 0, errors = null, data = null) {
            super(message);
            this.name = 'AppError';
            this.status = status;
            this.errors = errors;
            this.data = data;
        }
    }

    async function fetchAPI(url, options = {}) {
        const config = {
            credentials: 'same-origin',
            ...options,
            headers: {
                Accept: 'application/json',
                ...(options.headers || {}),
            },
        };

        if (config.body && typeof config.body !== 'string'){
            config.headers['Content-Type'] = 'application/json';
            config.body = JSON.stringify(config.body);
        }

        let response;
        try {
            response = await fetch(url, config);
        } catch (error) {
            throw new AppError(
                'Не удалось соединиться с сервером. Проверьте подключение и повторите попытку.',
                0,
                { network: 'Нет соединения с сервером' }
            );
        }

        const contentType = response.headers.get('content-type') || '';
        let data = null;
        if (contentType.includes('application/json')) {
            try {
                data = await response.json();
            } catch (error) {
                data = null;
            }
        } else {
            data = await response.text().catch(() => '');
        }

        if (!response.ok) {
            const errors = data && typeof data === 'object' && data.errors
                ? data.errors
                : { request: 'Сервер отклонил запрос' };
            const message = Object.values(errors)[0] || `Ошибка ${response.status}`;
            throw new AppError(message, response.status, errors, data);
        }

        return data;
    }

    // -----------------------------------------------------------------------
    // Уведомления, ошибки полей и состояние кнопок
    // -----------------------------------------------------------------------

    function showToast(message, type = 'success') {
        const container = $('#toast-container');
        if (!container) return;

        const toast = document.createElement('div');
        toast.className = `toast${type === 'error' ? ' toast--error' : ''}`;
        toast.setAttribute('role', type === 'error' ? 'alert' : 'status');
        toast.textContent = String(message);
        container.appendChild(toast);

        setTimeout(() => {
            toast.classList.add('is-leaving');
            setTimeout(() => toast.remove(), 220);
        }, 4300);
    }

    function clearFormErrors(form) {
        if (!form) return;
        $$('[data-error-for]', form).forEach((element) => {
            element.textContent = '';
        });
        $$('[data-form-error]', form).forEach((element) => {
            element.textContent = '';
        });
        $$('[aria-invalid="true"]', form).forEach((element) => {
            element.removeAttribute('aria-invalid');
        });
    }

    function findControl(form, name) {
        return Array.from(form.querySelectorAll('input, select, textarea'))
            .find((element) => element.name === name) || null;
    }

    function findErrorElement(form, name) {
        return Array.from(form.querySelectorAll('[data-error-for]'))
            .find((element) => element.dataset.errorFor === name) || null;
    }

    function showErrors(form, errors) {
        clearFormErrors(form);
        if (!form || !errors) return;

        let firstControl = null;
        const unmapped = [];

        Object.entries(errors).forEach(([name, message]) => {
            const errorElement = findErrorElement(form, name);
            const control = findControl(form, name);
            if (errorElement) {
                errorElement.textContent = String(message);
            } else {
                unmapped.push(String(message));
            }
            if (control) {
                control.setAttribute('aria-invalid', 'true');
                if (!firstControl) firstControl = control;
            }
        });

        const generic = $('[data-form-error]', form);
        if (generic && unmapped.length) {
            generic.textContent = unmapped.join(' ');
        }

        if (firstControl) {
            firstControl.focus();
        }
    }

    function setButtonBusy(button, busy) {
        if (!button) return;
        if (busy) {
            if (!button.dataset.originalText) {
                button.dataset.originalText = button.textContent;
            }
            button.disabled = true;
            button.textContent = 'Обработка…';
        } else {
            button.disabled = false;
            if (button.dataset.originalText) {
                button.textContent = button.dataset.originalText;
            }
        }
    }

    function validateEmail(value) {
        return /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(value);
    }

    function validateUsername(value) {
        return /^[\p{L}\p{N}_-]+$/u.test(value);
    }

    // -----------------------------------------------------------------------
    // Общие обработчики для всех страниц
    // -----------------------------------------------------------------------

    function initGlobal() {
        // Выход из аккаунта.
        const logoutButton = $('#logout-btn');
        if (logoutButton) {
            logoutButton.addEventListener('click', async () => {
                setButtonBusy(logoutButton, true);
                try {
                    await fetchAPI('/api/logout', { method: 'POST' });
                    window.location.href = '/';
                } catch (error) {
                    setButtonBusy(logoutButton, false);
                    showToast(error.message, 'error');
                }
            });
        }

        // Закрытие модальных окон по кнопкам с data-close-dialog.
        document.addEventListener('click', (event) => {
            const closer = event.target.closest('[data-close-dialog]');
            if (!closer) return;
            const dialog = document.getElementById(closer.dataset.closeDialog);
            if (dialog && typeof dialog.close === 'function') {
                dialog.close();
            }
        });

        // Клик по затемнённому фону dialog также закрывает окно.
        $$('dialog').forEach((dialog) => {
            dialog.addEventListener('click', (event) => {
                if (event.target === dialog) {
                    dialog.close();
                }
            });
        });

        // Ошибки исчезают при исправлении поля.
        const clearOnEdit = (event) => {
            const target = event.target;
            if (!(target instanceof HTMLInputElement ||
                  target instanceof HTMLSelectElement ||
                  target instanceof HTMLTextAreaElement)) {
                return;
            }
            const form = target.form;
            if (!form || !target.name) return;
            const errorElement = findErrorElement(form, target.name);
            if (errorElement) errorElement.textContent = '';
            target.removeAttribute('aria-invalid');
            const generic = $('[data-form-error]', form);
            if (generic) generic.textContent = '';
        };
        document.addEventListener('input', clearOnEdit);
        document.addEventListener('change', clearOnEdit);

        // Подмена недоступной обложки на встроенную SVG-заглушку.
        document.addEventListener(
            'error',
            (event) => {
                const image = event.target;
                if (!(image instanceof HTMLImageElement)) return;
                const fallback = image.dataset.fallback;
                if (!fallback) return;
                image.removeAttribute('data-fallback');
                image.src = fallback;
            },
            true
        );
    }

    // -----------------------------------------------------------------------
    // Главная страница: каталог
    // -----------------------------------------------------------------------

    function initCatalog() {
        const form = $('#filters');
        if (!form) return;

        const searchInput = $('#search-input');
        const genreFilter = $('#genre-filter');
        const resetButton = $('#reset-filters');
        const grid = $('#manga-grid');
        const pagination = $('#pagination');
        const resultsCount = $('#results-count');
        const errorBanner = $('#catalog-error');

        const params = new URLSearchParams(window.location.search);
        const rawPage = Number(params.get('page') || '1');
        const state = {
            q: (params.get('q') || '').trim().slice(0, 100),
            genre: (params.get('genre') || '').trim().slice(0, 80),
            page: Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1,
            pages: 0,
            requestId: 0,
        };

        searchInput.value = state.q;

        function updateUrl() {
            const nextParams = new URLSearchParams();
            if (state.q) nextParams.set('q', state.q);
            if (state.genre) nextParams.set('genre', state.genre);
            if (state.page > 1) nextParams.set('page', String(state.page));
            const query = nextParams.toString();
            window.history.replaceState(null, '', window.location.pathname + (query ? `?${query}` : ''));
        }

        function setLoading(loading) {
            grid.classList.toggle('is-loading', loading);
            grid.setAttribute('aria-busy', loading ? 'true' : 'false');
        }

        function showError(error) {
            errorBanner.textContent = error.message;
            errorBanner.hidden = false;
        }

        function hideError() {
            errorBanner.hidden = true;
            errorBanner.textContent = '';
        }

        function fillGenres(genres) {
            const current = state.genre;
            genreFilter.innerHTML = '<option value="">Все жанры</option>' +
                (genres || []).map((genre) =>
                    `<option value="${escapeHtml(genre)}">${escapeHtml(genre)}</option>`
                ).join('');

            if (current && !Array.from(genreFilter.options).some((option) => option.value === current)) {
                const option = document.createElement('option');
                option.value = current;
                option.textContent = current;
                genreFilter.appendChild(option);
            }
            genreFilter.value = current;
        }

        function cardTemplate(manga) {
            const id = Number(manga.id);
            const title = escapeHtml(manga.title);
            const author = escapeHtml(manga.author);
            const genre = escapeHtml(manga.genre);
            const cover = escapeHtml(coverFor(manga));
            const rating = formatRating(manga.rating);
            const chapters = Number(manga.chapters_count || 0);
            const reviews = Number(manga.reviews_count || 0);
            const number = String(id).padStart(4, '0');
            const href = `/manga/${id}`;
            const glitch = ((id - 1) % 4) + 1;

            return `
                <a class="thread-card thread-card--glitch-${glitch}" href="${href}" style="--cover: url('${cover}')" aria-label="${title} — открыть запись">
                    <div class="thread-card__bar">
                        <span class="no">No. ${number}</span>
                        <span class="op">OP</span>
                        <span class="score">★ ${rating}</span>
                    </div>
                    <div class="thread-card__img">
                        <img src="${cover}" alt="Обложка манги ${title}"
                             loading="lazy" decoding="async"
                             data-fallback="/cover/${id}.svg">
                    </div>
                    <div class="thread-card__body">
                        <span class="thread-card__arrow" aria-hidden="true">↗</span>
                        <h3 class="thread-card__title">${title}</h3>
                        <p class="thread-card__author">${author}</p>
                        <div class="thread-card__data">
                            <span>${escapeHtml(manga.year)}</span>
                            <span>${genre}</span>
                            <span class="replies">${reviews} ${pluralize(reviews, ['отзыв', 'отзыва', 'отзывов'])}</span>
                            <span>${chapters} ${pluralize(chapters, ['глава', 'главы', 'глав'])}</span>
                        </div>
                    </div>
                </a>
            `;
        }

        function renderCatalog(data) {
            fillGenres(data.genres);
            state.page = data.page;
            state.pages = data.pages;

            resultsCount.innerHTML = data.total
                ? `найдено: <strong>${data.total}</strong><br>страница ${data.page} из ${Math.max(1, data.pages)}`
                : 'найдено: 0';

            if (!data.items.length) {
                grid.innerHTML = `
                    <div class="empty-state">
                        <h3>Ничего не найдено</h3>
                        <p>Попробуйте изменить поисковую строку или сбросить фильтр по жанру.</p>
                        <button type="button" class="btn btn-ghost btn-small" data-reset-catalog>Сбросить фильтры</button>
                    </div>
                `;
                pagination.innerHTML = '';
                return;
            }

            grid.innerHTML = data.items.map(cardTemplate).join('');
            renderPagination(data.pages, data.page);
        }

        function renderPagination(pages, current) {
            if (!pages || pages <= 1) {
                pagination.innerHTML = '';
                return;
            }

            const buttons = [];
            buttons.push(
                `<button type="button" class="page" data-page="${current - 1}" ${current <= 1 ? 'disabled' : ''} aria-label="Предыдущая страница">←</button>`
            );

            const pageNumbers = [];
            if (pages <= 7) {
                for (let number = 1; number <= pages; number += 1) pageNumbers.push(number);
            } else {
                pageNumbers.push(1);
                if (current > 4) pageNumbers.push('left-ellipsis');
                const start = Math.max(2, current - 2);
                const end = Math.min(pages - 1, current + 2);
                for (let number = start; number <= end; number += 1) pageNumbers.push(number);
                if (current < pages - 3) pageNumbers.push('right-ellipsis');
                pageNumbers.push(pages);
            }

            pageNumbers.forEach((number) => {
                if (typeof number === 'string') {
                    buttons.push('<span class="page page--gap" aria-hidden="true">…</span>');
                } else {
                    buttons.push(
                        `<button type="button" class="page ${number === current ? 'page--active' : ''}" data-page="${number}" ${number === current ? 'aria-current="page"' : ''} aria-label="Страница ${number}">${number}</button>`
                    );
                }
            });

            buttons.push(
                `<button type="button" class="page" data-page="${current + 1}" ${current >= pages ? 'disabled' : ''} aria-label="Следующая страница">→</button>`
            );
            pagination.innerHTML = buttons.join('');
        }

        async function loadCatalog() {
            state.requestId += 1;
            const requestId = state.requestId;
            setLoading(true);
            hideError();
            resultsCount.textContent = 'Загрузка каталога…';

            const query = new URLSearchParams();
            if (state.q) query.set('q', state.q);
            if (state.genre) query.set('genre', state.genre);
            query.set('page', String(state.page));
            query.set('per_page', '12');

            try {
                const data = await fetchAPI(`/api/manga?${query.toString()}`);
                if (requestId !== state.requestId) return;
                renderCatalog(data);
                updateUrl();
            } catch (error) {
                if (requestId !== state.requestId) return;
                showError(error);
                resultsCount.textContent = 'Ошибка загрузки';
                grid.innerHTML = `
                    <div class="empty-state">
                        <h3>Каталог недоступен</h3>
                        <p>${escapeHtml(error.message)}</p>
                        <button type="button" class="btn btn-primary btn-small" data-retry-catalog>Повторить</button>
                    </div>
                `;
                pagination.innerHTML = '';
            } finally {
                if (requestId === state.requestId) setLoading(false);
            }
        }

        async function loadLibraryStats() {
            try {
                const stats = await fetchAPI('/api/stats');
                const set = (selector, value) => {
                    const element = $(selector);
                    if (element) element.textContent = value;
                };
                const total = Number(stats.total_manga || 0);
                const chapters = Number(stats.total_chapters || 0);
                const reviews = Number(stats.total_reviews || 0);

                set('#stat-total', total);
                set('#stat-chapters', chapters);
                set('#stat-reviews', reviews);
                set('#stat-total-label', pluralize(total, ['запись', 'записи', 'записей']));
                set('#stat-chapters-label', pluralize(chapters, ['глава', 'главы', 'глав']));
                set('#stat-reviews-label', pluralize(reviews, ['отзыв', 'отзыва', 'отзывов']));
            } catch (error) {
                // Блок статистики не является критичным для каталога.
            }
        }

        const searchDebounced = debounce(() => {
            const value = searchInput.value.trim().slice(0, 100);
            if (value === state.q) return;
            state.q = value;
            state.page = 1;
            loadCatalog();
        }, 350);

        form.addEventListener('submit', (event) => {
            event.preventDefault();
            state.q = searchInput.value.trim().slice(0, 100);
            state.page = 1;
            loadCatalog();
        });

        searchInput.addEventListener('input', searchDebounced);
        genreFilter.addEventListener('change', () => {
            state.genre = genreFilter.value;
            state.page = 1;
            loadCatalog();
        });

        resetButton.addEventListener('click', () => {
            searchInput.value = '';
            genreFilter.value = '';
            state.q = '';
            state.genre = '';
            state.page = 1;
            loadCatalog();
        });

        grid.addEventListener('click', (event) => {
            if (event.target.closest('[data-reset-catalog]')) {
                resetButton.click();
            }
            if (event.target.closest('[data-retry-catalog]')) {
                loadCatalog();
            }
        });

        pagination.addEventListener('click', (event) => {
            const button = event.target.closest('[data-page]');
            if (!button || button.disabled) return;
            const page = Number(button.dataset.page);
            if (!Number.isInteger(page) || page < 1 || page > state.pages) return;
            state.page = page;
            loadCatalog();
            document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });

        loadLibraryStats();
        loadCatalog();
    }

    // -----------------------------------------------------------------------
    // Страница входа и регистрации
    // -----------------------------------------------------------------------

    function validateLoginPayload(payload) {
        const errors = {};
        if (!payload.username) {
            errors.username = 'Введите логин или email';
        } else if (payload.username.length < 3) {
            errors.username = 'Логин должен содержать минимум 3 символа';
        }
        if (!payload.password) {
            errors.password = 'Введите пароль';
        } else if (payload.password.length < 6) {
            errors.password = 'Пароль должен содержать минимум 6 символов';
        }
        return errors;
    }

    function validateRegisterPayload(payload) {
        const errors = {};
        if (!payload.username) {
            errors.username = 'Введите логин';
        } else if (payload.username.length < 3) {
            errors.username = 'Логин должен содержать минимум 3 символа';
        } else if (payload.username.length > 32) {
            errors.username = 'Логин не должен превышать 32 символа';
        } else if (!validateUsername(payload.username)) {
            errors.username = 'Логин может содержать буквы, цифры, дефис и подчёркивание';
        }

        if (!payload.email) {
            errors.email = 'Введите email';
        } else if (!validateEmail(payload.email)) {
            errors.email = 'Введите корректный email';
        }

        if (!payload.password) {
            errors.password = 'Введите пароль';
        } else if (payload.password.length < 6) {
            errors.password = 'Пароль должен содержать минимум 6 символов';
        } else if (payload.password.length > 128) {
            errors.password = 'Пароль не должен превышать 128 символов';
        }

        if (!payload.password_confirm) {
            errors.password_confirm = 'Повторите пароль';
        } else if (payload.password !== payload.password_confirm) {
            errors.password_confirm = 'Пароли не совпадают';
        }

        return errors;
    }

    function initLogin() {
        const form = $('#login-form');
        if (!form) return;
        const submitButton = $('#login-submit');

        form.addEventListener('submit', async (event) => {
            event.preventDefault();
            const payload = {
                username: form.elements.username.value.trim(),
                password: form.elements.password.value,
            };
            const errors = validateLoginPayload(payload);
            if (Object.keys(errors).length) {
                showErrors(form, errors);
                return;
            }
            clearFormErrors(form);
            setButtonBusy(submitButton, true);

            try {
                await fetchAPI('/api/login', { method: 'POST', body: payload });
                window.location.href = safeNext();
            } catch (error) {
                if (error.status === 400 || error.status === 401) {
                    showErrors(form, error.errors || { password: error.message });
                } else {
                    showErrors(form, { request: error.message });
                }
            } finally {
                setButtonBusy(submitButton, false);
            }
        });
    }

    function initRegister() {
        const form = $('#register-form');
        if (!form) return;
        const submitButton = $('#register-submit');

        form.addEventListener('submit', async (event) => {
            event.preventDefault();
            const payload = {
                username: form.elements.username.value.trim(),
                email: form.elements.email.value.trim(),
                password: form.elements.password.value,
                password_confirm: form.elements.password_confirm.value,
            };
            const errors = validateRegisterPayload(payload);
            if (Object.keys(errors).length) {
                showErrors(form, errors);
                return;
            }
            clearFormErrors(form);
            setButtonBusy(submitButton, true);

            try {
                await fetchAPI('/api/register', {
                    method: 'POST',
                    body: {
                        username: payload.username,
                        email: payload.email,
                        password: payload.password,
                    },
                });
                showToast('Аккаунт создан. Открываем личный кабинет.');
                window.location.href = safeNext();
            } catch (error) {
                if (error.status === 400) {
                    showErrors(form, error.errors || { request: error.message });
                } else {
                    showErrors(form, { request: error.message });
                }
            } finally {
                setButtonBusy(submitButton, false);
            }
        });
    }

    // -----------------------------------------------------------------------
    // Страница тайтла
    // -----------------------------------------------------------------------

    function initMangaPage() {
        const detailContainer = $('#manga-detail');
        if (!detailContainer) return;

        const mangaId = Number(document.body.dataset.mangaId);
        const isAuthenticated = document.body.dataset.authenticated === 'true';
        const state = {
            detail: null,
            reading: null,
        };

        const chaptersPanel = $('#chapters-panel');
        const reviewsPanel = $('#reviews-panel');
        const chaptersList = $('#chapters-list');
        const reviewsList = $('#reviews-list');
        const reviewForm = $('#review-form');
        const reviewSubmit = $('#review-submit');

        function progressPercent(reading, maxChapter) {
            if (!reading || !maxChapter) return 0;
            return Math.min(100, Math.round((reading.last_chapter / maxChapter) * 1000) / 10);
        }

        function progressMarkup() {
            if (!isAuthenticated) return '';
            const reading = state.reading;
            const chapters = state.detail.chapters || [];
            const maxChapter = chapters.length
                ? Math.max(...chapters.map((chapter) => Number(chapter.chapter_number)))
                : 0;
            const lastChapter = reading ? Number(reading.last_chapter) : 0;
            const percent = progressPercent(reading, maxChapter);
            const favorite = Boolean(reading && reading.is_favorite);
            const progressLabel = maxChapter
                ? `Глава ${lastChapter} из ${maxChapter}`
                : 'Главы ещё не добавлены';

            return `
                <div class="progress" id="detail-progress">
                    <div class="progress__row">
                        <span>прогресс чтения</span>
                        <span><strong id="progress-label">${escapeHtml(progressLabel)}</strong> · <span id="progress-percent">${percent}%</span></span>
                    </div>
                    <div class="progress__bar" role="progressbar" aria-valuemin="0"
                         aria-valuemax="100" aria-valuenow="${percent}" aria-label="Прогресс чтения">
                        <span id="progress-bar" style="width: ${percent}%"></span>
                    </div>
                </div>
            `;
        }

        function detailTemplate() {
            const manga = state.detail.manga;
            const average = Number(state.detail.average_rating || 0);
            const reviewsCount = Number(state.detail.reviews_count || 0);
            const chaptersCount = Number(manga.chapters_count || 0);
            const cover = escapeHtml(coverFor(manga));
            const coverName = escapeHtml(String(coverFor(manga)).split('/').pop() || 'cover');
            const title = escapeHtml(manga.title);
            const number = String(manga.id).padStart(4, '0');
            const loginHref = `/login?next=${encodeURIComponent(`/manga/${mangaId}`)}`;
            const firstChapter = state.detail.chapters && state.detail.chapters[0];
            const readerLoginHref = firstChapter
                ? `/login?next=${encodeURIComponent(`/read/${firstChapter.id}`)}`
                : loginHref;
            const favorite = Boolean(state.reading && state.reading.is_favorite);
            const status = escapeHtml(manga.status_label || statusLabel(manga.status));

            const actions = isAuthenticated
                ? `
                    <button type="button" class="btn btn--solid" id="read-btn">Читать</button>
                    <button type="button" class="btn" id="favorite-btn"
                            aria-pressed="${favorite}">
                        ${favorite ? '★ В закладках' : '☆ В закладки'}
                    </button>
                `
                : `
                    <a class="btn btn--solid" href="${readerLoginHref}">Читать</a>
                    <a class="btn" href="${loginHref}">Войти</a>
                `;

            const chaptersLabel = `${chaptersCount} ${pluralize(chaptersCount, ['глава', 'главы', 'глав'])}`;
            const reviewsLabel = `${reviewsCount} ${pluralize(reviewsCount, ['отзыв', 'отзыва', 'отзывов'])}`;

            return `
                <header class="thread-head">
                    <div>
                        <p class="kicker">// запись каталога</p>
                        <h1 id="op-title">${title}</h1>
                    </div>
                    <p class="thread-head__meta">
                        <strong>No. ${number}</strong> / OP<br>
                        ${reviewsLabel} / ${chaptersLabel}<br>
                        статус: ${status}
                    </p>
                </header>
                <article class="post" aria-labelledby="op-title">
                    <div class="post__meta">
                        <span class="post__no">No. ${number}</span>
                        <span class="post__op">OP</span>
                        <span>${formatDate(manga.created_at)}</span>
                        <span>каталог</span>
                    </div>
                    <div class="op">
                        <figure class="op__cover">
                            <div class="op__cover-frame">
                                <img src="${cover}" alt="Обложка манги ${title}"
                                     data-fallback="/cover/${Number(manga.id)}.svg">
                            </div>
                            <figcaption class="op__file">
                                <span>FILE: ${coverName}</span>
                                <span>обложка</span>
                            </figcaption>
                        </figure>
                        <div class="op__info">
                            <div class="tagline-row">
                                <span class="tag tag--red">${status}</span>
                                <span class="tag">${escapeHtml(manga.year)}</span>
                                <span class="tag">${escapeHtml(manga.genre)}</span>
                            </div>
                            <div class="op__rating">
                                <span class="rating__value">${average.toFixed(1)} <small>/ 5</small></span>
                                <span class="rating__stars" aria-label="Средняя оценка ${average.toFixed(1)} из 5">
                                    ${starsTemplate(Math.round(average))}
                                </span>
                                <span class="rating__caption">${reviewsLabel} / ${chaptersLabel} / рейтинг</span>
                            </div>
                            <p class="op__author">
                                <strong>${escapeHtml(manga.author)}</strong> · ${escapeHtml(manga.year)} · ${escapeHtml(manga.genre)}
                            </p>
                            <p class="op__description">
                                ${manga.description ? escapeHtml(manga.description) : 'Описание для этого тайтла пока не заполнено.'}
                            </p>
                            <div class="op__actions">${actions}</div>
                            ${progressMarkup()}
                        </div>
                    </div>
                </article>
            `;
        }

        function chaptersTemplate() {
            const chapters = state.detail.chapters || [];
            const totalPages = chapters.reduce(
                (total, chapter) => total + Number(chapter.pages_count || 0),
                0
            );
            $('#chapter-summary').textContent =
                `${chapters.length} ${pluralize(chapters.length, ['глава', 'главы', 'глав'])} · ${totalPages} ${pluralize(totalPages, ['страница', 'страницы', 'страниц'])}`;

            if (!chapters.length) {
                return `
                    <div class="empty-state">
                        <h3>Глав пока нет</h3>
                        <p>Администратор ещё не добавил главы для этого тайтла.</p>
                    </div>
                `;
            }

            return chapters.map((chapter) => {
                const chapterId = Number(chapter.id);
                const readerHref = `/read/${chapterId}`;
                const loginHref = `/login?next=${encodeURIComponent(readerHref)}`;
                const button = isAuthenticated
                    ? `<a class="btn chapter-read-btn" data-chapter-id="${chapterId}" href="${readerHref}">Читать</a>`
                    : `<a class="btn" href="${loginHref}">Войти</a>`;
                return `
                    <div class="file-row">
                        <span class="file-row__no">${String(Number(chapter.chapter_number)).padStart(2, '0')}</span>
                        <p class="file-row__title">${escapeHtml(chapter.title)}</p>
                        <span class="file-row__pages">${Number(chapter.pages_count || 0)} стр.</span>
                        ${button}
                    </div>
                `;
            }).join('');
        }

        function starsTemplate(rating) {
            const count = Math.max(0, Math.min(5, Number(rating) || 0));
            return '★'.repeat(count) + '☆'.repeat(5 - count);
        }

        function reviewsTemplate() {
            const reviews = state.detail.reviews || [];
            const reviewsLabel = `${reviews.length} ${pluralize(reviews.length, ['отзыв', 'отзыва', 'отзывов'])}`;
            $('#reviews-count').textContent = reviewsLabel;
            $('#average-rating').textContent =
                `средняя ${Number(state.detail.average_rating || 0).toFixed(2)}`;

            if (!reviews.length) {
                return `
                    <div class="empty-state">
                        <h3>Отзывов пока нет</h3>
                        <p>Станьте первым читателем, который оценит этот тайтл.</p>
                    </div>
                `;
            }

            const opNumber = String(state.detail.manga.id).padStart(4, '0');

            return reviews.map((review) => `
                <article class="reply">
                    <div class="reply__meta">
                        <span class="reply__no">No. ${String(review.id).padStart(4, '0')}</span>
                        <span class="reply__user">${escapeHtml(review.username)}</span>
                        <span class="reply__rating" aria-label="Оценка ${Number(review.rating)} из 5">
                            ${starsTemplate(review.rating)}
                        </span>
                        <time datetime="${escapeHtml(review.created_at)}">${formatDate(review.created_at)}</time>
                    </div>
                    <a class="reply__ref" href="#op-title">&gt;&gt; ${opNumber}</a>
                    <p class="reply__text">${escapeHtml(review.text)}</p>
                    <span class="reply__date">отзыв / оценка ${Number(review.rating)} из 5</span>
                </article>
            `).join('');
        }

        function renderAll() {
            const detail = state.detail;
            if (!detail) return;
            document.title = `${detail.manga.title} — MANGA LIBRARY`;
            const crumb = $('#breadcrumb-title');
            if (crumb) crumb.textContent = detail.manga.title;

            detailContainer.innerHTML = detailTemplate();
            chaptersPanel.hidden = false;
            chaptersList.innerHTML = chaptersTemplate();
            reviewsPanel.hidden = false;
            reviewsList.innerHTML = reviewsTemplate();
        }

        function updateProgressView() {
            const chapters = state.detail?.chapters || [];
            const maxChapter = chapters.length
                ? Math.max(...chapters.map((chapter) => Number(chapter.chapter_number)))
                : 0;
            const reading = state.reading;
            const lastChapter = reading ? Number(reading.last_chapter) : 0;
            const percent = progressPercent(reading, maxChapter);
            const label = document.querySelector('#progress-label');
            const percentLabel = document.querySelector('#progress-percent');
            const bar = document.querySelector('#progress-bar');
            const track = document.querySelector('#detail-progress [role="progressbar"]');
            const favoriteButton = $('#favorite-btn');

            if (label) {
                label.textContent = maxChapter
                    ? `Глава ${lastChapter} из ${maxChapter}`
                    : 'Главы ещё не добавлены';
            }
            if (percentLabel) percentLabel.textContent = `${percent}%`;
            if (bar) bar.style.width = `${percent}%`;
            if (track) track.setAttribute('aria-valuenow', String(percent));
            if (favoriteButton) {
                const favorite = Boolean(reading && reading.is_favorite);
                favoriteButton.setAttribute('aria-pressed', favorite ? 'true' : 'false');
                favoriteButton.textContent = favorite ? '★ В закладках' : '☆ В закладки';
            }
        }

        function updateMangaRatingAfterReview() {
            const detail = state.detail;
            if (!detail) return;
            const average = Number(detail.average_rating || 0).toFixed(1);
            const target = $('.op__rating .rating__value');
            if (target) {
                target.innerHTML = `${average}<small> / 5</small>`;
            }
        }

        async function refreshDetail() {
            state.detail = await fetchAPI(`/api/manga/${mangaId}`);
            renderAll();
        }

        async function toggleFavorite() {
            if (!isAuthenticated) return;
            const current = Boolean(state.reading && state.reading.is_favorite);
            const next = !current;
            try {
                await fetchAPI('/api/readings', {
                    method: 'POST',
                    body: { manga_id: mangaId, is_favorite: next },
                });
                const previous = state.reading || {};
                state.reading = {
                    ...previous,
                    manga_id: mangaId,
                    is_favorite: next,
                    last_chapter: previous.last_chapter || 0,
                };
                updateProgressView();
                showToast(next ? 'Тайтл добавлен в закладки.' : 'Тайтл удалён из закладок.');
            } catch (error) {
                if (error.status === 401) {
                    showToast('Сессия истекла. Требуется повторный вход.', 'error');
                    setTimeout(redirectToLogin, 1300);
                } else {
                    showToast(error.message, 'error');
                }
            }
        }

        detailContainer.addEventListener('click', async (event) => {
            if (event.target.closest('#favorite-btn')) {
                await toggleFavorite();
                return;
            }
            const readButton = event.target.closest('#read-btn');
            if (!readButton) return;

            const chapters = state.detail?.chapters || [];
            if (!chapters.length) {
                showToast('У тайтла нет глав для чтения.', 'error');
                return;
            }
            const maxChapter = Math.max(...chapters.map((chapter) => Number(chapter.chapter_number)));
            const lastChapter = state.reading ? Number(state.reading.last_chapter) : 0;
            if (lastChapter >= maxChapter) {
                showToast('Вы уже прочитали все доступные главы.');
                return;
            }
            const targetNumber = Math.min(maxChapter, lastChapter + 1);
            const chapter = chapters.find((item) => Number(item.chapter_number) === targetNumber);
            if (!chapter) {
                showToast('Не удалось найти следующую главу.', 'error');
                return;
            }
            window.location.href = `/read/${Number(chapter.id)}`;
        });

        if (reviewForm) {
            reviewForm.addEventListener('submit', async (event) => {
                event.preventDefault();
                const payload = {
                    rating: Number(reviewForm.elements.rating.value),
                    text: reviewForm.elements.text.value.trim(),
                };
                const errors = {};
                if (!Number.isInteger(payload.rating) || payload.rating < 1 || payload.rating > 5) {
                    errors.rating = 'Оценка должна быть целым числом от 1 до 5';
                }
                if (payload.text.length < 3) {
                    errors.text = 'Текст отзыва должен содержать минимум 3 символа';
                } else if (payload.text.length > 1000) {
                    errors.text = 'Текст отзыва не должен превышать 1000 символов';
                }
                if (Object.keys(errors).length) {
                    showErrors(reviewForm, errors);
                    return;
                }

                clearFormErrors(reviewForm);
                setButtonBusy(reviewSubmit, true);
                try {
                    await fetchAPI('/api/reviews', {
                        method: 'POST',
                        body: {
                            manga_id: mangaId,
                            rating: payload.rating,
                            text: payload.text,
                        },
                    });
                    reviewForm.reset();
                    await refreshDetail();
                    updateMangaRatingAfterReview();
                    showToast('Отзыв опубликован.');
                } catch (error) {
                    if (error.status === 401) {
                        showToast('Сессия истекла. Требуется повторный вход.', 'error');
                        setTimeout(redirectToLogin, 1300);
                    } else if (error.status === 400 || error.status === 404) {
                        showErrors(reviewForm, error.errors || { request: error.message });
                    } else {
                        showToast(error.message, 'error');
                    }
                } finally {
                    setButtonBusy(reviewSubmit, false);
                }
            });
        }

        async function load() {
            try {
                const [detail, readings] = await Promise.all([
                    fetchAPI(`/api/manga/${mangaId}`),
                    isAuthenticated
                        ? fetchAPI('/api/readings/my').catch(() => null)
                        : Promise.resolve(null),
                ]);
                state.detail = detail;
                if (readings && Array.isArray(readings.items)) {
                    state.reading = readings.items.find(
                        (item) => Number(item.manga_id) === Number(mangaId)
                    ) || null;
                }
                renderAll();
            } catch (error) {
                detailContainer.innerHTML = `
                    <div class="empty-state">
                        <h3>Тайтл не загружен</h3>
                        <p>${escapeHtml(error.message)}</p>
                        <a class="btn btn-primary btn-small" href="/">Вернуться в каталог</a>
                    </div>
                `;
            }
        }

        load();
    }

    // -----------------------------------------------------------------------
    // Личный кабинет
    // -----------------------------------------------------------------------

    function initProfile() {
        const list = $('#reading-list');
        if (!list) return;

        const errorBanner = $('#shelf-error');
        const state = {
            items: [],
            stats: {},
            filter: 'all',
        };

        function updateStatsView() {
            const stats = state.stats;
            $('#profile-total').textContent = stats.total ?? state.items.length;
            $('#profile-favorites').textContent = stats.favorite_count ?? 0;
            $('#profile-completed').textContent = stats.completed_count ?? 0;
            $('#profile-progress').textContent =
                `${Number(stats.average_progress ?? 0).toFixed(1)}%`;
        }

        function showError(error) {
            errorBanner.textContent = error.message;
            errorBanner.hidden = false;
        }

        function hideError() {
            errorBanner.hidden = true;
            errorBanner.textContent = '';
        }

        function filteredItems() {
            if (state.filter === 'favorite') {
                return state.items.filter((item) => item.is_favorite);
            }
            if (state.filter === 'progress') {
                return state.items.filter((item) => !item.is_completed && item.last_chapter > 0);
            }
            if (state.filter === 'completed') {
                return state.items.filter((item) => item.is_completed);
            }
            return state.items;
        }

        function emptyState() {
            const messages = {
                all: ['Полка пока пуста', 'Добавьте тайтлы из каталога — прогресс и закладки появятся здесь.'],
                favorite: ['В закладках пусто', 'Отмечайте тайтлы звёздочкой, чтобы быстро возвращаться к ним.'],
                progress: ['Нет начатых тайтлов', 'Откройте тайтл и отметьте прочитанную главу.'],
                completed: ['Завершённых тайтлов нет', 'Дочитайте тайтл до последней доступной главы.'],
            };
            const [title, text] = messages[state.filter] || messages.all;
            return `
                <div class="empty-state">
                    <h3>${escapeHtml(title)}</h3>
                    <p>${escapeHtml(text)}</p>
                    <a class="btn btn-primary btn-small" href="/">Перейти в каталог</a>
                </div>
            `;
        }

        function readingTemplate(item) {
            const id = Number(item.manga_id);
            const cover = escapeHtml(coverFor(item));
            const percent = Number(item.progress_percent || 0);
            const favorite = Boolean(item.is_favorite);
            const progressText = item.is_completed
                ? 'Тайтл завершён'
                : (item.last_chapter > 0
                    ? `Глава ${item.last_chapter} из ${item.max_chapter}`
                    : 'Чтение не начато');

            return `
                <article class="reading-item">
                    <a class="reading-cover" href="/manga/${id}" aria-label="Открыть ${escapeHtml(item.title)}">
                        <img src="${cover}" alt="Обложка манги ${escapeHtml(item.title)}"
                             loading="lazy" decoding="async" data-fallback="/cover/${id}.svg">
                    </a>
                    <div class="reading-main">
                        <a class="reading-title" href="/manga/${id}">${escapeHtml(item.title)}</a>
                        <div class="reading-author">${escapeHtml(item.author)} // ${escapeHtml(item.genre)}</div>
                        <div class="reading-progress-row">
                            <span>${escapeHtml(progressText)}</span>
                            <span class="percent">${percent.toFixed(1)}%</span>
                        </div>
                        <div class="progress-track" role="progressbar" aria-valuemin="0"
                             aria-valuemax="100" aria-valuenow="${percent}"
                             aria-label="Прогресс по тайтлу ${escapeHtml(item.title)}">
                            <div class="progress-bar" style="width: ${percent}%"></div>
                        </div>
                        ${item.last_chapter > 0 ? `
                            <a class="reading-open" href="/read/manga/${id}/${Number(item.last_chapter)}">
                                ${item.is_completed ? 'Перечитать' : 'Продолжить'} <span aria-hidden="true">→</span>
                            </a>
                        ` : ''}
                    </div>
                    <div class="reading-side">
                        <button type="button" class="fav-btn ${favorite ? 'is-active' : ''}"
                                data-favorite="${id}" aria-pressed="${favorite}"
                                aria-label="${favorite ? 'Удалить из закладок' : 'Добавить в закладки'}">
                            ${favorite ? '★' : '☆'}
                        </button>
                        <span class="fav-note">${favorite ? 'В закладках' : 'В закладки'}</span>
                    </div>
                </article>
            `;
        }

        function renderList() {
            const visible = filteredItems();
            list.innerHTML = visible.length
                ? visible.map(readingTemplate).join('')
                : emptyState();
        }

        function renderAll() {
            updateStatsView();
            renderList();
        }

        async function toggleFavorite(item) {
            const next = !item.is_favorite;
            try {
                await fetchAPI('/api/readings', {
                    method: 'POST',
                    body: { manga_id: item.manga_id, is_favorite: next },
                });
                item.is_favorite = next;
                state.stats.favorite_count = Math.max(
                    0,
                    Number(state.stats.favorite_count || 0) + (next ? 1 : -1)
                );
                renderAll();
                showToast(next ? 'Добавлено в закладки.' : 'Удалено из закладок.');
            } catch (error) {
                if (error.status === 401) {
                    showToast('Сессия истекла. Требуется повторный вход.', 'error');
                    setTimeout(redirectToLogin, 1300);
                } else {
                    showToast(error.message, 'error');
                }
            }
        }

        async function loadReadings() {
            hideError();
            try {
                const data = await fetchAPI('/api/readings/my');
                state.items = data.items || [];
                state.stats = data.stats || {};
                renderAll();
            } catch (error) {
                if (error.status === 401) {
                    redirectToLogin();
                    return;
                }
                showError(error);
                list.innerHTML = `
                    <div class="empty-state">
                        <h3>Не удалось загрузить полку</h3>
                        <p>${escapeHtml(error.message)}</p>
                        <button type="button" class="btn btn-primary btn-small" id="reload-shelf">Повторить</button>
                    </div>
                `;
                const retry = $('#reload-shelf');
                if (retry) retry.addEventListener('click', loadReadings);
            }
        }

        list.addEventListener('click', async (event) => {
            const button = event.target.closest('[data-favorite]');
            if (!button) return;
            const id = Number(button.dataset.favorite);
            const item = state.items.find((entry) => Number(entry.manga_id) === id);
            if (item) await toggleFavorite(item);
        });

        $$('.tab-btn').forEach((tab) => {
            tab.addEventListener('click', () => {
                state.filter = tab.dataset.filter || 'all';
                $$('.tab-btn').forEach((candidate) => {
                    const active = candidate === tab;
                    candidate.classList.toggle('is-active', active);
                    candidate.setAttribute('aria-selected', active ? 'true' : 'false');
                });
                renderList();
            });
        });

        const exportLink = $('#export-reader-pdf');
        if (exportLink) {
            exportLink.addEventListener('click', async (event) => {
                event.preventDefault();
                const original = exportLink.textContent;
                exportLink.setAttribute('aria-busy', 'true');
                exportLink.textContent = 'Формирование PDF…';
                try {
                    const response = await fetch(exportLink.href, {
                        credentials: 'same-origin',
                        headers: { Accept: 'application/pdf' },
                    });
                    if (response.status === 401) {
                        redirectToLogin();
                        return;
                    }
                    if (!response.ok) {
                        const contentType = response.headers.get('content-type') || '';
                        let message = `Ошибка ${response.status}`;
                        if (contentType.includes('application/json')) {
                            const data = await response.json().catch(() => null);
                            if (data?.errors) message = Object.values(data.errors)[0];
                        }
                        throw new Error(message);
                    }
                    const blob = await response.blob();
                    const objectUrl = URL.createObjectURL(blob);
                    const link = document.createElement('a');
                    link.href = objectUrl;
                    link.download = 'my_reading.pdf';
                    document.body.appendChild(link);
                    link.click();
                    link.remove();
                    setTimeout(() => URL.revokeObjectURL(objectUrl), 2000);
                    showToast('PDF «Лист читателя» сформирован.');
                } catch (error) {
                    showToast(error.message, 'error');
                } finally {
                    exportLink.removeAttribute('aria-busy');
                    exportLink.textContent = original;
                }
            });
        }

        loadReadings();
    }

    // -----------------------------------------------------------------------
    // Административная панель
    // -----------------------------------------------------------------------

    function initAdmin() {
        const body = $('#admin-manga-body');
        if (!body) return;

        const tableError = $('#admin-error');
        const form = $('#manga-form');
        const dialog = $('#manga-dialog');
        const deleteDialog = $('#delete-dialog');
        const saveButton = $('#manga-save-btn');
        const deleteButton = $('#confirm-delete-btn');
        const deleteTitle = $('#delete-manga-title');
        const countLabel = $('#admin-count');
        const state = {
            items: [],
            editingId: null,
            deletingId: null,
        };

        function showTableError(error) {
            tableError.textContent = error.message;
            tableError.hidden = false;
        }

        function hideTableError() {
            tableError.hidden = true;
            tableError.textContent = '';
        }

        function setFormValue(name, value) {
            const field = form.elements[name];
            if (field) field.value = value ?? '';
        }

        function fillGenreSuggestions(genres) {
            const datalist = $('#genre-suggestions');
            if (!datalist) return;
            datalist.innerHTML = (genres || [])
                .map((genre) => `<option value="${escapeHtml(genre)}"></option>`)
                .join('');
        }

        function renderTable() {
            countLabel.textContent = `${state.items.length} ${pluralize(state.items.length, ['тайтл', 'тайтла', 'тайтлов'])}`;
            if (!state.items.length) {
                body.innerHTML = `
                    <tr>
                        <td colspan="9" class="empty-cell">Каталог пуст. Добавьте первую мангу.</td>
                    </tr>
                `;
                return;
            }

            body.innerHTML = state.items.map((manga) => `
                <tr>
                    <td class="cell-id">${Number(manga.id)}</td>
                    <td class="cell-title">${escapeHtml(manga.title)}</td>
                    <td>${escapeHtml(manga.author)}</td>
                    <td>${escapeHtml(manga.genre)}</td>
                    <td>${escapeHtml(manga.year)}</td>
                    <td class="cell-rating">${formatRating(manga.rating)}</td>
                    <td>${escapeHtml(manga.status_label || statusLabel(manga.status))}</td>
                    <td>${Number(manga.chapters_count || 0)}</td>
                    <td>
                        <div class="admin-row-actions">
                            <button type="button" class="btn btn-ghost btn-small" data-action="edit" data-id="${Number(manga.id)}">Изменить</button>
                            <button type="button" class="btn btn-danger btn-small" data-action="delete" data-id="${Number(manga.id)}">Удалить</button>
                        </div>
                    </td>
                </tr>
            `).join('');
        }

        async function loadManga() {
            hideTableError();
            try {
                const data = await fetchAPI('/api/manga?per_page=100');
                state.items = data.items || [];
                renderTable();
                fillGenreSuggestions(data.genres);
            } catch (error) {
                showTableError(error);
                body.innerHTML = `
                    <tr>
                        <td colspan="9" class="empty-cell">Не удалось загрузить каталог.</td>
                    </tr>
                `;
            }
        }

        function openCreateDialog() {
            state.editingId = null;
            form.reset();
            clearFormErrors(form);
            setFormValue('id', '');
            setFormValue('rating', '0');
            setFormValue('status', 'ongoing');
            $('#manga-dialog-title').textContent = 'Добавить мангу';
            dialog.showModal();
            setTimeout(() => form.elements.title.focus(), 30);
        }

        function openEditDialog(item) {
            state.editingId = Number(item.id);
            form.reset();
            clearFormErrors(form);
            setFormValue('id', String(item.id));
            setFormValue('title', item.title);
            setFormValue('author', item.author);
            setFormValue('genre', item.genre);
            setFormValue('year', item.year);
            setFormValue('rating', item.rating);
            setFormValue('status', item.status);
            setFormValue('cover_url', item.cover_url || '');
            setFormValue('description', item.description || '');
            $('#manga-dialog-title').textContent = 'Редактировать мангу';
            dialog.showModal();
            setTimeout(() => form.elements.title.focus(), 30);
        }

        function openDeleteDialog(item) {
            state.deletingId = Number(item.id);
            deleteTitle.textContent = item.title;
            const errorBox = $('[data-delete-error]', deleteDialog);
            if (errorBox) errorBox.textContent = '';
            deleteDialog.showModal();
        }

        function validateMangaPayload(payload) {
            const errors = {};
            const currentYear = new Date().getFullYear() + 1;

            if (!payload.title) errors.title = 'Введите название манги';
            else if (payload.title.length > 200) errors.title = 'Название не должно превышать 200 символов';

            if (!payload.author) errors.author = 'Укажите автора';
            else if (payload.author.length > 150) errors.author = 'Имя автора не должно превышать 150 символов';

            if (!payload.genre) errors.genre = 'Укажите жанр';
            else if (payload.genre.length > 80) errors.genre = 'Жанр не должен превышать 80 символов';

            if (!Number.isInteger(payload.year)) {
                errors.year = 'Год должен быть целым числом';
            } else if (payload.year < 1900 || payload.year > currentYear) {
                errors.year = `Год должен быть в диапазоне 1900–${currentYear}`;
            }

            if (!Number.isFinite(payload.rating) || payload.rating < 0 || payload.rating > 5) {
                errors.rating = 'Рейтинг должен быть числом от 0 до 5';
            }

            if (!['ongoing', 'completed', 'hiatus'].includes(payload.status)) {
                errors.status = 'Выберите корректный статус';
            }

            if (payload.description.length > 3000) {
                errors.description = 'Описание не должно превышать 3000 символов';
            }

            if (payload.cover_url) {
                const isLocal = payload.cover_url.startsWith('/') && !payload.cover_url.startsWith('//');
                const isHttp = /^https?:\/\//i.test(payload.cover_url);
                if (!isLocal && !isHttp) {
                    errors.cover_url = 'Укажите путь, начинающийся с /, или адрес http(s)://';
                }
                if (payload.cover_url.length > 500) {
                    errors.cover_url = 'Ссылка на обложку не должна превышать 500 символов';
                }
            }

            return errors;
        }

        async function saveManga(event) {
            event.preventDefault();
            const payload = {
                title: form.elements.title.value.trim(),
                author: form.elements.author.value.trim(),
                genre: form.elements.genre.value.trim(),
                year: Number(form.elements.year.value),
                rating: Number(form.elements.rating.value),
                status: form.elements.status.value,
                cover_url: form.elements.cover_url.value.trim(),
                description: form.elements.description.value.trim(),
            };
            const errors = validateMangaPayload(payload);
            if (Object.keys(errors).length) {
                showErrors(form, errors);
                return;
            }

            clearFormErrors(form);
            setButtonBusy(saveButton, true);
            try {
                const url = state.editingId
                    ? `/api/manga/${state.editingId}`
                    : '/api/manga';
                const method = state.editingId ? 'PUT' : 'POST';
                await fetchAPI(url, { method, body: payload });
                dialog.close();
                await loadManga();
                showToast(state.editingId ? 'Манга обновлена.' : 'Манга добавлена.');
            } catch (error) {
                if (error.status === 401) {
                    showToast('Сессия истекла. Требуется повторный вход.', 'error');
                    setTimeout(redirectToLogin, 1300);
                } else if (error.status === 400) {
                    showErrors(form, error.errors || { request: error.message });
                } else {
                    showToast(error.message, 'error');
                }
            } finally {
                setButtonBusy(saveButton, false);
            }
        }

        async function deleteManga() {
            if (!state.deletingId) return;
            const errorBox = $('[data-delete-error]', deleteDialog);
            if (errorBox) errorBox.textContent = '';
            setButtonBusy(deleteButton, true);
            try {
                await fetchAPI(`/api/manga/${state.deletingId}`, { method: 'DELETE' });
                deleteDialog.close();
                await loadManga();
                showToast('Манга удалена.');
            } catch (error) {
                if (error.status === 401) {
                    showToast('Сессия истекла. Требуется повторный вход.', 'error');
                    setTimeout(redirectToLogin, 1300);
                } else if (errorBox) {
                    errorBox.textContent = error.message;
                } else {
                    showToast(error.message, 'error');
                }
            } finally {
                setButtonBusy(deleteButton, false);
            }
        }

        const addButton = $('#add-manga-btn');
        if (addButton) addButton.addEventListener('click', openCreateDialog);

        form.addEventListener('submit', saveManga);

        body.addEventListener('click', (event) => {
            const button = event.target.closest('[data-action]');
            if (!button) return;
            const item = state.items.find((entry) => Number(entry.id) === Number(button.dataset.id));
            if (!item) return;
            if (button.dataset.action === 'edit') openEditDialog(item);
            if (button.dataset.action === 'delete') openDeleteDialog(item);
        });

        if (deleteButton) deleteButton.addEventListener('click', deleteManga);

        loadManga();
    }

    // -----------------------------------------------------------------------
    // Чтение
    // -----------------------------------------------------------------------

    function initReader() {
        const progressBar = $('#reader-progress-bar');
        const mangaId = Number(document.body.dataset.mangaId);
        const chapterNumber = Number(document.body.dataset.chapterNumber);

        const updateScrollProgress = () => {
            if (!progressBar) return;
            const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
            const percent = maxScroll > 0
                ? Math.min(100, Math.max(0, (window.scrollY / maxScroll) * 100))
                : 100;
            progressBar.style.width = `${percent}%`;
        };

        if (progressBar) {
            window.addEventListener('scroll', updateScrollProgress, { passive: true });
            window.addEventListener('resize', updateScrollProgress);
            updateScrollProgress();
        }

        if (!mangaId || !chapterNumber) return;
        fetchAPI('/api/readings', {
            method: 'POST',
            body: { manga_id: mangaId, last_chapter: chapterNumber },
        }).catch((error) => {
            if (error.status === 401) {
                showToast('Сессия истекла. Требуется повторный вход.', 'error');
                setTimeout(redirectToLogin, 1300);
            } else {
                showToast(error.message, 'error');
            }
        });
    }

    // -----------------------------------------------------------------------
    // Запуск
    // -----------------------------------------------------------------------

    document.addEventListener('DOMContentLoaded', () => {
        initGlobal();

        const page = document.body.dataset.page;
        if (page === 'catalog') initCatalog();
        if (page === 'manga') initMangaPage();
        if (page === 'reader') initReader();
        if (page === 'login') initLogin();
        if (page === 'register') initRegister();
        if (page === 'profile') initProfile();
        if (page === 'admin') initAdmin();
    });
})();
