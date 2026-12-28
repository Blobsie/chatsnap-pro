import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SRC_CORE = path.join(ROOT, 'src', 'core');
const SRC_EXT = path.join(ROOT, 'src', 'extension');
const BUILD_DIR = path.join(ROOT, 'build');
const DIST_DIR = path.join(ROOT, 'dist');
const DOCS_DIR = path.join(ROOT, 'docs');

const CORE_FILES = ['config.js', 'htmlToMarkdown.js', 'extractors.js', 'exporters.js', 'license.js'];

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function generateIconPng(size) {
  const raw = Buffer.alloc(size * (1 + size * 4));
  const radius = size * 0.22;

  function insideRoundedRect(x, y, x0, y0, w, h, r) {
    const dx = Math.max(x0 + r - x, 0, x - (x0 + w - r));
    const dy = Math.max(y0 + r - y, 0, y - (y0 + h - r));
    return dx * dx + dy * dy <= r * r;
  }

  for (let y = 0; y < size; y += 1) {
    const rowOffset = y * (1 + size * 4);
    raw[rowOffset] = 0; // filter none
    for (let x = 0; x < size; x += 1) {
      const px = rowOffset + 1 + x * 4;
      if (!insideRoundedRect(x + 0.5, y + 0.5, 0, 0, size, size, radius)) {
        raw[px] = 0;
        raw[px + 1] = 0;
        raw[px + 2] = 0;
        raw[px + 3] = 0;
        continue;
      }

      // Indigo (#4f46e5) -> Midnight (#0f172a) diagonal gradient with subtle emerald glow bottom-right
      const t = (x + y) / (2 * size);
      let r = Math.round(79 * (1 - t) + 15 * t);
      let g = Math.round(70 * (1 - t) + 23 * t);
      let b = Math.round(229 * (1 - t) + 42 * t);

      const gx = (x + 0.5) / size - 0.78;
      const gy = (y + 0.5) / size - 0.78;
      const glow = Math.max(0, 1 - Math.sqrt(gx * gx + gy * gy) * 2.2);
      r = Math.min(255, Math.round(r * (1 - glow * 0.5) + 16 * glow * 0.5));
      g = Math.min(255, Math.round(g * (1 - glow * 0.5) + 185 * glow * 0.5));
      b = Math.min(255, Math.round(b * (1 - glow * 0.5) + 129 * glow * 0.5));

      const nx = (x + 0.5) / size;
      const ny = (y + 0.5) / size;

      // Crisp white document / chat bubble silhouette
      const inBubble =
        insideRoundedRect(x + 0.5, y + 0.5, size * 0.22, size * 0.22, size * 0.56, size * 0.44, size * 0.1);
      const inTail = ny >= 0.63 && ny <= 0.78 && nx >= 0.30 && nx <= 0.48 && ny - 0.63 <= (0.48 - nx) * 0.9;

      // Download arrow cut out / emerald overlay
      const inStem = nx >= 0.46 && nx <= 0.54 && ny >= 0.33 && ny <= 0.53;
      const inHead = ny >= 0.45 && ny <= 0.58 && Math.abs(nx - 0.5) <= (0.58 - ny) * 0.95;

      if (inBubble || inTail) {
        if (inStem || inHead) {
          r = 16;
          g = 185;
          b = 129;
        } else {
          r = 248;
          g = 250;
          b = 252;
        }
      }

      raw[px] = r;
      raw[px + 1] = g;
      raw[px + 2] = b;
      raw[px + 3] = 255;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function stripEsmModuleSyntax(source) {
  return source
    .replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];\s*$/gm, '')
    .replace(/\bexport\s+default\s+/g, '')
    .replace(/\bexport\s+(?=(?:async\s+)?function|const|let|var|class)/g, '');
}

function buildCoreBundle() {
  const parts = CORE_FILES.map((file) => {
    const raw = fs.readFileSync(path.join(SRC_CORE, file), 'utf8');
    return `// --- ${file} ---\n${stripEsmModuleSyntax(raw).trim()}`;
  });

  return `(function (root) {
  'use strict';
${parts.join('\n\n')}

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
`;
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function writeExtensionIcons(iconsDir) {
  ensureDir(iconsDir);
  for (const size of [16, 48, 128]) {
    fs.writeFileSync(path.join(iconsDir, `icon${size}.png`), generateIconPng(size));
  }
}

function copyCommonExtensionFiles(targetDir, coreBundle) {
  ensureDir(path.join(targetDir, 'lib'));
  ensureDir(path.join(targetDir, 'content'));
  fs.writeFileSync(path.join(targetDir, 'lib', 'core.js'), coreBundle, 'utf8');
  fs.copyFileSync(path.join(SRC_EXT, 'extractor.js'), path.join(targetDir, 'content', 'extractor.js'));
  fs.copyFileSync(path.join(SRC_EXT, 'popup.html'), path.join(targetDir, 'popup.html'));
  fs.copyFileSync(path.join(SRC_EXT, 'popup.css'), path.join(targetDir, 'popup.css'));
  fs.copyFileSync(path.join(SRC_EXT, 'popup.js'), path.join(targetDir, 'popup.js'));
  writeExtensionIcons(path.join(targetDir, 'icons'));
}

function collectFiles(dir, baseDir = dir) {
  const entries = [];
  for (const name of fs.readdirSync(dir).sort()) {
    const fullPath = path.join(dir, name);
    const stat = fs.statSync(fullPath);
    if (stat.isDirectory()) {
      entries.push(...collectFiles(fullPath, baseDir));
    } else {
      const relPosix = path.relative(baseDir, fullPath).split(path.sep).join('/');
      entries.push({ fullPath, name: relPosix, data: fs.readFileSync(fullPath) });
    }
  }
  return entries;
}

function writeZip(zipPath, entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const uncompressed = entry.data;
    const compressed = zlib.deflateRawSync(uncompressed, { level: 9 });
    const crc = crc32(uncompressed);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4); // version needed
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 flag
    localHeader.writeUInt16LE(8, 8); // deflate
    localHeader.writeUInt16LE(0, 10); // mod time
    localHeader.writeUInt16LE(0x5421, 12); // mod date
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(uncompressed.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, compressed);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4); // version made by
    centralHeader.writeUInt16LE(20, 6); // version needed
    centralHeader.writeUInt16LE(0x0800, 8); // UTF-8 flag
    centralHeader.writeUInt16LE(8, 10); // deflate
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0x5421, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(uncompressed.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + compressed.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  fs.writeFileSync(zipPath, Buffer.concat([...localParts, centralDir, eocd]));
}

function main() {
  fs.rmSync(BUILD_DIR, { recursive: true, force: true });
  fs.rmSync(DIST_DIR, { recursive: true, force: true });
  ensureDir(BUILD_DIR);
  ensureDir(DIST_DIR);
  ensureDir(DOCS_DIR);

  const coreBundle = buildCoreBundle();
  const baseManifest = JSON.parse(fs.readFileSync(path.join(SRC_EXT, 'manifest.base.json'), 'utf8'));

  // Edge / Chrome / Brave build
  const edgeDir = path.join(BUILD_DIR, 'edge-chrome');
  copyCommonExtensionFiles(edgeDir, coreBundle);
  fs.writeFileSync(path.join(edgeDir, 'manifest.json'), `${JSON.stringify(baseManifest, null, 2)}\n`);

  // Firefox AMO build
  const firefoxDir = path.join(BUILD_DIR, 'firefox');
  copyCommonExtensionFiles(firefoxDir, coreBundle);
  const ffManifest = {
    ...baseManifest,
    browser_specific_settings: {
      gecko: {
        id: 'chatsnap-pro@blobsie.github.io',
        strict_min_version: '109.0',
      },
    },
  };
  fs.writeFileSync(path.join(firefoxDir, 'manifest.json'), `${JSON.stringify(ffManifest, null, 2)}\n`);

  // Store-ready POSIX ZIP archives
  const edgeEntries = collectFiles(edgeDir);
  const ffEntries = collectFiles(firefoxDir);
  writeZip(path.join(DIST_DIR, 'chatsnap-pro-edge-chrome.zip'), edgeEntries);
  writeZip(path.join(DIST_DIR, 'chatsnap-pro-firefox.zip'), ffEntries);

  // Gumroad direct-buyer bundle with INSTALL.txt
  const installTxt = Buffer.from(
    [
      'ChatSnap Pro — Local Installation Guide (Chrome / Edge / Brave)',
      '================================================================',
      '1. Unzip this archive to a permanent folder on your computer.',
      '2. Open chrome://extensions (or edge://extensions / brave://extensions).',
      '3. Enable "Developer mode" in the top-right corner.',
      '4. Click "Load unpacked" and select the unzipped folder containing manifest.json.',
      '5. Open any ChatGPT, Claude, Gemini, DeepSeek, or Perplexity chat and click ChatSnap Pro.',
      '6. Paste your Gumroad license key into the extension popup to unlock Pro exports.',
      '',
      'Firefox users: install the official AMO build or load chatsnap-pro-firefox.zip via about:debugging.',
      'Docs & Support: https://blobsie.github.io/chatsnap-pro/',
      '',
    ].join('\n'),
    'utf8'
  );
  writeZip(path.join(DIST_DIR, 'chatsnap-pro-gumroad-bundle.zip'), [
    ...edgeEntries,
    { name: 'INSTALL.txt', data: installTxt },
  ]);

  // Share bundled core with GitHub Pages live demo
  fs.writeFileSync(path.join(DOCS_DIR, 'core.js'), coreBundle, 'utf8');

  const assetsDir = path.join(ROOT, 'assets');
  ensureDir(assetsDir);
  fs.writeFileSync(path.join(assetsDir, 'icon128.png'), generateIconPng(128));
  fs.writeFileSync(path.join(assetsDir, 'logo-300x300.png'), generateIconPng(300));

  console.log('BUILD_OK:');
  for (const name of fs.readdirSync(DIST_DIR).sort()) {
    const sz = fs.statSync(path.join(DIST_DIR, name)).size;
    console.log(`  dist/${name} (${sz} bytes)`);
  }
}

main();
