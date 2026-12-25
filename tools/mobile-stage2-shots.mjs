import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import assert from "node:assert/strict";
import path from "node:path";
import process from "node:process";

const edge = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const port = 9342;
const profile = "C:\\Users\\BlackCat31\\AppData\\Local\\Temp\\edge-mobile-stage2";
const output = path.join(process.cwd(), "screenshots", "mobile");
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

async function setSearch(cdp, value) {
    const result = await evaluate(cdp, `(() => {
        const input = document.querySelector('[data-testid="search-input"]');
        if (!input) return { ok: false, error: 'input not found' };
        const setter = Object.getOwnPropertyDescriptor(
            window.HTMLInputElement.prototype,
            'value',
        ).set;
        setter.call(input, ${JSON.stringify(value)});
        input.dispatchEvent(new Event('input', { bubbles: true }));
        return { ok: true, value: input.value };
    })()`);
    assert.equal(result.ok, true, JSON.stringify(result));
    await sleep(350);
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

async function snapshot(cdp) {
    return await evaluate(cdp, `(() => {
        const cards = [...document.querySelectorAll('[data-testid="manga-card"]')]
            .map((el) => el.innerText.split('\\n').map((s) => s.trim()).filter(Boolean));
        const input = document.querySelector('[data-testid="search-input"]');
        return {
            query: input ? input.value : null,
            countText: document.querySelector('[data-testid="found-count"]')?.innerText?.trim(),
            cardTexts: cards,
            notFound: Boolean(document.querySelector('[data-testid="not-found-state"]')),
            empty: Boolean(document.querySelector('[data-testid="empty-state"]')),
        };
    })()`);
}

function findCardTitle(lines) {
    const hoursIndex = lines.findIndex((line) => /^[\d.,]+ ч$/.test(line));
    if (hoursIndex === -1) return null;
    return lines.slice(3, hoursIndex).join(" ");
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
    await cdp.send("Page.navigate", { url: "http://127.0.0.1:8085/" });
    await sleep(3200);

    const initial = await snapshot(cdp);
    console.log("initial", { query: initial.query, countText: initial.countText, cards: initial.cardTexts.length });
    assert.equal(initial.countText, "Найдено: 18 из 18");

    await setSearch(cdp, "  A  ");
    const upperSpaced = await snapshot(cdp);
    console.log("upper-spaced", { query: upperSpaced.query, countText: upperSpaced.countText, cards: upperSpaced.cardTexts.length });
    assert.equal(upperSpaced.countText, "Найдено: 12 из 18");

    await setSearch(cdp, "a");
    const lower = await snapshot(cdp);
    console.log("lower", { query: lower.query, countText: lower.countText, cards: lower.cardTexts.length });
    assert.equal(lower.countText, "Найдено: 12 из 18");
    assert.deepEqual(lower.cardTexts, upperSpaced.cardTexts, "Поиск должен игнорировать регистр и пробелы по краям");

    await click(cdp, "category-Сёнэн");
    await click(cdp, "status-not-done");
    await click(cdp, "sort-hours-desc");
    const filtered = await snapshot(cdp);
    const filteredTitles = filtered.cardTexts.map(findCardTitle);
    console.log("filtered", { countText: filtered.countText, titles: filteredTitles });
    assert.equal(filtered.countText, "Найдено: 3 из 18");
    assert.deepEqual(filteredTitles, ["Bleach", "Fullmetal Alchemist", "Naruto"]);
    for (const lines of filtered.cardTexts) {
        assert.ok(lines.includes("СЁНЭН"), JSON.stringify(lines));
        assert.ok(lines.includes("В ПЛАНАХ"), JSON.stringify(lines));
    }
    await revealChip(cdp, "category-Сёнэн");
    await revealChip(cdp, "status-not-done");
    await revealChip(cdp, "sort-hours-desc");
    await shot(cdp, "stage-2-filtered.png");

    await click(cdp, "sort-title-desc");
    const titleChanged = await snapshot(cdp);
    const titleChangedTitles = titleChanged.cardTexts.map(findCardTitle);
    console.log("title-desc", { countText: titleChanged.countText, titles: titleChangedTitles });
    assert.equal(titleChanged.countText, "Найдено: 3 из 18");
    assert.deepEqual(titleChangedTitles, ["Naruto", "Fullmetal Alchemist", "Bleach"]);

    await setSearch(cdp, "zzzz");
    const none = await snapshot(cdp);
    console.log("none", { countText: none.countText, notFound: none.notFound, cards: none.cardTexts.length });
    assert.equal(none.countText, "Найдено: 0 из 18");
    assert.equal(none.notFound, true);
    await shot(cdp, "stage-2-no-results.png");

    await click(cdp, "reset-button");
    const afterReset = await snapshot(cdp);
    const afterResetTitles = afterReset.cardTexts.map(findCardTitle);
    console.log("after-reset", {
        countText: afterReset.countText,
        query: afterReset.query,
        cards: afterReset.cardTexts.length,
        first: afterResetTitles[0],
        last: afterResetTitles[afterResetTitles.length - 1],
    });
    assert.equal(afterReset.countText, "Найдено: 18 из 18");
    assert.equal(afterReset.query, "");
    assert.equal(afterReset.cardTexts.length, 18);
    assert.equal(afterResetTitles[0], "Berserk");
    assert.equal(afterResetTitles[afterResetTitles.length - 1], "Nausicaa of the Valley of the Wind");
    await revealChip(cdp, "category-all");
    await revealChip(cdp, "status-all");
    await revealChip(cdp, "sort-original");
    await shot(cdp, "stage-2-all.png");

    console.log("QA этапа 2: все проверки пройдены.");

    if (version.webSocketDebuggerUrl) {
        const browserCdp = await connect(version.webSocketDebuggerUrl);
        await browserCdp.send("Browser.close");
    }
} finally {
    browser.kill();
}
