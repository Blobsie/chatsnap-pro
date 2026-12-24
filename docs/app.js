(function () {
  const core = globalThis.ChatSnapCore;
  if (!core) return;

  const SAMPLE = [
    'You: Write a minimal TypeScript helper that retries a fetch call with exponential backoff.',
    '',
    'Assistant: Here is a dependency-free helper with abort-safe backoff:',
    '',
    '```typescript',
    'export async function fetchWithRetry(url: string, retries = 3): Promise<Response> {',
    '  let lastErr: unknown;',
    '  for (let i = 0; i < retries; i++) {',
    '    try {',
    '      const res = await fetch(url);',
    '      if (res.ok || res.status < 500) return res;',
    '      lastErr = new Error(`HTTP ${res.status}`);',
    '    } catch (err) {',
    '      lastErr = err;',
    '    }',
    '    await new Promise((r) => setTimeout(r, 250 * 2 ** i));',
    '  }',
    '  throw lastErr;',
    '}',
    '```',
    '',
    'Key notes:',
    '- Only retries network errors and **5xx** responses.',
    '- Keeps `4xx` responses untouched so auth/validation errors surface immediately.',
  ].join('\n');

  const FORMAT_META = {
    md: { label: 'Markdown', ext: 'md', mime: 'text/markdown;charset=utf-8' },
    obsidian: { label: 'Obsidian Note', ext: 'md', mime: 'text/markdown;charset=utf-8' },
    code: { label: 'Code Bundle', ext: 'code.md', mime: 'text/markdown;charset=utf-8' },
    json: { label: 'JSON Data', ext: 'json', mime: 'application/json;charset=utf-8' },
    html: { label: 'Print HTML', ext: 'html', mime: 'text/html;charset=utf-8' },
  };

  let activeFmt = 'md';
  const $ = (id) => document.getElementById(id);

  function render() {
    const conv = core.parsePlainTranscript($('demo-input').value, $('demo-title').value, {
      platform: 'claude',
      platformLabel: 'Claude',
      url: 'https://claude.ai/chat/demo',
    });
    const opts = { roleFilter: $('demo-assistant-only').checked ? 'assistant' : 'all' };
    let text = '';
    if (activeFmt === 'md') text = core.exportMarkdown(conv, opts);
    else if (activeFmt === 'obsidian') text = core.exportObsidian(conv, opts);
    else if (activeFmt === 'code') text = core.exportCodeBundle(conv, opts);
    else if (activeFmt === 'json') text = core.exportJson(conv, opts);
    else if (activeFmt === 'html') text = core.exportPrintHtml(conv, opts);

    $('demo-output-label').textContent = `Preview — ${FORMAT_META[activeFmt].label}`;
    $('demo-output').textContent = text;
    return { conv, text };
  }

  $('demo-input').value = SAMPLE;
  render();

  $('demo-input').addEventListener('input', render);
  $('demo-title').addEventListener('input', render);
  $('demo-assistant-only').addEventListener('change', render);
  $('load-sample').addEventListener('click', () => {
    $('demo-input').value = SAMPLE;
    $('demo-title').value = 'JWT Refresh Retry Pattern';
    render();
  });

  document.querySelectorAll('.tab[data-fmt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab[data-fmt]').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      activeFmt = btn.dataset.fmt;
      render();
    });
  });

  $('demo-copy').addEventListener('click', async () => {
    const { text } = render();
    await navigator.clipboard.writeText(text);
    const btn = $('demo-copy');
    const prev = btn.textContent;
    btn.textContent = 'Copied!';
    setTimeout(() => { btn.textContent = prev; }, 1200);
  });

  $('demo-download').addEventListener('click', () => {
    const { conv, text } = render();
    const meta = FORMAT_META[activeFmt];
    const blob = new Blob([text], { type: meta.mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = core.buildExportFilename(conv, meta.ext);
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  });
})();
