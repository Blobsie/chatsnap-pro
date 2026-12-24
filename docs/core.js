(function (root) {
  'use strict';
// --- config.js ---
const CONFIG = {
  APP_NAME: 'ChatSnap Pro',
  VERSION: '1.0.0',
  // Paste your Gumroad Product ID (from Gumroad product Content -> License Key block) before final Pro release build.
  GUMROAD_PRODUCT_ID: '',
  GUMROAD_CHECKOUT_URL: 'https://blobsie.gumroad.com/l/chatsnap-pro',
  HOMEPAGE_URL: 'https://blobsie.github.io/chatsnap-pro/',
  PRIVACY_URL: 'https://blobsie.github.io/chatsnap-pro/privacy.html',
  PRO_PRICE: '$9',
};

// --- htmlToMarkdown.js ---
const HTML_ENTITIES = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&nbsp;': ' ',
};

function escapeHtml(input) {
  return String(input ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function decodeHtmlEntities(input) {
  return String(input ?? '')
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : '';
    })
    .replace(/&(amp|lt|gt|quot|#39|apos|nbsp);/g, (m) => HTML_ENTITIES[m] ?? m);
}

function slugifyFilename(title, fallback = 'ai-chat-export') {
  const cleaned = String(title || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return cleaned || fallback;
}

function detectCodeLanguage(className = '', dataLang = '') {
  const raw = `${dataLang || ''} ${className || ''}`;
  const match = raw.match(/(?:^|\s)(?:language|lang)-([a-zA-Z0-9_+#.-]+)/i);
  if (match) return match[1].toLowerCase();
  if (dataLang && /^[a-zA-Z0-9_+#.-]+$/.test(dataLang.trim())) {
    return dataLang.trim().toLowerCase();
  }
  return '';
}

function normalizeWhitespace(md) {
  return String(md || '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function fenceCode(code, lang = '') {
  const cleanCode = String(code || '').replace(/\r\n/g, '\n').replace(/\n$/, '');
  const backticks = cleanCode.includes('```') ? '````' : '```';
  return `\n\n${backticks}${lang}\n${cleanCode}\n${backticks}\n\n`;
}

function isIgnoredTag(tag) {
  return (
    tag === 'script' ||
    tag === 'style' ||
    tag === 'svg' ||
    tag === 'noscript' ||
    tag === 'button' ||
    tag === 'nav' ||
    tag === 'footer' ||
    tag === 'input' ||
    tag === 'textarea' ||
    tag === 'select'
  );
}

function hasCopyNoiseText(text) {
  const t = String(text || '').trim().toLowerCase();
  return t === 'copy' || t === 'copy code' || t === 'copied!' || t === 'copied';
}

function serializeDomTable(tableEl) {
  const rows = [];
  const trNodes = tableEl.querySelectorAll ? Array.from(tableEl.querySelectorAll('tr')) : [];
  for (const tr of trNodes) {
    const cells = tr.querySelectorAll ? Array.from(tr.querySelectorAll('th, td')) : [];
    if (!cells.length) continue;
    rows.push(
      cells.map((cell) =>
        normalizeWhitespace(domNodeToMarkdown(cell, { inTableCell: true }))
          .replace(/\n+/g, ' ')
          .replace(/\|/g, '\\|')
      )
    );
  }
  if (!rows.length) return '';
  const colCount = Math.max(...rows.map((r) => r.length));
  const pad = (r) => [...r, ...Array(Math.max(0, colCount - r.length)).fill('')];
  const header = pad(rows[0]);
  const sep = header.map(() => '---');
  const body = rows.slice(1).map(pad);
  const lines = [
    `| ${header.join(' | ')} |`,
    `| ${sep.join(' | ')} |`,
    ...body.map((r) => `| ${r.join(' | ')} |`),
  ];
  return `\n\n${lines.join('\n')}\n\n`;
}

function domNodeToMarkdown(node, ctx = {}) {
  if (!node) return '';
  const nodeType = node.nodeType;
  if (nodeType === 3) {
    return String(node.nodeValue ?? '').replace(/\s+/g, ctx.preserveSpace ? '$&' : ' ');
  }
  if (nodeType !== 1 && nodeType !== 9 && nodeType !== 11) {
    return '';
  }

  const tag = String(node.tagName || '').toLowerCase();
  if (isIgnoredTag(tag)) return '';
  if (node.getAttribute && node.getAttribute('aria-hidden') === 'true' && tag !== 'pre' && tag !== 'code') {
    // Allow content containers unless obviously decorative
    if (tag === 'span' || tag === 'div' || tag === 'i') {
      const txt = node.textContent || '';
      if (hasCopyNoiseText(txt)) return '';
    }
  }

  if (tag === 'br') return ctx.inTableCell ? ' ' : '\n';
  if (tag === 'hr') return '\n\n---\n\n';

  if (tag === 'pre') {
    const codeEl = node.querySelector ? node.querySelector('code') : null;
    const target = codeEl || node;
    const lang = detectCodeLanguage(
      target.getAttribute ? target.getAttribute('class') : target.className || '',
      (target.getAttribute && target.getAttribute('data-lang')) ||
        (node.getAttribute && node.getAttribute('data-lang')) ||
        ''
    );
    const codeText = target.textContent ?? '';
    return fenceCode(codeText, lang);
  }

  if (tag === 'code') {
    const raw = String(node.textContent ?? '').replace(/\n/g, ' ');
    if (!raw) return '';
    const tick = raw.includes('`') ? '``' : '`';
    return `${tick}${raw}${tick}`;
  }

  if (tag === 'table') {
    return serializeDomTable(node);
  }

  const children = Array.from(node.childNodes || []);
  const renderChildren = (nextCtx = ctx) =>
    children.map((child) => domNodeToMarkdown(child, nextCtx)).join('');

  if (/^h[1-6]$/.test(tag)) {
    const level = Number(tag[1]);
    return `\n\n${'#'.repeat(level)} ${normalizeWhitespace(renderChildren())}\n\n`;
  }

  if (tag === 'p') {
    const inner = normalizeWhitespace(renderChildren());
    return inner ? `\n\n${inner}\n\n` : '';
  }

  if (tag === 'strong' || tag === 'b') {
    const inner = renderChildren().trim();
    return inner ? `**${inner}**` : '';
  }

  if (tag === 'em' || tag === 'i') {
    const inner = renderChildren().trim();
    return inner ? `*${inner}*` : '';
  }

  if (tag === 'del' || tag === 's' || tag === 'strike') {
    const inner = renderChildren().trim();
    return inner ? `~~${inner}~~` : '';
  }

  if (tag === 'a') {
    const href = (node.getAttribute && node.getAttribute('href')) || '';
    const text = normalizeWhitespace(renderChildren()) || href;
    if (!href || /^javascript:/i.test(href.trim())) return text;
    return `[${text}](${href})`;
  }

  if (tag === 'img') {
    const alt = (node.getAttribute && node.getAttribute('alt')) || '';
    const src = (node.getAttribute && node.getAttribute('src')) || '';
    return src && /^https?:\/\//i.test(src) ? `![${alt}](${src})` : alt;
  }

  if (tag === 'blockquote') {
    const inner = normalizeWhitespace(renderChildren());
    if (!inner) return '';
    return `\n\n${inner
      .split('\n')
      .map((line) => (line ? `> ${line}` : '>'))
      .join('\n')}\n\n`;
  }

  if (tag === 'ul' || tag === 'ol') {
    const depth = ctx.listDepth || 0;
    const indent = '  '.repeat(depth);
    const items = children.filter((c) => String(c.tagName || '').toLowerCase() === 'li');
    const lines = items.map((li, idx) => {
      const marker = tag === 'ol' ? `${idx + 1}.` : '-';
      const content = normalizeWhitespace(
        domNodeToMarkdown(li, { ...ctx, listDepth: depth + 1 })
      );
      const indented = content.replace(/\n/g, `\n${indent}  `);
      return `${indent}${marker} ${indented}`;
    });
    return depth === 0 ? `\n\n${lines.join('\n')}\n\n` : `\n${lines.join('\n')}`;
  }

  // Strip ChatGPT/Claude code-block header bars that only contain language label + "Copy code"
  if (tag === 'div' || tag === 'span') {
    const cls = String((node.getAttribute && node.getAttribute('class')) || '');
    if (/(code-header|copy-button|toolbar)/i.test(cls)) {
      return '';
    }
  }

  return renderChildren();
}

function stripNoisyTagsFromHtmlString(html) {
  return String(html || '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|svg|noscript|button|nav|footer|textarea|select)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<input\b[^>]*\/?>/gi, '');
}

function convertHtmlTableString(tableHtml) {
  const rows = [];
  const rowRegex = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
  let rowMatch;
  while ((rowMatch = rowRegex.exec(tableHtml)) !== null) {
    const cells = [];
    const cellRegex = /<(th|td)\b[^>]*>([\s\S]*?)<\/\1>/gi;
    let cellMatch;
    while ((cellMatch = cellRegex.exec(rowMatch[1])) !== null) {
      cells.push(
        htmlStringToMarkdown(cellMatch[2])
          .replace(/\n+/g, ' ')
          .replace(/\|/g, '\\|')
          .trim()
      );
    }
    if (cells.length) rows.push(cells);
  }
  if (!rows.length) return '';
  const cols = Math.max(...rows.map((r) => r.length));
  const pad = (r) => [...r, ...Array(Math.max(0, cols - r.length)).fill('')];
  const header = pad(rows[0]);
  const sep = header.map(() => '---');
  const body = rows.slice(1).map(pad);
  return `\n\n${[
    `| ${header.join(' | ')} |`,
    `| ${sep.join(' | ')} |`,
    ...body.map((r) => `| ${r.join(' | ')} |`),
  ].join('\n')}\n\n`;
}

function htmlStringToMarkdown(input) {
  let html = stripNoisyTagsFromHtmlString(input);
  const placeholders = [];
  const save = (content) => {
    const id = `\u0000CS${placeholders.length}\u0000`;
    placeholders.push(content);
    return id;
  };

  // Preserve fenced code blocks first so inner tags aren't touched.
  html = html.replace(/<pre\b([^>]*)>([\s\S]*?)<\/pre>/gi, (_, preAttrs, inner) => {
    const codeMatch = inner.match(/<code\b([^>]*)>([\s\S]*?)<\/code>/i);
    const attrs = `${preAttrs || ''} ${codeMatch ? codeMatch[1] : ''}`;
    const classMatch = attrs.match(/class\s*=\s*["']([^"']*)["']/i);
    const langMatch = attrs.match(/data-lang\s*=\s*["']([^"']*)["']/i);
    const lang = detectCodeLanguage(classMatch ? classMatch[1] : '', langMatch ? langMatch[1] : '');
    const raw = codeMatch ? codeMatch[2] : inner;
    const stripped = decodeHtmlEntities(raw.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ''));
    return save(fenceCode(stripped, lang));
  });

  // Tables
  html = html.replace(/<table\b[^>]*>[\s\S]*?<\/table>/gi, (tbl) => save(convertHtmlTableString(tbl)));

  // Inline code
  html = html.replace(/<code\b[^>]*>([\s\S]*?)<\/code>/gi, (_, inner) => {
    const raw = decodeHtmlEntities(inner.replace(/<[^>]+>/g, '')).replace(/\n/g, ' ');
    const tick = raw.includes('`') ? '``' : '`';
    return save(`${tick}${raw}${tick}`);
  });

  // Headings
  html = html.replace(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi, (_, level, inner) => {
    return `\n\n${'#'.repeat(Number(level))} ${htmlStringToMarkdown(inner)}\n\n`;
  });

  // Blockquotes
  html = html.replace(/<blockquote\b[^>]*>([\s\S]*?)<\/blockquote>/gi, (_, inner) => {
    const md = htmlStringToMarkdown(inner);
    return md
      ? `\n\n${md
          .split('\n')
          .map((l) => (l ? `> ${l}` : '>'))
          .join('\n')}\n\n`
      : '';
  });

  // Lists (ordered then unordered)
  html = html.replace(/<ol\b[^>]*>([\s\S]*?)<\/ol>/gi, (_, inner) => {
    let idx = 0;
    const lines = [];
    const liRe = /<li\b[^>]*>([\s\S]*?)<\/li>/gi;
    let m;
    while ((m = liRe.exec(inner)) !== null) {
      idx += 1;
      lines.push(`${idx}. ${htmlStringToMarkdown(m[1]).replace(/\n/g, '\n   ')}`);
    }
    return lines.length ? `\n\n${lines.join('\n')}\n\n` : '';
  });
  html = html.replace(/<ul\b[^>]*>([\s\S]*?)<\/ul>/gi, (_, inner) => {
    const lines = [];
    const liRe = /<li\b[^>]*>([\s\S]*?)<\/li>/gi;
    let m;
    while ((m = liRe.exec(inner)) !== null) {
      lines.push(`- ${htmlStringToMarkdown(m[1]).replace(/\n/g, '\n  ')}`);
    }
    return lines.length ? `\n\n${lines.join('\n')}\n\n` : '';
  });

  // Links & images
  html = html.replace(/<img\b[^>]*>/gi, (tag) => {
    const alt = (tag.match(/alt\s*=\s*["']([^"']*)["']/i) || [])[1] || '';
    const src = (tag.match(/src\s*=\s*["']([^"']*)["']/i) || [])[1] || '';
    return src && /^https?:\/\//i.test(src) ? `![${alt}](${src})` : alt;
  });
  html = html.replace(/<a\b[^>]*href\s*=\s*["']([^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi, (_, href, inner) => {
    const text = decodeHtmlEntities(inner.replace(/<[^>]+>/g, '')).trim() || href;
    if (/^javascript:/i.test(href.trim())) return text;
    return `[${text}](${href})`;
  });

  // Inline formatting
  html = html
    .replace(/<(strong|b)\b[^>]*>([\s\S]*?)<\/\1>/gi, (_, __, inner) => `**${inner.trim()}**`)
    .replace(/<(em|i)\b[^>]*>([\s\S]*?)<\/\1>/gi, (_, __, inner) => `*${inner.trim()}*`)
    .replace(/<(del|s|strike)\b[^>]*>([\s\S]*?)<\/\1>/gi, (_, __, inner) => `~~${inner.trim()}~~`)
    .replace(/<hr\s*\/?>/gi, '\n\n---\n\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|section|article)>/gi, '\n\n')
    .replace(/<[^>]+>/g, '');

  html = decodeHtmlEntities(html);
  // Restore placeholders (handle nested saved items cleanly)
  for (let pass = 0; pass < 3 && html.includes('\u0000CS'); pass += 1) {
    html = html.replace(/\u0000CS(\d+)\u0000/g, (_, idx) => placeholders[Number(idx)] ?? '');
  }
  return normalizeWhitespace(html);
}

function htmlToMarkdown(htmlOrNode) {
  if (!htmlOrNode) return '';
  if (typeof htmlOrNode === 'string') {
    return htmlStringToMarkdown(htmlOrNode);
  }
  if (typeof htmlOrNode === 'object' && htmlOrNode.nodeType) {
    return normalizeWhitespace(domNodeToMarkdown(htmlOrNode));
  }
  return '';
}

function extractCodeBlocks(markdown) {
  const blocks = [];
  const regex = /(`{3,})([a-zA-Z0-9_+#.-]*)\n([\s\S]*?)\n\1/g;
  let m;
  while ((m = regex.exec(String(markdown || ''))) !== null) {
    blocks.push({
      lang: (m[2] || 'text').toLowerCase(),
      code: m[3],
    });
  }
  return blocks;
}

function markdownToPlainText(markdown) {
  return String(markdown || '')
    .replace(/```[a-zA-Z0-9_+#.-]*\n([\s\S]*?)\n```/g, '$1')
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/~~([^~]+)~~/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^>\s?/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// --- extractors.js ---
const PLATFORM_META = {
  chatgpt: { id: 'chatgpt', label: 'ChatGPT', hosts: ['chatgpt.com', 'chat.openai.com'] },
  claude: { id: 'claude', label: 'Claude', hosts: ['claude.ai'] },
  gemini: { id: 'gemini', label: 'Gemini', hosts: ['gemini.google.com'] },
  deepseek: { id: 'deepseek', label: 'DeepSeek', hosts: ['chat.deepseek.com'] },
  perplexity: { id: 'perplexity', label: 'Perplexity', hosts: ['www.perplexity.ai', 'perplexity.ai'] },
  generic: { id: 'generic', label: 'Web Chat', hosts: [] },
};

function detectPlatform(url = '') {
  const raw = String(url || '').toLowerCase();
  for (const key of ['chatgpt', 'claude', 'gemini', 'deepseek', 'perplexity']) {
    if (PLATFORM_META[key].hosts.some((h) => raw.includes(h))) {
      return PLATFORM_META[key];
    }
  }
  return PLATFORM_META.generic;
}

function makeTurn(role, rawNodeOrHtml, index) {
  const normalizedRole = role === 'user' ? 'user' : 'assistant';
  const markdown =
    typeof rawNodeOrHtml === 'string'
      ? htmlToMarkdown(rawNodeOrHtml)
      : htmlToMarkdown(rawNodeOrHtml);
  if (!markdown) return null;
  return {
    index,
    role: normalizedRole,
    markdown,
    text: markdownToPlainText(markdown),
    codeBlocks: extractCodeBlocks(markdown),
  };
}

function safeQueryAll(root, selector) {
  try {
    return root && typeof root.querySelectorAll === 'function'
      ? Array.from(root.querySelectorAll(selector))
      : [];
  } catch {
    return [];
  }
}

function safeQuery(root, selector) {
  try {
    return root && typeof root.querySelector === 'function'
      ? root.querySelector(selector)
      : null;
  } catch {
    return null;
  }
}

function cleanTitle(raw, fallbackLabel) {
  const cleaned = String(raw || '')
    .replace(/\s*[|\-–—]\s*(ChatGPT|Claude|Gemini|DeepSeek|Perplexity).*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned || /^(chatgpt|claude|gemini|deepseek|perplexity|new chat)$/i.test(cleaned)) {
    return `${fallbackLabel} Conversation`;
  }
  return cleaned.slice(0, 120);
}

function extractChatGptTurns(doc) {
  const nodes = safeQueryAll(doc, '[data-message-author-role]');
  if (nodes.length > 0) {
    return nodes
      .map((el, i) => {
        const roleAttr = el.getAttribute ? el.getAttribute('data-message-author-role') : '';
        if (roleAttr !== 'user' && roleAttr !== 'assistant') return null;
        const body = safeQuery(el, '.markdown, .whitespace-pre-wrap') || el;
        return makeTurn(roleAttr, body, i);
      })
      .filter(Boolean);
  }
  const articles = safeQueryAll(doc, 'article[data-testid^="conversation-turn-"]');
  return articles
    .map((art, i) => {
      const roleEl = safeQuery(art, '[data-message-author-role]');
      const roleAttr = roleEl && roleEl.getAttribute ? roleEl.getAttribute('data-message-author-role') : '';
      const role = roleAttr === 'user' || (!roleAttr && i % 2 === 0) ? 'user' : 'assistant';
      const body = safeQuery(art, '.markdown, .whitespace-pre-wrap') || roleEl || art;
      return makeTurn(role, body, i);
    })
    .filter(Boolean);
}

function extractClaudeTurns(doc) {
  const nodes = safeQueryAll(
    doc,
    '[data-testid="user-message"], [data-test-render-count] .font-claude-message, .font-claude-message, .font-user-message'
  );
  if (nodes.length === 0) return [];
  const seen = new Set();
  const turns = [];
  for (const el of nodes) {
    if (seen.has(el)) continue;
    seen.add(el);
    const testId = (el.getAttribute && el.getAttribute('data-testid')) || '';
    const cls = (el.getAttribute && el.getAttribute('class')) || el.className || '';
    const isUser = testId === 'user-message' || /font-user-message/i.test(String(cls));
    const turn = makeTurn(isUser ? 'user' : 'assistant', el, turns.length);
    if (turn) turns.push(turn);
  }
  return turns;
}

function extractGeminiTurns(doc) {
  const nodes = safeQueryAll(doc, 'user-query, model-response, .query-content, .response-content');
  const topLevel = nodes.filter((el) => {
    const tag = String(el.tagName || '').toLowerCase();
    return tag === 'user-query' || tag === 'model-response';
  });
  const list = topLevel.length > 0 ? topLevel : nodes;
  return list
    .map((el, i) => {
      const tag = String(el.tagName || '').toLowerCase();
      const cls = String((el.getAttribute && el.getAttribute('class')) || el.className || '');
      const isUser = tag === 'user-query' || /query-content/i.test(cls);
      const body = safeQuery(el, '.query-text, .markdown, message-content') || el;
      return makeTurn(isUser ? 'user' : 'assistant', body, i);
    })
    .filter(Boolean);
}

function extractDeepSeekTurns(doc) {
  const nodes = safeQueryAll(doc, '.ds-markdown, [class*="message-content"], [data-message-role]');
  if (nodes.length === 0) return [];
  return nodes
    .map((el, i) => {
      const roleAttr = (el.getAttribute && el.getAttribute('data-message-role')) || '';
      const cls = String((el.getAttribute && el.getAttribute('class')) || el.className || '');
      const isUser =
        roleAttr === 'user' || (!roleAttr && !/ds-markdown/i.test(cls) && i % 2 === 0);
      return makeTurn(isUser ? 'user' : 'assistant', el, i);
    })
    .filter(Boolean);
}

function extractPerplexityTurns(doc) {
  const nodes = safeQueryAll(doc, 'h1.font-display, [data-testid="query"], .prose');
  if (nodes.length === 0) return [];
  return nodes
    .map((el, i) => {
      const cls = String((el.getAttribute && el.getAttribute('class')) || el.className || '');
      const testId = (el.getAttribute && el.getAttribute('data-testid')) || '';
      const isUser = testId === 'query' || /font-display/i.test(cls);
      return makeTurn(isUser ? 'user' : 'assistant', el, i);
    })
    .filter(Boolean);
}

function extractGenericTurns(doc) {
  const nodes = safeQueryAll(doc, 'main article, [role="article"], main .prose, article');
  return nodes
    .slice(0, 80)
    .map((el, i) => makeTurn(i % 2 === 0 ? 'user' : 'assistant', el, i))
    .filter(Boolean);
}

function extractConversationFromDocument(doc, url = '', options = {}) {
  const platform = detectPlatform(url);
  let turns = [];
  if (platform.id === 'chatgpt') turns = extractChatGptTurns(doc);
  else if (platform.id === 'claude') turns = extractClaudeTurns(doc);
  else if (platform.id === 'gemini') turns = extractGeminiTurns(doc);
  else if (platform.id === 'deepseek') turns = extractDeepSeekTurns(doc);
  else if (platform.id === 'perplexity') turns = extractPerplexityTurns(doc);
  if (turns.length === 0) turns = extractGenericTurns(doc);

  // Re-index cleanly
  turns = turns.map((t, i) => ({ ...t, index: i + 1 }));

  return {
    platform: platform.id,
    platformLabel: platform.label,
    title: cleanTitle(doc?.title || '', platform.label),
    url: String(url || ''),
    exportedAt: options.exportedAt || new Date().toISOString(),
    turns,
  };
}

function parsePlainTranscript(rawText, title = 'AI Chat Export', options = {}) {
  const text = String(rawText || '').replace(/\r\n/g, '\n').trim();
  if (!text) {
    return {
      platform: options.platform || 'generic',
      platformLabel: options.platformLabel || 'AI Chat',
      title: String(title || 'AI Chat Export').trim() || 'AI Chat Export',
      url: options.url || '',
      exportedAt: options.exportedAt || new Date().toISOString(),
      turns: [],
    };
  }

  const markerRe = /^(You|User|Human|Prompt|Me|Assistant|ChatGPT|Claude|Gemini|DeepSeek|Perplexity|AI)\s*:\s*/i;
  const lines = text.split('\n');
  const rawTurns = [];
  let current = null;

  for (const line of lines) {
    const m = line.match(markerRe);
    if (m) {
      if (current && current.lines.join('\n').trim()) {
        rawTurns.push(current);
      }
      const speaker = m[1].toLowerCase();
      const role = /^(you|user|human|prompt|me)$/.test(speaker) ? 'user' : 'assistant';
      current = { role, lines: [line.slice(m[0].length)] };
    } else if (current) {
      current.lines.push(line);
    } else {
      current = { role: 'assistant', lines: [line] };
    }
  }
  if (current && current.lines.join('\n').trim()) {
    rawTurns.push(current);
  }

  const turns = rawTurns.map((t, idx) => {
    const markdown = t.lines.join('\n').trim();
    return {
      index: idx + 1,
      role: t.role,
      markdown,
      text: markdownToPlainText(markdown),
      codeBlocks: extractCodeBlocks(markdown),
    };
  });

  return {
    platform: options.platform || 'generic',
    platformLabel: options.platformLabel || 'AI Chat',
    title: String(title || 'AI Chat Export').trim() || 'AI Chat Export',
    url: options.url || '',
    exportedAt: options.exportedAt || new Date().toISOString(),
    turns,
  };
}

// --- exporters.js ---
function filterTurns(turns = [], opts = {}) {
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

function exportMarkdown(conv, opts = {}) {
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

function exportPlainText(conv, opts = {}) {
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

function exportObsidian(conv, opts = {}) {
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

function exportPrintHtml(conv, opts = {}) {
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

function exportCodeBundle(conv, opts = {}) {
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

function exportJson(conv, opts = {}) {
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

function buildExportFilename(conv, ext) {
  const base = slugifyFilename(conv?.title || 'ai-chat');
  const date = formatDateShort(conv?.exportedAt);
  return `${base}-${date}.${ext}`;
}

// --- license.js ---
const GUMROAD_VERIFY_URL = 'https://api.gumroad.com/v2/licenses/verify';

function isProUnlocked(storedLicense) {
  return Boolean(
    storedLicense &&
      storedLicense.valid === true &&
      typeof storedLicense.licenseKey === 'string' &&
      storedLicense.licenseKey.trim().length > 0
  );
}

async function verifyGumroadLicense({
  productId,
  licenseKey,
  incrementUsesCount = true,
  fetchImpl = globalThis.fetch,
}) {
  const cleanKey = String(licenseKey || '').trim();
  const cleanProductId = String(productId || '').trim();

  if (!cleanKey) {
    return { valid: false, error: 'Please enter a Gumroad license key.' };
  }
  if (!cleanProductId) {
    return {
      valid: false,
      error: 'Store product_id is not configured yet. Follow PUBLISHING_GUIDE.md to set it.',
    };
  }
  if (typeof fetchImpl !== 'function') {
    return { valid: false, error: 'Network fetch API is unavailable.' };
  }

  const body = new URLSearchParams({
    product_id: cleanProductId,
    license_key: cleanKey,
    increment_uses_count: incrementUsesCount ? 'true' : 'false',
  });

  try {
    const res = await fetchImpl(GUMROAD_VERIFY_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    });

    const data = await res.json().catch(() => null);
    if (!res.ok || !data || data.success !== true) {
      return {
        valid: false,
        error: data?.message || `Invalid license key (HTTP ${res.status}).`,
      };
    }

    const purchase = data.purchase || {};
    if (purchase.refunded) {
      return { valid: false, error: 'This purchase has been refunded.' };
    }
    if (purchase.chargebacked) {
      return { valid: false, error: 'This purchase was disputed/chargebacked.' };
    }
    if (purchase.subscription_cancelled_at) {
      return { valid: false, error: 'This subscription license has been cancelled.' };
    }

    return {
      valid: true,
      licenseKey: cleanKey,
      email: purchase.email || '',
      uses: Number(data.uses) || 1,
      verifiedAt: new Date().toISOString(),
      error: '',
    };
  } catch (err) {
    return {
      valid: false,
      error: `Unable to reach Gumroad verification server: ${err?.message || 'network error'}`,
    };
  }
}

  root.ChatSnapCore = {
    CONFIG,
    escapeHtml,
    decodeHtmlEntities,
    slugifyFilename,
    htmlToMarkdown,
    extractCodeBlocks,
    markdownToPlainText,
    detectPlatform,
    extractConversationFromDocument,
    parsePlainTranscript,
    filterTurns,
    exportMarkdown,
    exportPlainText,
    exportObsidian,
    exportPrintHtml,
    exportCodeBundle,
    exportJson,
    buildExportFilename,
    isProUnlocked,
    verifyGumroadLicense,
  };
})(globalThis);
