import { test } from 'node:test';
import assert from 'node:assert/strict';
import { extractPdf } from './pdf-reader.mjs';

// Small, local doubles of the File and PDF.js interfaces. No parser download in CI.
const file = {
  name: 'sample.pdf',
  size: 4,
  arrayBuffer: async () => Uint8Array.of(37, 80, 68, 70).buffer
};

function fixture(pages, { locked, loadError } = {}) {
  const trace = { cleaned: [], destroyed: false };
  const pdf = {
    numPages: pages.length,
    getMetadata: async () => ({ info: { EncryptFilterName: locked ? 'Standard' : null } }),
    async getPage(n) {
      return {
        async *streamTextContent() {
          const page = pages[n-1];
          if (page instanceof Error) throw page;
          for (const items of page) yield { items };
        },
        cleanup() { trace.cleaned.push(n); }
      };
    }
  };
  const pdfjs = {
    getDocument(options) {
      trace.config = options;
      return {
        promise: loadError ? Promise.reject(loadError) : Promise.resolve(pdf),
        async destroy() { trace.destroyed = true; }
      };
    }
  };
  return { pdfjs, trace };
}

test('PDF reads local bytes, preserving physical page numbers and split text items', async () => {
  const {pdfjs, trace} = fixture([
    [[{str:'公司称'}, {str:'经'}], [{str:'营状况正常。'}, {str:'',hasEOL:true}, {str:'第二行'}]],
    [[{str:'  ',hasEOL:true}]],
    [[{str:'Line A\r\nLine B',hasEOL:true}, {str:'End.'}]]
  ]);
  const progress = [];
  const data = await extractPdf(file, pdfjs, 'zh', (...args) => progress.push(args));
  assert.equal(data.name, file.name);
  assert.equal(data.text, '公司称经营状况正常。\n第二行\nLine A\nLine B\nEnd.');
  assert.deepEqual(data.pages, [1,1,3,3,3]);
  assert.deepEqual(data.locations, ['第 1 页','第 1 页','第 3 页','第 3 页','第 3 页']);
  assert.match(data.notices.join(' '), /第 2 页.*OCR/);
  assert.deepEqual(progress, [[1,3],[2,3],[3,3]]);
  assert.deepEqual(trace.cleaned,[1,2,3]);
  assert.ok(trace.destroyed);
  assert.deepEqual(trace.config.data, new Uint8Array(await file.arrayBuffer()));
  assert.equal(trace.config.url, undefined);
  for (const key of ['enableXfa', 'enableScripting', 'isEvalSupported', 'useWorkerFetch', 'useWasm']) {
    assert.equal(trace.config[key], false);
  }
});

test('PDF rejects fully scanned documents and reports mixed blank or damaged pages', async () => {
  await assert.rejects(extractPdf(file, fixture([[],[]]).pdfjs), /OCR/);
  const {pdfjs} = fixture([[], [[{str:'Page title'}]], [[{str:'\u0000'}]], []]);
  const result = await extractPdf(file, pdfjs, 'en');
  assert.deepEqual(result.locations, ['Page 2','Page 3']);
  assert.match(result.notices.join(' '), /1, 4/);
  assert.match(result.notices.join(' '), /pages 3/);
});

test('PDF rejects oversized files before reading, and too many pages before extraction', async () => {
  const {pdfjs,trace} = fixture(Array.from({length:101},()=>[]));
  const large = {size:10_000_001,arrayBuffer:()=>assert.fail('unexpected read')};
  await assert.rejects(extractPdf(large,pdfjs,'en'), /10 MB/);
  assert.equal(trace.config,undefined);
  await assert.rejects(extractPdf(file,pdfjs), /100 页/);
  assert.deepEqual(trace.cleaned,[]);
  assert.ok(trace.destroyed);
});

test('PDF counts UTF-16 units and separators without truncating', async () => {
  const pages = [[[{str:'书'.repeat(59_997)}]], [[{str:'📚'}]]];
  assert.equal((await extractPdf(file,fixture(pages).pdfjs)).text.length, 60_000);
  pages[1][0].push({str:'!'});
  const {pdfjs,trace} = fixture(pages);
  await assert.rejects(extractPdf(file,pdfjs),/60,000/);
  assert.deepEqual(trace.cleaned,[1,2]);
  assert.ok(trace.destroyed);
});

test('PDF rejects password-protected documents, including empty-password encryption', async () => {
  const loadError = Object.assign(new Error('private details'), {name:'PasswordException'});
  for (const option of [{loadError},{locked:true}]) {
    const {pdfjs,trace} = fixture([[]],option);
    await assert.rejects(extractPdf(file,pdfjs,'en'),/Encrypted/);
    assert.deepEqual(trace.cleaned,[]);
    assert.ok(trace.destroyed);
  }
});

test('PDF parser errors do not leak partial text or raw exceptions', async () => {
  const {pdfjs,trace} = fixture([[[{str:'Good page.'}]], new Error('private details')]);
  const progress = [];
  await assert.rejects(extractPdf(file,pdfjs,'en',n=>progress.push(n)), err => {
    assert.match(err.message,/Page 2/);
    assert.doesNotMatch(err.message,/private details|Good page/);
    return true;
  });
  assert.deepEqual(progress,[1]);
  assert.deepEqual(trace.cleaned,[1,2]);
  assert.ok(trace.destroyed);
});

test('PDF resolves only packaged character maps and never follows file-supplied paths', async () => {
  const {pdfjs,trace} = fixture([[[{str:'测试'}]]]);
  const maps = async () => ({ 'Sample.bcmap': 'YWJj' });
  await extractPdf(file,pdfjs,'zh',undefined,maps);
  const local = new trace.config.BinaryDataFactory();
  assert.deepEqual(await local.fetch({kind:'cMapUrl',filename:'Sample.bcmap'}),Uint8Array.of(97,98,99));
  for (const filename of ['constructor','../../Sample.bcmap','https://example.invalid/map']) {
    await assert.rejects(local.fetch({kind:'cMapUrl',filename}),/Unsupported/);
  }
  await assert.rejects(local.fetch({kind:'wasmUrl',filename:'Sample.bcmap'}),/disabled/);
});
