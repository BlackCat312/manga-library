import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import assert from "node:assert/strict";
import path from "node:path";
import process from "node:process";

const edge = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const port = 9347;
const profile = "C:\\Users\\BlackCat31\\AppData\\Local\\Temp\\edge-mobile-integration";
const output = path.join(process.cwd(), "screenshots", "mobile");
const BASE_URL = process.env.INTEGRATION_BASE || "http://127.0.0.1:4173/";
const API_URL = "http://127.0.0.1:5000";
const QA_USER = "mobileqa";
const QA_EMAIL = "mobileqa@example.com";
const QA_PASSWORD = "mobileqa123";
await mkdir(output, { recursive: true });

const browser = spawn(edge, [
    "--headless=new",
    "--disable-gpu",
    "--hide-scrollbars",
    "--no-first-run",
    "--disable-crash-reporter",
    `--user-data-dir=${profile}`,
    `--remote-debugging-port=${port}`,
    "about:blank",
], { stdio: "ignore" });

async function waitForDevtools() {
    for (let i = 0; i < 80; i += 1) {
        try {
            const response = await fetch(`http://127.0.0.1:${port}/json/version`);
            if (response.ok) return await response.json();
        } catch {}
        await sleep(250);
    }
    throw new Error("DevTools не ответил");
}

async function newTarget() {
    const response = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" });
    return await response.json();
}

function connect(url) {
    return new Promise((resolve, reject) => {
        const ws = new WebSocket(url);
        const pending = new Map();
        let seq = 0;
        ws.addEventListener("open", () => resolve({
            send: (method, params = {}) => new Promise((resolveSend, rejectSend) => {
                const id = ++seq;
                pending.set(id, (message) => {
                    if (message.error) rejectSend(new Error(`${method}: ${message.error.message}`));
                    else resolveSend(message.result);
                });
                ws.send(JSON.stringify({ id, method, params }));
            }),
            close: () => ws.close(),
        }));
        ws.addEventListener("message", (event) => {
            const message = JSON.parse(event.data);
            if (message.id && pending.has(message.id)) {
                const fn = pending.get(message.id);
                pending.delete(message.id);
                fn(message);
            }
        });
        ws.addEventListener("error", reject);
    });
}

async function evaluate(cdp, expression) {
    const result = await cdp.send("Runtime.evaluate", {
        expression,
        returnByValue: true,
        awaitPromise: true,
    });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
    return result.result.value;
}

async function shot(cdp, file) {
    const result = await cdp.send("Page.captureScreenshot", {
        format: "png",
        captureBeyondViewport: false,
        fromSurface: true,
    });
    await writeFile(path.join(output, file), Buffer.from(result.data, "base64"));
    console.log("screenshot", file);
}

async function waitFor(cdp, expression, message, timeout = 10000) {
    const started = Date.now();
    while (Date.now() - started < timeout) {
        if (await evaluate(cdp, `Boolean(${expression})`)) return;
        await sleep(130);
    }
    throw new Error(`Таймаут: ${message}`);
}

async function click(cdp, testId) {
    const result = await evaluate(cdp, `(() => {
        const element = document.querySelector(${JSON.stringify(`[data-testid="${testId}"]`)});
        if (!element) return { ok: false, testId: ${JSON.stringify(testId)} };
        element.click();
        return { ok: true };
    })()`);
    assert.equal(result.ok, true, `Не найден элемент ${testId}`);
    await sleep(300);
}

async function setText(cdp, testId, value) {
    const result = await evaluate(cdp, `(() => {
        const input = document.querySelector(${JSON.stringify(`[data-testid="${testId}"]`)});
        if (!input) return { ok: false, testId: ${JSON.stringify(testId)} };
        const prototype = input.tagName === 'TEXTAREA'
            ? window.HTMLTextAreaElement.prototype
            : window.HTMLInputElement.prototype;
        const setter = Object.getOwnPropertyDescriptor(prototype, 'value').set;
        setter.call(input, ${JSON.stringify(value)});
        input.dispatchEvent(new Event('input', { bubbles: true }));
        return { ok: true, value: input.value };
    })()`);
    assert.equal(result.ok, true, `Не найден input ${testId}`);
    await sleep(250);
}

async function headerBack(cdp) {
    const result = await evaluate(cdp, `(() => {
        const candidate = [...document.querySelectorAll('[aria-label]')]
            .find((element) => /back|назад/i.test(element.getAttribute('aria-label') || '')
                && !element.closest('[data-testid="details-back"]'));
        if (!candidate) return { ok: false };
        candidate.click();
        return { ok: true, label: candidate.getAttribute('aria-label') };
    })()`);
    assert.equal(result.ok, true, "Не найдена кнопка «Назад» в заголовке");
    await sleep(700);
}

async function token(cdp) {
    return await evaluate(cdp, `window.localStorage.getItem('practice:manga-shelf:token')`);
}

async function apiGet(pathName, authToken) {
    const response = await fetch(`${API_URL}${pathName}`, {
        headers: { Authorization: `Bearer ${authToken}` },
    });
    return { status: response.status, data: await response.json() };
}

async function apiLogin(username, password) {
    const response = await fetch(`${API_URL}/api/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
    });
    return { status: response.status, data: await response.json() };
}

try {
    const version = await waitForDevtools();
    const target = await newTarget();
    const cdp = await connect(target.webSocketDebuggerUrl);
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Network.enable");
    await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
    await cdp.send("Emulation.setDeviceMetricsOverride", {
        width: 390,
        height: 844,
        deviceScaleFactor: 2,
        mobile: true,
        screenWidth: 390,
        screenHeight: 844,
    });
    await cdp.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
    await cdp.send("Page.navigate", { url: BASE_URL });
    await waitFor(cdp, `document.querySelector('[data-testid="account-bar"]')`, "Home");
    await evaluate(cdp, `(() => {
        Object.keys(window.localStorage)
            .filter((key) => key.startsWith('practice:manga-shelf:'))
            .forEach((key) => window.localStorage.removeItem(key));
    })()`);
    await cdp.send("Page.reload", { ignoreCache: true });
    await waitFor(cdp, `document.querySelector('[data-testid="account-bar"]')`, "Home после очистки");
    await sleep(500);

    const guestName = await evaluate(cdp, `document.querySelector('[data-testid="account-name"]')?.innerText.trim()`);
    console.log("guest", guestName);
    assert.equal(guestName, "Вход не выполнен");
    assert.equal(await evaluate(cdp, `Boolean(document.querySelector('[data-testid="account-admin"]'))`), false);
    await shot(cdp, "integration-home-guest.png");

    const wallpaperScroll = await evaluate(cdp, `(() => {
        const list = [...document.querySelectorAll('*')]
            .filter((element) => element.scrollHeight > element.clientHeight + 10)
            .sort((a, b) => (b.scrollHeight - b.clientHeight) - (a.scrollHeight - a.clientHeight))[0];
        if (!list) return { error: 'no-scroller' };
        const image = [...document.querySelectorAll('*')].find((element) => {
            const style = getComputedStyle(element);
            return (element.src || '').includes('wallpaper') || style.backgroundImage.includes('wallpaper');
        });
        list.scrollTop = 500;
        return {
            listTestId: list.getAttribute('data-testid'),
            scrollTop: list.scrollTop,
            imageTag: image ? image.tagName : null,
            imageTransform: image ? getComputedStyle(image).transform : null,
            parentTransform: image && image.parentElement
                ? getComputedStyle(image.parentElement).transform
                : null,
            grandparentTransform: image && image.parentElement?.parentElement
                ? getComputedStyle(image.parentElement.parentElement).transform
                : null,
        };
    })()`);
    console.log("wallpaper-scroll", JSON.stringify(wallpaperScroll));
    await sleep(500);
    const transformAfterScroll = await evaluate(cdp, `(() => {
        const image = [...document.querySelectorAll('*')].find((element) => {
            const style = getComputedStyle(element);
            return (element.src || '').includes('wallpaper') || style.backgroundImage.includes('wallpaper');
        });
        return image
            ? {
                transform: getComputedStyle(image).transform,
                parentTransform: image.parentElement ? getComputedStyle(image.parentElement).transform : null,
            }
            : null;
    })()`);
    console.log("wallpaper-mid", JSON.stringify(transformAfterScroll));
    await shot(cdp, "integration-wallpaper-scrolled.png");
    await evaluate(cdp, `(() => {
        const list = [...document.querySelectorAll('*')]
            .filter((element) => element.scrollHeight > element.clientHeight + 10)
            .sort((a, b) => (b.scrollHeight - b.clientHeight) - (a.scrollHeight - a.clientHeight))[0];
        if (list) list.scrollTop = 2500;
    })()`);
    await sleep(500);
    const transformAtEnd = await evaluate(cdp, `(() => {
        const image = [...document.querySelectorAll('*')].find((element) => {
            const style = getComputedStyle(element);
            return (element.src || '').includes('wallpaper') || style.backgroundImage.includes('wallpaper');
        });
        const list = [...document.querySelectorAll('*')]
            .filter((element) => element.scrollHeight > element.clientHeight + 10)
            .sort((a, b) => (b.scrollHeight - b.clientHeight) - (a.scrollHeight - a.clientHeight))[0];
        return {
            transform: image ? getComputedStyle(image).transform : null,
            parentTransform: image && image.parentElement
                ? getComputedStyle(image.parentElement).transform
                : null,
            scrollTop: list ? list.scrollTop : null,
        };
    })()`);
    console.log("wallpaper-end", JSON.stringify(transformAtEnd));
    await shot(cdp, "integration-wallpaper-end.png");
    await evaluate(cdp, `(() => {
        const list = [...document.querySelectorAll('*')]
            .filter((element) => element.scrollHeight > element.clientHeight + 10)
            .sort((a, b) => (b.scrollHeight - b.clientHeight) - (a.scrollHeight - a.clientHeight))[0];
        if (list) list.scrollTop = 0;
    })()`);
    await sleep(350);

    // 1. Регистрация обычного пользователя.
    await click(cdp, "account-register");
    await waitFor(cdp, `document.querySelector('[data-testid="auth-email"]')`, "отдельное окно регистрации");
    await setText(cdp, "auth-username", QA_USER);
    await setText(cdp, "auth-email", QA_EMAIL);
    await setText(cdp, "auth-password", QA_PASSWORD);
    await shot(cdp, "integration-auth.png");
    await click(cdp, "auth-submit");
    await waitFor(cdp, `document.querySelector('[data-testid="profile-username"]')`, "профиль после регистрации");
    const userToken = await token(cdp);
    assert.ok(userToken, "Токен не сохранён после регистрации");
    const me = await apiGet("/api/me", userToken);
    console.log("registered", me.data.user.username, me.data.user.email, me.data.user.role);
    assert.equal(me.data.user.username, QA_USER);
    assert.equal(me.data.user.email, QA_EMAIL);
    assert.equal(me.data.user.role, "user");
    await shot(cdp, "integration-profile-user.png");

    await headerBack(cdp);
    await waitFor(cdp, `document.querySelector('[data-testid="account-bar"]')`, "Home после профиля");
    await waitFor(cdp, `document.querySelector('[data-testid="account-name"]').innerText.trim() === 'mobileqa'`, "имя в шапке");
    assert.equal(await evaluate(cdp, `document.querySelector('[data-testid="account-name"]')?.innerText.trim()`), QA_USER);
    assert.equal(await evaluate(cdp, `Boolean(document.querySelector('[data-testid="account-admin"]'))`), false);

    // 2. Каталог сайта, избранное и чтение главы.
    await click(cdp, "account-catalog");
    await waitFor(cdp, `document.querySelector('[data-testid="catalog-item-1"]')`, "каталог");
    assert.equal(await evaluate(cdp, `Boolean(document.querySelector('[data-testid="catalog-item-1"]'))`), true);
    await shot(cdp, "integration-catalog.png");
    await click(cdp, "catalog-item-1");
    await waitFor(cdp, `document.querySelector('[data-testid="manga-favorite"]')`, "тайтл Berserk");
    await shot(cdp, "integration-manga.png");
    await click(cdp, "manga-favorite");
    await waitFor(cdp, `document.querySelector('[data-testid="manga-favorite"]').innerText.includes('В ИЗБРАННОМ')`, "избранное");
    await click(cdp, "manga-chapter-1");
    await waitFor(cdp, `document.querySelector('[data-testid="reader-chapter-title"]')`, "читалка");
    await sleep(900);
    const readingAfter = await apiGet("/api/readings/my", userToken);
    const current = readingAfter.data.items.find((item) => item.manga_id === 1);
    console.log("reading", {
        lastChapter: current?.last_chapter,
        favorite: current?.is_favorite,
        progress: current?.progress_percent,
    });
    assert.equal(current.last_chapter, 1);
    assert.equal(current.is_favorite, true);
    await shot(cdp, "integration-reader.png");

    await click(cdp, "reader-back");
    await waitFor(cdp, `document.querySelector('[data-testid="manga-favorite"]')`, "возврат к тайтлу");
    await headerBack(cdp);
    await waitFor(cdp, `document.querySelector('[data-testid="catalog-item-1"]')`, "возврат в каталог");
    await headerBack(cdp);
    await waitFor(cdp, `document.querySelector('[data-testid="account-bar"]')`, "возврат на Home");

    await click(cdp, "account-profile");
    await waitFor(cdp, `document.querySelector('[data-testid="profile-username"]')`, "профиль с чтением");
    await click(cdp, "profile-refresh");
    await waitFor(cdp, `document.body.innerText.includes('Berserk')`, "Berserk в профиле");
    await shot(cdp, "integration-profile-reading.png");

    // 3. Выход и вход администратора.
    await click(cdp, "profile-logout");
    await waitFor(cdp, `document.querySelector('[data-testid="account-login"]')`, "Home после выхода");
    await click(cdp, "account-login");
    await waitFor(cdp, `document.querySelector('[data-testid="auth-username"]')`, "вход администратора");
    await setText(cdp, "auth-username", "admin");
    await setText(cdp, "auth-password", "admin123");
    await click(cdp, "auth-submit");
    await waitFor(cdp, `document.querySelector('[data-testid="profile-admin"]')`, "профиль администратора");
    const adminToken = await token(cdp);
    const adminMe = await apiGet("/api/me", adminToken);
    console.log("admin", adminMe.data.user.username, adminMe.data.user.role);
    assert.equal(adminMe.data.user.role, "admin");

    await headerBack(cdp);
    await waitFor(cdp, `document.querySelector('[data-testid="account-admin"]')`, "админка в шапке");
    await shot(cdp, "integration-home-admin.png");
    await click(cdp, "account-admin");
    await waitFor(cdp, `document.querySelector('[data-testid="admin-add"]')`, "админка");
    await shot(cdp, "integration-admin.png");

    await click(cdp, "admin-add");
    await waitFor(cdp, `document.querySelector('[data-testid="admin-form-title"]')`, "форма манги");
    await setText(cdp, "admin-form-title", "Mobile QA Test");
    await setText(cdp, "admin-form-author", "QA Author");
    await setText(cdp, "admin-form-genre", "Тестовый жанр");
    await setText(cdp, "admin-form-year", "2026");
    await click(cdp, "admin-form-status-completed");
    await setText(cdp, "admin-form-description", "Проверка общего каталога из приложения.");
    await shot(cdp, "integration-admin-form.png");
    await click(cdp, "admin-form-save");
    await waitFor(
        cdp,
        `!document.querySelector('[data-testid="admin-form-title"]') && document.body.innerText.includes('Mobile QA Test')`,
        "создание манги",
    );
    const catalogAfterCreate = await apiGet("/api/manga?q=Mobile%20QA%20Test&per_page=100", adminToken);
    assert.equal(catalogAfterCreate.data.items.length, 1);
    const testMangaId = catalogAfterCreate.data.items[0].id;
    console.log("created manga", testMangaId);

    await click(cdp, `admin-edit-${testMangaId}`);
    await waitFor(cdp, `document.querySelector('[data-testid="admin-form-title"]')`, "редактирование манги");
    await setText(cdp, "admin-form-title", "Mobile QA Test Edited");
    await click(cdp, "admin-form-save");
    await waitFor(
        cdp,
        `!document.querySelector('[data-testid="admin-form-title"]') && document.body.innerText.includes('Mobile QA Test Edited')`,
        "сохранение манги",
    );
    const catalogAfterEdit = await apiGet("/api/manga?q=Mobile%20QA%20Test%20Edited&per_page=100", adminToken);
    assert.equal(catalogAfterEdit.data.items.length, 1);

    await click(cdp, `admin-delete-${testMangaId}`);
    await waitFor(
        cdp,
        `!document.body.innerText.includes('Mobile QA Test Edited')`,
        "удаление манги",
    );
    const catalogAfterDelete = await apiGet("/api/manga?per_page=100", adminToken);
    assert.equal(catalogAfterDelete.data.items.length, 18);
    await shot(cdp, "integration-admin-after-delete.png");

    // 4. Смена аккаунта и выход из шапки главного экрана.
    await headerBack(cdp);
    await waitFor(cdp, `document.querySelector('[data-testid="account-switch"]')`, "кнопка смены аккаунта");
    await shot(cdp, "integration-home-account-actions.png");
    await click(cdp, "account-switch");
    await waitFor(cdp, `document.querySelector('[data-testid="auth-username"]')`, "окно входа после смены аккаунта");
    await setText(cdp, "auth-username", "reader");
    await setText(cdp, "auth-password", "reader123");
    await click(cdp, "auth-submit");
    await waitFor(
        cdp,
        `document.querySelector('[data-testid="profile-username"]')?.innerText.trim() === 'reader'`,
        "вход под другим аккаунтом",
    );
    await headerBack(cdp);
    await waitFor(
        cdp,
        `document.querySelector('[data-testid="account-name"]')?.innerText.trim() === 'reader'`,
        "новый аккаунт в шапке",
    );
    await click(cdp, "account-logout");
    await waitFor(cdp, `document.querySelector('[data-testid="account-login"]')`, "выход из шапки");

    console.log("QA интеграции: регистрация, вход, каталог, чтение, профиль, админка, смена аккаунта и выход пройдены.");
    if (version.webSocketDebuggerUrl) {
        const browserCdp = await connect(version.webSocketDebuggerUrl);
        await browserCdp.send("Browser.close");
    }
} finally {
    browser.kill();
}
