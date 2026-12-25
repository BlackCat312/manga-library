import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import assert from "node:assert/strict";
import path from "node:path";
import process from "node:process";

const edge = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const port = 9345;
const profile = "C:\\Users\\BlackCat31\\AppData\\Local\\Temp\\edge-mobile-stage4";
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
    await sleep(300);
}

async function clickSwitch(cdp, testId) {
    const result = await evaluate(cdp, `(() => {
        const root = document.querySelector(${JSON.stringify(`[data-testid="${testId}"]`)});
        if (!root) return { ok: false, reason: 'root not found' };
        const input = root.matches('input') ? root : root.querySelector('input');
        if (!input) return { ok: false, reason: 'input not found' };
        input.click();
        return { ok: true, checked: input.checked };
    })()`);
    assert.equal(result.ok, true, JSON.stringify(result));
    await sleep(300);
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

async function reload(cdp) {
    await cdp.send("Page.reload", { ignoreCache: true });
    await waitFor(
        cdp,
        `document.querySelector('[data-testid="add-button"]')`,
        "главный экран после перезапуска",
    );
    await sleep(350);
}

async function cardTitles(cdp) {
    const texts = await evaluate(cdp, `(() => [...document.querySelectorAll('[data-testid="manga-card"]')]
        .map((el) => el.innerText.split('\\n').map((s) => s.trim()).filter(Boolean)))()`);
    return texts.map((lines) => {
        const hoursIndex = lines.findIndex((line) => /^[\d.,]+ ч$/.test(line));
        return hoursIndex === -1 ? null : lines.slice(3, hoursIndex).join(" ");
    });
}

async function snapshot(cdp) {
    return await evaluate(cdp, `(() => {
        const raw = window.localStorage.getItem(${JSON.stringify(STORAGE_KEY)});
        let stored = null;
        try { stored = raw === null ? null : JSON.parse(raw); } catch {}
        const input = document.querySelector('[data-testid="search-input"]');
        const detailsInput = document.querySelector('[data-testid="details-title-input"]');
        return {
            query: input ? input.value : null,
            countText: document.querySelector('[data-testid="found-count"]')?.innerText?.trim() || null,
            detailsOpen: Boolean(detailsInput),
            detailsTitle: document.querySelector('[data-testid="details-title"]')?.innerText?.trim() || null,
            detailsId: document.querySelector('[data-testid="details-id"]')?.innerText?.trim() || null,
            detailsError: document.querySelector('[data-testid="details-error"]')?.innerText?.trim() || '',
            detailsSaved: Boolean(document.querySelector('[data-testid="details-saved"]')),
            headerBackTexts: [...document.querySelectorAll('[aria-label]')]
                .map((el) => el.getAttribute('aria-label'))
                .filter((label) => /назад|back/i.test(label)),
            storedCount: Array.isArray(stored) ? stored.length : null,
            storedTitles: Array.isArray(stored) ? stored.map((item) => item.title) : null,
            storedById: Array.isArray(stored)
                ? Object.fromEntries(stored.map((item) => [String(item.id), item]))
                : null,
        };
    })()`);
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
    await waitFor(cdp, `document.querySelector('[data-testid="add-button"]')`, "главный экран");
    await evaluate(cdp, `window.localStorage.removeItem(${JSON.stringify(STORAGE_KEY)})`);
    await reload(cdp);

    const initial = await snapshot(cdp);
    console.log("initial", { countText: initial.countText, storedCount: initial.storedCount });
    assertCount(initial, 18, 18);
    assert.equal(initial.storedCount, null);

    // 1. Поиск + фильтр + сортировка; открываем первую запись по нажатию на карточку.
    await setText(cdp, "search-input", "e");
    await click(cdp, "status-done");
    await click(cdp, "sort-title-asc");
    const filtered = await snapshot(cdp);
    const filteredTitles = await cardTitles(cdp);
    console.log("filtered", { countText: filtered.countText, titles: filteredTitles });
    assertCount(filtered, 2, 18);
    assert.deepEqual(filteredTitles, ["Berserk", "Monster"]);
    await shot(cdp, "stage-4-home-filtered.png");

    await click(cdp, "open-1");
    await waitFor(cdp, `document.querySelector('[data-testid="details-title-input"]')`, "экран Berserk");
    const berserk = await snapshot(cdp);
    console.log("details-berserk", {
        detailsTitle: berserk.detailsTitle,
        detailsId: berserk.detailsId,
        headerBackTexts: berserk.headerBackTexts,
    });
    assert.equal(berserk.detailsTitle, "Berserk");
    assert.equal(berserk.detailsId, "1");
    await shot(cdp, "stage-4-details-berserk.png");

    await setText(cdp, "details-title-input", "Berserk: Black Swordsman");
    await click(cdp, "details-priority-2");
    await setText(cdp, "details-hours-input", "4.2");
    await click(cdp, "details-save");
    await waitFor(cdp, `document.querySelector('[data-testid="details-saved"]')`, "сохранение Berserk");
    const berserkSaved = await snapshot(cdp);
    console.log("berserk-saved", {
        stored: berserkSaved.storedById["1"],
        saved: berserkSaved.detailsSaved,
    });
    assert.equal(berserkSaved.storedById["1"].title, "Berserk: Black Swordsman");
    assert.equal(berserkSaved.storedById["1"].priority, 2);
    assert.equal(berserkSaved.storedById["1"].estimatedHours, 4.2);
    assert.equal(berserkSaved.storedById["1"].completed, true);
    await shot(cdp, "stage-4-details-berserk-saved.png");

    await click(cdp, "details-back");
    await waitFor(cdp, `document.querySelector('[data-testid="add-button"]')`, "возврат на Home");
    const afterBack = await snapshot(cdp);
    const afterBackTitles = await cardTitles(cdp);
    console.log("after-back", {
        query: afterBack.query,
        countText: afterBack.countText,
        titles: afterBackTitles,
    });
    assertCount(afterBack, 2, 18);
    assert.equal(afterBack.query, "e");
    assert.deepEqual(afterBackTitles, ["Berserk: Black Swordsman", "Monster"]);
    await shot(cdp, "stage-4-home-after-berserk.png");

    // 2. Вторая запись: открываем через отдельную кнопку «Подробнее».
    await click(cdp, "open-action-3");
    await waitFor(cdp, `document.querySelector('[data-testid="details-title-input"]')`, "экран Monster");
    const monster = await snapshot(cdp);
    console.log("details-monster", {
        detailsTitle: monster.detailsTitle,
        detailsId: monster.detailsId,
    });
    assert.equal(monster.detailsTitle, "Monster");
    assert.equal(monster.detailsId, "3");
    await shot(cdp, "stage-4-details-monster.png");

    await setText(cdp, "details-title-input", "Monster: 20th Century");
    await click(cdp, "details-priority-2");
    await setText(cdp, "details-hours-input", "3.5");
    await clickSwitch(cdp, "details-completed");
    await click(cdp, "details-save");
    await waitFor(cdp, `document.querySelector('[data-testid="details-saved"]')`, "сохранение Monster");
    const monsterSaved = await snapshot(cdp);
    console.log("monster-saved", {
        stored: monsterSaved.storedById["3"],
        saved: monsterSaved.detailsSaved,
    });
    assert.equal(monsterSaved.storedById["3"].title, "Monster: 20th Century");
    assert.equal(monsterSaved.storedById["3"].priority, 2);
    assert.equal(monsterSaved.storedById["3"].estimatedHours, 3.5);
    assert.equal(monsterSaved.storedById["3"].completed, false);
    await shot(cdp, "stage-4-details-monster-saved.png");

    await click(cdp, "details-back");
    await waitFor(cdp, `document.querySelector('[data-testid="add-button"]')`, "возврат после Monster");
    const afterMonster = await snapshot(cdp);
    const afterMonsterTitles = await cardTitles(cdp);
    console.log("after-monster", {
        query: afterMonster.query,
        countText: afterMonster.countText,
        titles: afterMonsterTitles,
    });
    assertCount(afterMonster, 1, 18);
    assert.equal(afterMonster.query, "e");
    assert.deepEqual(afterMonsterTitles, ["Berserk: Black Swordsman"]);
    await shot(cdp, "stage-4-home-after-monster.png");

    // 3. Сброс фильтров: обе правки на месте, количество снова 18.
    await click(cdp, "reset-button");
    const reset = await snapshot(cdp);
    const resetTitles = await cardTitles(cdp);
    console.log("after-reset", {
        query: reset.query,
        countText: reset.countText,
        first: resetTitles[0],
        second: resetTitles[1],
    });
    assertCount(reset, 18, 18);
    assert.equal(reset.query, "");
    assert.equal(resetTitles[0], "Berserk: Black Swordsman");
    assert.equal(resetTitles[1], "Monster: 20th Century");
    await shot(cdp, "stage-4-home-reset.png");
    const scrollInfo = await evaluate(cdp, `(() => {
        const candidates = [...document.querySelectorAll('*')]
            .filter((el) => el.scrollHeight > el.clientHeight + 10);
        const info = candidates.map((el) => ({
            tag: el.tagName,
            testid: el.getAttribute('data-testid') || '',
            scrollHeight: el.scrollHeight,
            clientHeight: el.clientHeight,
            overflowY: window.getComputedStyle(el).overflowY,
        }));
        candidates.sort((a, b) => (b.scrollHeight - b.clientHeight) - (a.scrollHeight - a.clientHeight));
        const list = candidates[0];
        if (list) list.scrollTop = 620;
        return { info, chosen: list ? { testid: list.getAttribute('data-testid') || '', scrollHeight: list.scrollHeight, clientHeight: list.clientHeight, scrollTop: list.scrollTop } : null };
    })()`);
    console.log("scroll-info", JSON.stringify(scrollInfo));
    await sleep(350);
    await shot(cdp, "stage-4-home-reset-list.png");
    await evaluate(cdp, `(() => {
        const candidates = [...document.querySelectorAll('*')]
            .filter((el) => el.scrollHeight > el.clientHeight + 10)
            .sort((a, b) => (b.scrollHeight - b.clientHeight) - (a.scrollHeight - a.clientHeight));
        if (candidates[0]) candidates[0].scrollTop = 0;
    })()`);
    await sleep(250);

    // 4. Перезапуск: правки из AsyncStorage восстановлены.
    await reload(cdp);
    const restarted = await snapshot(cdp);
    const restartedTitles = await cardTitles(cdp);
    console.log("after-restart", {
        countText: restarted.countText,
        storedCount: restarted.storedCount,
        first: restartedTitles[0],
        second: restartedTitles[1],
    });
    assertCount(restarted, 18, 18);
    assert.equal(restarted.storedCount, 18);
    assert.equal(restartedTitles[0], "Berserk: Black Swordsman");
    assert.equal(restartedTitles[1], "Monster: 20th Century");
    assert.equal(restarted.storedById["3"].completed, false);
    await shot(cdp, "stage-4-after-restart.png");

    // 5. Проверка обязательного поля: пустое название не сохраняется.
    await click(cdp, "open-3");
    await waitFor(cdp, `document.querySelector('[data-testid="details-title-input"]')`, "экран Monster для проверки");
    await setText(cdp, "details-title-input", "");
    await click(cdp, "details-save");
    await waitFor(cdp, `document.querySelector('[data-testid="details-error"]')`, "ошибка обязательного поля");
    const validation = await snapshot(cdp);
    console.log("validation", {
        error: validation.detailsError,
        storedTitle: validation.storedById["3"].title,
    });
    assert.equal(validation.detailsError, "Укажите название и категорию.");
    assert.equal(validation.storedById["3"].title, "Monster: 20th Century");
    await shot(cdp, "stage-4-validation.png");
    await click(cdp, "details-back");
    await waitFor(cdp, `document.querySelector('[data-testid="add-button"]')`, "возврат после проверки");

    // 6. Добавление и удаление на главном экране продолжают работать.
    await click(cdp, "add-button");
    await waitFor(cdp, `document.querySelector('[data-testid="form-title"]')`, "форма добавления");
    await setText(cdp, "form-title", "Dorohedoro");
    await setText(cdp, "form-subject", "Тёмное фэнтези");
    await click(cdp, "form-priority-2");
    await setText(cdp, "form-hours", "4.5");
    await click(cdp, "form-save");
    await waitFor(
        cdp,
        `!document.querySelector('[data-testid="form-title"]') && document.querySelector('[data-testid="found-count"]')?.innerText.includes('19 из 19')`,
        "добавление записи",
    );
    let withAdded = await snapshot(cdp);
    assert.equal(withAdded.storedCount, 19);
    assert.equal(withAdded.storedTitles.includes("Dorohedoro"), true);
    await click(cdp, "delete-19");
    await waitFor(
        cdp,
        `document.querySelector('[data-testid="found-count"]')?.innerText.includes('18 из 18')`,
        "удаление добавленной записи",
    );
    const afterDelete = await snapshot(cdp);
    console.log("add-delete", {
        countText: afterDelete.countText,
        storedCount: afterDelete.storedCount,
        hasDorohedoro: afterDelete.storedTitles.includes("Dorohedoro"),
    });
    assert.equal(afterDelete.storedCount, 18);
    assert.equal(afterDelete.storedTitles.includes("Dorohedoro"), false);

    // 7. Кнопка «Назад» в заголовке стека (на web свайп не поддерживается).
    await click(cdp, "open-1");
    await waitFor(cdp, `document.querySelector('[data-testid="details-title-input"]')`, "экран для проверки header-back");
    const headerCandidates = await evaluate(cdp, `(() => [...document.querySelectorAll('[role="button"], button, a')]
        .map((el) => ({ aria: el.getAttribute('aria-label') || '', text: (el.innerText || '').trim() }))
        .filter((item) => item.aria || item.text)
        .slice(0, 20))()`);
    console.log("header-candidates", headerCandidates);
    const headerBack = await evaluate(cdp, `(() => {
        const byAria = [...document.querySelectorAll('[aria-label]')]
            .find((el) => /back|назад/i.test(el.getAttribute('aria-label') || '') && !el.closest('[data-testid="details-back"]'));
        if (byAria) { byAria.click(); return { clicked: 'aria ' + byAria.getAttribute('aria-label') }; }
        const byText = [...document.querySelectorAll('[role="button"], button, a')]
            .find((el) => (el.innerText || '').trim() === 'Назад' && !el.closest('[data-testid="details-back"]'));
        if (byText) { byText.click(); return { clicked: 'text Назад' }; }
        return { clicked: null };
    })()`);
    console.log("header-back", headerBack);
    if (headerBack.clicked) {
        await waitFor(cdp, `document.querySelector('[data-testid="add-button"]')`, "возврат header-back");
        console.log("header-back: возврат выполнен");
    }

    console.log("QA этапа 4: проверки переходов и сохранения пройдены. Свайп на web не проверяется.");
    if (version.webSocketDebuggerUrl) {
        const browserCdp = await connect(version.webSocketDebuggerUrl);
        await browserCdp.send("Browser.close");
    }
} finally {
    browser.kill();
}
