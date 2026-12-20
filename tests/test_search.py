"""Contract fixtures are synthetic. No network or credentials in the test suite."""

import pytest
import requests

from tracework import search
from tracework.claims import analyze
from tracework.search import Source, lookup

CLAIM = analyze("甲公司2024年营收为1亿元。")
OTHER = "甲公司2024年营收为2亿元。"


def check(rows, **kwargs):
    def adapter(query, mode, secret):
        return [
            (
                Source(
                    title="Synthetic", url=f"https://s{i}.example.org", access="page"
                ),
                body,
            )
            for i, body in enumerate(rows)
        ], 1.0

    return lookup(CLAIM, "Tavily", "甲公司", "standard", adapter=adapter, **kwargs)


@pytest.mark.parametrize(
    ("rows", "verdict"),
    [
        ([], "not_found"),
        ([CLAIM.source], "partial"),
        ([CLAIM.source, OTHER], "disputed"),
        ([OTHER], "counter"),
        (["乙公司2024年营收为2亿元。"], "insufficient"),
        (["甲公司2025年营收为2亿元。"], "insufficient"),
        (["甲公司2024年预计营收为2亿元。"], "insufficient"),
        (["甲公司称2024年营收为2亿元。"], "insufficient"),
        (["甲公司2024年营收为2亿美元。"], "insufficient"),
    ],
)
def test_relation(rows, verdict):
    result = check(rows)
    assert result.state == "done" and result.verdict == verdict
    assert all(
        s.excerpt in row and s.fetched
        for s, row in zip(result.sources, rows, strict=True)
    )


def test_timeouts_are_not_evidence_and_not_cached():
    calls = []

    def broken(*args):
        calls.append(True)
        raise requests.Timeout("private api secret")

    failed = lookup(CLAIM, "Tavily", "甲公司", "standard", adapter=broken)
    assert failed.state == "unavailable" and failed.verdict == "unchecked"
    assert "secret" not in failed.model_dump_json()
    complete = check([CLAIM.source], previous=failed)
    assert check([], previous=complete) is complete
    complete.timestamp -= search.TTL + 1
    assert check([], previous=complete).verdict == "not_found"
    assert len(calls) == 1


def test_discovery_snippets_cannot_verify(monkeypatch):
    def fixture(endpoint, *, token, payload):
        assert payload["include_raw_content"] == "text"
        assert payload["search_depth"] == "advanced"
        assert payload["max_results"] == 7 and not payload["auto_parameters"]
        return {
            "results": [
                {
                    "title": "Synthetic",
                    "url": "https://example.org",
                    "content": CLAIM.source,
                }
            ],
            "usage": {"credits": 2},
        }

    monkeypatch.setattr(search, "public_json", fixture)
    r = lookup(CLAIM, "Tavily", "甲公司", "deep", secret="dummy-secret")
    assert r.verdict == "no_access" and r.credits == 2
    assert r.sources[0].excerpt == "" and r.sources[0].access == "discovery"
    assert "dummy-secret" not in r.model_dump_json()


def test_five_copies_one_cluster():
    r = check([CLAIM.source] * 5)
    assert r.independence == "reuse" and len({s.family for s in r.sources}) == 1
    assert r.verdict == "partial"


def test_common_origin_and_links():
    a = Source(
        title="A",
        url="https://one.example.org",
        context="《行业观察报告》",
        access="page",
    )
    b = Source(
        title="B",
        url="https://two.example.org",
        context="《行业观察报告》",
        access="page",
    )
    assert search.families([a, b]) == "shared_reference"
    a.context, b.context = b.url, a.url
    assert search.families([a, b]) == "cycle"


@pytest.mark.parametrize(
    "text", ["未经许可的非公开信息。", "甲公司预计营收为3亿元。", "作者认为它很好。"]
)
def test_reject_unsuitable(text):
    with pytest.raises(ValueError):
        lookup(analyze(text), "Wikipedia", "query", "standard")
    with pytest.raises(ValueError):
        lookup(CLAIM, "Wikipedia", "query", "quick")


def test_crossref_registry_is_not_substantive_support(monkeypatch):
    doi = "10.18653/v1/2020.emnlp-main.609"
    c = analyze("Fact or Fiction: Verifying Scientific Claims 2020 doi:" + doi)

    def fake(endpoint, **kwargs):
        assert endpoint.endswith(doi)
        return {
            "message": {
                "title": ["Synthetic record"],
                "DOI": doi,
                "published": {"date-parts": [[2021, 3]]},
                "updated-by": [{"type": "correction"}],
                "abstract": "<p>Verifying Scientific Claims</p>",
            }
        }

    monkeypatch.setattr(search, "public_json", fake)
    r = lookup(c, "Crossref", doi, "deep")
    assert r.verdict == "metadata"
    assert r.sources[0].access == "abstract" and r.sources[0].relation == "limited"
    assert "correction" in str(r.sources[0].notices) and "Year?" in str(
        r.sources[0].notices
    )


def test_invalid_returns_and_unsafe_urls(monkeypatch):
    for value in [
        "file:///secret",
        "javascript:alert(1)",
        "https://user@example.org",
        "data:text/plain,abc",
    ]:
        assert not search.safe_url(value)
    monkeypatch.setattr(search, "public_json", lambda *a, **kw: {"results": None})
    assert lookup(CLAIM, "Tavily", "query", "deep", "secret").state == "unavailable"
    assert lookup(CLAIM, "Wikipedia", "query", "standard").state == "unavailable"
