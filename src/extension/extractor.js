(function () {
  if (!globalThis.ChatSnapCore || typeof document === 'undefined') return;
  try {
    globalThis.__CHATSNAP_LAST_EXPORT__ = globalThis.ChatSnapCore.extractConversationFromDocument(
      document,
      globalThis.location ? globalThis.location.href : ''
    );
  } catch (err) {
    globalThis.__CHATSNAP_LAST_EXPORT__ = {
      platform: 'generic',
      platformLabel: 'Web',
      title: document.title || 'AI Chat Export',
      url: globalThis.location ? globalThis.location.href : '',
      exportedAt: new Date().toISOString(),
      turns: [],
      error: err && err.message ? err.message : String(err),
    };
  }
})();
