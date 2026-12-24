import { extractCodeBlocks, htmlToMarkdown, markdownToPlainText } from './htmlToMarkdown.js';

const PLATFORM_META = {
  chatgpt: { id: 'chatgpt', label: 'ChatGPT', hosts: ['chatgpt.com', 'chat.openai.com'] },
  claude: { id: 'claude', label: 'Claude', hosts: ['claude.ai'] },
  gemini: { id: 'gemini', label: 'Gemini', hosts: ['gemini.google.com'] },
  deepseek: { id: 'deepseek', label: 'DeepSeek', hosts: ['chat.deepseek.com'] },
  perplexity: { id: 'perplexity', label: 'Perplexity', hosts: ['www.perplexity.ai', 'perplexity.ai'] },
  generic: { id: 'generic', label: 'Web Chat', hosts: [] },
};

export function detectPlatform(url = '') {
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

export function extractConversationFromDocument(doc, url = '', options = {}) {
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

export function parsePlainTranscript(rawText, title = 'AI Chat Export', options = {}) {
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
