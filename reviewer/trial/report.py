"""Offline replay or an explicit, bounded provider trial on the fixed public fixtures."""

import argparse
import json
import shutil
import subprocess
from collections import Counter
from getpass import getpass
from pathlib import Path

from tracework import semantic

HERE = Path(__file__).resolve().parent
WARN = {"overstated", "contradicted"}


def read(name):
    return json.loads((HERE / name).read_text("utf-8"))


def inputs():
    node = shutil.which("node")
    if not node:
        raise RuntimeError("Node.js is required for passage retrieval")
    data = subprocess.check_output([node, str(HERE / "run.mjs")], timeout=30)
    return json.loads(data)


def expand(row, sources):
    # This corpus has one sentence on each line. Do not use the labeled target.
    lines = sources.get(row["id"], sources["report"])
    i = row["first"] - 1
    if lines[i] != row["passage"]:
        raise ValueError("Expected one full sentence at the retrieved location")
    return "\n".join(lines[max(0, i - 1) : i + 2])


def replay(task, results):
    item = results.pop(task["id"])
    if item.get("invalid"):
        return "invalid"
    for quote, field in [("source_quote", "passage"), ("draft_quote", "draft")]:
        a, b = item[quote]
        if not 0 <= a < b <= len(task[field]):
            raise ValueError("Invalid stored quotation span")
        item[quote] = task[field][a:b]
    return semantic.validate_reply(json.dumps(item, ensure_ascii=False), task).verdict


def evaluate(rows, request):
    sources = {
        group["id"]: group["source"].splitlines() for group in read("content.json")
    }
    sources["report"] = (HERE / "source.txt").read_text("utf-8").splitlines()
    for row in rows:
        if row["passage"] is None:
            yield row | {"single": "unmatched", "context": "unmatched"}
            continue

        def judge(passage, stage, r=row):
            task = semantic.make_task(r["draft"], passage, r["lang"])
            return request(stage, task)

        single = judge(row["passage"], "single")
        context = (
            judge(expand(row, sources), "context")
            if single == "insufficient"
            else single
        )
        yield row | {"single": single, "context": context}


def metrics(rows):
    output = {}
    for name, flag in [
        ("rules", lambda r: bool(r["issues"])),
        ("single", lambda r: r["single"] in WARN),
        ("context", lambda r: r["context"] in WARN),
        ("rules_or_context", lambda r: bool(r["issues"]) or r["context"] in WARN),
    ]:
        positives = [r for r in rows if flag(r)]
        hits = [r for r in positives if r["expected"] == "review"]
        output[name] = {
            "hits": len(hits),
            "false_alarms": len(positives) - len(hits),
            "hits_on_target_first_line": sum(r["first"] == r["target"] for r in hits),
        }
    for key in ["single", "context"]:
        output[key]["verdicts"] = dict(Counter(r[key] for r in rows))
    return {
        "cases": len(rows),
        "problem_cases": sum(r["expected"] == "review" for r in rows),
        "first_line_matches": sum(r["first"] == r["target"] for r in rows),
        **output,
    }


def pilot(rows):
    saved = {}
    for key, name in [("single", "pilot.json"), ("context", "adjacent.json")]:
        records = read(name)
        saved[key] = {entry["id"]: entry for entry in records}
        if len(saved[key]) != len(records):
            raise ValueError("Duplicate trial output")
    results = list(evaluate(rows, lambda stage, task: replay(task, saved[stage])))
    if any(saved.values()):
        raise ValueError("Leftover model outputs. Check the input revision.")
    return results


def live(rows, provider, model, cap):
    # No automatic fallback provider, retries, key files or project access.
    secret = getpass("Provider key (not saved): ").strip()
    if not secret or secret in model:
        raise ValueError("Missing key or invalid model")
    calls = 0

    def request(stage, task):
        nonlocal calls
        if calls >= cap:
            return "skipped"
        calls += 1
        result = semantic.review(task, provider, model, secret)
        print(
            json.dumps(
                {
                    "call": calls,
                    "id": task["id"],
                    "stage": stage,
                    **result.model_dump(),
                },
                ensure_ascii=False,
            )
        )
        if not result.reply:
            raise RuntimeError(f"Stopped on {result.state}. No full-set scores.")
        return result.reply.verdict

    results = list(evaluate(rows, request))
    if any("skipped" in (r["single"], r["context"]) for r in results):
        raise SystemExit("Request limit reached. Incomplete trial, no full-set scores.")
    return results


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--live", choices=list(semantic.PROVIDERS))
    parser.add_argument("--model")
    parser.add_argument(
        "--max-calls", type=int, choices=range(1, 137), metavar="1..136"
    )
    args = parser.parse_args()
    rows = inputs()
    if args.live:
        if not args.model or not args.max_calls:
            parser.error(
                "--live requires --model and --max-calls. Requests can cost money."
            )
        print(
            f"Sending public test pairs only to {args.live}, up to {args.max_calls} billable requests."
        )
        results = live(rows, args.live, args.model, args.max_calls)
    else:
        if args.model or args.max_calls:
            parser.error("Use --live to request new provider results")
        results = pilot(rows)
    for split in ("creator", "report", "all"):
        print(
            split,
            json.dumps(
                metrics([r for r in results if split in ("all", r["split"])]), indent=2
            ),
        )


if __name__ == "__main__":
    main()
