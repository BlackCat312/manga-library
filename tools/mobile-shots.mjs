import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import path from "node:path";
import process from "node:process";

const edge = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const port = 9340;
const profile = "C:\\Users\\BlackCat31\\AppData\\Local\\Temp\\edge-mobile-shots";
const output = path.join(process.cwd(), "screenshots", "mobile");
const prefix = process.env.MOBILE_SCREENSHOT_PREFIX || "mobile";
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
    const result = await cdp.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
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
    console.log(file);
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
    await sleep(3000);

    const summary = await evaluate(cdp, `(() => {
        const cards = [...document.querySelectorAll('[data-testid="manga-card"]')];
        const first = cards[0];
        const rect = first ? first.getBoundingClientRect() : null;
        const overflow = [...document.querySelectorAll('*')]
            .filter((el) => el.scrollHeight > el.clientHeight + 10)
            .map((el) => ({
                tag: el.tagName,
                testid: el.getAttribute('data-testid') || '',
                scrollHeight: el.scrollHeight,
                clientHeight: el.clientHeight,
                overflowY: getComputedStyle(el).overflowY,
            }));
        return {
            title: document.title,
            text: document.body.innerText,
            cards: cards.length,
            firstCard: rect ? { x: rect.x, y: rect.y, width: rect.width, height: rect.height } : null,
            overflow,
        };
    })()`);
    console.log(JSON.stringify({
        title: summary.title,
        cardsOnScreen: summary.cards,
        firstCard: summary.firstCard,
        overflow: summary.overflow,
        textStart: summary.text.slice(0, 220),
    }, null, 2));

    await shot(cdp, `${prefix}-main.png`);

    const scrolled = await evaluate(cdp, `(() => {
        const candidates = [...document.querySelectorAll('*')]
            .filter((el) => el.scrollHeight > el.clientHeight + 10);
        candidates.sort((a, b) => (b.scrollHeight - b.clientHeight) - (a.scrollHeight - a.clientHeight));
        const target = candidates[0];
        if (!target) return { scrolled: false };
        target.scrollTop = target.scrollHeight;
        return {
            scrolled: true,
            scrollTop: target.scrollTop,
            scrollHeight: target.scrollHeight,
            clientHeight: target.clientHeight,
            textEnd: document.body.innerText.slice(-120),
        };
    })()`);
    console.log(JSON.stringify(scrolled, null, 2));
    await sleep(700);
    await shot(cdp, `${prefix}-bottom.png`);

    if (summary.firstCard) {
        await writeFile(
            path.join(output, `${prefix}-card-rect.json`),
            JSON.stringify(summary.firstCard, null, 2) + "\n",
            "utf8",
        );
    }

    if (version.webSocketDebuggerUrl) {
        const browserCdp = await connect(version.webSocketDebuggerUrl);
        await browserCdp.send("Browser.close");
    }
} finally {
    browser.kill();
}
