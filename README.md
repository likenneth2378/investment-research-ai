# Trace · 溯证

**An evidence workspace for long documents.** Trace shows what was said, by whom, where to find it, and what still needs checking. It works in English and Chinese. The repository and original investment workflow keep their existing links.

> 公司称目前涉及 11 项核心专利。
> *The company says its work involves 11 core patents.*

Changing that to *the company owns 11 patents* silently changes both attribution and the legal claim. Trace keeps the original sentence visible, highlights a narrower focus when useful and lets the reader compare a proposed summary with the source. A matching quotation tells you what the author wrote. Independent confirmation requires more evidence.

[中文使用指南](docs/guide-zh.md) · [Audit and measurements](docs/audit.md) · [Research and design decisions](docs/research.md) · [Deployment and privacy](docs/deployment.md) · [Original failure cases](docs/failure-cases.md)

## Run locally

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

```bash
python -m pip install -r requirements-dev.txt
python -m pytest -q
python -m pyflakes *.py tracework tests
ruff check .
ruff format --check .
python benchmark.py
```

The tests run offline with synthetic fixtures. The [benchmark protocol](docs/audit.md) separates local parsing from model latency. The optional `python smoke_public.py` fetches three fixed public examples and never uses an API key.

| Path | Responsibility |
| --- | --- |
| [app.py](app.py), [run_local.py](run_local.py) | Entry point and local-only launcher |
| [tracework/parse.py](tracework/parse.py), [claims.py](tracework/claims.py) | File structure, original offsets, claim rules and numeric comparison |
| [tracework/workspace.py](tracework/workspace.py) | SQLite, owner scoping, revisions and import validation |
| [tracework/search.py](tracework/search.py), [ai.py](tracework/ai.py) | Retrieval adapters, origin clues, bounded model reading |
| [tracework/ui.py](tracework/ui.py), [labels.py](tracework/labels.py) | Bilingual navigation and review |
| [investment.py](investment.py), [main.py](main.py) | Classic Streamlit workflow and legacy CLI |
