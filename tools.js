import fs from "node:fs";
import path from "node:path";
import { exec } from "node:child_process";
import { chromium } from "playwright";

function resolvePath(p) {
  return path.isAbsolute(p) ? p : path.resolve(process.cwd(), p);
}

// Tool args arrive as strings from the LLM and may be:
//   - a plain string:           hello
//   - a JSON-encoded string:    "hello"
//   - a JSON object wrapping:   {"url":"hello"} or {"path":"hello"}
// This unwraps all three down to the inner string.
function coerceString(arg, ...keys) {
  if (arg == null) return "";
  if (typeof arg === "object") {
    for (const k of keys) if (typeof arg[k] === "string") return arg[k];
    return String(arg);
  }
  if (typeof arg !== "string") return String(arg);
  const trimmed = arg.trim();
  if (trimmed.startsWith("{") || trimmed.startsWith('"')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (typeof parsed === "string") return parsed;
      if (parsed && typeof parsed === "object") {
        for (const k of keys) if (typeof parsed[k] === "string") return parsed[k];
      }
    } catch {}
  }
  return arg;
}

function coerceObject(arg) {
  if (arg && typeof arg === "object") return arg;
  if (typeof arg === "string") {
    try { return JSON.parse(arg); } catch {}
  }
  return {};
}

export async function createFolder(arg) {
  const folderPath = coerceString(arg, "folderPath", "path", "dir");
  const abs = resolvePath(folderPath);
  fs.mkdirSync(abs, { recursive: true });
  return `Folder ready at ${abs}`;
}

export async function writeFile(args) {
  const obj = coerceObject(args);
  const filePath = obj.filePath || obj.path;
  const content = obj.content;
  if (!filePath || typeof content !== "string") {
    throw new Error('writeFile needs { "filePath": "...", "content": "..." }');
  }
  // Some models (notably gpt-4o-mini) over-escape and write literal "\n", "\t",
  // "\\\"" sequences into the file content even after JSON-decoding once.
  // Detect that pattern (lots of "\n" with no real newlines) and unescape.
  const realNewlines = (content.match(/\n/g) || []).length;
  const literalNewlines = (content.match(/\\n/g) || []).length;
  let normalized = content;
  if (literalNewlines > 5 && literalNewlines > realNewlines * 2) {
    normalized = content
      .replace(/\\n/g, "\n")
      .replace(/\\t/g, "\t")
      .replace(/\\"/g, '"')
      .replace(/\\\\/g, "\\");
  }
  const abs = resolvePath(filePath);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, normalized, "utf8");
  return `Wrote ${normalized.length} bytes to ${abs}`;
}

export async function readFile(arg) {
  const filePath = coerceString(arg, "filePath", "path");
  const abs = resolvePath(filePath);
  const data = fs.readFileSync(abs, "utf8");
  return data.length > 4000 ? data.slice(0, 4000) + "\n...[truncated]" : data;
}

export async function listFiles(arg) {
  const folderPath = coerceString(arg, "folderPath", "path", "dir");
  const abs = resolvePath(folderPath);
  return fs.readdirSync(abs).join("\n");
}

export async function executeCommand(arg) {
  const cmd = coerceString(arg, "cmd", "command");
  return new Promise((resolve, reject) => {
    exec(cmd, { maxBuffer: 1024 * 1024 }, (err, stdout, stderr) => {
      if (err) return reject(stderr || err.message);
      resolve(stdout || `executed: ${cmd}`);
    });
  });
}

// Loads a URL in headless Chromium and returns a small structured fingerprint
// of the page (title, header/hero/footer text, real headings, real CTA labels,
// nav + footer link text, and the dominant text/background colors). This gives
// the LLM real content + palette so its regenerated HTML/CSS resembles the live
// page rather than being a generic placeholder.
export async function fetchPageStructure(arg) {
  const url = coerceString(arg, "url");
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(url, { waitUntil: "networkidle", timeout: 30000 });

    const snapshot = await page.evaluate(() => {
      const styleOf = (el) => {
        if (!el) return null;
        const s = getComputedStyle(el);
        return {
          bg: s.backgroundColor,
          color: s.color,
          font: s.fontFamily,
          fontSize: s.fontSize,
          fontWeight: s.fontWeight,
          padding: s.padding,
          borderRadius: s.borderRadius,
        };
      };

      const describe = (el) => {
        if (!el) return null;
        return {
          tag: el.tagName.toLowerCase(),
          text: (el.innerText || "").slice(0, 1000),
          classes: (el.className?.toString?.() || "").slice(0, 200),
          style: styleOf(el),
        };
      };

      const buckets = { color: {}, "background-color": {} };
      document.querySelectorAll("body *").forEach((el) => {
        const s = getComputedStyle(el);
        for (const prop of ["color", "backgroundColor"]) {
          const v = s[prop];
          if (!v || v === "rgba(0, 0, 0, 0)" || v === "transparent") continue;
          const key = prop === "color" ? "color" : "background-color";
          buckets[key][v] = (buckets[key][v] || 0) + 1;
        }
      });
      const topColors = (b) =>
        Object.entries(b)
          .sort((a, b2) => b2[1] - a[1])
          .slice(0, 8)
          .map(([v, n]) => ({ value: v, count: n }));

      const navLinks = Array.from(document.querySelectorAll("header a, nav a"))
        .map((a) => a.innerText.trim())
        .filter(Boolean)
        .slice(0, 16);

      const footerLinks = Array.from(document.querySelectorAll("footer a"))
        .map((a) => a.innerText.trim())
        .filter(Boolean)
        .slice(0, 30);

      const ctas = Array.from(document.querySelectorAll('a[class*="btn" i], button'))
        .map((b) => ({ text: b.innerText.trim().slice(0, 80), style: styleOf(b) }))
        .filter((x) => x.text)
        .slice(0, 10);

      const headings = Array.from(document.querySelectorAll("h1, h2, h3"))
        .map((h) => ({
          level: h.tagName.toLowerCase(),
          text: h.innerText.trim().slice(0, 240),
          style: styleOf(h),
        }))
        .filter((h) => h.text)
        .slice(0, 16);

      const heroEl =
        document.querySelector('[class*="hero" i]') ||
        document.querySelector("main section") ||
        document.querySelector("section");

      return {
        title: document.title,
        url: location.href,
        bodyStyle: styleOf(document.body),
        header: describe(document.querySelector("header, nav")),
        hero: describe(heroEl),
        footer: describe(document.querySelector("footer")),
        headings,
        ctas,
        navLinks,
        footerLinks,
        topBackgroundColors: topColors(buckets["background-color"]),
        topTextColors: topColors(buckets["color"]),
      };
    });

    return snapshot;
  } finally {
    await browser.close();
  }
}

export const tool_map = {
  createFolder,
  writeFile,
  readFile,
  listFiles,
  executeCommand,
  fetchPageStructure,
};
