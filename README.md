# CLI Agent — Conversational Website Cloner

A terminal-based AI agent (think mini Cursor / Windsurf) that turns natural-language instructions into real files on disk. Headline use case: ask it to **clone the Scaler Academy website** and it inspects the live page in headless Chromium, then writes a working `index.html` + `style.css` + `script.js` into a folder you can open in a browser.

The agent reasons in a visible **START → THINK → TOOL → OBSERVE → OUTPUT** loop, printing every step so you can watch it think, call tools, and converge on the final output.

## Setup

Requires **Node 18+** and an [OpenRouter API key](https://openrouter.ai/keys).

```bash
npm install            # also runs `playwright install chromium` (~150 MB)
echo "OPENROUTER_API_KEY=sk-or-..." > .env
npm start
```

You'll get an interactive prompt:

```
CLI Agent ready. Try: "Clone https://www.scaler.com into scalerClone"
Type "exit" to quit.

you ›
```

## Usage

### Demo prompt

```
Clone the Scaler Academy website (https://www.scaler.com) into a folder called scalerClone with header, hero, and footer.
```

Then open the result:

```bash
start scalerClone/index.html         # Windows
open scalerClone/index.html          # macOS
xdg-open scalerClone/index.html      # Linux
```

### Follow-up edits

The conversation has memory, so you can iterate:

```
make the hero background darker and add a "Get Started" CTA
```

…and the edits land in the existing files.

## How it works

Every turn the model emits one JSON step:

| Step      | Meaning                                                  |
| --------- | -------------------------------------------------------- |
| `START`   | Restate the user's goal                                  |
| `THINK`   | Plan a sub-step (multiple THINKs allowed)                |
| `TOOL`    | Call a tool with arguments                               |
| `OBSERVE` | Tool result (injected by the runtime, not the model)    |
| `OUTPUT`  | Final answer for this turn                               |

### Tools

| Tool                 | Args                       | Purpose                                                              |
| -------------------- | -------------------------- | -------------------------------------------------------------------- |
| `createFolder`       | `folderPath`               | `mkdir -p` an output folder                                          |
| `writeFile`          | `{ filePath, content }`    | Write a file (object arg, JSON-stringified)                          |
| `readFile`           | `filePath`                 | Read up to 4 KB from a file                                          |
| `listFiles`          | `folderPath`               | List a directory                                                     |
| `executeCommand`     | `cmd`                      | Run a shell command, return stdout                                   |
| `fetchPageStructure` | `url`                      | Headless-Chromium snapshot: title, sections, headings, CTAs, palette |

### Clone pipeline

1. Agent calls `fetchPageStructure(https://www.scaler.com)`.
2. Playwright loads the page headlessly and extracts a structured fingerprint — real H1/H2 text, nav-link labels, CTA copy, dominant background/text colors, and computed font/spacing tokens.
3. Agent translates that fingerprint into a clean modern layout.
4. It writes `index.html`, `style.css`, and `script.js` separately via `writeFile`.
5. It calls `listFiles` to verify all three files exist before emitting `OUTPUT`.

The result uses Scaler's real copy and palette but is your own clean markup — a recognizable Scaler-styled landing page with header, hero, and multi-column footer.

## Sample session (abridged)

```
you › Clone https://www.scaler.com into scalerClone with header, hero, footer

🟢 START
   User wants a Scaler-styled clone in ./scalerClone with header, hero, and footer.

🤔 THINK
   I'll first inspect the live page to learn its real headings, nav links, and palette.

🔧 TOOL → createFolder
   ✓ Folder ready at /…/scalerClone

🔧 TOOL → fetchPageStructure
   ✓ {"title":"Become the Professional Built for the Next Decade in AI.","headings":[…],…}

🔧 TOOL → writeFile
   ✓ Wrote 4821 bytes to /…/scalerClone/index.html

🔧 TOOL → writeFile
   ✓ Wrote 6210 bytes to /…/scalerClone/style.css

🔧 TOOL → writeFile
   ✓ Wrote 612 bytes to /…/scalerClone/script.js

🔧 TOOL → listFiles
   ✓ index.html
     style.css
     script.js

✅ OUTPUT
   Created scalerClone/{index.html,style.css,script.js}. Open scalerClone/index.html.
```

## Project layout

```
AI Agent CLI Tool/
├── index.js          # REPL + agent loop + tool dispatcher
├── tools.js          # file-system + Playwright tools
├── package.json
├── .env              # OPENROUTER_API_KEY=...
├── .gitignore
└── README.md
```

## Configuration & internals

- **Model** is configured via the `MODEL` constant in `index.js` (default: `google/gemini-2.0-flash-001` via OpenRouter). Swap to any OpenRouter model id — Claude, GPT, Llama, etc.
- **Tool args** arrive as strings (the model writes JSON inside the `tool_args` field). Single-string tools auto-unwrap JSON-encoded strings or object wrappers; object tools (`writeFile`) `JSON.parse` their args internally.
- **JSON-only output** is enforced via `response_format: { type: "json_object" }`, with a fallback parser that extracts the first complete JSON object if a provider doesn't honor it.
- **`OBSERVE`** messages are pushed into the conversation under the `user` role so the model treats them as authoritative tool results.
