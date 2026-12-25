import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import assert from "node:assert/strict";
import path from "node:path";
import process from "node:process";

const edge = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const port = 9344;
const profile = "C:\\Users\\BlackCat31\\AppData\\Local\\Temp\\edge-mobile-stage3";
const output = path.join(process.cwd(), "screenshots", "mobile");
const STORAGE_KEY = "practice:manga-shelf:v1";
const BASE_URL = "http://127.0.0.1:8085/";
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
            const res = await fetch(`http://127.0.0.1:${port}/json/version`);
            if (res.ok) return await res.json();
        } catch {}
        await sleep(250);
    }
    throw new Error("DevTools не ответил");
}

async function newTarget() {
    const res = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" });
    return await res.json();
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
    const target = path.join(output, file);
    await writeFile(target, Buffer.from(result.data, "base64"));
    console.log("screenshot", file);
}

async function waitFor(cdp, expression, message, timeout = 8000) {
    const started = Date.now();
    while (Date.now() - started < timeout) {
        if (await evaluate(cdp, `Boolean(${expression})`)) return;
        await sleep(120);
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
    await sleep(250);
}

async function setText(cdp, testId, value) {
    const result = await evaluate(cdp, `(() => {
        const input = document.querySelector(${JSON.stringify(`[data-testid="${testId}"]`)});
        if (!input) return { ok: false, testId: ${JSON.stringify(testId)} };
        const setter = Object.getOwnPropertyDescriptor(
            window.HTMLInputElement.prototype,
            'value',
        ).set;
        setter.call(input, ${JSON.stringify(value)});
        input.dispatchEvent(new Event('input', { bubbles: true }));
        return { ok: true, value: input.value };
    })()`);
    assert.equal(result.ok, true, `Не найден input ${testId}`);
    await sleep(250);
}

async function revealChip(cdp, testId) {
    const result = await evaluate(cdp, `(() => {
        const chip = document.querySelector(${JSON.stringify(`[data-testid="${testId}"]`)});
        if (!chip) return { ok: false, reason: 'chip not found' };
        chip.scrollIntoView({ block: 'nearest', inline: 'center' });
        return { ok: true };
    })()`);
    assert.equal(result.ok, true, JSON.stringify(result));
    await sleep(250);
}

async function reload(cdp) {
    await cdp.send("Page.reload", { ignoreCache: true });
    await waitFor(
        cdp,
        `document.querySelector('[data-testid="found-count"]')`,
        "экран списка после перезапуска",
    );
    await sleep(350);
}

async function snapshot(cdp) {
    return await evaluate(cdp, `(() => {
        const cards = [...document.querySelectorAll('[data-testid="manga-card"]')]
            .map((el) => el.innerText.split('\\n').map((s) => s.trim()).filter(Boolean));
        const input = document.querySelector('[data-testid="search-input"]');
        const raw = window.localStorage.getItem(${JSON.stringify(STORAGE_KEY)});
        let stored = null;
        try { stored = raw === null ? null : JSON.parse(raw); } catch {}
        return {
            query: input ? input.value : null,
            countText: document.querySelector('[data-testid="found-count"]')?.innerText?.trim(),
            cardTexts: cards,
            firstTitle: cards.length ? (() => {
                const lines = cards[0];
                const hoursIndex = lines.findIndex((line) => /^[\\d.,]+ ч$/.test(line));
                return hoursIndex === -1 ? null : lines.slice(3, hoursIndex).join(' ');
            })() : null,
            modalOpen: Boolean(document.querySelector('[data-testid="form-title"]')),
            empty: Boolean(document.querySelector('[data-testid="empty-state"]')),
            notFound: Boolean(document.querySelector('[data-testid="not-found-state"]')),
            saveError: document.querySelector('[data-testid="save-error"]')?.innerText?.trim() || '',
            storedCount: Array.isArray(stored) ? stored.length : null,
            storedTitles: Array.isArray(stored) ? stored.map((item) => item.title) : null,
        };
    })()`);
}

async function cardTitles(cdp) {
    const texts = await evaluate(cdp, `(() => [...document.querySelectorAll('[data-testid="manga-card"]')]
        .map((el) => el.innerText.split('\\n').map((s) => s.trim()).filter(Boolean)))()`);
    return texts.map((lines) => {
        const hoursIndex = lines.findIndex((line) => /^[\d.,]+ ч$/.test(line));
        return hoursIndex === -1 ? null : lines.slice(3, hoursIndex).join(" ");
    });
}

function assertCount(snapshot, expected, total) {
    assert.equal(snapshot.countText, `Найдено: ${expected} из ${total}`);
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
    await waitFor(
        cdp,
        `document.querySelector('[data-testid="found-count"]')`,
        "первый экран",
    );
    await evaluate(cdp, `window.localStorage.removeItem(${JSON.stringify(STORAGE_KEY)})`);
    await reload(cdp);

    const initial = await snapshot(cdp);
    console.log("initial", {
        countText: initial.countText,
        cards: initial.cardTexts.length,
        storedCount: initial.storedCount,
    });
    assertCount(initial, 18, 18);
    assert.equal(initial.storedCount, null, "При новом ключе данные должны браться из JSON");
    assert.equal(initial.firstTitle, "Berserk");

    // 1. Добавление записи.
    await click(cdp, "add-button");
    await waitFor(cdp, `document.querySelector('[data-testid="form-title"]')`, "форма новой записи");
    await setText(cdp, "form-title", "Dorohedoro");
    await setText(cdp, "form-subject", "Тёмное фэнтези");
    await click(cdp, "form-priority-2");
    await setText(cdp, "form-hours", "4.5");
    await shot(cdp, "stage-3-add-form.png");
    await click(cdp, "form-save");
    await waitFor(
        cdp,
        `!document.querySelector('[data-testid="form-title"]') && document.querySelector('[data-testid="found-count"]')?.innerText.includes('19 из 19')`,
        "сохранение новой записи",
    );
    const afterAdd = await snapshot(cdp);
    console.log("after-add", {
        countText: afterAdd.countText,
        storedCount: afterAdd.storedCount,
        hasDorohedoro: afterAdd.storedTitles?.includes("Dorohedoro"),
    });
    assertCount(afterAdd, 19, 19);
    assert.equal(afterAdd.storedCount, 19);
    assert.equal(afterAdd.storedTitles.includes("Dorohedoro"), true);

    await reload(cdp);
    const afterAddReload = await snapshot(cdp);
    assertCount(afterAddReload, 19, 19);
    assert.equal(afterAddReload.storedCount, 19);
    assert.equal(afterAddReload.storedTitles.includes("Dorohedoro"), true);
    await setText(cdp, "search-input", "Dorohedoro");
    const addedSearch = await snapshot(cdp);
    console.log("added-after-restart", {
        countText: addedSearch.countText,
        titles: await cardTitles(cdp),
    });
    assertCount(addedSearch, 1, 19);
    assert.deepEqual(await cardTitles(cdp), ["Dorohedoro"]);
    await shot(cdp, "stage-3-added-after-restart.png");
    await click(cdp, "reset-button");

    // 2. Редактирование видимой записи при включённых фильтрах.
    await click(cdp, "category-Тёмное фэнтези");
    await click(cdp, "status-done");
    const filteredBeforeEdit = await snapshot(cdp);
    assertCount(filteredBeforeEdit, 1, 19);
    await revealChip(cdp, "category-Тёмное фэнтези");
    await revealChip(cdp, "status-done");
    await shot(cdp, "stage-3-filter-active.png");
    await click(cdp, "edit-1");
    await waitFor(cdp, `document.querySelector('[data-testid="form-title"]')`, "форма редактирования");
    await setText(cdp, "form-title", "Berserk: Black Swordsman");
    await shot(cdp, "stage-3-filter-edit.png");
    await click(cdp, "form-save");
    await waitFor(
        cdp,
        `!document.querySelector('[data-testid="form-title"]') && document.querySelector('[data-testid="found-count"]')?.innerText.includes('1 из 19')`,
        "сохранение редактирования",
    );
    const afterEdit = await snapshot(cdp);
    assert.equal(afterEdit.storedTitles.includes("Berserk: Black Swordsman"), true);
    assert.deepEqual(await cardTitles(cdp), ["Berserk: Black Swordsman"]);

    await reload(cdp);
    const afterEditReload = await snapshot(cdp);
    console.log("after-edit-restart", {
        countText: afterEditReload.countText,
        firstTitle: afterEditReload.firstTitle,
        storedCount: afterEditReload.storedCount,
        hasEdited: afterEditReload.storedTitles?.includes("Berserk: Black Swordsman"),
    });
    assertCount(afterEditReload, 19, 19);
    assert.equal(afterEditReload.firstTitle, "Berserk: Black Swordsman");
    assert.equal(afterEditReload.storedTitles.includes("Berserk: Black Swordsman"), true);
    await shot(cdp, "stage-3-after-restart.png");
    await evaluate(cdp, `(() => {
        const list = document.querySelector('[data-testid="manga-list"]');
        if (list) list.scrollTop = 560;
    })()`);
    await sleep(350);
    await shot(cdp, "stage-3-after-restart-list.png");
    await evaluate(cdp, `(() => {
        const list = document.querySelector('[data-testid="manga-list"]');
        if (list) list.scrollTop = 0;
    })()`);
    await sleep(300);

    // 3. Удаление и проверка после перезапуска.
    await setText(cdp, "search-input", "Dorohedoro");
    const deleteTarget = await snapshot(cdp);
    assertCount(deleteTarget, 1, 19);
    await click(cdp, "delete-19");
    await waitFor(
        cdp,
        `document.querySelector('[data-testid="found-count"]')?.innerText.includes('0 из 18')`,
        "удаление записи",
    );
    const afterDelete = await snapshot(cdp);
    assert.equal(afterDelete.storedCount, 18);
    assert.equal(afterDelete.storedTitles.includes("Dorohedoro"), false);
    await reload(cdp);
    await setText(cdp, "search-input", "Dorohedoro");
    const afterDeleteReload = await snapshot(cdp);
    console.log("after-delete-restart", {
        countText: afterDeleteReload.countText,
        notFound: afterDeleteReload.notFound,
        storedCount: afterDeleteReload.storedCount,
    });
    assertCount(afterDeleteReload, 0, 18);
    assert.equal(afterDeleteReload.notFound, true);
    assert.equal(afterDeleteReload.storedCount, 18);
    await shot(cdp, "stage-3-deleted-after-restart.png");
    await click(cdp, "reset-button");

    // 4. Поиск, фильтры и сортировка продолжают работать.
    await setText(cdp, "search-input", "a");
    await click(cdp, "category-Сёнэн");
    await click(cdp, "status-not-done");
    await click(cdp, "sort-hours-desc");
    const combined = await snapshot(cdp);
    console.log("combined", {
        countText: combined.countText,
        titles: await cardTitles(cdp),
    });
    assertCount(combined, 3, 18);
    assert.deepEqual(await cardTitles(cdp), ["Bleach", "Fullmetal Alchemist", "Naruto"]);
    await click(cdp, "reset-button");

    // 5. Удаление всех записей тестового списка и пустой экран после перезапуска.
    const testList = [
        { id: 101, title: "Test A", subject: "Тест", priority: 1, estimatedHours: 1, completed: false },
        { id: 102, title: "Test B", subject: "Тест", priority: 2, estimatedHours: 2, completed: true },
        { id: 103, title: "Test C", subject: "Тест", priority: 3, estimatedHours: 3, completed: false },
    ];
    await evaluate(cdp, `window.localStorage.setItem(${JSON.stringify(STORAGE_KEY)}, ${JSON.stringify(JSON.stringify(testList))})`);
    await reload(cdp);
    const testLoaded = await snapshot(cdp);
    assertCount(testLoaded, 3, 3);
    for (const id of [101, 102, 103]) {
        await click(cdp, `delete-${id}`);
    }
    await waitFor(
        cdp,
        `document.querySelector('[data-testid="found-count"]')?.innerText.includes('0 из 0')`,
        "удаление всех записей",
    );
    const emptyBeforeReload = await snapshot(cdp);
    console.log("empty-before-reload", {
        countText: emptyBeforeReload.countText,
        empty: emptyBeforeReload.empty,
        storedCount: emptyBeforeReload.storedCount,
    });
    assert.equal(emptyBeforeReload.storedCount, 0);

    await reload(cdp);
    const emptyAfterReload = await snapshot(cdp);
    console.log("empty-after-restart", {
        countText: emptyAfterReload.countText,
        empty: emptyAfterReload.empty,
        storedCount: emptyAfterReload.storedCount,
    });
    assertCount(emptyAfterReload, 0, 0);
    assert.equal(emptyAfterReload.empty, true);
    assert.equal(emptyAfterReload.storedCount, 0);
    await evaluate(cdp, `(() => {
        const list = document.querySelector('[data-testid="manga-list"]');
        if (list) list.scrollTop = list.scrollHeight;
    })()`);
    await sleep(300);
    await shot(cdp, "stage-3-empty.png");

    console.log("QA этапа 3: все проверки пройдены.");

    if (version.webSocketDebuggerUrl) {
        const browserCdp = await connect(version.webSocketDebuggerUrl);
        await browserCdp.send("Browser.close");
    }
} finally {
    browser.kill();
}
