# Engineering audit and release evidence

Review date 2026-12-20. Baseline [bd693ff](https://github.com/likenneth2378/investment-research-ai/tree/bd693ff4f44c45e6eb7dbb91db399861b9fe1aab). All measurements below used synthetic/public inputs. No private reports or paid credentials were used.

## Starting point

The ten repository commits trace an uploaded CLI, the move to relative paths, early [failure analysis](https://github.com/likenneth2378/investment-research-ai/commit/40cf78d0b), a specific [chunking failure](https://github.com/likenneth2378/investment-research-ai/commit/f2211e5ae), BYOK setup and the bilingual release. The GitHub file tree was reconstructed via the connector and verified against tree 0830510a6ee171964ce9198a1dbb0aa9ef1ca62d. The original [README](https://github.com/likenneth2378/investment-research-ai/blob/bd693ff4f44c45e6eb7dbb91db399861b9fe1aab/README.md) describes a prototype and acknowledges the session cache. It does not establish that a public server is running.

| Component | Observed behavior |
| --- | --- |
| app.py | 6,320 lines of parser, prompts, UI, heuristics and exports. Original Streamlit demo produced 12 facts, 1 flag, 5 research modules. |
| main.py, demo/, examples/ | CLI uses three nonempty lines per chunk. Six synthetic TXT inputs and a saved ledger yielded 12 demo claims. This is a scripted demonstration, not an extraction accuracy test. |
| i18n.py, docs/failure-cases.md | Stable internal taxonomy, localized display strings and 16 failure narratives. No automated test directory or CI in the baseline. |
| requirements.txt, run_app.bat | Minimum-only dependencies including an unused PDF reader. Windows startup installed dependencies and ran syntax checks plus Pyflakes. No deployment manifest, backend database or login in the tree. |

## Findings in priority order

| Priority | Reproduction or code path | Change and residual risk |
| --- | --- | --- |
| P0 | Original evidence_check returned pass for 公司拥有11项核心专利 against 公司称目前涉及11项核心专利. Empty quotes passed source_anchor_matches. The visual/mixed branch bypassed a text match. | Trace uses literal spans, separate qualifiers and manual paraphrase review. The classic checks now reject empty anchors, flag qualifier changes and require manual review for visual-only support. Semantic equivalence remains a human task. |
| P0 | active_live_result, analyst_reviews and result_cache lived in Session State. Names were absent from the run hash. Two uploads of identical bytes under a.txt and b.txt collided. An interrupted extraction or degraded synthesis could still populate a successful cache. A session-wide review export could mix unrelated runs. | Owner-bound SQLite for durable Trace projects, revision checks, explicit guest isolation and file-level checkpoints. Only successful model batches qualify for reuse. Classic still uses the session, scopes review export to visible keys, hashes names and avoids caching warned or skipped runs. |
| P0 | CLI HTML interpolated document and model fields. Raw exception strings could expose service response details. | Escape HTML, keep key fields out of the project schema, use plain text for Trace passages and restrict outward requests to provider endpoints. Avoid untrusted uploads on a shared host without sandboxing. |
| P1 | Per-page PDF JPEG previews and vector extraction ran even without vision. DOCX and PPTX tables were omitted, blank lines were compacted before assigning locations. Classic extraction trimmed each unit to 6,000 characters. | Trace reads PDF text blocks, indexed Office rows and original line numbers. It refuses over-limit inputs and exposes empty text and image notices. No layout reconstruction or OCR. Classic warns about long units and keeps its own batch limits. |
| P1 | Each file was processed separately in blocks of 5 units. A file with 41+ units incurred a triage call. Additional calls covered vision, global synthesis and up to 14 selected items in a single verifier request. Vision and five-unit sampling caps applied per file. The counters did not measure tokens or SDK-level retries. | Model work is optional. Trace batches unique sentences across files, preflights batch count, records provider usage when present, bounds attempts, preserves earlier groups and offers manual resume. No claim of lower live model latency without a live comparison. |
| P1 | A topic and a number could survive a change of period or reporting party. No external search path existed. | Split grounding, reported speaker, external search, relation, origin and analyst review. Compare values only within supported metric and entity rules. The index keeps representative peers, so some contradictions are missed. |
| P2 | Snapshot, Matrix and Flags were valuable for diligence, but the fixed vocabulary and examples privileged investments. The UI also rebuilt downloads on reruns. | Keep a dedicated classic view. Trace supports general documents and a second synthetic scenario. Export preparation is limited to the management view. |

These findings describe repository code and local execution. No production infrastructure, credentials, paid traffic, unseen customer files or actual bill were inspected.

## Measurements

Linux, Python 3.12.16, PyMuPDF 1.26.6. Warm library state, one warm-up then five trials, median elapsed wall time. The same 60-page generated PDF has ten identical lines per page, with the value changing by page. This favors deduplication. The baseline produced page images. The new parser retains text and positions without those images. Both returned 60 pages.

| Work | Baseline | Trace |
| --- | ---: | ---: |
| PDF local parse, no vision | 598.74 ms | 13.51 ms |
| PDF local parse, 600 candidates and comparison | No comparable local stage | 27.50 ms |
| Repeat identical upload, loaded project | Not measured | 0.02 ms |
| SQLite read and validation | Unavailable | 3.42 ms |
| Six TXT parsers | 0.10 ms | 0.07 ms |
| Six TXT files with local candidate ledger | Unavailable | 2.74 ms |

Run `python benchmark.py` to reproduce the Trace side. For the original parser, use the pinned original checkout and call extract_pdf_units on fixture() from benchmark.py with analyze_visuals=False. Original Streamlit AppTest initialized in 1.04 s, then Demo took 0.29 s in a single observation. These UI measurements are separate from PDF parsing.

The six original files would require six extraction requests with the classic Live loop, followed by synthesis and optionally verification if usable claims were returned. The six extraction prompts contained 10,550 characters before serialization. No paid request was made. The Trace local path made zero calls, produced 20 **candidates** including context and headings, and planned one optional AI batch. The original 12 hand-authored demo facts are not an accuracy denominator.

## Validation and gaps

- Fresh virtual environment, Python 3.12, `python -m pip install -r requirements-dev.txt`, `python -m pytest -q`. The tests exercise a separate Streamlit session restoring a saved note, owner boundaries, stale writes, deletion, guest isolation, date arithmetic, claim references, incremental batches, search outages and source reuse.
- Public smoke tests returned the Crossref title and year for the SciFact paper, Wikipedia leads for Paris and a real body passage from PMC1182327. The first Europe PMC XML attempt timed out. The final flow resolves the open record through Europe PMC then reads body paragraphs via NCBI BioC. The example remained insufficient evidence for the broader conclusion.
- No live Tavily or paid LLM validation. Provider fixtures exercise success, missing text, invalid references, timeouts and rate limits. No real OIDC tenant, Windows desktop or production traffic test. Streamlit interaction tests do not certify browser layout, mobile rendering or accessibility.
- No statistical claim of extraction precision or recall. A labeled set of long bilingual reports, scanned pages and ambiguous cross-document cases is still needed. Do not equate the number of passing tests with research accuracy.

### Counterexample from the larger synthetic run

A separate input used 5,000 different company identifiers, one line per company, all reporting the same year. The initial rules stripped 1900–2099 from names such as 企业2024公司, resulting in 199 unrelated comparison pairs. The revised parser protects these entity suffixes and excludes digits inside matched organization names from amounts. Re-running the same input yielded 5,000 candidates and zero unrelated pairs. A regression test also checks that two different amounts for the *same* numbered organization remain comparable.
