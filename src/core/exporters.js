import { escapeHtml, markdownToPlainText, slugifyFilename } from './htmlToMarkdown.js';

export function filterTurns(turns = [], opts = {}) {
  const list = Array.isArray(turns) ? turns : [];
  const roleFilter = String(opts.roleFilter || 'all').toLowerCase();
  if (roleFilter === 'assistant') return list.filter((t) => t.role === 'assistant');
  if (roleFilter === 'user') return list.filter((t) => t.role === 'user');
  return list;
}

function formatDateShort(iso) {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  return d.toISOString().slice(0, 10);
}

function roleHeading(role, platformLabel = 'Assistant') {
  return role === 'user' ? 'You' : platformLabel || 'Assistant';
}

function yamlQuote(value) {
  const str = String(value ?? '').replace(/[\r\n]+/g, ' ');
  return `"${str.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

export function exportMarkdown(conv, opts = {}) {
  const turns = filterTurns(conv?.turns, opts);
  const title = conv?.title || 'AI Chat Export';
  const date = formatDateShort(conv?.exportedAt);
  const lines = [
    `# ${title}`,
    '',
    `- **Platform:** ${conv?.platformLabel || 'AI Chat'}`,
    `- **Exported:** ${date}`,
  ];
  if (conv?.url) lines.push(`- **Source:** ${conv.url}`);
  lines.push(`- **Turns:** ${turns.length}`, '', '---', '');

  for (const turn of turns) {
    lines.push(`## ${roleHeading(turn.role, conv?.platformLabel)}`, '', turn.markdown || '', '');
  }
  return `${lines.join('\n').trim()}\n`;
}

export function exportPlainText(conv, opts = {}) {
  const turns = filterTurns(conv?.turns, opts);
  const title = conv?.title || 'AI Chat Export';
  const date = formatDateShort(conv?.exportedAt);
  const lines = [
    title,
    '='.repeat(Math.min(title.length, 64)),
    `Platform: ${conv?.platformLabel || 'AI Chat'} | Date: ${date} | Turns: ${turns.length}`,
  ];
  if (conv?.url) lines.push(`Source: ${conv.url}`);
  lines.push('');

  for (const turn of turns) {
    const label = roleHeading(turn.role, conv?.platformLabel).toUpperCase();
    lines.push(`[${label}]`, markdownToPlainText(turn.markdown || turn.text || ''), '');
  }
  return `${lines.join('\n').trim()}\n`;
}

export function exportObsidian(conv, opts = {}) {
  const turns = filterTurns(conv?.turns, opts);
  const title = conv?.title || 'AI Chat Export';
  const date = formatDateShort(conv?.exportedAt);
  const platformTag = slugifyFilename(conv?.platform || 'ai', 'ai');
  const lines = [
    '---',
    `title: ${yamlQuote(title)}`,
    `source: ${yamlQuote(conv?.url || '')}`,
    `platform: ${yamlQuote(conv?.platformLabel || 'AI Chat')}`,
    `created: ${date}`,
    `turns: ${turns.length}`,
    'tags:',
    '  - ai-chat',
    `  - ${platformTag}`,
    '---',
    '',
    `# ${title}`,
    '',
  ];

  for (const turn of turns) {
    const callout = turn.role === 'user' ? 'question' : 'abstract';
    const label = roleHeading(turn.role, conv?.platformLabel);
    lines.push(`> [!${callout}] ${label}`);
    const bodyLines = String(turn.markdown || '').split('\n');
    for (const line of bodyLines) {
      lines.push(line ? `> ${line}` : '>');
    }
    lines.push('');
  }
  return `${lines.join('\n').trim()}\n`;
}

function renderMarkdownSegmentToSafeHtml(md) {
  // Escape all user HTML first, then convert fenced code, headings, bold, inline code, lists, links cleanly.
  const placeholders = [];
  const stash = (html) => {
    const token = `\u0000H${placeholders.length}\u0000`;
    placeholders.push(html);
    return token;
  };

  let out = String(md || '').replace(/\r\n/g, '\n');

  out = out.replace(/(`{3,})([a-zA-Z0-9_+#.-]*)\n([\s\S]*?)\n\1/g, (_, __, lang, code) => {
    const safeLang = escapeHtml(lang || 'text');
    const safeCode = escapeHtml(code);
    return stash(
      `<div class="code-wrap"><div class="code-lang">${safeLang}</div><pre><code>${safeCode}</code></pre></div>`
    );
  });

  out = escapeHtml(out);

  out = out.replace(/`([^`\n]+)`/g, (_, code) => stash(`<code class="inline">${code}</code>`));

  out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, label, url) => {
    return stash(`<a href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`);
  });

  const blocks = out.split(/\n{2,}/);
  const renderedBlocks = blocks.map((block) => {
    const trimmed = block.trim();
    if (!trimmed) return '';
    if (/^\u0000H\d+\u0000$/.test(trimmed)) return trimmed;

    const hMatch = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (hMatch) {
      const lvl = hMatch[1].length;
      return `<h${lvl}>${hMatch[2]}</h${lvl}>`;
    }

    const lines = trimmed.split('\n');
    if (lines.every((l) => /^-\s+/.test(l))) {
      return `<ul>${lines.map((l) => `<li>${l.replace(/^-\s+/, '')}</li>`).join('')}</ul>`;
    }
    if (lines.every((l) => /^\d+\.\s+/.test(l))) {
      return `<ol>${lines.map((l) => `<li>${l.replace(/^\d+\.\s+/, '')}</li>`).join('')}</ol>`;
    }
    if (lines.every((l) => /^&gt;\s?/.test(l))) {
      return `<blockquote>${lines.map((l) => l.replace(/^&gt;\s?/, '')).join('<br>')}</blockquote>`;
    }
    return `<p>${lines.join('<br>')}</p>`;
  });

  let html = renderedBlocks
    .join('\n')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*\n]+)\*/g, '<em>$1</em>')
    .replace(/~~([^~]+)~~/g, '<del>$1</del>');

  html = html.replace(/\u0000H(\d+)\u0000/g, (_, idx) => placeholders[Number(idx)] ?? '');
  return html;
}

export function exportPrintHtml(conv, opts = {}) {
  const turns = filterTurns(conv?.turns, opts);
  const title = escapeHtml(conv?.title || 'AI Chat Export');
  const platformLabel = escapeHtml(conv?.platformLabel || 'AI Chat');
  const date = escapeHtml(formatDateShort(conv?.exportedAt));
  const rawUrl = String(conv?.url || '');
  const safeUrl = /^https?:\/\//i.test(rawUrl) ? escapeHtml(rawUrl) : '';

  const turnsHtml = turns
    .map((turn) => {
      const isUser = turn.role === 'user';
      const label = escapeHtml(roleHeading(turn.role, conv?.platformLabel));
      const body = renderMarkdownSegmentToSafeHtml(turn.markdown || '');
      return `<article class="turn ${isUser ? 'turn-user' : 'turn-assistant'}">
        <div class="turn-role">${label}</div>
        <div class="turn-body">${body}</div>
      </article>`;
    })
    .join('\n');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${title}</title>
  <style>
    :root {
      --bg: #ffffff;
      --fg: #0f172a;
      --muted: #475569;
      --border: #e2e8f0;
      --user-bg: #eef2ff;
      --assistant-bg: #f8fafc;
      --code-bg: #0f172a;
      --code-fg: #e2e8f0;
      --accent: #4f46e5;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 32px 20px;
      background: var(--bg);
      color: var(--fg);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      line-height: 1.6;
    }
    .page { max-width: 820px; margin: 0 auto; }
    .toolbar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 24px;
      padding: 12px 16px;
      border: 1px solid var(--border);
      border-radius: 10px;
      background: #f8fafc;
    }
    .btn {
      background: var(--accent);
      color: #fff;
      border: 0;
      border-radius: 8px;
      padding: 8px 14px;
      font-weight: 600;
      cursor: pointer;
    }
    header { margin-bottom: 24px; border-bottom: 2px solid var(--border); padding-bottom: 16px; }
    h1 { margin: 0 0 8px; font-size: 26px; line-height: 1.25; }
    .meta { color: var(--muted); font-size: 13px; }
    .turn {
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 16px 18px;
      margin-bottom: 14px;
      break-inside: avoid;
    }
    .turn-user { background: var(--user-bg); border-color: #c7d2fe; }
    .turn-assistant { background: var(--assistant-bg); }
    .turn-role {
      font-size: 11px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--accent);
      margin-bottom: 8px;
    }
    .turn-body p { margin: 0 0 10px; }
    .turn-body p:last-child { margin-bottom: 0; }
    .code-wrap { margin: 12px 0; border-radius: 8px; overflow: hidden; border: 1px solid #1e293b; }
    .code-lang {
      background: #1e293b;
      color: #94a3b8;
      font-size: 11px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      padding: 4px 12px;
      text-transform: uppercase;
    }
    pre {
      margin: 0;
      padding: 12px 14px;
      background: var(--code-bg);
      color: var(--code-fg);
      overflow-x: auto;
      font-size: 13px;
      line-height: 1.5;
    }
    code.inline {
      background: #e2e8f0;
      color: #0f172a;
      padding: 1px 5px;
      border-radius: 4px;
      font-size: 0.92em;
    }
    blockquote {
      margin: 10px 0;
      padding: 6px 12px;
      border-left: 3px solid var(--accent);
      color: var(--muted);
    }
    footer {
      margin-top: 28px;
      color: var(--muted);
      font-size: 12px;
      text-align: center;
    }
    @media print {
      body { padding: 0; }
      .toolbar { display: none; }
      .turn { border-color: #cbd5e1; }
      pre { white-space: pre-wrap; word-break: break-word; }
    }
  </style>
</head>
<body>
  <div class="page">
    <div class="toolbar">
      <span><strong>ChatSnap Pro</strong> — Print-ready export</span>
      <button class="btn" onclick="window.print()">Print / Save as PDF</button>
    </div>
    <header>
      <h1>${title}</h1>
      <div class="meta">Platform: ${platformLabel} &middot; Exported: ${date} &middot; Turns: ${turns.length}${safeUrl ? ` &middot; <a href="${safeUrl}">${safeUrl}</a>` : ''}</div>
    </header>
    <main>${turnsHtml}</main>
    <footer>Generated locally by ChatSnap Pro</footer>
  </div>
</body>
</html>
`;
}

export function exportCodeBundle(conv, opts = {}) {
  const turns = filterTurns(conv?.turns, opts);
  const title = conv?.title || 'AI Chat Export';
  const blocks = [];
  for (const turn of turns) {
    for (const block of turn.codeBlocks || []) {
      blocks.push({
        turnIndex: turn.index,
        role: roleHeading(turn.role, conv?.platformLabel),
        lang: block.lang || 'text',
        code: block.code || '',
      });
    }
  }

  const lines = [
    `# Code Bundle — ${title}`,
    '',
    `- **Platform:** ${conv?.platformLabel || 'AI Chat'}`,
    `- **Total Snippets:** ${blocks.length}`,
    '',
  ];

  if (blocks.length === 0) {
    lines.push('_No fenced code blocks found in the selected turns._', '');
    return `${lines.join('\n')}`;
  }

  lines.push('## Index', '');
  blocks.forEach((b, i) => {
    lines.push(`${i + 1}. [Snippet ${i + 1} (${b.lang}) — Turn #${b.turnIndex} (${b.role})](#snippet-${i + 1})`);
  });
  lines.push('', '---', '');

  blocks.forEach((b, i) => {
    const fence = b.code.includes('```') ? '````' : '```';
    lines.push(
      `## Snippet ${i + 1}`,
      '',
      `Source: Turn #${b.turnIndex} (${b.role}) · Language: \`${b.lang}\``,
      '',
      `${fence}${b.lang}`,
      b.code,
      fence,
      ''
    );
  });

  return `${lines.join('\n').trim()}\n`;
}

export function exportJson(conv, opts = {}) {
  const turns = filterTurns(conv?.turns, opts);
  const payload = {
    schema: 'chatsnap.conversation.v1',
    title: conv?.title || 'AI Chat Export',
    platform: conv?.platform || 'generic',
    platformLabel: conv?.platformLabel || 'AI Chat',
    url: conv?.url || '',
    exportedAt: conv?.exportedAt || new Date().toISOString(),
    turnCount: turns.length,
    turns: turns.map((t) => ({
      index: t.index,
      role: t.role,
      markdown: t.markdown,
      text: t.text,
      codeBlocks: t.codeBlocks || [],
    })),
  };
  return `${JSON.stringify(payload, null, 2)}\n`;
}

export function buildExportFilename(conv, ext) {
  const base = slugifyFilename(conv?.title || 'ai-chat');
  const date = formatDateShort(conv?.exportedAt);
  return `${base}-${date}.${ext}`;
}
