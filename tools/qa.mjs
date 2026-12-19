import { spawn } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import path from "node:path";
import process from "node:process";

const edge = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const port = 9334;
const profile = path.join(process.cwd(), ".edge-qa");
await rm(profile, { recursive: true, force: true });
await mkdir(profile, { recursive: true });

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
        const errors = [];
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
            errors,
            close: () => ws.close(),
        }));
        ws.addEventListener("message", (event) => {
            const message = JSON.parse(event.data);
            if (message.id && pending.has(message.id)) {
                const fn = pending.get(message.id);
                pending.delete(message.id);
                fn(message);
            }
            if (message.method === "Runtime.exceptionThrown") {
                errors.push(`exception: ${message.params.exceptionDetails.text}`);
            }
            if (message.method === "Runtime.consoleAPICalled" && message.params.type === "error") {
                errors.push(`console: ${message.params.args.map((arg) => arg.value || arg.description).join(" ")}`);
            }
        });
        ws.addEventListener("error", reject);
    });
}

async function load(cdp, url) {
    cdp.errors.length = 0;
    await cdp.send("Page.navigate", { url });
    await sleep(1700);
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

try {
    const version = await waitForDevtools();
    const target = await newTarget();
    const cdp = await connect(target.webSocketDebuggerUrl);
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", {
        width: 1440,
        height: 1000,
        deviceScaleFactor: 1,
        mobile: false,
    });

    await load(cdp, "http://127.0.0.1:5000/");
    console.log("catalog", await evaluate(cdp, `({
        cards: document.querySelectorAll('.thread-card').length,
        results: document.querySelector('#results-count')?.innerText,
        stats: [...document.querySelectorAll('.hero__stats span')].map((e) => e.innerText),
        pagination: document.querySelectorAll('#pagination .page').length,
        bodyBg: getComputedStyle(document.body).backgroundColor,
        pageErrors: [...document.querySelectorAll('.error-banner:not([hidden])')].map((e) => e.innerText)
    })`), "jsErrors", cdp.errors);

    await evaluate(cdp, `(() => {
        const input = document.querySelector('#search-input');
        input.value = 'Urasawa';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
    })()`);
    await sleep(1200);
    console.log("search", await evaluate(cdp, `({
        results: document.querySelector('#results-count')?.innerText,
        cards: [...document.querySelectorAll('.thread-card__title')].map((e) => e.innerText)
    })`), "jsErrors", cdp.errors);

    await load(cdp, "http://127.0.0.1:5000/manga/1");
    console.log("manga guest", await evaluate(cdp, `({
        title: document.querySelector('.thread-head h1')?.innerText,
        chapters: document.querySelectorAll('.file-row').length,
        reviews: document.querySelectorAll('.reply').length,
        reviewForm: Boolean(document.querySelector('#review-form')),
        progress: Boolean(document.querySelector('.progress')),
        cover: document.querySelector('.op__cover img')?.getAttribute('src')
    })`), "jsErrors", cdp.errors);

    await login(cdp, "reader", "reader123");
    await load(cdp, "http://127.0.0.1:5000/manga/1");
    console.log("manga reader", await evaluate(cdp, `({
        reviewForm: Boolean(document.querySelector('#review-form')),
        favorite: document.querySelector('#favorite-btn')?.innerText,
        progress: document.querySelector('#progress-percent')?.innerText,
        reviewCount: document.querySelector('#reviews-count')?.innerText,
        average: document.querySelector('#average-rating')?.innerText
    })`), "jsErrors", cdp.errors);

    await load(cdp, "http://127.0.0.1:5000/profile");
    console.log("profile", await evaluate(cdp, `({
        items: document.querySelectorAll('.reading-item').length,
        stats: [...document.querySelectorAll('.profile-stats .stat-value')].map((e) => e.innerText),
        exportLink: Boolean(document.querySelector('#export-reader-pdf')),
        tabs: document.querySelectorAll('.tab-btn').length
    })`), "jsErrors", cdp.errors);

    await load(cdp, "http://127.0.0.1:5000/");
    await evaluate(cdp, `fetch('/api/logout', {method: 'POST'}).then((res) => res.status)`);
    await login(cdp, "admin", "admin123");
    await load(cdp, "http://127.0.0.1:5000/admin");
    console.log("admin", await evaluate(cdp, `({
        rows: document.querySelectorAll('#admin-manga-body tr').length,
        add: Boolean(document.querySelector('#add-manga-btn')),
        table: Boolean(document.querySelector('.admin-table')),
        count: document.querySelector('#admin-count')?.innerText
    })`), "jsErrors", cdp.errors);

    await load(cdp, "http://127.0.0.1:5000/manga/99999");
    console.log("404", await evaluate(cdp, `({
        code: document.querySelector('.error-code')?.innerText,
        title: document.querySelector('#error-title')?.innerText
    })`), "jsErrors", cdp.errors);

    if (version.webSocketDebuggerUrl) {
        const browserCdp = await connect(version.webSocketDebuggerUrl);
        await browserCdp.send("Browser.close");
    }
} finally {
    browser.kill();
}
