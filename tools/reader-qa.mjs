import { spawn } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import path from "node:path";
import process from "node:process";

const edge = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const port = 9336;
const profile = path.join(process.cwd(), ".edge-reader-qa");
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

async function go(cdp, url, wait = 1700) {
    cdp.errors.length = 0;
    await cdp.send("Page.navigate", { url });
    await sleep(wait);
}

async function evaluate(cdp, expression) {
    const result = await cdp.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
    return result.result.value;
}

try {
    const version = await waitForDevtools();
    const target = await newTarget();
    const cdp = await connect(target.webSocketDebuggerUrl);
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("DOM.enable");
    await cdp.send("CSS.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", {
        width: 1440,
        height: 1200,
        deviceScaleFactor: 1,
        mobile: false,
    });

    await go(cdp, "http://127.0.0.1:5000/");
    console.log("glitch classes", await evaluate(cdp, `({
        cards: [...document.querySelectorAll('.thread-card')].slice(0, 8).map((card) => card.className),
        animations: [...document.querySelectorAll('.thread-card')].slice(0, 4).map((card) => {
            const before = getComputedStyle(card.querySelector('.thread-card__img'), '::before');
            return { cls: card.className, animation: before.animationName };
        })
    })`), "jsErrors", cdp.errors);

    const { root } = await cdp.send("DOM.getDocument", { depth: -1 });
    for (let variant = 1; variant <= 4; variant += 1) {
        const { nodeId } = await cdp.send("DOM.querySelector", {
            nodeId: root.nodeId,
            selector: `.thread-card--glitch-${variant}`,
        });
        await cdp.send("CSS.forcePseudoState", { nodeId, forcedPseudoClasses: ["hover"] });
    }
    await sleep(150);
    console.log("hover animations", await evaluate(cdp, `[1, 2, 3, 4].map((variant) => {
        const card = document.querySelector('.thread-card--glitch-' + variant);
        const before = getComputedStyle(card.querySelector('.thread-card__img'), '::before');
        return {
            cls: card.className,
            animation: before.animationName,
            duration: before.animationDuration,
            opacity: before.opacity,
        };
    })`), "jsErrors", cdp.errors);

    await go(cdp, "http://127.0.0.1:5000/login");
    await evaluate(cdp, `(() => {
        document.querySelector('#login-username').value = 'reader';
        document.querySelector('#login-password').value = 'reader123';
        document.querySelector('#login-form').requestSubmit();
        return true;
    })()`);
    await sleep(2200);
    console.log("form login", await evaluate(cdp, `({
        path: location.pathname,
        page: document.body.dataset.page,
        username: document.querySelector('.profile-name')?.innerText,
        toast: document.querySelector('.toast')?.innerText
    })`), "jsErrors", cdp.errors);

    await go(cdp, "http://127.0.0.1:5000/manga/5");
    console.log("chapter links", await evaluate(cdp, `({
        read: Boolean(document.querySelector('#read-btn')),
        chapterLinks: [...document.querySelectorAll('.chapter-read-btn')].map((a) => ({
            text: a.innerText,
            href: a.getAttribute('href'),
            id: a.dataset.chapterId
        })),
        guestLogin: [...document.querySelectorAll('.file-row a')].map((a) => a.getAttribute('href'))
    })`), "jsErrors", cdp.errors);

    await go(cdp, "http://127.0.0.1:5000/read/14");
    await sleep(700);
    console.log("reader", await evaluate(cdp, `({
        title: document.querySelector('.reader-title')?.innerText,
        paragraphs: document.querySelectorAll('.reader-body p').length,
        first: document.querySelector('.reader-body p')?.innerText.slice(0, 80),
        meta: document.querySelector('.reader-meta')?.innerText,
        next: document.querySelector('.reader-nav .btn--solid')?.getAttribute('href'),
        prev: Boolean(document.querySelector('.reader-nav > a.btn')),
        footnote: document.querySelector('.reader-footnote')?.innerText,
        progress: document.querySelector('#reader-progress-bar')?.style.width
    })`), "jsErrors", cdp.errors);

    console.log("saved progress", await evaluate(cdp, `fetch('/api/readings/my').then((res) => res.json()).then((data) => {
        const item = data.items.find((row) => row.manga_id === 5);
        return item ? { last_chapter: item.last_chapter, max_chapter: item.max_chapter } : null;
    })`), "jsErrors", cdp.errors);

    await go(cdp, "http://127.0.0.1:5000/profile");
    console.log("profile reader", await evaluate(cdp, `({
        items: document.querySelectorAll('.reading-item').length,
        continueLinks: [...document.querySelectorAll('.reading-open')].map((a) => ({
            text: a.innerText.trim(),
            href: a.getAttribute('href')
        }))
    })`), "jsErrors", cdp.errors);

    await go(cdp, "http://127.0.0.1:5000/manga/5");
    await evaluate(cdp, "document.querySelector('#read-btn').click()");
    await sleep(2200);
    console.log("read button", await evaluate(cdp, `({
        path: location.pathname,
        title: document.querySelector('.reader-title')?.innerText,
        page: document.body.dataset.page
    })`), "jsErrors", cdp.errors);

    await evaluate(cdp, `fetch('/api/logout', {method: 'POST'}).then((res) => res.status)`);
    await go(cdp, "http://127.0.0.1:5000/manga/1");
    console.log("guest chapter links", await evaluate(cdp, `[...document.querySelectorAll('.file-row a')].map((a) => ({
        text: a.innerText.trim(),
        href: a.getAttribute('href')
    }))`), "jsErrors", cdp.errors);

    await go(cdp, "http://127.0.0.1:5000/read/1", 1000);
    console.log("guest reader redirect", await evaluate(cdp, `({ path: location.pathname, page: document.body.dataset.page, title: document.title })`), "jsErrors", cdp.errors);

    await go(cdp, "http://127.0.0.1:5000/login");
    await evaluate(cdp, `(() => {
        document.querySelector('#login-username').value = 'reader';
        document.querySelector('#login-password').value = 'reader123';
        document.querySelector('#login-form').requestSubmit();
        return true;
    })()`);
    await sleep(2000);
    await go(cdp, "http://127.0.0.1:5000/read/14");
    const screenshot = await cdp.send("Page.captureScreenshot", { format: "png", fromSurface: true });
    await writeFile(path.join(process.cwd(), ".tmp-reader.png"), Buffer.from(screenshot.data, "base64"));

    if (version.webSocketDebuggerUrl) {
        const browserCdp = await connect(version.webSocketDebuggerUrl);
        await browserCdp.send("Browser.close");
    }
} finally {
    browser.kill();
}
