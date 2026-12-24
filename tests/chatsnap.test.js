import test from 'node:test';
import assert from 'node:assert/strict';
import { htmlToMarkdown, slugifyFilename } from '../src/core/htmlToMarkdown.js';
import {
  detectPlatform,
  extractConversationFromDocument,
  parsePlainTranscript,
} from '../src/core/extractors.js';
import {
  buildExportFilename,
  exportCodeBundle,
  exportJson,
  exportMarkdown,
  exportObsidian,
  exportPlainText,
  exportPrintHtml,
} from '../src/core/exporters.js';
import { isProUnlocked, verifyGumroadLicense } from '../src/core/license.js';

function mockEl({ tagName, attrs = {}, className = '', textContent = '', children = [], queryMap = {} }) {
  return {
    nodeType: 1,
    tagName: tagName.toUpperCase(),
    className,
    textContent,
    childNodes: children,
    getAttribute(name) {
      if (name === 'class') return attrs.class ?? className;
      return attrs[name] ?? null;
    },
    querySelector(sel) {
      return queryMap[sel] || null;
    },
    querySelectorAll(sel) {
      const hit = queryMap[sel];
      if (!hit) return [];
      return Array.isArray(hit) ? hit : [hit];
    },
  };
}

function mockText(val) {
  return { nodeType: 3, nodeValue: val, textContent: val };
}

test('htmlToMarkdown converts headings, fenced code, lists, links, tables, and strips noisy tags', () => {
  const html = `
    <script>alert('xss')</script>
    <style>.foo { color: red; }</style>
    <h2>API Design</h2>
    <p>Use <strong>idempotent</strong> keys and <code>POST /v1/pay</code>.</p>
    <div class="code-header"><span>python</span><button>Copy code</button></div>
    <pre><code class="language-python">def add(a, b):\n    return a + b</code></pre>
    <ul><li>Fast</li><li>Safe</li></ul>
    <p>See <a href="https://example.com/docs">docs</a> and <a href="javascript:alert(1)">bad</a>.</p>
    <table><tr><th>Name</th><th>Fee</th></tr><tr><td>Free</td><td>$0</td></tr></table>
  `;
  const md = htmlToMarkdown(html);
  assert.match(md, /## API Design/);
  assert.match(md, /\*\*idempotent\*\*/);
  assert.match(md, /`POST \/v1\/pay`/);
  assert.match(md, /```python\ndef add\(a, b\):\n    return a \+ b\n```/);
  assert.match(md, /- Fast\n- Safe/);
  assert.match(md, /\[docs\]\(https:\/\/example\.com\/docs\)/);
  assert.doesNotMatch(md, /javascript:/i);
  assert.doesNotMatch(md, /alert\(/i);
  assert.doesNotMatch(md, /Copy code/i);
  assert.match(md, /\| Name \| Fee \|/);
  assert.match(md, /\| Free \| \$0 \|/);
});

test('detectPlatform identifies all 5 AI chat platforms plus generic fallback', () => {
  assert.equal(detectPlatform('https://chatgpt.com/c/123').id, 'chatgpt');
  assert.equal(detectPlatform('https://chat.openai.com/c/123').id, 'chatgpt');
  assert.equal(detectPlatform('https://claude.ai/chat/abc').id, 'claude');
  assert.equal(detectPlatform('https://gemini.google.com/app/xyz').id, 'gemini');
  assert.equal(detectPlatform('https://chat.deepseek.com/a/chat/s/1').id, 'deepseek');
  assert.equal(detectPlatform('https://www.perplexity.ai/search/foo').id, 'perplexity');
  assert.equal(detectPlatform('https://example.org').id, 'generic');
});

test('extractConversationFromDocument extracts ChatGPT turns with fenced code blocks', () => {
  const userBody = mockEl({
    tagName: 'div',
    className: 'whitespace-pre-wrap',
    children: [mockText('Write a JS hello function')],
  });
  const codeEl = mockEl({
    tagName: 'code',
    className: 'language-js',
    textContent: 'export const hi = () => "hello";',
  });
  const preEl = mockEl({
    tagName: 'pre',
    children: [codeEl],
    queryMap: { code: codeEl },
  });
  const assistantBody = mockEl({
    tagName: 'div',
    className: 'markdown',
    children: [
      mockEl({ tagName: 'p', children: [mockText('Here you go:')] }),
      preEl,
    ],
  });
  const turn1 = mockEl({
    tagName: 'div',
    attrs: { 'data-message-author-role': 'user' },
    queryMap: { '.markdown, .whitespace-pre-wrap': userBody },
  });
  const turn2 = mockEl({
    tagName: 'div',
    attrs: { 'data-message-author-role': 'assistant' },
    queryMap: { '.markdown, .whitespace-pre-wrap': assistantBody },
  });
  const doc = {
    title: 'Hello Helper - ChatGPT',
    querySelectorAll(sel) {
      return sel === '[data-message-author-role]' ? [turn1, turn2] : [];
    },
    querySelector() {
      return null;
    },
  };

  const conv = extractConversationFromDocument(doc, 'https://chatgpt.com/c/demo', {
    exportedAt: '2026-12-24T00:00:00.000Z',
  });
  assert.equal(conv.platform, 'chatgpt');
  assert.equal(conv.title, 'Hello Helper');
  assert.equal(conv.turns.length, 2);
  assert.equal(conv.turns[0].role, 'user');
  assert.equal(conv.turns[1].role, 'assistant');
  assert.equal(conv.turns[1].codeBlocks.length, 1);
  assert.equal(conv.turns[1].codeBlocks[0].lang, 'js');
});

test('exporters produce clean Free and Pro outputs and escape XSS in Print HTML', () => {
  const transcript = [
    'You: How do I prevent <script>alert(1)</script> XSS?',
    'Assistant: Always escape user input.',
    '```js',
    'const safe = "<img onerror=alert(1)>";',
    '```',
  ].join('\n');

  const conv = parsePlainTranscript(transcript, 'XSS Defense Guide', {
    platform: 'claude',
    platformLabel: 'Claude',
    url: 'https://claude.ai/chat/1',
    exportedAt: '2026-12-24T08:00:00.000Z',
  });

  const md = exportMarkdown(conv);
  assert.match(md, /# XSS Defense Guide/);
  assert.match(md, /## You/);
  assert.match(md, /## Claude/);

  const txt = exportPlainText(conv);
  assert.match(txt, /\[YOU\]/);
  assert.match(txt, /\[CLAUDE\]/);

  const obs = exportObsidian(conv);
  assert.match(obs, /^---\ntitle: "XSS Defense Guide"/);
  assert.match(obs, /> \[!question\] You/);
  assert.match(obs, /> \[!abstract\] Claude/);

  const html = exportPrintHtml(conv);
  assert.doesNotMatch(html, /<script>alert\(1\)<\/script>/i);
  assert.doesNotMatch(html, /<img onerror=/i);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(html, /@media print/);

  const codeBundle = exportCodeBundle(conv, { roleFilter: 'assistant' });
  assert.match(codeBundle, /Total Snippets:\*\* 1/);
  assert.match(codeBundle, /## Snippet 1/);

  const json = JSON.parse(exportJson(conv, { roleFilter: 'assistant' }));
  assert.equal(json.schema, 'chatsnap.conversation.v1');
  assert.equal(json.turnCount, 1);
  assert.equal(json.turns[0].role, 'assistant');

  assert.equal(slugifyFilename('Hello, World! 2026'), 'hello-world-2026');
  assert.equal(buildExportFilename(conv, 'md'), 'xss-defense-guide-2026-12-24.md');
});

test('verifyGumroadLicense handles missing config, valid keys, refunds, chargebacks, and errors', async () => {
  const missingProd = await verifyGumroadLicense({ productId: '', licenseKey: 'ABC-123' });
  assert.equal(missingProd.valid, false);
  assert.match(missingProd.error, /not configured/i);

  const okRes = await verifyGumroadLicense({
    productId: 'prod_1',
    licenseKey: 'KEY-OK',
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      async json() {
        return {
          success: true,
          uses: 2,
          purchase: { email: 'buyer@example.com', refunded: false, chargebacked: false },
        };
      },
    }),
  });
  assert.equal(okRes.valid, true);
  assert.equal(isProUnlocked(okRes), true);
  assert.equal(okRes.email, 'buyer@example.com');

  const refundedRes = await verifyGumroadLicense({
    productId: 'prod_1',
    licenseKey: 'KEY-REFUND',
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      async json() {
        return { success: true, purchase: { refunded: true, chargebacked: false } };
      },
    }),
  });
  assert.equal(refundedRes.valid, false);
  assert.match(refundedRes.error, /refunded/i);

  const chargebackRes = await verifyGumroadLicense({
    productId: 'prod_1',
    licenseKey: 'KEY-CB',
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      async json() {
        return { success: true, purchase: { refunded: false, chargebacked: true } };
      },
    }),
  });
  assert.equal(chargebackRes.valid, false);
  assert.match(chargebackRes.error, /chargeback/i);

  const cancelledRes = await verifyGumroadLicense({
    productId: 'prod_1',
    licenseKey: 'KEY-CANCEL',
    fetchImpl: async () => ({
      ok: true,
      status: 200,
      async json() {
        return {
          success: true,
          purchase: { refunded: false, chargebacked: false, subscription_cancelled_at: '2026-12-01' },
        };
      },
    }),
  });
  assert.equal(cancelledRes.valid, false);
  assert.match(cancelledRes.error, /cancelled/i);

  const notFoundRes = await verifyGumroadLicense({
    productId: 'prod_1',
    licenseKey: 'BAD-KEY',
    fetchImpl: async () => ({
      ok: false,
      status: 404,
      async json() {
        return { success: false, message: 'That license does not exist.' };
      },
    }),
  });
  assert.equal(notFoundRes.valid, false);
  assert.match(notFoundRes.error, /does not exist/i);
  assert.equal(isProUnlocked(notFoundRes), false);
});
