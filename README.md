# Trace · 溯证｜稿件与参考资料核对工具

编辑和作者可以逐句对照稿件与原文，检查摘要有没有漏掉条件、改动数字，或把推测写成事实。  
**Trace** lets writers and editors compare a draft with its sources and decide which changes to keep.

**[在线核对一篇稿件 · Try Trace](https://trace-evidence-reader.likenn2378.chatgpt.site)**　[PDF 核对示例](docs/trace-pdf-review.jpg) · [English screenshot](docs/trace-review-en.jpg) · [中文指南](docs/guide-zh.md) · [评测结果](docs/evaluation.md)

[其他作品 · 长篇小说辅助审稿与游戏模组本地化](docs/projects/README.md)

原文只调查了**城市居民**，摘要却写成了**全国**。数字没变，结论变了。

点「全国」看漏掉的调查范围。引文不合适？[查找原文](docs/trace-find.jpg)，自己选一句重新核对。用「核对新稿」粘贴稿件，打开 PDF 或文本材料。在线体验使用浏览器本地规则，无需安装或 API Key。未标记的句子也可以逐句核对。[本地完整版](#full-local-workspace)另支持按需调用模型和检索公开资料。

[![Trace 审稿界面。点击稿件中的“全国”，右侧显示调查仅限城市居民的原文、文件名和行号。](docs/trace-review.jpg)](https://trace-evidence-reader.likenn2378.chatgpt.site)

**[再试一篇 · 创作平台公告](https://trace-evidence-reader.likenn2378.chatgpt.site/?example=creator)**　作者可以自行决定，怎么就变成了“必须开启”？

[看修订前后](https://trace-evidence-reader.likenn2378.chatgpt.site/?example=creator&view=changes) · [查看截图](docs/trace-changes.jpg)　两句已改，一句保留。剩下那句，材料能证明读者已经付费吗？

<details>
<summary>已找到原文，为什么还要逐句核对？</summary>

同一个人可以取消后重新收藏。原文记录了 2,800 次收藏，稿件却写成 2,800 名不同的读者。规则找到了正确的那一句，却没提醒编辑计数对象变了。

在 34 条误导改写里，规则发现 7 条，漏掉 27 条。其中 24 条漏报的首条引文已经命中目标行。遇到重要数据，可以切换到「逐句核对」，手动查看没有标黄的句子。

[看这个例子和分组数据](docs/evaluation.md#missed-errors-with-the-right-quote) · [查看两种原始改写](reviewer/trial/content.json#L146-L161)

</details>

**Check a draft against its sources.** Switch to **English**. Select a highlight to see the passage and page or line number. Use **Find passage** to compare another sentence from your sources. Choose **Every sentence** to review unmarked text too. [Compare two sample edits](https://trace-evidence-reader.likenn2378.chatgpt.site/?example=creator&view=changes&lang=en), recheck a revision and export the draft or the review log.

The browser compares text locally, without model calls or web searches. In a [new stress test](docs/evaluation.md), rules flagged 7 of 34 misleading sentences and 7 of 34 faithful ones. Check important claims yourself. Refresh recovery is optional and keeps one plain-text draft and its sources in this tab. For offline text review, open [Trace.html on GitHub](Trace.html), choose **Download raw file**, then open the saved HTML file in a browser.

## Choose a workspace

| I want to… | Start here |
| --- | --- |
| Check a summary, article or script against up to ten sources | [Browser reviewer](https://trace-evidence-reader.likenn2378.chatgpt.site) · paste text or open PDF references, UTF-8 TXT or Markdown |
| Manage projects with PDF, Word or slides, save notes, compare documents and check public evidence | [Full local workspace](#full-local-workspace) · optional AI and search |
| Revisit an investment memo or export a diligence PDF | [Original investment workflow](#original-investment-workflow) |

## Full local workspace

Trace keeps the source, the claim, external evidence and your decision separate. For example, *the company says its work involves 11 patents* leaves both the speaker and the nature of the relationship visible. Rewriting it as *the company owns 11 patents* changes both.

[Audit and measurements](docs/audit.md) · [Research and design](docs/research.md) · [Deployment and privacy](docs/deployment.md) · [Original failure cases](docs/failure-cases.md)

<details>
<summary><strong>Install and run the full workspace</strong></summary>

Use Python 3.11 or 3.12. A virtual environment is recommended.

```bash
git clone https://github.com/likenneth2378/investment-research-ai.git
cd investment-research-ai
python -m venv .venv
# macOS / Linux
source .venv/bin/activate
# Windows PowerShell instead: .venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python run_local.py
```

Open [localhost:8501](http://127.0.0.1:8501) if the browser does not open automatically. Windows users with the Python launcher can use **run_app.bat**. No API key is needed to start, read, compare documents or save work.

**Use the local launcher for refresh recovery.** It binds to loopback and stores extracted projects in SQLite under the current OS account. The original command `streamlit run app.py` defaults to a temporary guest session so an anonymous public deployment cannot list visitors' projects. Export before leaving a guest session. See [hosting modes](docs/deployment.md) for OIDC.

</details>

To review a draft against parsed files, open **Review a draft against project sources** in a local project. Select references, download the private HTML and open it locally. This file embeds the selected text and locations in plain text. Keep it private.

## Try a two-minute investigation

1. Choose **Reading survey sample**. Two synthetic documents report different sample sizes. Open **Compare & review**, inspect both source locations and flag a follow-up. Reload a local session to see the saved note.
2. Choose **Investment sample**. The project count went from 27 in March to 30 in June. A revised revenue target is still a forecast. Look at the patent statement and compare it against the stronger wording above using **Source context & summary check**.
3. Start a project with a public paper or paste a citation such as *Fact or Fiction: Verifying Scientific Claims (2020) doi:10.18653/v1/2020.emnlp-main.609*. Open its DOI claim, choose **Crossref**, inspect the query and send it. Check the returned title, authors and year. For an open paper try **Europe PMC** with DOI [10.1371/journal.pmed.0020124](https://doi.org/10.1371/journal.pmed.0020124). A bibliographic record alone cannot substantiate the paper's conclusions.

## What happens to a document

| Stage | Output and boundary |
| --- | --- |
| Ingest | TXT, Markdown, pasted text, PDF text layers, DOCX paragraphs and table rows, PPTX text, groups and table rows. Locations survive blank lines. Failed files remain visible. No OCR in Trace. |
| Read | A short extractive brief where purpose, findings or limits are explicit, followed by prioritized passages. Each focus keeps the full sentence, document key, unit and character offset. Text is never translated silently. |
| Compare | Rules compare named subjects, supported metrics, time periods, versions, units and scope. Normalized decimal arithmetic handles common scales. Repeated passages stay traceable. Differences are review candidates. |
| Inspect | Search and filter claims, check attribution and proposed summaries, view neighboring text, compare source passages, save a note or mark a follow-up. |
| Research | Select one suitable claim. Edit its public query before dispatch. Results preserve links, access level, time, usable passage, relation and possible shared origin. A failed service leaves the claim unchecked. |
| Save | Export a JSON snapshot with extracted text and notes or a compact follow-up list. Import creates a copy, rebuilds claims and archives old searches as unverified history. Original binaries are excluded. |

### Cost and coverage

| Mode | Local operations | Optional network per selected claim |
| --- | --- | --- |
| Quick read | Parse, extract, locate and summarize | Search disabled |
| Standard | Also compare claims within and across documents | One search, up to 3 results. Europe PMC can request 1 open article. Tavily basic costs 1 credit. |
| Deep research | Also expose Crossref reference DOI leads where supplied | One search, up to 7 results. Europe PMC can request 2 open articles. Tavily advanced costs 2 credits. |

**AI second opinion** is optional in local Standard and Deep projects. Under **Source context & summary check**, enter one draft sentence. Preview the selected passage and optionally its neighbors. Sending makes one potentially billable request with your own key. Both quoted spans must occur in the submitted text. The opinion stays in session and never changes evidence or review status. [Pilot results and limits](docs/evaluation.md)

**AI reading** is separate in every mode. Enter your provider, an available Chat Completions model ID and your own OpenAI, DeepSeek or OpenRouter key. One call per pending batch of up to 50 distinct sentences, targeting 8,000 characters. The default request limit is one. The model selects source IDs and proposes questions. It cannot write sources, change a quote or decide independence. Responses with invalid IDs are rejected. Successful batches are checkpointed. Usage is shown only when reported, per latest batch attempt. For billing totals consult the provider.

Wikipedia leads, Crossref metadata and Europe PMC with NCBI open paragraphs require no key here. Tavily web search uses your own key. Search snippets are discovery hints only. Similar wording, repeated news releases and shared references cannot establish independence. See [the provider guide](docs/research.md) for pricing, privacy and retrieval limits.

### Limits worth knowing

- The local ledger uses bilingual patterns. It can split compound statements imperfectly, miss pronouns or compare unlike scopes. It checks representative peers, not every possible pair. A matching value does not validate a claim. No universal score or automatic independent endorsement is produced.
- A PDF without a text layer needs OCR first. Tables can lose headers, merged cells and ordering. Graphics, handwritten notes, footnotes, embedded files and speaker notes may be absent. Inspect the original for high-stakes interpretation.
- Research runs on explicit requests. No automatic web crawl, exhaustive fact-checking, legal opinion or scientific peer review. No hit is evidence of a search outcome only.
- The target is a personal or small authenticated workspace on one server. There are [limits on uploads, retention and storage](docs/deployment.md). Projects and exports contain sensitive plain text.

## Original investment workflow

Choose **Classic investment workspace** in the sidebar to keep Snapshot, Research Matrix, Flags, optional vision, JSON and the diligence PDF. It uses the original session-based review workflow. Use Trace's **Investment sample** or upload your own diligence files in Trace for durable project review. The classic Live path sends material to the chosen provider and requires a compatible model. Its optional visual evidence needs manual inspection. The legacy CLI demo still runs with `python main.py --demo`.

## Development

The [browser reviewer](reviewer/) has two builds. The self-contained HTML works offline with text. The hosted site loads PDF.js from the same origin when you select a PDF. See [build instructions and storage rules](reviewer/README.md). Run checks from the repository root.

```bash
python reviewer/build.py
node --test reviewer/*.test.mjs
node reviewer/evaluate.mjs challenge
node reviewer/evaluate.mjs validation
node reviewer/trial/retrieval.mjs
```

See [evaluation and failure cases](docs/evaluation.md) for the frozen benchmark. For the full workspace, run these checks in the local environment.

```bash
python -m pip install -r requirements-dev.txt
python -m pytest -q
python -m reviewer.trial.report
python -m pyflakes *.py tracework tests
ruff check .
ruff format --check .
python benchmark.py
```

The tests run offline with synthetic fixtures, short public excerpts and the text of one public report. The [benchmark protocol](docs/audit.md) separates local parsing from model latency. The optional `python smoke_public.py` fetches three fixed public examples and never uses an API key.

| Path | Responsibility |
| --- | --- |
| [reviewer/](reviewer/), [tracework/editor.py](tracework/editor.py) | Browser matching, review UI and local export with selected references |
| [app.py](app.py), [run_local.py](run_local.py) | Entry point and local-only launcher |
| [tracework/parse.py](tracework/parse.py), [claims.py](tracework/claims.py) | File structure, original offsets, claim rules and numeric comparison |
| [tracework/workspace.py](tracework/workspace.py) | SQLite, owner scoping, revisions and import validation |
| [tracework/search.py](tracework/search.py), [ai.py](tracework/ai.py) | Retrieval adapters, origin clues, bounded model reading |
| [tracework/semantic.py](tracework/semantic.py), [reviewer/trial/](reviewer/trial/) | Opt-in comparison, quote validation and offline pilot replay |
| [tracework/ui.py](tracework/ui.py), [labels.py](tracework/labels.py) | Bilingual navigation and review |
| [investment.py](investment.py), [main.py](main.py) | Classic Streamlit workflow and legacy CLI |
