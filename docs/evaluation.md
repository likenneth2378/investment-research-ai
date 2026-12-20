# Can Trace flag a misleading rewrite?

The offline [draft reviewer](../reviewer/engine.mjs) flagged **34 of 64** rewrites marked for review on its first held-out run. It missed 30. Editors should check consequential claims even when Trace shows no warning.

## Method

The [development set](../reviewer/dev.json) contains 132 synthetic drafts drawn from 44 source groups. All 132 labels matched after rule development. These examples informed the rules, so the result measures regression coverage and is likely optimistic.

A separate AI agent prepared the [held-out set](../reviewer/heldout.json) independently of the engine. The first evaluation used a frozen engine and 144 synthetic drafts from 80 source groups. Each language had 32 cases requiring review, 32 acceptable rewrites and 8 unrelated cases. The reviewer received only draft text, source names and text, and language.

Any warning yields `review`. Otherwise, no retrieved passage yields `unmatched`, and a passage with no warning yields `clean`. A clean result leaves factual accuracy open. The evaluator checks draft offsets and exact quotations on the cited lines. Scoring measures the case label only. A warning can count as a hit even if its explanation is incomplete.

## First held-out results

Precision counts how many flagged cases needed review. Recall counts how many cases needing review were flagged.

| Language | Review precision | Review recall | Acceptable rewrites flagged | Unrelated cases rejected |
|---|---:|---:|---:|---:|
| Chinese | 18/22 (81.8%) | 18/32 (56.3%) | 3/32 (9.4%) | 5/8 (62.5%) |
| English | 16/20 (80.0%) | 16/32 (50.0%) | 4/32 (12.5%) | 8/8 (100%) |
| Combined | 34/42 (81.0%) | 34/64 (53.1%) | 7/64 (10.9%) | 13/16 (81.3%) |

| Expected label | Predicted review | Predicted clean | Predicted unmatched |
|---|---:|---:|---:|
| Review | 34 | 30 | 0 |
| Clean | 7 | 57 | 0 |
| Unmatched | 1 | 2 | 13 |

- **Missed error · H001.** A desk logged 96 calls on Monday and 69 on Tuesday. Trace accepted a draft assigning 96 to Tuesday.
- **False alarm · H008.** Trace flagged “无风时” as omitting “在无风环境下”. Both phrases preserve the windless test condition.

The labels lack independent human adjudication. Several drafts share sources, and the sample is small. Real manuscripts, long-document retrieval, online verification and the usefulness of suggested edits remain unvalidated. Once these cases inform changes, use fresh examples for the next generalization test.

## Reproduce

Run from the repository root with Node.js (tested on 24.24.0). The JSON output includes every prediction, warning and citation.

```sh
node reviewer/evaluate.mjs dev
node reviewer/evaluate.mjs heldout
node reviewer/evaluate.mjs heldout --json
```

First-run engine SHA-256 `ed076c13a4c0a7136478fe5583c35ee2a50c0260060b68afe02b0e567ae0d1cc`.
