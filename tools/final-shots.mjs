import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import path from "node:path";
import process from "node:process";

const edge = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const port = 9336;
const profile = path.join(process.cwd(), ".edge-shots");
const output = path.join(process.cwd(), "screenshots");
await mkdir(profile, { recursive: true });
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

async function login(cdp, username, password) {
    await evaluate(cdp, `fetch('/api/login', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(${JSON.stringify({ username, password })})
    }).then((res) => res.status)`);
    await sleep(300);
}

async function logout(cdp) {
    await evaluate(cdp, `fetch('/api/logout', {method: 'POST'}).then((res) => res.status)`);
    await sleep(200);
}

async function metrics(cdp, width, height, mobile = false) {
    await cdp.send("Emulation.setDeviceMetricsOverride", {
        width,
        height,
        deviceScaleFactor: 1,
        mobile,
        screenWidth: width,
        screenHeight: height,
    });
}

async function go(cdp, url, wait = 1700) {
    await cdp.send("Page.navigate", { url });
    await sleep(wait);
}

async function shot(cdp, file, options = {}) {
    const result = await cdp.send("Page.captureScreenshot", {
        format: "png",
        captureBeyondViewport: false,
        fromSurface: true,
        ...options,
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
    await metrics(cdp, 1440, 1500);

    await go(cdp, "http://127.0.0.1:5000/");
    await shot(cdp, "final-home.png");

    await metrics(cdp, 1440, 1000);
    await go(cdp, "http://127.0.0.1:5000/#tirazh", 1500);
    await evaluate(cdp, "window.scrollTo(0, document.documentElement.scrollHeight)");
    await sleep(500);
    await shot(cdp, "final-tirazh.png");

    await metrics(cdp, 1440, 1000);
    await go(cdp, "http://127.0.0.1:5000/login");
    await shot(cdp, "final-login.png");

    await metrics(cdp, 1440, 1100);
    await go(cdp, "http://127.0.0.1:5000/register");
    await shot(cdp, "final-register.png");

    await metrics(cdp, 1440, 1900);
    await login(cdp, "reader", "reader123");
    await go(cdp, "http://127.0.0.1:5000/manga/1");
    await shot(cdp, "final-manga.png");

    await metrics(cdp, 1440, 1200);
    await go(cdp, "http://127.0.0.1:5000/read/14");
    await sleep(700);
    await shot(cdp, "final-reader.png");

    await metrics(cdp, 1440, 1500);
    await go(cdp, "http://127.0.0.1:5000/profile");
    await shot(cdp, "final-profile.png");

    await logout(cdp);
    await login(cdp, "admin", "admin123");
    await metrics(cdp, 1440, 1600);
    await go(cdp, "http://127.0.0.1:5000/admin");
    await shot(cdp, "final-admin.png");

    await metrics(cdp, 1440, 1000);
    await evaluate(cdp, "document.querySelector('#add-manga-btn').click()");
    await sleep(500);
    const rect = await evaluate(cdp, `(() => {
        const dialog = document.querySelector('#manga-dialog');
        const r = dialog.getBoundingClientRect();
        return { x: r.x, y: r.y, width: r.width, height: r.height };
    })()`);
    const pad = 32;
    await shot(cdp, "final-admin-modal-crop.png", {
        captureBeyondViewport: true,
        clip: {
            x: Math.max(0, rect.x - pad),
            y: Math.max(0, rect.y - pad),
            width: rect.width + pad * 2,
            height: rect.height + pad * 2,
            scale: 1,
        },
    });
    await evaluate(cdp, "document.querySelector('#manga-dialog').close()");

    await logout(cdp);
    await metrics(cdp, 500, 1420, true);
    await go(cdp, "http://127.0.0.1:5000/");
    await shot(cdp, "final-mobile-crop.png");

    await metrics(cdp, 1440, 1000);
    await go(cdp, "http://127.0.0.1:5000/manga/99999");
    await shot(cdp, "final-error.png");

    if (version.webSocketDebuggerUrl) {
        const browserCdp = await connect(version.webSocketDebuggerUrl);
        await browserCdp.send("Browser.close");
    }
} finally {
    browser.kill();
}
