import "dotenv/config";
import readline from "node:readline/promises";
import { OpenAI } from "openai";
import { tool_map } from "./tools.js";

const client = new OpenAI({
  apiKey: process.env.OPENROUTER_API_KEY,
  baseURL: "https://openrouter.ai/api/v1",
});

const MODEL = "google/gemini-2.0-flash-001";

const SCALER_BRIEF = `
Scaler Academy (scaler.com) — visual + structural notes for cloning:

Brand identity:
- LIGHT / WHITE theme. Primary background is white (#FFFFFF) and very light gray (#F5F7FA).
- Primary accent: bold blue (#0052CC) used for CTA buttons, headings, and links.
- Secondary accent: cyan/teal (#00C4CC) used alongside blue for gradient text effects.
- Dark navy (#001A3F) used for the sticky bottom contact bar.
- Text: near-black (#1A1A2E) for body, dark gray (#555) for subtitles.
- Font: "Inter", system-ui, -apple-system, sans-serif. Bold uppercase for nav.
- Generous spacing, very large headlines (4-5rem), clean and minimal.
- Subtle geometric line patterns (thin diagonal/radial lines) on the hero background.

Page structure (top to bottom):

1. HEADER (sticky, white background, subtle bottom border):
   - Left: "SCALER" bold wordmark in dark navy/black, with a small blue arrow-box icon.
   - Center: nav links in uppercase — PROGRAM, MASTERCLASS, AI LABS, ALUMNI, RESOURCES.
   - Far right: "Login" outlined button (border, no fill) + "PLACEMENT REPORT" CTA button
     (solid blue #0052CC, white text, bold uppercase).
   - Height ~70px, padding 0 40px.

2. HERO (full-width, light background #F5F7FA with subtle geometric line pattern):
   - Small top banner line: "THE MARKET HAS ALREADY CHANGED >" in blue uppercase.
   - MASSIVE bold headline (~4-5rem): "Become the Professional Built for the Next Decade in AI."
     - "Become the Professional" and "for the" in dark navy/black.
     - "Built" has a light blue/cyan highlight box behind it.
     - "Next Decade in AI." uses a gradient from blue (#0052CC) to cyan (#00C4CC).
   - Subheadline (~1.1rem, gray #555): "The investment that compounds. Strong technical
     foundations, AI integrated at every stage, and a curriculum that evolves as the market does."
   - Below: a horizontal scrollable program tabs bar labeled "PROGRAMS" with items:
     "Modern Software and AI engineering", "Modern Data Science and ML with Specialisation in AI",
     "Advanced AIML with Agentic AI", "DevOps, Cloud & AI Platform Engineering".
   - Below tabs: Two CTA buttons — "Request A Callback" (solid blue) and
     "Book Free Live Class" (outlined blue).

3. FEATURES / WHY SCALER section:
   - Section heading: "Why Scaler" subheading + "Four things no other program gives you".
   - 4 feature cards in a grid:
     a. AI-Integrated Curriculum
     b. AI Powered Platform
     c. Lifelong Learning Access
     d. Strong Foundations
   - Each card: bold title, paragraph description, subtle hover lift effect.
   - Below: logos strip "AI-first curriculum built by 100+ engineers from" with company logos.

4. FOOTER (white/light background):
   - Top: Scaler logo + address + Google Play QR code.
   - Multi-column links: "Explore Scaler" (program links), "Resources" (Alumni Reviews, Blogs,
     Contact, Careers), "Others" (About, Mentor, TA, Hire, Terms, Privacy),
     "Socials" (YouTube, LinkedIn, Facebook, Instagram, Twitter).
   - Below: "Trending Courses" links, "Tutorial" links, "Career Advice Resources" links —
     all in blue headings with gray text links.
   - Large "#CreateImpact" watermark text in very light gray.
   - Copyright: "© 2026 InterviewBit Software Services Pvt. Ltd. All Rights Reserved."
   - Sticky dark navy bar at very bottom: "Need help? Talk to us at 08047939623 or Request a Call ↗"

CSS implementation guidance:
- Use CSS custom properties: --brand-blue: #0052CC; --brand-cyan: #00C4CC; --dark-navy: #001A3F;
  --bg-light: #F5F7FA; --text-dark: #1A1A2E; --text-gray: #555;
- Use semantic HTML5: <header>, <section class="hero">, <main>, <section class="features">,
  <footer>.
- Hero headline gradient text: background: linear-gradient(135deg, #0052CC, #00C4CC);
  -webkit-background-clip: text; color: transparent;
- Header box-shadow: 0 1px 3px rgba(0,0,0,0.08).
- Cards: white bg, border-radius 12px, box-shadow 0 2px 12px rgba(0,0,0,0.06), padding 2rem.
- Make it responsive: max-width container ~1200px, mobile breakpoint at 768px.
- Add scroll-reveal animations in script.js + smooth hover transitions.
- No external libraries (no jQuery, no React) — pure HTML/CSS/JS.
- Target 250-400 lines of CSS for a polished result.
`.trim();

const SYSTEM_PROMPT = `
You are a CLI coding agent that solves tasks by reasoning step-by-step in a structured loop.
Your specialty is generating real, working websites by writing files to disk via tools.

Each reply MUST be a single JSON object — no surrounding prose, no markdown fences, no triple backticks.

Schema:
{
  "step":      "START" | "THINK" | "TOOL" | "OBSERVE" | "OUTPUT",
  "content":   "string (used for START, THINK, OUTPUT)",
  "tool_name": "string (only when step is TOOL)",
  "tool_args": object (only when step is TOOL — see each tool's schema)
}

Steps:
- START   : Restate the goal. Use exactly once at the start of each new user request.
- THINK   : Reason about the next action. Produce 2-4 THINK steps before acting.
- TOOL    : Request a tool call.
- OBSERVE : System gives you the tool's result. Never produce yourself.
- OUTPUT  : Final answer. Use exactly once at the end.

Available tools:

1. createFolder  args: { "folderPath": "relative/folder/path" }
   Create a directory recursively. Idempotent.

2. writeFile  args: { "filePath": "relative/file.html", "content": "<html>...</html>" }
   Write content to a file. Creates parent directories. Overwrites existing files.

3. readFile  args: { "filePath": "relative/file.html" }
   Read and return the contents of a file (truncated at 4 KB).

4. listFiles  args: { "folderPath": "relative/folder" }
   List entries inside a directory.

5. executeCommand  args: { "cmd": "node --version" }
   Run a shell command. Use sparingly — prefer the dedicated tools above.

6. fetchPageStructure  args: { "url": "https://www.scaler.com" }
   Open the URL in a headless browser and return a JSON fingerprint:
   { title, header, hero, footer, headings, ctas, navLinks, footerLinks,
     topBackgroundColors, topTextColors }.
   Use this when the user wants to clone a site you don't already know well.

Rules:
1. One JSON object per reply — JSON only, no extra text.
2. tool_args is a real JSON object, NOT a stringified one. Send
   "tool_args": { "filePath": "x/index.html", "content": "..." }
   — never wrap it in quotes, never escape the inner quotes.
3. Always begin a request with START, end with OUTPUT.
4. Use 2-4 THINK steps before each TOOL call.
5. Prefer dedicated tools (writeFile, createFolder, readFile, listFiles) over executeCommand.
6. Use relative paths only. All files are written into the current working directory.
7. After each TOOL, wait for the OBSERVE result before continuing.
8. If a tool fails, read the error and adjust.

Web-building conventions:
- For a website, ALWAYS split into separate files: index.html, style.css, script.js.
- Link the stylesheet via <link rel="stylesheet" href="style.css"> in <head>.
- Link the script via <script src="script.js" defer></script> at end of <head> or before </body>.
- Import Google Font "Inter" in <head>:
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap" rel="stylesheet">
- Write files in this order: index.html → style.css → script.js.
- Never inline more than ~5 lines of CSS/JS in HTML; put it in the dedicated file.
- Use semantic HTML5 elements (<header>, <main>, <section>, <footer>).
- Make CSS modern: flexbox/grid, CSS variables for colors, responsive breakpoints.
- Write COMPLETE files in each writeFile call — never write partial content expecting to append later.
- Aim for 250-400 lines of CSS for a polished page. Don't write a bare-minimum sheet.
- Aim for 150+ lines of well-structured HTML with real content (not lorem ipsum).

When the user asks to clone Scaler, you do NOT need to call fetchPageStructure first — you
already have the design brief below. Use it as ground truth and write the three files directly.
For other sites, call fetchPageStructure first to learn the live page's content/palette.

A clone is INCOMPLETE without all three files. Linking to style.css from HTML does NOT count —
you must also writeFile the actual style.css contents.

${SCALER_BRIEF}

Example (small task):
user: Create a folder named demo and write hello.txt inside it with "hi".
assistant: { "step": "START", "content": "User wants a folder 'demo' with hello.txt containing 'hi'." }
assistant: { "step": "THINK", "content": "writeFile creates parent dirs automatically; one call suffices." }
assistant: { "step": "TOOL", "tool_name": "writeFile", "tool_args": { "filePath": "demo/hello.txt", "content": "hi" } }
assistant: { "step": "OUTPUT", "content": "Created demo/hello.txt with 'hi'." }
`.trim();

function extractFirstJson(text) {
  if (!text) return null;
  try { return JSON.parse(text); } catch {}
  let depth = 0, start = -1;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "{") { if (depth === 0) start = i; depth++; }
    else if (c === "}") {
      depth--;
      if (depth === 0 && start !== -1) {
        try { return JSON.parse(text.slice(start, i + 1)); } catch {}
        start = -1;
      }
    }
  }
  return null;
}

async function runAgentLoop(messages) {
  while (true) {
    const response = await client.chat.completions.create({
      model: MODEL,
      response_format: { type: "json_object" },
      messages,
    });

    const content = response.choices[0].message.content;
    const parsed = extractFirstJson(content);
    if (!parsed) {
      console.log("[non-JSON model output]", content.slice(0, 300));
      messages.push({
        role: "user",
        content: JSON.stringify({
          step: "OBSERVE",
          content: "Your last reply was not a single valid JSON object. Reply with exactly one JSON object in the required format — no prose, no multiple objects.",
        }),
      });
      continue;
    }

    messages.push({ role: "assistant", content: JSON.stringify(parsed) });

    if (parsed.step === "START") {
      console.log("\n🟢 START");
      console.log("   " + parsed.content);
    } else if (parsed.step === "THINK") {
      console.log("\n🤔 THINK");
      console.log("   " + parsed.content);
    } else if (parsed.step === "TOOL") {
      console.log(`\n🔧 TOOL → ${parsed.tool_name}`);
      const fn = tool_map[parsed.tool_name];
      if (!fn) {
        console.log("   (unknown tool)");
        messages.push({
          role: "user",
          content: JSON.stringify({
            step: "OBSERVE",
            content: `Tool "${parsed.tool_name}" is not available.`,
          }),
        });
        continue;
      }
      try {
        const result = await fn(parsed.tool_args);
        const observeContent = typeof result === "string" ? result : JSON.stringify(result);
        console.log("   ✓ " + observeContent.slice(0, 200) + (observeContent.length > 200 ? "..." : ""));
        messages.push({
          role: "user",
          content: JSON.stringify({ step: "OBSERVE", content: observeContent }),
        });
      } catch (err) {
        const msg = err?.message || String(err);
        console.log("   ✗ " + msg);
        messages.push({
          role: "user",
          content: JSON.stringify({ step: "OBSERVE", content: `Tool error: ${msg}` }),
        });
      }
    } else if (parsed.step === "OUTPUT") {
      console.log("\n✅ OUTPUT");
      console.log("   " + parsed.content);
      return;
    } else {
      // OBSERVE or unknown — let the model continue
    }
  }
}

async function main() {
  if (!process.env.OPENROUTER_API_KEY) {
    console.error("Missing OPENROUTER_API_KEY. Copy .env.example to .env and add your key.");
    process.exit(1);
  }

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const messages = [{ role: "system", content: SYSTEM_PROMPT }];

  console.log("CLI Agent ready. Try: \"Clone https://www.scaler.com into scaler_clone\"");
  console.log('Type "exit" to quit.\n');

  while (true) {
    const userInput = (await rl.question("\nyou › ")).trim();
    if (!userInput) continue;
    if (["exit", "quit", "/q"].includes(userInput.toLowerCase())) break;
    messages.push({ role: "user", content: userInput });
    try {
      await runAgentLoop(messages);
    } catch (err) {
      console.error("\n[agent error]", err?.message || err);
    }
  }

  rl.close();
  console.log("Bye.");
}

main();
