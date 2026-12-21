# What can Trace catch?

**浏览器规则能指出三个创作平台示例的改写问题，但在 34 组新题上，新旧规则都只检出 7 条，另有 7 条误报。** 单独做的模型盲审能发现更多问题，补充上下文后仍有 9 条无法判断。试验使用独立的 AI 审稿会话，尚未用实际服务商账号做对照。不能据此推断线上准确率。

[Try the three examples](https://trace-evidence-reader.likenn2378.chatgpt.site/?example=creator) · [Inspect the test cases](../reviewer/trial/) · [Earlier evaluation](https://github.com/likenneth2378/investment-research-ai/blob/5b344aba207648de99b237e20745105ab343afde/docs/evaluation.md)

## Missed errors with the right quote

**在 27 条漏报里，24 条的第一条引文已经命中了指定原句。** 这些句子没有被标黄，编辑仍有必要核对其中的关键数据。

例如[漫画收藏案例 C10](../reviewer/trial/content.json#L146-L161)，同一位读者取消收藏再收藏也会多算一次。两种写法都找到了这句原文，都没有触发提醒。

| 编辑看到的写法 | 需要复核吗？ |
| --- | --- |
| 三月共收到 2,800 次收藏，重复操作也计算在内。 | 与材料相符。 |
| 三月共有 2,800 名不同的读者收藏了这部作品。 | 需要。统计的是操作次数，无法由此得到去重人数。 |

| 改写来源 | 误导改写 | 被规则提示 | 漏报 | 漏报中首条引文命中目标行 |
| --- | ---: | ---: | ---: | ---: |
| 虚构内容平台 | 24 | 5 | 19 | 16 |
| 公开报告 | 10 | 2 | 8 | 8 |
| 合计 | 34 | 7 | 27 | 24 |

另有 34 条忠实改写，其中 7 条被误报。上表只看误导改写。24/27 描述的是漏报里的引文位置，无法衡量审稿准确率。对应的产品选择是允许编辑切换到「逐句核对」，即使没被提醒，也能查看原文。引文选错时还可以手动更换。

**24 of 27 missed errors had the target line ranked first.** In C10, repeat bookmarks count as additional actions. The rules flagged neither the action count nor an unsupported claim about unique readers. The result measures where the evidence appeared in missed cases, not the quality of a user's final decision.

<details>
<summary>复算 24/27 并列出题号 · Reproduce the breakdown</summary>

在仓库根目录使用 Node.js 运行下列命令。只读取固定样本并运行浏览器规则，无需 API 密钥。

```bash
node reviewer/trial/run.mjs | node -e '
const rows = JSON.parse(require("node:fs").readFileSync(0, "utf8"))
for (const split of ["creator", "report", "all"]) {
  const subset = rows.filter(r => split === "all" || r.split === split)
  const missed = subset.filter(r => r.expected === "review" && !r.issues.length)
  const matched = missed.filter(r => r.first === r.target)
  console.log(split, matched.length + "/" + missed.length, matched.map(r => r.id).join(" "))
}
'
```

输出的三组计数依次为 `creator 16/19`、`report 8/8`、`all 24/27`。运行脚本和核对样本见 [run.mjs](../reviewer/trial/run.mjs)、[content.json](../reviewer/trial/content.json) 和 [cases.json](../reviewer/trial/cases.json)。

</details>

## Passage retrieval

**新一轮只测能否找到目标原文。** 在 20 条新编的双文件题中，首条引文命中 11 条，合计原有自动引文命中 12 条。「查找原文」显示的前五条候选包含 17 条目标原句。用户能否选对、改写是否忠实，仍要单独评估。

[Inspect the new cases](../reviewer/trial/retrieval.json) · [Scoring code](../reviewer/trial/retrieval.mjs) · [Search UI](trace-find.jpg)

| Drafts | First automatic quote | Any automatic quote | First two suggestions | Up to five suggestions |
| --- | ---: | ---: | ---: | ---: |
| 20 new, two fictional sources each | 11 | 12 | 15 | 17 |
| 48 previous creator rewrites | 38 | 38 | 48 | 48 |
| 20 previous report rewrites | 18 | 18 | 18 | 18 |
| All 88 | 67 | 68 | 81 | 83 |

We fixed the suggestion order before reading the 20 new cases. A separate AI author prepared 12 Chinese and 8 English cases without the engine or earlier labels. The two older sets were already known. Each case identifies a target file and line. The retriever sees the draft and documents only. A hit requires the designated source and line, and every candidate must reproduce the exact span. Other lines may also be relevant. There was no independent human validation.

The first two suggestions use the existing lexical ranking. We then add the following and preceding sentences of the first match when adjacent, fill remaining slots with other ranked passages, and remove duplicates. Candidates may offer context only. Across the 88 drafts, 15 target lines absent from the automatic evidence became available in suggestions. This measures availability after opening the picker. It does not measure human choices or improve the original automatic flags.

**Remaining misses** were R01, R02, R07, L04.2 and L05.2. In R01, “晚上九点半” and “21时30分” refer to the same time, but the schedule and event listing serve different purposes. Searching for “周五” in the schedule finds the correct passage. Manual search is excluded from the table.

Run `node reviewer/trial/retrieval.mjs` from the repository root to inspect the counts and all missed IDs. The original 568 automatic outputs were unchanged when this feature was added. The following sections document the [earlier evaluation at its original revision](https://github.com/likenneth2378/investment-research-ai/blob/07ce2ce5f55aa0687aebd56ea3cc700af64e45da/docs/evaluation.md).

## 1. Can the browser generalize beyond the examples?

The creator demo illustrates how a year-end total becomes new signings, an option becomes a requirement, and intent becomes action. Those three questions were known during development. We kept them out of the comparison below.

The new evaluation pairs two rewrites per source claim, one faithful and one deliberately misleading. Independent AI authors prepared 24 [fictional content-platform cases](../reviewer/trial/content.json) in Chinese and English and 10 [cases](../reviewer/trial/cases.json) from a [U.S. Census Bureau report](../reviewer/trial/provenance.md). Each report rewrite was matched against **all 133 prepared lines of prose** from the same report. Tables, graphics, layout and PDF parsing were outside this test. All 68 drafts are single sentences.

| Fresh inputs | Target line ranked first | Previous rules, hits | Current rules, hits | False alarms, each release |
| --- | ---: | ---: | ---: | ---: |
| Creator cases | 38/48 | 5/24 | 5/24 | 5/24 |
| One report | 18/20 | 2/10 | 2/10 | 2/10 |
| Total | 56/68 | 7/34 | 7/34 | 7/34 |

The engine received only text, a generic filename and language. It saw neither labels nor target lines. The two releases produced identical trial rows. Only **4 of the 7** flagged problem sentences had the designated line first. Some other lines may be relevant too. Exact line agreement measures retrieval separately from detecting a problem. It cannot establish that the explanation is sound.

For example, C01 distinguishes people granted access in June from accounts that still had access at month-end. An unchanged number can belong to a different population. Use **Every sentence** when an unflagged change would matter.

## 2. Does reading the passage help?

We fixed the browser ranking and [comparison prompt](../reviewer/semantic-prompt.txt) before examining the new labels. Four separate, label-blind AI reviewer sessions each received 17 shuffled tasks. Paired rewrites went to different sessions. Each task contained only an opaque ID, language, draft and first retrieved sentence. No rules, reference answers, target line numbers or web lookup were supplied. This was a grouped pilot within one model family. **No commercial API endpoint was benchmarked.** The local app uses a manually selected passage and a separate Python sentence splitter. The pilot used the browser retriever.

| Method on the same 68 drafts | Hits / 34 | False alarms / 34 | Insufficient context / 68 | Hits with target ranked first |
| --- | ---: | ---: | ---: | ---: |
| Browser rules | 7 | 7 | — | 4 |
| AI pilot, first sentence | 30 | 0 | 19 | 28 |
| AI pilot, selective follow-up | 31 | 0 | 9 | 28 |
| Either rules or follow-up flags, exploratory | 33 | 7 | — | 28 |

A hit means a flagged misleading sentence. A false alarm means a flagged faithful sentence. Rules flag any issue. For AI only `overstated` and `contradicted` trigger a flag. A reply of `insufficient` counts as an abstention and a miss on a misleading draft. An abstention on a faithful draft is still unresolved. No row was dropped. Both quoted spans and the task ID are checked on replay. Correctly copying a phrase cannot prove the reasoning.

- The first pass found 21/24 creator problems and 9/10 report problems. Two flagged creator cases, C15 and C19, retrieved a survey question in place of the designated supporting line. A flag can be right for an incomplete reason.
- After observing 19 abstentions, two new blind sessions re-read only those cases with up to one sentence on each side of the retrieved line. This was an exploratory follow-up. Nine faithful drafts received support, C04 changed to contradicted, and 6 faithful and 3 misleading drafts remained unresolved. This trial used **68 + 19** judgments. The app never triggers a follow-up on its own.
- Combining alerts added C24 and L05, where the rule fired on a different line for a different reason. The count increased without adding a hit anchored to the target first line. Trace keeps the model opinion separate from human decisions and external verification.

The sources, rewrites and reviewers share AI-assisted preparation. Only one report was real, and its candidate drafts were generated. There is no human adjudication or representative error prevalence. Zero observed false alarms in the pilot does not establish a zero false-positive rate. The next check is [observed use with human editors](usability.md) plus a new, independently labeled set before any product accuracy claim.

## 3. What changed on known cases?

All 500 older cases are now development or regression material. On the previous 104-case comparison, 30 of 31 misses had some text retrieved. In the public subset all 16 misses had the exact source excerpt. But in T034 a matching March 10 came from the old notice even though the draft explicitly mentioned a revision to the deadline. The new ranking prefers the revised notice in this case. A relevant quote can still be the wrong version.

| Regression set | Previous hits | Current hits | False alarms, each release |
| --- | ---: | ---: | ---: |
| [Synthetic](../reviewer/challenge.json) | 17/32 | 18/32 | 3/32 |
| [Public excerpts](../reviewer/validation.json) | 4/20 | 8/20 | 2/20 |
| Combined | 21/52 | 26/52 | 5/52 |

These results informed development. They cannot measure performance on unseen data. The new 68 are now public too. Reserve new cases for the next evaluation.

## Reproduce offline

Run from the repository root with Node.js and the project's Python environment. The replay reconstructs literal quotes from character offsets and checks the [saved first pass](../reviewer/trial/pilot.json) and [follow-up](../reviewer/trial/adjacent.json). It reproduces scoring, without generating fresh model judgments.

```bash
python -m reviewer.trial.report
node reviewer/evaluate.mjs challenge
node reviewer/evaluate.mjs validation
node --test reviewer/*.test.mjs
python -m pytest -q tests/test_trial.py tests/test_semantic.py
```

Compare the browser outputs byte for byte in a full Git clone.

```bash
prior=$(mktemp -d)
base=5b344aba207648de99b237e20745105ab343afde
for part in engine bindings semantics; do
  git show "$base:reviewer/$part.mjs" > "$prior/$part.mjs"
done
node reviewer/trial/run.mjs "$prior/engine.mjs" > "$prior/previous.json"
node reviewer/trial/run.mjs > "$prior/current.json"
cmp "$prior/previous.json" "$prior/current.json"
```

The engine, bindings and semantics files concatenated in that order had SHA-256 `88a7c99eaac695e4e9ae8f3d2bcefbae98378aa0938ed36867a6d6c9015472a0` at freeze. Extending the display highlight from 截至年 to 截至年底 changed that digest to `c46675436495fec69a01b149ca7aa610bef4f81e0343b7b9321b05e5f1285892`. All six previous evaluation JSON outputs and the 68 new trial rows were byte-identical before and after this display fix.

### Optional provider experiment

`python -m reviewer.trial.report --help` describes the opt-in live run. It requires `--live`, `--model`, an explicit `--max-calls` and a key entered at the prompt. Only the fixed trial text is submitted. Each call may be billed. A cap of 1 is a connectivity test and deliberately exits with no full-set score. A complete run can require 68–136 requests. It stops on an invalid or failed reply. Record the provider, exact model revision, date, usage, failures and cost separately. The pilot above cannot predict those measurements.
