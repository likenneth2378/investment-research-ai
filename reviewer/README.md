# Build the browser reviewer

The two editions share the same matching engine, bilingual UI, examples and export logic. Run from the project root.

## Offline text edition

```bash
python reviewer/build.py
```

Open `Trace.html` directly. It works with pasted text and UTF-8 text files. A private HTML generated from the local workspace can also contain text and locations from parsed documents. That edition never accesses recovery storage. Protect that file like the sources it contains.

## Hosted edition with PDF references

```bash
npm pack pdfjs-dist@6.5.438 --ignore-scripts
python reviewer/build.py --pdfjs pdfjs-dist-6.5.438.tgz --out dist
python -m http.server 8080 --bind 127.0.0.1 --directory dist
```

Use a clean output directory and open [the local site](http://127.0.0.1:8080). For production, publish just the generated directory over HTTPS, preserving both license files. Serve `.mjs` as JavaScript. The builder verifies the tarball against a pinned SHA-512 digest before copying the library, worker, character maps and licenses. Update the version and integrity value together after reviewing a new release.

The first PDF opens the local [PDF.js](https://github.com/mozilla/pdf.js) reader and worker from the same origin. Character maps load on demand. The host receives requests for site assets. The app does not upload the file, send passages to a model or search the web. The page policy blocks outbound data connections. Avoid adding analytics or third-party scripts to a deployment handling sensitive text.

- Draft input accepts text up to 12,000 UTF-16 units. The ten reference slots share 60,000 units. Each PDF is limited to 10,000,000 bytes and 100 pages.
- Only the PDF text layer is extracted. Check page warnings, columns, tables and symbols against the original. Run OCR separately for scans. Editing extracted text switches citations to line numbers.
- The reviewer keeps work in memory by default. On opt-in after a successful review, one tab-scoped `sessionStorage` entry holds plain text, filenames, location data, warnings, selection, review mode, optional manual source offsets and saved decisions. It excludes the PDF file, unsubmitted edits, undo stack and model credentials. A new opt-in replaces the previous copy. The app expires it on the first read at least 12 hours after its last save. Browsers may restore tabs or block storage. Click **Recovery on** to clear the copy. Export important work before closing the tab.

## Finding a passage

Use **Find passage** to see up to five suggestions. Use **Browse all** or filter by document and search for a literal phrase within a sentence. Matching normalizes Unicode, letter case and whitespace. The quoted text always comes from the original source string. Every selection is resolved against a whole sentence, document index, one-based line and exact UTF-16 offsets. The app recomputes the comparison on that sentence in isolation, keeps the first automatic result available and leaves the user's draft unchanged. A fresh review resets selections. See [retrieval results](../docs/evaluation.md#passage-retrieval).

## Comparing revisions

**Review & export** groups decisions by literal change from the original sentence. Pending includes unflagged text. The pre-edited [creator example](https://trace-evidence-reader.likenn2378.chatgpt.site/?example=creator&view=changes&lang=en) is a fictional fixture. A private preload or restored draft takes priority over the example.

`diff.mjs` aligns graphemes, Latin words and numbers with a bounded weighted longest common subsequence. Large changes use a coarser highlight while retaining both strings. Citations read in source order within each document. The original ranking still determines the first match and context anchor.

**Recheck** runs the same local comparison on a single replacement, independently of its surrounding draft. A manually selected passage stays pinned. The view advances five sentences at a time, preserving context within the rewrite. Rechecks never change the original flags, decisions or recovery data. The clean draft preserves the text between sentences. The separate log contains private excerpts and current decisions, excluding transient rechecks and undo history.

## Release checks

Run `node --test reviewer/*.test.mjs` and the Python tests in the [project README](../README.md). See [the evaluation](../docs/evaluation.md) for measured misses. Also test the served build with a text PDF containing a blank page, check its page numbers, opt in, save a decision and reload. Turn recovery off, reload and verify that only the example returns. Test both languages and a narrow viewport. The automated suite uses local fixtures and stubs, so it cannot verify the deployed site's module MIME type or worker loading.
