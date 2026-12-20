"""Extractive ledger. Keep the whole sentence when presenting a narrower focus."""

import re
from collections import defaultdict
from decimal import Decimal
from unicodedata import normalize

from .parse import Record, digest

RULES = "ledger-5"
DATE = re.compile(
    r"(?<![\d$€¥])(?<!USD )(?<!CNY )(?<!RMB )(?<!EUR )(?<!人民币)(?:19|20)\d{2}(?!\d|公司|集团|研究院|大学|股份|有限公司|版|型|号)"
    r"(?:年(?:(?:1[0-2]|0?[1-9])月(?:(?:3[01]|[12]\d|0?[1-9])日)?)?"
    r"|[./-](?:1[0-2]|0?[1-9])(?!\d)(?:[./-](?:3[01]|[12]\d|0?[1-9])(?!\d))?"
    r"|(?!\s*(?:人|元|名|亿|万|个|项|%|吨|例|家|美元|million|billion|thousand|participants|employees|patents|projects)))"
    r"(?:\s*Q[1-4]|[上下]半年|第[一二三四1-4]季度)?",
    re.I,
)
DOI = re.compile(r"10\.\d{4,9}/[-._;()/:a-z0-9]+", re.I)
NUMBER = re.compile(
    r"(?P<currency>人民币|美元|欧元|RMB|CNY|USD|EUR|[$¥€])?\s{0,6}"
    r"(?P<num>[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)"
    r"\s{0,4}(?P<scale>万亿|亿|万|千|trillion\b|billion\b|million\b|thousand\b)?"
    r"\s{0,4}(?P<unit>个百分点|percentage points?\b|percent\b|%|美元|人民币|欧元|元|人|名|项|例|家|个|吨|公斤|千克|kg\b|MW\b|GW\b|km\b|employees?\b|patents?\b|participants?\b|projects?\b)?",
    re.I,
)
SCALE = {
    "千": 3,
    "万": 4,
    "亿": 8,
    "万亿": 12,
    "thousand": 3,
    "million": 6,
    "billion": 9,
    "trillion": 12,
}
UNITS = {
    "人民币": "CNY",
    "rmb": "CNY",
    "元": "CNY",
    "cny": "CNY",
    "美元": "USD",
    "usd": "USD",
    "欧元": "EUR",
    "eur": "EUR",
    "€": "EUR",
    "名": "人",
    "employees": "人",
    "employee": "人",
    "participants": "人",
    "patents": "项",
    "projects": "个",
    "percentage point": "pp",
    "percentage points": "pp",
    "个百分点": "pp",
    "percent": "%",
    "公斤": "kg",
    "千克": "kg",
}
METRICS = {
    "revenue": r"营业收入|营收|\brevenue\b",
    "profit": r"净利润|net profit",
    "patents": r"专利|patents?\b",
    "staff": r"员工|雇员|employees?|headcount",
    "projects": r"项目|projects?\b",
    "market": r"市场规模|market size",
    "sample": r"样本|受试者|participants?|sample size|\bn\s*=",
    "population": r"人口|population",
    "sales": r"销量|sales volume",
    "rate": r"增长率|growth rate",
    "date": r"成立于?|创立|founded|生效|effective date",
    "price": r"单价|price\b",
    "customers": r"客户|customers?",
    "share": r"市场份额|market share",
}
ATTR = re.compile(
    r"([\w·]{1,24}?(?:公司|集团|研究院|大学|局|部|署)|公司|管理层|作者|团队|研究人员|受访者|[\u4e00-\u9fff]{2,10})(?:公开)?(?:宣称|自称|称|表示|披露|认为|指出|预计|宣布|报告称)|\b((?-i:[A-Z][\w.-]*(?: [A-Z][\w.-]*){0,3})|the company|management|authors?)\s+(?:said|says|claims?|reported|announced|estimates?|believes?)\b(?=\s+\w|[:,，])",
    re.I,
)
REPORT = re.compile(
    r"据.{0,24}?(?:报道|消息|统计|报告|称|数据)|据悉|转述|援引|\baccording to [^,.;]{1,65}|reportedly|citing\b",
    re.I,
)
TAGS = {
    "private": r"保密|非公开|内部资料|仅供内部|confidential|not publicly|off the record",
    "forecast": r"预计|拟于|预期|计划|预测|可能|目标|有望|将于|或将|有意|forecast|projected|expects?|plans?|target|may\b|might\b|could\b|will\b",
    "opinion": r"认为|看来|应当|应该|笔者|believes?|should\b|opinion|in my view",
    "inference": r"因此|由此|推断|意味着|推测|可能导致|implies|therefore|suggests?|infer\b",
    "marketing": r"领先|首屈一指|全球第一|业界最佳|遥遥领先|world.class|industry.leading|best.in.class|unmatched",
    "research": r"研究表明|研究发现|实验|受试|样本|置信区间|研究显示|study|trial|participants?|cohort|findings",
    "quote": r"[“「\"]",
    "revision": r"修订|上调|下调|调整为|改为|更正|更新至|revis(?:ed|ion)|updated to|corrected",
    "limitation": r"局限|限制|仅限|样本|相关性|因果|未经审计|limitations?|sample|correlation|unaudited",
    "negative": r"尚未|未经|并非|未[能获达授权]|没有|不(?:含|包括|代表|是|足|到)|未实现|否认|\b(?:not|never|no|without|denied|failed)\b",
}
SCOPE = re.compile(
    r"同比|环比|年化|月度|日均|中位|加权|抽样|普查|全口径|剔除|扣非|归母|同比增长|同比下降|增长|下降|实际值|名义|实际|累计|全年|季度|上半年|下半年|人均|合并口径|不含税|含税|未经审计|已审计|全球|中国|国内|海外|北美|欧洲|城镇|农村|中位数|平均|抽样|受访|至少|超过|不足|约|已授权|申请中|独立|联合|核心|截至|已经|可能|预计|计划|在[^，,。]{1,24}(?:环境下|条件下|范围内)|仅限[^，,。]{1,18}|\b(?:yoy|qoq|nominal|real|unaudited|audited|worldwide|global|domestic|estimated|at least|about|as of|annual|quarterly|median|mean|average|cumulative|sample|per capita|granted|pending|approximately|under [^.,]{1,26}conditions)\b",
    re.I,
)
SKIP = {"private", "marketing", "opinion", "forecast", "inference"}
BREAK = re.compile(
    r'(?<=[。！？!?；;])(?=[^”」"])|(?<=[。！？!?”」])(?=\s)|(?<=\.)\s+(?=[A-Z0-9"“])|\n+'
)
FOCUS = re.compile(
    r"(?<=[，,])(?=\s*(?:其中|另有|而|同时|营收|净利润|员工|研发|累计|including\b|whereas\b|while\b))|(?<=\s)and (?=[^,.;]{0,28}\d)",
    re.I,
)


class Amount(Record):
    raw: str
    value: str
    unit: str


class Claim(Record):
    id: str
    doc: str
    index: int
    start: int
    source: str
    lead: str = ""
    focus: str
    statement: str
    subject: str
    attribution: str
    tags: list[str]
    dates: list[str]
    scope: list[str]
    amounts: list[Amount]
    metric: str
    doi: str
    support: str

    @property
    def eligible(self):
        return not SKIP.intersection(self.tags) and self.support == "literal"

    @property
    def priority(self):
        return (
            5 * bool(self.doi)
            + 3 * bool(self.amounts)
            + 2 * bool(self.metric)
            + 2 * bool(self.attribution)
            + bool(self.dates)
            + 2 * ("revision" in self.tags)
            + ("research" in self.tags)
            - 4 * ("marketing" in self.tags)
            - 3 * (len(self.source) > 450)
        )


def clean(s):
    return " ".join(normalize("NFKC", s).split()).casefold()


def doi_of(text):
    m = DOI.search(text)
    if not m:
        return ""
    value = m[0].rstrip(".,;")
    while value.endswith(")") and value.count(")") > value.count("("):
        value = value[:-1]
    return value


def amounts(s):
    text = DATE.sub(" ", DOI.sub(" ", normalize("NFKC", s)))
    result = []
    for m in NUMBER.finditer(text):
        scale = (m["scale"] or "").lower()
        unit = (m["currency"] or m["unit"] or "").lower()
        digits = m["num"].replace(",", "")
        if len(digits) > 48:
            continue
        base = UNITS.get(unit, unit)
        power = SCALE.get(scale, 0)
        if base in ("吨", "gw"):
            power += 3
            base = {"吨": "kg", "gw": "mw"}[base]
        number = Decimal(digits + "e" + str(power))
        result.append(Amount(raw=m[0].strip(), value=format(number, "f"), unit=base))
    return result


def periods(s):
    return [
        re.sub(
            r"(?<=-)0(?=\d)",
            "",
            re.sub(r"(?<=-)0(?=\d)", "", re.sub(r"\s+", "", d).strip("-")),
        )
        for d in (
            re.sub(r"[年./月]", "-", m[0]).replace("日", "")
            for m in DATE.finditer(DOI.sub(" ", s))
        )
    ]


def subject_of(s, metric):
    text = DATE.sub("", s).strip().strip()
    text = re.sub(
        r"^(?:(?:据报道|截至|据悉|根据|in\b|as of\b|for\b|[，,：:\s]))+",
        "",
        text,
        flags=re.I,
    )
    named = re.match(
        r"([\w·]{1,18}?(?:公司|集团|大学|研究院)|管理层|公司|该公司|本公司|作者|团队)",
        text,
    )
    if named and not re.search(r"称|表示|据|报道", named[1]):
        return named[1]
    population = re.search(r"population of ([A-Z][\w.-]*(?: [A-Z][\w.-]*){0,3})", text)
    if population:
        return population[1]
    if metric:
        text = re.split(METRICS[metric], text, maxsplit=1, flags=re.I)[0]
    text = re.split(
        r"(?:表示|称|宣布|预计|披露|拥有|共有|现有|累计|实现|涉及|调整为|已完成|的|为|是|[，,。:：]|\b(?:had|has|is|was|said|reported|recorded|employs|announced|claims?)\b)",
        text,
        maxsplit=1,
        flags=re.I,
    )[0].strip(" 的'’")
    text = re.sub(r"('s|’s)$", "", text)
    if (
        metric
        and text.lower() not in {"the", "a", "an", "in", "of", "its"}
        and 1 <= len(text) <= 42
        and not re.search(r"[\d|#]|其中|约|the following", text, re.I)
    ):
        return text
    named = re.match(
        r"([\w·]{1,18}(?:公司|集团|大学|研究院)|[A-Z][\w-]*(?: [A-Z][\w-]*){0,2})\b",
        text,
    )
    return (
        named[1] if named and named[1] not in {"The", "In", "A", "An", "This"} else ""
    )


def analyze(text, focus=None, *, doc="", index=0, start=0, part=0):
    focus = focus or text
    attribution = REPORT.search(text)
    speaker = ATTR.search(text)
    tags = [label for label, pattern in TAGS.items() if re.search(pattern, text, re.I)]
    if attribution:
        tags.append("reported")
    elif speaker:
        tags.append("attributed")
    doi = doi_of(text)
    if doi:
        tags.append("citation")
    metric = next(
        (key for key, rx in METRICS.items() if re.search(rx, focus, re.I)), ""
    )
    subject = subject_of(text, metric)
    if not subject and speaker:
        subject = speaker[1] or speaker[2]
    # Company identifiers such as 企业2024公司 are part of the name.
    measure_text = focus
    if (
        subject
        and re.search(r"\d", subject)
        and re.search(r"公司|集团|研究院|大学", subject)
    ):
        measure_text = focus.replace(subject, " ", 1)
    nums = amounts(measure_text)
    if nums:
        tags.append("number")
    if not tags or not set(tags) - {"quote", "negative", "limitation", "revision"}:
        tags.append("statement")
    return Claim(
        id=digest(RULES, doc, index, start, part, text, focus)[:24],
        doc=doc,
        index=index,
        start=start,
        source=text,
        focus=focus,
        statement=" ".join(text.split()),
        subject=subject,
        attribution=(attribution or speaker)[0] if attribution or speaker else "",
        tags=tags,
        dates=periods(text),
        scope=sorted(set(x[0].lower() for x in SCOPE.finditer(text))),
        amounts=nums,
        metric=metric,
        doi=doi,
        support="literal",
    )


def sentences(text):
    pos = 0
    for m in BREAK.finditer(text):
        raw = text[pos : m.start()]
        if raw.strip():
            yield pos + len(raw) - len(raw.lstrip()), raw.strip()
        pos = m.end()
    if text[pos:].strip():
        yield pos + len(text[pos:]) - len(text[pos:].lstrip()), text[pos:].strip()


def extract(document):
    claims = []
    repeated = {}
    key = document.key
    pending = ""
    for i, unit in enumerate(document.units):
        for start, text in sentences(unit.text):
            lead, pending = pending, ""
            if (
                len(text) < 100
                and text.endswith(("：", ":"))
                and (
                    ATTR.search(text)
                    or REPORT.search(text)
                    or re.search(r"保密|非公开|confidential", text, re.I)
                )
            ):
                pending = text
                continue
            if len(text) < 3 or not re.search(r"[\w]", text):
                continue
            if len(text) > 5000:
                raise ValueError("Long unbroken passage > 5000 characters / 请先分段")
            if len(text) > 1400:
                parts = [text]
            else:
                parts = [p.strip() for p in FOCUS.split(text) if p.strip()]
                if len(parts) > 8:
                    parts = [text]
            for j, focus in enumerate(parts):
                sig = (text, focus, lead)
                if sig in repeated:
                    c = repeated[sig].model_copy(
                        update={
                            "index": i,
                            "start": start,
                            "id": digest(RULES, key, i, start, j, text, focus)[:24],
                        }
                    )
                else:
                    c = analyze(text, focus, doc=key, index=i, start=start, part=j)
                    if lead:
                        c.lead = lead
                        c.statement = lead + " " + c.statement
                        context = analyze(c.statement)
                        c.attribution = context.attribution
                        c.tags = list(dict.fromkeys(c.tags + context.tags))
                        c.subject = c.subject or context.subject
                    repeated[sig] = c
                if unit.text[c.start : c.start + len(c.source)] != c.source:
                    c.support = "review"
                claims.append(c)
                if len(claims) > 15000:
                    raise ValueError("15,000 claims / 请拆分材料")
    return claims


def fidelity(source, proposed):
    """Conservative local check, never certify paraphrase via lexical overlap."""
    if (
        len(source) > 5000
        or len(proposed) > 5000
        or not source.strip()
        or not proposed.strip()
    ):
        return ["missing"]
    if " ".join(source.split()) == " ".join(proposed.split()):
        return []
    a, b = analyze(source), analyze(proposed)
    issues = []
    if a.attribution != b.attribution:
        issues.append("attribution")
    if a.subject != b.subject:
        issues.append("subject")
    if a.dates != b.dates:
        issues.append("period")
    if a.scope != b.scope or set(a.tags) != set(b.tags):
        issues.append("qualification")
    if [(x.value, x.unit) for x in a.amounts] != [(x.value, x.unit) for x in b.amounts]:
        issues.append("value")
    return issues or ["paraphrase"]


def compare(a, b, external=False):
    """Only compare a single measure. Unknown scope always requires human review."""
    if clean(a.statement) == clean(b.statement):
        return "repeat"
    if (
        not a.metric
        or a.metric != b.metric
        or not a.subject
        or clean(a.subject) != clean(b.subject)
    ):
        return ""
    if a.lead or b.lead:
        return "basis"
    if (
        a.metric == "date"
        and len(a.dates) == len(b.dates) == 1
        and not (a.amounts or b.amounts)
    ):
        if a.dates != b.dates:
            return "date_check"
        return ""
    if a.focus != a.source or b.focus != b.source:
        # Avoid comparing a sub-population or nested component as the total.
        if a.focus.startswith(("其中", "另有")) or b.focus.startswith(("其中", "另有")):
            return "basis"
    if len(a.amounts) != 1 or len(b.amounts) != 1:
        return ""
    x, y = a.amounts[0], b.amounts[0]
    if "revision" in a.tags + b.tags:
        return "revision"
    if ("forecast" in a.tags) != ("forecast" in b.tags):
        return "basis"
    if len(a.dates) == len(b.dates) == 1 and a.dates != b.dates:
        return "timeline"
    if (
        x.unit != y.unit
        or a.scope != b.scope
        or ("negative" in a.tags) != ("negative" in b.tags)
    ):
        return "basis"
    if not x.unit or not a.dates or a.dates != b.dates or len(a.dates) != 1:
        return "missing_basis"
    if clean(a.subject) in {
        "公司",
        "该公司",
        "公司目前",
        "本公司",
        "管理层",
        "company",
        "the company",
        "we",
        "it",
        "该集团",
    } and (a.doc != b.doc or external):
        return "identity"
    if SKIP.intersection(a.tags + b.tags) or "negative" in a.tags + b.tags:
        return "basis"
    if Decimal(x.value) == Decimal(y.value):
        return "aligned"
    if a.metric in {"sample", "market", "share", "rate"}:
        return (
            "conflict"
            if clean(a.focus.replace(x.raw, "#")) == clean(b.focus.replace(y.raw, "#"))
            else "basis"
        )
    return "conflict"


def findings(claims):
    """Index metric/subject. Compare with representative peers, cap fan-out per item."""
    seen, groups = {}, defaultdict(dict)
    results = []
    for c in claims:
        sig = (clean(c.statement), clean(c.focus))
        if sig in seen:
            results.append(("repeat", seen[sig], c.id))
            continue
        seen[sig] = c.id
        if not c.metric or not c.subject:
            continue
        group = groups[(clean(c.subject), c.metric)]
        key = (
            tuple(c.dates),
            tuple(c.scope),
            tuple(x.unit for x in c.amounts),
            "forecast" in c.tags,
        )
        peers = [
            group.get(key),
            group.get(("period", tuple(c.dates))),
            group.get("last"),
        ]
        done = set()
        for peer in peers:
            if peer and peer.id not in done and peer.source != c.source:
                done.add(peer.id)
                rel = compare(peer, c)
                if rel:
                    results.append((rel, peer.id, c.id))
        group[key] = group[("period", tuple(c.dates))] = group["last"] = c
    return results


def briefing(claims):
    """Purpose, main result and limitation when explicitly signalled. Extracts only."""
    roles = (
        r"本文|本研究|本报告|本次调查|旨在|探讨|聚焦|调查了|we (study|investigate|examine|analy[sz]e)|this (paper|study|report)|objective",
        r"结果显示|研究发现|调查显示|结果表明|研究表明|得出|结论|we (find|found|show)|results (show|indicate)|findings|conclusion",
        r"局限|仅限|不代表|不能推断|未经审计|尚未|limitations?|restricted to|does not imply|cannot infer|unaudited",
    )
    selected = []
    for pattern in roles:
        for c in claims:
            if c.support != "literal" or not 10 <= len(c.statement) <= 280:
                continue
            if re.search(pattern, c.statement, re.I) and not any(
                clean(c.statement) == clean(x.statement) for x in selected
            ):
                selected.append(c)
                break
    return selected
