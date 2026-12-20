"""Opt-in public smoke test. Does not read any user documents or credentials."""

from tracework.claims import analyze
from tracework.search import lookup

CASES = [
    (
        "Crossref",
        "10.18653/v1/2020.emnlp-main.609",
        "Fact or Fiction: Verifying Scientific Claims (2020) doi:10.18653/v1/2020.emnlp-main.609",
    ),
    ("Wikipedia", "Paris", "Paris is the capital of France."),
    (
        "Europe PMC",
        "10.1371/journal.pmed.0020124",
        "Why most published research findings are false. doi:10.1371/journal.pmed.0020124",
    ),
]


def run():
    failures = []
    for provider, q, text in CASES:
        result = lookup(analyze(text), provider, q, "standard")
        top = result.sources[0] if result.sources else None
        print(
            provider,
            result.state,
            result.verdict,
            result.seconds,
            "s",
            top.access if top else "—",
        )
        if not top or result.partial:
            failures.append(provider)
        elif provider == "Crossref" and top.doi.lower() != q.lower():
            failures.append(provider)
        elif provider == "Europe PMC" and (top.access != "fulltext" or not top.excerpt):
            failures.append(provider)
        elif provider == "Wikipedia" and (top.access != "intro" or not top.excerpt):
            failures.append(provider)
    if failures:
        raise SystemExit(
            "Check service availability and access: " + ", ".join(failures)
        )


if __name__ == "__main__":
    run()
