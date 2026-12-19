import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import path from "node:path";
import process from "node:process";

const edge = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const port = 9333;
const root = process.cwd();
const profile = path.join(root, ".edge-cdp");
const output = path.join(root, "design", "stage-3", "screenshots");
await mkdir(profile, { recursive: true });
await mkdir(output, { recursive: true });

const browser = spawn(
    edge,
    [
        "--headless=new",
        "--disable-gpu",
        "--hide-scrollbars",
        "--no-first-run",
        "--disable-crash-reporter",
        `--user-data-dir=${profile}`,
        `--remote-debugging-port=${port}`,
        "about:blank",
    ],
    { stdio: "ignore" },
);

async function waitForDevtools() {
    for (let i = 0; i < 80; i += 1) {
        try {
            const res = await fetch(`http://127.0.0.1:${port}/json/version`);
            if (res.ok) return await res.json();
        } catch {
            // Ждём, пока Edge поднимет remote debugging.
        }
        await sleep(250);
    }
    throw new Error("Edge DevTools не ответил");
}

async function openTarget(url) {
    const res = await fetch(
        `http://127.0.0.1:${port}/json/new?${encodeURIComponent(url)}`,
        { method: "PUT" },
    );
    if (!res.ok) throw new Error(`Не удалось открыть вкладку: ${res.status}`);
    return await res.json();
}

function connect(url) {
    return new Promise((resolve, reject) => {
        const ws = new WebSocket(url);
        const pending = new Map();
        let seq = 0;
        let loaded;
        const loadPromise = new Promise((res) => { loaded = res; });

        ws.addEventListener("open", () => resolve({
            send: (method, params = {}) => new Promise((resolveSend, rejectSend) => {
                const id = ++seq;
                pending.set(id, (message) => {
                    if (message.error) rejectSend(new Error(`${method}: ${message.error.message}`));
                    else resolveSend(message.result);
                });
                ws.send(JSON.stringify({ id, method, params }));
            }),
            loadPromise,
            close: () => ws.close(),
        }));
        ws.addEventListener("message", (event) => {
            const message = JSON.parse(event.data);
            if (message.id && pending.has(message.id)) {
                const fn = pending.get(message.id);
                pending.delete(message.id);
                fn(message);
            }
            if (message.method === "Page.loadEventFired") loaded();
        });
        ws.addEventListener("error", reject);
    });
}

async function capture({ url, file, width, height, mobile = false, fullPage = true, scrollTo = null }) {
    const target = await openTarget("about:blank");
    const cdp = await connect(target.webSocketDebuggerUrl);
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Network.enable");
    await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
    await cdp.send("Emulation.setDeviceMetricsOverride", {
        width,
        height: mobile ? 844 : 1000,
        deviceScaleFactor: 1,
        mobile,
        screenWidth: width,
        screenHeight: mobile ? 844 : 1000,
    });

    await cdp.send("Page.navigate", { url });
    await Promise.race([cdp.loadPromise, sleep(7000)]);
    await cdp.send("Runtime.evaluate", {
        expression: "document.fonts.ready",
        awaitPromise: true,
    });
    await sleep(700);

    if (!fullPage && scrollTo !== null) {
        const expression = scrollTo === "bottom"
            ? "window.scrollTo(0, document.documentElement.scrollHeight)"
            : `window.scrollTo(0, ${Number(scrollTo)})`;
        await cdp.send("Runtime.evaluate", { expression });
        await sleep(400);
    }

    let pageHeight = height;
    if (fullPage) {
        const measured = await cdp.send("Runtime.evaluate", {
            expression: "Math.max(document.documentElement.scrollHeight, document.body.scrollHeight)",
            returnByValue: true,
        });
        pageHeight = Math.max(measured.result.value, height);
        await cdp.send("Emulation.setDeviceMetricsOverride", {
            width,
            height: pageHeight,
            deviceScaleFactor: 1,
            mobile,
            screenWidth: width,
            screenHeight: pageHeight,
        });
        await sleep(300);
    }

    const shot = await cdp.send("Page.captureScreenshot", {
        format: "png",
        captureBeyondViewport: fullPage,
        fromSurface: true,
        ...(fullPage ? { clip: { x: 0, y: 0, width, height: pageHeight, scale: 1 } } : {}),
    });
    await writeFile(path.join(output, file), Buffer.from(shot.data, "base64"));
    console.log(`${file}: ${width}×${pageHeight}`);
    cdp.close();
    await fetch(`http://127.0.0.1:${port}/json/close/${target.id}`);
}

try {
    const version = await waitForDevtools();

    await capture({
        url: "http://127.0.0.1:8765/board.html",
        file: "board-1440.png",
        width: 1440,
        height: 1000,
    });
    await capture({
        url: "http://127.0.0.1:8765/thread.html",
        file: "thread-1440.png",
        width: 1440,
        height: 1000,
    });
    await capture({
        url: "http://127.0.0.1:8765/style-tile.html",
        file: "style-tile-1440.png",
        width: 1440,
        height: 1000,
    });
    await capture({
        url: "http://127.0.0.1:8765/board.html",
        file: "board-390.png",
        width: 390,
        height: 844,
        mobile: true,
    });
    await capture({
        url: "http://127.0.0.1:8765/thread.html",
        file: "thread-390.png",
        width: 390,
        height: 844,
        mobile: true,
    });

    await capture({
        url: "http://127.0.0.1:8765/board.html",
        file: "board-viewport.png",
        width: 1440,
        height: 900,
        fullPage: false,
    });
    await capture({
        url: "http://127.0.0.1:8765/thread.html",
        file: "thread-viewport.png",
        width: 1440,
        height: 900,
        fullPage: false,
    });
    await capture({
        url: "http://127.0.0.1:8765/style-tile.html",
        file: "style-tile-viewport.png",
        width: 1440,
        height: 900,
        fullPage: false,
    });
    await capture({
        url: "http://127.0.0.1:8765/board.html",
        file: "board-viewport-390.png",
        width: 390,
        height: 844,
        mobile: true,
        fullPage: false,
    });
    await capture({
        url: "http://127.0.0.1:8765/thread.html",
        file: "thread-viewport-390.png",
        width: 390,
        height: 844,
        mobile: true,
        fullPage: false,
    });
    await capture({
        url: "http://127.0.0.1:8765/board.html",
        file: "board-catalog.png",
        width: 1440,
        height: 900,
        fullPage: false,
        scrollTo: 600,
    });
    await capture({
        url: "http://127.0.0.1:8765/board.html",
        file: "board-bottom.png",
        width: 1440,
        height: 900,
        fullPage: false,
        scrollTo: "bottom",
    });
    await capture({
        url: "http://127.0.0.1:8765/thread.html",
        file: "thread-reviews.png",
        width: 1440,
        height: 900,
        fullPage: false,
        scrollTo: 760,
    });

    if (version.webSocketDebuggerUrl) {
        const browserCdp = await connect(version.webSocketDebuggerUrl);
        await browserCdp.send("Browser.close");
    }
} finally {
    browser.kill();
}
