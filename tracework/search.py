"""Public endpoints only. Search snippets, abstracts and document bodies stay separate."""

import re
import time
from datetime import UTC, datetime
from html import unescape
from urllib.parse import quote, urlsplit

import requests
from pydantic import Field

from .claims import SKIP, Claim, analyze, clean, compare, doi_of, sentences
from .parse import Record, digest

VERSION = "web-5"
TTL = 86400
UA = "TraceEvidence/1.0 (https://github.com/likenneth2378/investment-research-ai)"
DEPTH = {"quick": 0, "standard": 3, "deep": 7}


class Source(Record):
    url: str
    title: str
    publisher: str = ""
    published: str = ""
    access: str
    authors: list[str] = Field(default_factory=list)
    doi: str = ""
    notices: list[str] = Field(default_factory=list)
    excerpt: str = ""
    relation: str = "insufficient"
    origin: str = "unknown"
    family: int = 0
    links: list[str] = Field(default_factory=list)
    context: str = ""
    fetched: str = ""


class Check(Record):
    provider: str
    query: str
    mode: str
    key: str
    timestamp: float = Field(ge=0, le=253402300798)
    state: str
    verdict: str
    independence: str
    sources: list[Source] = Field(max_length=7)
    credits: float | None = None
    seconds: float = 0
    partial: bool = False


def safe_url(url):
    try:
        u = urlsplit(url)
        return bool(
            u.scheme in {"http", "https"}
            and u.hostname
            and not u.username
            and not u.password
            and "." in u.hostname
            and not re.search(r"[\x00-\x20\\<>\"]", url)
        )
    except (ValueError, TypeError):
        return False


def domain(url):
    return (urlsplit(url).hostname or "").lower().removeprefix("www.")


def public_bytes(endpoint, *, params=None, payload=None, token=None):
    headers = {
        "User-Agent": UA,
        "Accept": "application/json",
    }
    if token:
        headers["Authorization"] = "Bearer " + token
    # No automatic retry of chargeable requests, no arbitrary URLs or redirects.
    with requests.request(
        "POST" if payload else "GET",
        endpoint,
        params=params,
        json=payload,
        headers=headers,
        timeout=(6, 18),
        allow_redirects=False,
        stream=True,
    ) as r:
        if r.status_code == 429:
            raise RuntimeError("rate_limit")
        if r.status_code != 200:
            raise RuntimeError("http")
        data = bytearray()
        for chunk in r.iter_content(65536):
            data.extend(chunk)
            if len(data) > 10_000_000:
                raise ValueError("response too large")
        return bytes(data)


def public_json(endpoint, **kwargs):
    import json

    return json.loads(public_bytes(endpoint, **kwargs))


def keywords(c, provider):
    if provider in {"Crossref", "Europe PMC"} and c.doi:
        return c.doi
    if (
        provider == "Wikipedia"
        and c.subject
        and c.subject not in {"公司", "管理层", "作者", "该公司"}
    ):
        return c.subject[:100]
    return " ".join(c.statement.split())[:240]


def tavily(query, mode, key):
    if not key:
        raise ValueError("missing key")
    reply = public_json(
        "https://api.tavily.com/search",
        token=key,
        payload={
            "query": query,
            "search_depth": "advanced" if mode == "deep" else "basic",
            "max_results": DEPTH[mode],
            "include_answer": False,
            "include_published_date": True,
            "include_raw_content": "text",
            "auto_parameters": False,
            "include_usage": True,
        },
    )
    hits = []
    if not isinstance(reply["results"], list):
        raise ValueError("results")
    for row in reply["results"][: DEPTH[mode]]:
        url = row["url"]
        if not safe_url(url):
            raise ValueError("invalid result URL")
        body = (row.get("raw_content") or "").strip()
        src = Source(
            url=url,
            title=row.get("title") or domain(url),
            publisher=row.get("publisher") or "",
            published=row.get("published_date") or "",
            access="page" if body else "discovery",
        )
        hits.append((src, body))
    return hits, (reply.get("usage") or {}).get("credits")


def wikipedia(query, mode, key):
    lang = "zh" if re.search(r"[\u4e00-\u9fff]", query) else "en"
    base = f"https://{lang}.wikipedia.org"
    params = {
        "action": "query",
        "format": "json",
        "generator": "search",
        "gsrsearch": query,
        "gsrlimit": DEPTH[mode],
        "prop": "extracts|info",
        "inprop": "url",
        "explaintext": 1,
        "exintro": 1,
        "exlimit": DEPTH[mode],
        "gsrnamespace": 0,
    }
    result = public_json(base + "/w/api.php", params=params)
    if "error" in result or ("query" not in result and "batchcomplete" not in result):
        raise ValueError("wiki")
    rows = result.get("query", {}).get("pages", {})
    hits = []
    for page in sorted(rows.values(), key=lambda x: x["index"]):
        body = (page.get("extract") or "").strip()
        url = base + "/?curid=" + str(int(page["pageid"]))
        hits.append(
            (
                Source(
                    url=url,
                    title=page["title"],
                    publisher="Wikipedia",
                    origin="secondary",
                    access="intro" if body else "discovery",
                ),
                body,
            )
        )
    return hits, None


def crossref(query, mode, key):
    base = "https://api.crossref.org/works"
    doi = doi_of(query)
    if doi:
        rec = public_json(base + "/" + quote(doi, safe="/"))["message"]
        if rec["DOI"].lower() != doi.lower():
            raise ValueError("DOI mismatch in response")
        records = [rec]
    else:
        records = public_json(
            base, params={"query.bibliographic": query, "rows": DEPTH[mode]}
        )["message"]["items"]
    hits = []
    for rec in records:
        record_doi = rec["DOI"]
        authors = [
            (a.get("given", "") + " " + a.get("family", a.get("name", ""))).strip()
            for a in rec.get("author", [])[:40]
        ]
        date = (rec.get("published") or rec.get("issued") or {}).get(
            "date-parts", [[]]
        )[0]
        body = unescape(re.sub(r"<[^>]*>", " ", rec.get("abstract", "") or "")).strip()
        notices = []
        for field in ("updated-by", "update-to"):
            for update in rec.get(field, []) or []:
                notices.append(
                    f"{field} · {update.get('type', '')} · {update.get('DOI', '')}"
                )
        for typ, updates in (rec.get("relation") or {}).items():
            if re.search("correct|retract|update|version", typ, re.I):
                notices.extend(f"{typ} · {item.get('id', '')}" for item in updates)
        refs = [ref["DOI"] for ref in (rec.get("reference") or []) if ref.get("DOI")]
        hits.append(
            (
                Source(
                    url="https://doi.org/" + quote(record_doi, safe="/"),
                    title=(rec.get("title") or [record_doi])[0],
                    doi=record_doi,
                    authors=authors,
                    publisher=rec.get("publisher", ""),
                    published="-".join(map(str, date)),
                    notices=notices,
                    origin="registry",
                    access="abstract" if body else "metadata",
                    links=refs[:12] if mode == "deep" else [],
                ),
                body,
            )
        )
    return hits, None


PMC = "https://www.ebi.ac.uk/europepmc/webservices/rest"


BIOC = "https://www.ncbi.nlm.nih.gov/research/bionlp/RESTful/pmcoa.cgi/BioC_json/"


def article_body(pmcid, doi):
    """Only OA records. Exclude abstracts, captions and references from body evidence."""
    if not re.fullmatch(r"PMC[0-9]+", pmcid):
        raise ValueError("invalid PMCID")
    record = public_json(BIOC + pmcid + "/unicode")[0]["documents"][0]
    if record["id"] != pmcid:
        raise ValueError("PMCID mismatch")
    passages = record["passages"]
    found = passages[0]["infons"].get("article-id_doi")
    if doi and found and found.casefold() != doi.casefold():
        raise ValueError("DOI mismatch")
    paragraphs = [
        p["text"]
        for p in passages
        if p["infons"].get("type") == "paragraph"
        and p["infons"].get("section_type") not in {"ABSTRACT", "REF", "TABLE", "FIG"}
    ]
    if not paragraphs:
        raise ValueError("no article paragraphs")
    return "\n".join(paragraphs)


def europe(query, mode, key):
    doi = doi_of(query)
    result = public_json(
        PMC + "/search",
        params={
            "query": f'DOI:"{doi}"' if doi else query,
            "format": "json",
            "resultType": "core",
            "pageSize": DEPTH[mode],
        },
    )
    rows = result["resultList"]["result"]
    if not isinstance(rows, list) or (not rows and result["hitCount"]):
        raise ValueError("incomplete search")
    budget = 2 if mode == "deep" else 1
    hits = []
    for row in rows[: DEPTH[mode]]:
        pmcid = row.get("pmcid") or ""
        if doi and (row.get("doi") or "").casefold() != doi.casefold():
            raise ValueError("DOI mismatch")
        path = quote(str(row["source"]), safe="") + "/" + quote(str(row["id"]), safe="")
        src = Source(
            url="https://europepmc.org/article/" + path,
            title=row["title"],
            publisher=row.get("journalInfo", {}).get("journal", {}).get("title", ""),
            doi=row.get("doi") or "",
            authors=[row.get("authorString") or ""],
            published=row.get("firstPublicationDate") or row.get("pubYear") or "",
            access="metadata",
            origin="paper",
        )
        body = unescape(re.sub("<[^>]+>", " ", row.get("abstractText") or "")).strip()
        if body:
            src.access = "abstract"
        if row.get("isOpenAccess") == "Y" and pmcid and budget:
            budget -= 1
            try:
                text = article_body(pmcid, src.doi)
                if not text:
                    raise ValueError("empty body")
                src.access = "fulltext"
                src.url = "https://pmc.ncbi.nlm.nih.gov/articles/" + pmcid + "/"
                body = text
            except (
                RuntimeError,
                ValueError,
                KeyError,
                IndexError,
                AttributeError,
                TypeError,
                requests.RequestException,
            ) as exc:
                src.notices.append("BioC unavailable / 正文抓取失败")
                if str(exc) == "rate_limit":
                    budget = 0
        hits.append((src, body))
    return hits, None


ADAPTERS = {
    "Wikipedia": wikipedia,
    "Europe PMC": europe,
    "Crossref": crossref,
    "Tavily": tavily,
}


def tokens(text):
    s = clean(text)
    skip = {
        "of",
        "the",
        "is",
        "was",
        "in",
        "and",
        "for",
        "to",
        "an",
        "on",
        "by",
        "with",
        "has",
        "from",
    }
    return (
        set(re.findall(r"(?=([\u4e00-\u9fff]{2}))", s))
        | set(re.findall(r"[a-z0-9]{2,}", s))
    ) - skip


def best_passage(c, body):
    wanted = tokens(c.source)
    best = None
    for offset, s in sentences(body):
        if len(s) > 3000 or len(s) < 3:
            continue
        got = tokens(s)
        shared = wanted & got
        if not shared:
            continue
        score = len(shared) / len(wanted) + len(shared) / (len(wanted) + len(got))
        if clean(c.source).rstrip("。.") in clean(s):
            score += 1
        if c.subject and clean(c.subject) in clean(s):
            score += 0.2
        if best is None or score > best[0]:
            best = (score, s, offset)
    if not best:
        return "", ""
    _, s, offset = best
    return s, body[max(0, offset - 230) : offset + len(s) + 230]


def assess(c, src, body):
    """A lexical match is evidence of wording, not of independence or truth."""
    if src.doi:
        if c.doi and c.doi.casefold() != src.doi.casefold():
            src.notices.append("DOI ≠")
        if c.doi and c.doi.casefold() == src.doi.casefold():
            src.notices.append("DOI =")
        if (
            c.dates
            and src.published
            and src.published[:4] not in [d[:4] for d in c.dates]
        ):
            src.notices.append("Year? / 年份待核")
        if src.title and clean(src.title) in clean(c.source):
            src.notices.append("Title = / 标题匹配")
        if any(a and a.split()[-1].casefold() in clean(c.source) for a in src.authors):
            src.notices.append("Author token / 作者同名线索")
    if not body:
        return
    if len(body) > 180000:
        src.notices.append("First 180k characters / 仅检索前 18 万字符")
    src.excerpt, src.context = best_passage(c, body[:180000])
    if not src.excerpt:
        return
    other = analyze(src.excerpt)
    if src.origin == "unknown":
        if re.search(
            r"转载|据.{1,24}报道|援引|according to|republished|reprinted",
            src.context,
            re.I,
        ):
            src.origin = "secondary"
        elif re.search(
            r"新闻稿|本公司|我们宣布|press release|we announce|our company",
            src.context,
            re.I,
        ):
            src.origin = "release"
        elif domain(src.url).endswith((".gov", ".gov.cn", ".gov.uk")):
            src.origin = "government"
    rel = compare(c, other, external=True)
    if src.access in {"abstract", "intro"}:
        src.relation = "limited"
    elif rel == "repeat" or clean(c.statement).strip(".。") == clean(
        other.statement
    ).strip(".。"):
        src.relation = "restates"
    elif rel in {
        "basis",
        "timeline",
        "revision",
        "identity",
        "date_check",
        "missing_basis",
    }:
        src.relation = rel
    elif rel in {"aligned", "conflict"}:
        # Require the rest of the sentence to match before suggesting counterevidence.
        def template(claim):
            return clean(claim.source.replace(claim.amounts[0].raw, "#")).strip(".。")

        if template(c) == template(other) and not (
            SKIP.intersection(other.tags)
            or set(c.tags + other.tags) & {"negative", "attributed", "reported"}
        ):
            src.relation = "counter" if rel == "conflict" else "consistent"
        else:
            src.relation = "compare_values"
    elif (
        c.subject
        and clean(c.subject) in clean(src.excerpt)
        and c.metric
        and c.metric == other.metric
    ):
        src.relation = "related"


def families(sources):
    """Merge likely dependent pairs transitively, never count clusters as votes."""
    reasons = set()
    labels = list(range(len(sources)))

    def marks(s):
        return {
            m[0].casefold()
            for m in re.finditer(
                r"《[^》]{3,80}》|10\.\d{4,9}/[-._;()/:a-z0-9]+|(?:据|来源[：:])[^，。\n]{2,32}(?:报告|报道|新闻稿)|according to [^.,;\n]{4,50}",
                s.context,
                re.I,
            )
        }

    for i, a in enumerate(sources):
        for j, b in enumerate(sources[:i]):
            common = ""
            if a.doi and b.doi:
                if a.doi.lower() == b.doi.lower():
                    common = "shared_reference"
            elif domain(a.url) == domain(b.url):
                common = "same_host"
            if marks(a) & marks(b):
                common = "shared_reference"
            if a.excerpt and b.excerpt:
                aa, bb = tokens(a.excerpt), tokens(b.excerpt)
                if clean(a.excerpt) == clean(b.excerpt) or (
                    len(aa & bb) > 6 and len(aa & bb) / len(aa | bb) > 0.8
                ):
                    common = "reuse"
            if b.url in a.context and a.url in b.context:
                common = "cycle"
            if common:
                reasons.add(common)
                old, new = labels[i], labels[j]
                labels = [new if n == old else n for n in labels]
    for i, src in enumerate(sources):
        src.family = labels[i] + 1
    return ", ".join(sorted(reasons)) or "unknown"


def lookup(
    c: Claim, provider, query, mode, secret="", previous=None, force=False, adapter=None
):
    query = query.strip()
    if secret and secret in query:
        raise ValueError("secret in query")
    if mode not in DEPTH or not DEPTH[mode] or not query or len(query) > 300:
        raise ValueError("mode or query")
    if not c.eligible and not (
        provider == "Crossref" and c.doi and "private" not in c.tags and query == c.doi
    ):
        raise ValueError("not searchable")
    key = digest(VERSION, c.id, provider, query, mode)
    if (
        previous
        and previous.key == key
        and previous.state == "done"
        and not previous.partial
        and 0 <= time.time() - previous.timestamp < TTL
        and not force
    ):
        return previous
    start = time.perf_counter()
    result = Check(
        provider=provider,
        query=query,
        mode=mode,
        key=key,
        timestamp=time.time(),
        state="unavailable",
        verdict="unchecked",
        independence="unknown",
        sources=[],
    )
    try:
        records, credits = (adapter or ADAPTERS[provider])(query, mode, secret)
        stamp = datetime.now(UTC).isoformat(timespec="seconds")
        sources = []
        for src, body in records:
            if not safe_url(src.url):
                raise ValueError("invalid URL")
            src.fetched = stamp
            assess(c, src, body)
            sources.append(src)
        if secret and any(secret in src.model_dump_json() for src in sources):
            raise ValueError("unsafe response")
        result.independence = families(sources)
        result.sources = sources
        result.credits = credits
        relations = {s.relation for s in sources}
        supporting = bool(relations & {"restates", "consistent"})
        if "counter" in relations:
            result.verdict = "disputed" if supporting else "counter"
        elif supporting:
            result.verdict = "partial"
        elif not sources:
            result.verdict = "not_found"
        elif all(s.access == "discovery" for s in sources):
            result.verdict = "no_access"
        elif provider == "Crossref":
            result.verdict = "metadata"
        else:
            result.verdict = "insufficient"
        result.partial = any(
            "BioC unavailable" in n for s in sources for n in s.notices
        )
        result.state = "done"
    except (
        ValueError,
        TypeError,
        KeyError,
        IndexError,
        RuntimeError,
        AttributeError,
        requests.RequestException,
    ) as exc:
        if str(exc) == "rate_limit":
            result.state = "rate_limit"
    result.seconds = round(time.perf_counter() - start, 3)
    return result
