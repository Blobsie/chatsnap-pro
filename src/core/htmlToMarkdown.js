const HTML_ENTITIES = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&nbsp;': ' ',
};

export function escapeHtml(input) {
  return String(input ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function decodeHtmlEntities(input) {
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

export function slugifyFilename(title, fallback = 'ai-chat-export') {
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

export function htmlToMarkdown(htmlOrNode) {
  if (!htmlOrNode) return '';
  if (typeof htmlOrNode === 'string') {
    return htmlStringToMarkdown(htmlOrNode);
  }
  if (typeof htmlOrNode === 'object' && htmlOrNode.nodeType) {
    return normalizeWhitespace(domNodeToMarkdown(htmlOrNode));
  }
  return '';
}

export function extractCodeBlocks(markdown) {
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

export function markdownToPlainText(markdown) {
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
