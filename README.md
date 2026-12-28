# ChatSnap Pro

![ChatSnap Pro Cover](assets/cover.jpg)

**100% local, zero-tracking browser extension** that exports **ChatGPT, Claude, Gemini, DeepSeek, and Perplexity** conversations into clean Markdown, Plain Text, Obsidian notes, print-ready PDF/HTML, Code-Only Bundles, and structured JSON.

- **Live Demo & Privacy Policy:** https://blobsie.github.io/chatsnap-pro/
- **Privacy Policy:** https://blobsie.github.io/chatsnap-pro/privacy.html
- **License:** MIT (core extension) · Optional $9 lifetime Pro key via Gumroad

## Features

| Format | Tier | Notes |
|---|---|---|
| Clean Markdown (`.md`) | Free | Preserves headings, lists, links, tables & fenced code with language tags |
| Copy Markdown | Free | One-click clipboard export |
| Plain Text (`.txt`) | Free | Stripped clean readable transcript |
| Obsidian Note (`.md`) | Pro ($9) | YAML frontmatter + callouts (`> [!question]`, `> [!abstract]`) |
| Print / Save as PDF (`.html`) | Pro ($9) | Self-contained HTML with `@media print` styling & XSS escaping |
| Code-Only Bundle (`.code.md`) | Pro ($9) | Extracted snippets with clickable table of contents |
| Structured JSON (`.json`) | Pro ($9) | `chatsnap.conversation.v1` schema for scripts & RAG pipelines |
| Assistant-Only Filter | Pro ($9) | Exclude user prompts from any Pro export |

## Permissions (Minimal & Store-Friendly)

- `activeTab` & `scripting` — reads only the tab where you click ChatSnap Pro
- `storage` — saves local Pro license activation status
- `https://api.gumroad.com/*` — contacted only when you click **Activate**

No `<all_urls>`, no background tracking, zero external analytics.

## Local Development

Zero npm dependencies required (Node.js 20+).

```bash
npm test
npm run build
```

Build outputs:
- `dist/chatsnap-pro-edge-chrome.zip` (Microsoft Edge Add-ons / Chrome / Brave)
- `dist/chatsnap-pro-firefox.zip` (Firefox Add-ons AMO)
- `dist/chatsnap-pro-gumroad-bundle.zip` (direct buyers bundle with `INSTALL.txt`)
