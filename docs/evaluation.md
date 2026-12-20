# Can Trace flag a misleading rewrite?

Trace flagged **21 of 52** misleading rewrites in the latest held-out comparison. The previous release flagged 18. All three extra detections came from synthetic material. On passages taken from public documents both versions caught **4 of 20**. For a consequential draft, use **Every sentence** and check the source even where there is no highlight.

## Same inputs, two releases

Each group pairs one acceptable and one deliberately misleading rewrite with the same source. Two separate AI agents prepared the final sets without seeing the matching code or earlier labels. Matching rules were frozen before opening these sets. The estimate covers 52 paired groups, comprising 104 short Chinese and English rewrites.

| Final set | Previous detections | Current detections | Previous false alarms | Current false alarms |
| --- | ---: | ---: | ---: | ---: |
| [Synthetic passages](../reviewer/challenge.json) | 14/32 | 17/32 | 2/32 | 3/32 |
| [Public excerpts with source links](../reviewer/validation.json) | 4/20 | 4/20 | 2/20 | 2/20 |
| Combined | 18/52 | 21/52 | 4/52 | 5/52 |

Recall, the share of misleading rewrites flagged, went from 34.6% to 40.4%. Precision, the share of flags attached to misleading rewrites, went from 18/22 (81.8%) to 21/26 (80.8%). The current release missed 31 misleading rewrites. Thirty retrieved a passage without a warning and one had no match. All 52 acceptable rewrites retrieved a passage.

The public passages are short published excerpts. Their paired rewrites and labels were generated for this exercise. There was no human adjudication. The balanced sample, shared passages and small counts limit generalization. These numbers cannot estimate reliability on a long document, the prevalence of errors in user drafts, PDF extraction quality or the truth of an underlying source. This test covers only the browser reviewer.

## Inspect the failure modes

In [validation.json](../reviewer/validation.json), each case points to a reference with a URL and an excerpt. The examples illustrate why reviewing the retrieved passage matters.

| ID | What changed | Current result |
| --- | --- | --- |
| V03a | A percentage-point change became relative growth. | Flagged |
| V01b | A year-over-year increment was given as the annual total. | Missed |
| V04a | Berths in existence at year end became newly built berths. | Missed |
| V10b | A paraphrase retained the forecast in different words. | False alarm |

## How the test works

[The evaluator](../reviewer/evaluate.mjs) supplies only the draft, source names and text, and interface language. IDs, categories, links and expected labels stay outside the engine. Any issue counts as `review`. Without an issue, a retrieved passage counts as `clean` and no passage counts as `unmatched`. A miss includes both quiet and unmatched misleading cases. Each returned quotation must appear verbatim on the declared source line. Draft character offsets and coverage are checked as well. A flag for the wrong reason can still count as a detection. The test does not grade explanation quality or whether the best possible passage was retrieved.

## Development history

The repository contains 500 cases in six sets. Keep the 396 development and regression cases separate from the 104 final cases.

- The [original development set](../reviewer/dev.json) has 132 examples. The [old holdout](../reviewer/heldout.json) has 144. On first use, the earlier release flagged 34/64 misleading cases in that holdout. See [the original report](https://github.com/likenneth2378/investment-research-ai/blob/13ff92df7cae2226c6ef4d3eed2330c0129de2af/docs/evaluation.md). Both sets then informed revisions. All 276 now match their labels.
- A second development round used [96 synthetic rewrites](../reviewer/fresh-synthetic.json) and [24 rewrites of public excerpts](../reviewer/fresh-public.json). Before tuning on them, an intermediate prototype detected 30/60 with 9 false alarms, compared with the previous release's 27/60 and 7. The intermediate build was exploratory and is not released. After tuning, the current engine detects 54/60 with no false alarms on those same inputs.
- The final two sets above were reserved for a single comparison. Once reviewed, they become regression tests for future development. New performance claims will require fresh cases.

## Reproduce

Use Node.js 20 or newer from the repository root. Add `--json` to a run to inspect per-case warnings, locations and language breakdowns. The automated tests validate every set offline.

```bash
node --test reviewer/*.test.mjs
node reviewer/evaluate.mjs challenge
node reviewer/evaluate.mjs validation
cat reviewer/engine.mjs reviewer/bindings.mjs reviewer/semantics.mjs | sha256sum
# 89de55f3d66e98615f9d81099fe3515fa09820079639644da4156eda9479e5b4
```

Compare the previous release using the same evaluator and inputs in a full Git clone.

```bash
prior=$(mktemp -d)
git show 13ff92df7cae2226c6ef4d3eed2330c0129de2af:reviewer/engine.mjs > "$prior/engine.mjs"
cp reviewer/evaluate.mjs reviewer/challenge.json reviewer/validation.json "$prior/"
node "$prior/evaluate.mjs" challenge
node "$prior/evaluate.mjs" validation
```
