(function () {
  const core = globalThis.ChatSnapCore;
  const api = globalThis.chrome || globalThis.browser;
  const STORAGE_KEY = 'chatsnap_pro_license';

  let currentConv = null;
  let storedLicense = null;

  const $ = (id) => document.getElementById(id);

  function showNotice(message, type = 'info') {
    const el = $('notice-box');
    el.textContent = message;
    el.className = `notice ${type === 'error' ? 'error' : type === 'success' ? 'success' : ''}`;
    el.classList.remove('hidden');
  }

  function clearNotice() {
    const el = $('notice-box');
    el.classList.add('hidden');
  }

  function updateLicenseUI() {
    const unlocked = core.isProUnlocked(storedLicense);
    document.body.classList.toggle('pro-unlocked', unlocked);
    const badge = $('tier-badge');
    badge.textContent = unlocked ? 'PRO' : 'FREE';
    badge.classList.toggle('is-pro', unlocked);
    $('license-form').classList.toggle('hidden', unlocked);
    $('license-active').classList.toggle('hidden', !unlocked);
    $('license-title').textContent = unlocked
      ? 'Pro License Activated'
      : `Unlock Pro — ${core.CONFIG.PRO_PRICE} one-time`;
    $('buy-link').classList.toggle('hidden', unlocked);
    if (unlocked) {
      const emailPart = storedLicense.email ? ` (${storedLicense.email})` : '';
      $('license-info').textContent = `Active${emailPart}`;
    }
    document.querySelectorAll('.pro-tag').forEach((tag) => {
      tag.textContent = unlocked ? '✓' : 'PRO';
    });
  }

  function loadStoredLicense() {
    return new Promise((resolve) => {
      if (!api?.storage?.local) return resolve(null);
      api.storage.local.get([STORAGE_KEY], (res) => resolve(res?.[STORAGE_KEY] || null));
    });
  }

  function saveStoredLicense(value) {
    return new Promise((resolve) => {
      if (!api?.storage?.local) return resolve();
      if (value) api.storage.local.set({ [STORAGE_KEY]: value }, resolve);
      else api.storage.local.remove([STORAGE_KEY], resolve);
    });
  }

  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  async function scanActiveTab() {
    try {
      const [tab] = await api.tabs.query({ active: true, currentWindow: true });
      if (!tab?.id || !/^https?:\/\//i.test(tab.url || '')) {
        $('status-subtitle').textContent = 'Unsupported page';
        $('chat-title').textContent = 'Open ChatGPT, Claude, Gemini, DeepSeek, or Perplexity';
        return;
      }

      await api.scripting.executeScript({
        target: { tabId: tab.id },
        files: ['lib/core.js', 'content/extractor.js'],
      });

      const results = await api.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => globalThis.__CHATSNAP_LAST_EXPORT__ || null,
      });

      const conv = results?.[0]?.result || null;
      if (!conv || !Array.isArray(conv.turns) || conv.turns.length === 0) {
        $('status-subtitle').textContent = 'No messages detected';
        $('platform-pill').textContent = conv?.platformLabel || 'Web';
        $('chat-title').textContent = conv?.title || 'Scroll chat or try a supported AI site';
        return;
      }

      currentConv = conv;
      const codeCount = conv.turns.reduce((n, t) => n + (t.codeBlocks?.length || 0), 0);
      $('status-subtitle').textContent = 'Ready to export locally';
      $('platform-pill').textContent = conv.platformLabel || 'AI Chat';
      $('stats-text').textContent = `${conv.turns.length} turns · ${codeCount} code blocks`;
      $('chat-title').textContent = conv.title || 'Untitled Conversation';
    } catch (err) {
      $('status-subtitle').textContent = 'Could not read tab';
      showNotice(err?.message || 'Unable to inspect this page.', 'error');
    }
  }

  async function handleExport(kind, isProFeature) {
    clearNotice();
    if (isProFeature && !core.isProUnlocked(storedLicense)) {
      const card = $('license-card');
      card.classList.add('highlight');
      setTimeout(() => card.classList.remove('highlight'), 1600);
      $('license-input').focus();
      showNotice(`Pro feature — activate a ${core.CONFIG.PRO_PRICE} Gumroad license key below.`, 'info');
      return;
    }
    if (!currentConv || !currentConv.turns?.length) {
      showNotice('No conversation found on this tab. Open an AI chat and reopen ChatSnap Pro.', 'error');
      return;
    }

    const opts = {
      roleFilter: $('assistant-only').checked ? 'assistant' : 'all',
    };

    try {
      if (kind === 'md') {
        downloadFile(
          core.buildExportFilename(currentConv, 'md'),
          core.exportMarkdown(currentConv, opts),
          'text/markdown;charset=utf-8'
        );
        showNotice('Markdown downloaded.', 'success');
      } else if (kind === 'copy-md') {
        await navigator.clipboard.writeText(core.exportMarkdown(currentConv, opts));
        showNotice('Markdown copied to clipboard.', 'success');
      } else if (kind === 'txt') {
        downloadFile(
          core.buildExportFilename(currentConv, 'txt'),
          core.exportPlainText(currentConv, opts),
          'text/plain;charset=utf-8'
        );
        showNotice('Plain text downloaded.', 'success');
      } else if (kind === 'obsidian') {
        downloadFile(
          core.buildExportFilename(currentConv, 'md'),
          core.exportObsidian(currentConv, opts),
          'text/markdown;charset=utf-8'
        );
        showNotice('Obsidian note downloaded.', 'success');
      } else if (kind === 'html') {
        downloadFile(
          core.buildExportFilename(currentConv, 'html'),
          core.exportPrintHtml(currentConv, opts),
          'text/html;charset=utf-8'
        );
        showNotice('Print HTML downloaded — open it to Save as PDF.', 'success');
      } else if (kind === 'code') {
        downloadFile(
          core.buildExportFilename(currentConv, 'code.md'),
          core.exportCodeBundle(currentConv, opts),
          'text/markdown;charset=utf-8'
        );
        showNotice('Code bundle downloaded.', 'success');
      } else if (kind === 'json') {
        downloadFile(
          core.buildExportFilename(currentConv, 'json'),
          core.exportJson(currentConv, opts),
          'application/json;charset=utf-8'
        );
        showNotice('JSON export downloaded.', 'success');
      }
    } catch (err) {
      showNotice(err?.message || 'Export failed.', 'error');
    }
  }

  async function init() {
    $('buy-link').href = core.CONFIG.GUMROAD_CHECKOUT_URL;
    $('privacy-link').href = core.CONFIG.PRIVACY_URL;

    storedLicense = await loadStoredLicense();
    updateLicenseUI();

    document.querySelectorAll('[data-export]').forEach((btn) => {
      btn.addEventListener('click', () => {
        handleExport(btn.dataset.export, btn.dataset.pro === 'true');
      });
    });

    $('btn-activate').addEventListener('click', async () => {
      clearNotice();
      const key = $('license-input').value.trim();
      const btn = $('btn-activate');
      btn.disabled = true;
      btn.textContent = '...';
      const result = await core.verifyGumroadLicense({
        productId: core.CONFIG.GUMROAD_PRODUCT_ID,
        licenseKey: key,
      });
      btn.disabled = false;
      btn.textContent = 'Activate';

      if (!result.valid) {
        showNotice(result.error || 'License verification failed.', 'error');
        return;
      }
      storedLicense = result;
      await saveStoredLicense(result);
      updateLicenseUI();
      showNotice('Pro unlocked! Enjoy Obsidian, PDF/HTML, Code & JSON exports.', 'success');
    });

    $('btn-deactivate').addEventListener('click', async () => {
      storedLicense = null;
      await saveStoredLicense(null);
      updateLicenseUI();
      showNotice('License key removed from this browser.', 'info');
    });

    await scanActiveTab();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
