// The hosted build provides PDF.js and its worker beside this module.
// Only the text layer is read. The document is never rendered or scripted.
const maxBytes = 10_000_000;
const maxPages = 100;
const maxText = 60_000;
class PdfError extends Error {}

// PDF names are dictionary keys only. Never build a URL from a document.
async function bundledMaps() {
  return (await import('./pdf-cmaps.mjs')).default;
}

export async function readPdf(file, lang = 'zh', progress = () => {}) {
  let pdfjs;
  try {
    pdfjs = await import('./pdf.min.mjs');
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('./pdf.worker.min.mjs', import.meta.url).href;
  } catch {
    throw new PdfError(lang === 'en'
      ? 'PDF reading is unavailable in this browser. Try a recent browser or paste the text.'
      : '当前浏览器无法加载 PDF 阅读器。请更新浏览器，或直接粘贴文字。');
  }
  return extractPdf(file, pdfjs, lang, progress);
}

// Kept injectable so the offline tests need neither a DOM nor a network.
export async function extractPdf(file, pdfjs, lang = 'zh', progress = () => {}, maps = bundledMaps) {
  const t = (zh, en) => lang === 'en' ? en : zh;
  const label = n => t('第 ' + n + ' 页', 'Page ' + n);
  const fail = (zh, en) => { throw new PdfError(t(zh, en)); };
  const sizeCheck = n => {
    if (n > maxBytes) fail('PDF 超过 10 MB，请先拆分。', 'PDF exceeds 10 MB. Split it into smaller files.');
    if (!n) fail('这个 PDF 是空文件。', 'The PDF file is empty.');
  };
  const locked = () => fail(
    '不支持加密 PDF。请使用可公开读取的副本或粘贴有权摘录的文字。',
    'Encrypted PDFs are unsupported. Use an unrestricted copy or paste permitted excerpts.'
  );
  const tooLong = () => fail(
    'PDF 文字超过 60,000 字符，请拆分后重试。未截取部分内容。',
    'The PDF exceeds 60,000 characters. Split it and retry. No partial text was imported.'
  );

  const lines = [], pages = [], skipped = [], questionable = [];
  let task, current = 0, size = 0, mapFailed = false;
  class LocalData {
    async fetch({kind, filename}) {
      if (kind !== 'cMapUrl') throw new Error('Resource disabled');
      try {
        const table = await maps();
        if (!Object.hasOwn(table, filename)) throw new Error('Unsupported CMap');
        return Uint8Array.from(atob(table[filename]), char => char.charCodeAt(0));
      } catch (err) {
        mapFailed = true;
        throw err;
      }
    }
  }
  try {
    sizeCheck(file.size);
    const data = new Uint8Array(await file.arrayBuffer());
    sizeCheck(data.length);
    task = pdfjs.getDocument({
      data,
      isEvalSupported: false,
      enableScripting: false,
      enableXfa: false,
      useWasm: false,
      disableFontFace: true,
      useSystemFonts: true,
      useWorkerFetch: false,
      BinaryDataFactory: LocalData,
      cMapPacked: true,
      disableAutoFetch: true,
      disableRange: true,
      disableStream: true,
      stopAtErrors: true,
      verbosity: 0
    });
    const pdf = await task.promise;
    const total = pdf.numPages;
    if (!Number.isInteger(total) || total < 1) fail('PDF 没有有效页面。', 'No valid PDF pages.');
    if (total > maxPages) fail('PDF 超过 100 页，请先拆分。', 'PDF exceeds 100 pages. Split it into smaller files.');
    // Some encrypted files open with an empty password.
    if ((await pdf.getMetadata()).info?.EncryptFilterName) locked();

    for (let n = 1; n <= total; n++) {
      current = n;
      const page = await pdf.getPage(n);
      const start = lines.length;
      let fragments = [], pending = 0;
      function flush() {
        const line = fragments.join('').trim();
        fragments = [];
        pending = 0;
        if (!line) return;
        size += line.length + (lines.length ? 1 : 0);
        if (size > maxText) tooLong();
        lines.push(line);
        pages.push(n);
      }

      try {
        // Process chunks as they arrive so the size limit works on a single huge page too.
        const stream = page.streamTextContent({ disableNormalization: true });
        for await (const {items} of stream) {
          for (const item of items) {
            if (typeof item.str !== 'string') continue;
            if (item.str.length > maxText) tooLong();
            // PDF.js emits spaces, line boundaries, and occasionally empty EOL items.
            const parts = item.str.replaceAll('\u0000', '\uFFFD').split(/\r\n?|\n/);
            for (let j = 0; j < parts.length; j++) {
              if (j) flush();
              pending += parts[j].length;
              if (pending > maxText) tooLong();
              if (parts[j]) fragments.push(parts[j]);
            }
            if (item.hasEOL) flush();
          }
        }
        // PDF.js can recover from a missing font map by emitting unreadable text.
        if (mapFailed) throw new Error('Unsupported CMap');
        flush();
      } finally {
        page.cleanup();
      }
      const text = lines.slice(start).join('\n');
      if (!text) skipped.push(n);
      else if (text.includes('\uFFFD') || !/\p{L}/u.test(text)) questionable.push(n);
      progress(n, total);
    }

    if (!lines.length || !lines.some(line => /[\p{L}\p{N}]/u.test(line))) {
      fail('没有提取到可读文字。扫描件请先做 OCR，或复制原文。',
        'No readable text layer found. Run OCR first for scans or paste the source text.');
    }

    const notices = [t('仅读取文字层。图表和图片可能缺失，多栏和表格的顺序需对照原件。',
      'Text layer only. Check graphics, tables and column order against the original.')];
    if (skipped.length) notices.push(t(
      '第 ' + skipped.join('、') + ' 页未提取到文字，已跳过。扫描页请先做 OCR。',
      'No text found on pages ' + skipped.join(', ') + '. These were skipped. Run OCR for scanned pages.'
    ));
    if (questionable.length) notices.push(t(
      '第 ' + questionable.join('、') + ' 页可能缺字或只有数字，请核对原件。',
      'Check pages ' + questionable.join(', ') + ' for missing characters or numbers without context.'
    ));
    return { name: file.name, text: lines.join('\n'), pages, locations: pages.map(label), notices };
  } catch (err) {
    if (err instanceof PdfError) throw err;
    if (err?.name === 'PasswordException') locked();
    const page = current ? label(current) : '';
    fail('无法解析 PDF' + page + '，可能是文件损坏或字体不受支持。请复制原文或先做 OCR。',
      'Cannot read ' + (page || 'this PDF') + '. Check for corruption or unsupported fonts. Paste text or try OCR.');
  } finally {
    if (task) await task.destroy();
  }
}
