"""Display strings for stable internal values."""

import streamlit as st


def t(zh, en):
    return en if st.session_state.get("lang") == "en" else zh


LABELS = {
    "paper": ("论文", "Research article"),
    "fulltext": ("开放正文段落", "Open text paragraphs"),
    "failed": ("失败", "Failed"),
    "not_applicable": ("不适用事实核查", "Not fact-checkable"),
    "quick": ("快速阅读", "Quick read"),
    "standard": ("标准核查", "Standard"),
    "deep": ("深度研究", "Deep research"),
    "overview": ("阅读概览", "Brief"),
    "files": ("材料", "Documents"),
    "claims": ("陈述与证据", "Claims & evidence"),
    "issues": ("对照与跟进", "Compare & review"),
    "tools": ("AI 精读", "AI reading"),
    "export": ("管理与导出", "Manage & export"),
    "open": ("未复核", "Unreviewed"),
    "reviewed": ("已复核", "Reviewed"),
    "follow_up": ("需跟进", "Follow up"),
    "forecast": ("预测或计划", "Forecast / plan"),
    "attributed": ("当事方陈述", "Attributed statement"),
    "reported": ("转述", "Reported"),
    "research": ("研究结论或方法", "Research / methods"),
    "marketing": ("宣传表述", "Promotional"),
    "negative": ("含否定", "Negation"),
    "private": ("非公开", "Non-public"),
    "opinion": ("观点", "Opinion"),
    "inference": ("推论", "Inference"),
    "citation": ("文献引用", "Citation"),
    "limitation": ("研究范围", "Scope / limitation"),
    "quote": ("引语", "Quotation"),
    "number": ("数值", "Numeric"),
    "statement": ("一般陈述", "Statement"),
    "revision": ("版本调整", "Revision"),
    "finding": ("结论", "Finding"),
    "context": ("背景", "Context"),
    "method": ("方法", "Method"),
    "all": ("全部", "All"),
    "timeline": ("时间不同，先核对统计期", "Different periods"),
    "basis": ("单位、口径或条件不同", "Different basis or units"),
    "identity": ("主体指代待确认", "Resolve entity"),
    "conflict": ("同口径数值疑点", "Possible numeric conflict"),
    "date_check": ("事件日期待核", "Check event dates"),
    "repeat": ("重复表述，不重复计数", "Repeated wording"),
    "missing_basis": ("缺时间或单位", "Missing period or unit"),
    "aligned": ("换算后数值一致", "Equivalent amounts"),
    "unchecked": ("未进行外部核查", "Not checked externally"),
    "done": ("已检索", "Searched"),
    "unavailable": ("服务不可用，未核查", "Service unavailable · unchecked"),
    "rate_limit": ("触发限流，未完成", "Rate limited · incomplete"),
    "invalid": ("返回格式或引用无效", "Invalid output or references"),
    "disputed": ("来源说法冲突", "Conflicting accounts"),
    "partial": (
        "有一致表述，独立性未证实",
        "Consistent wording · independence unknown",
    ),
    "not_found": ("未找到相关公开资料", "No public results found"),
    "counter": ("存在数值相反的证据线索", "Potential numeric counterevidence"),
    "no_access": ("未取得正文", "No page text available"),
    "metadata": ("文献登记信息", "Bibliographic record"),
    "insufficient": ("证据不足", "Insufficient evidence"),
    "unknown": ("无法确定", "Unknown"),
    "page": ("网页正文提取", "Extracted web text"),
    "discovery": ("仅发现链接，无正文", "Discovery only · no text"),
    "intro": ("仅百科导言", "Encyclopedia lead only"),
    "abstract": ("仅论文摘要", "Abstract only"),
    "limited": ("仅供定位，需核全文", "Lead only · check full work"),
    "related": ("主题相关", "Related subject"),
    "restates": ("重复原说法", "Repeats statement"),
    "consistent": ("可比数值一致", "Consistent measure"),
    "compare_values": ("上下文有别，需核对数值", "Compare figures in context"),
    "registry": ("登记平台", "Registry"),
    "secondary": ("二手材料线索", "Secondary source"),
    "release": ("疑似新闻稿或自述", "Possible press release"),
    "government": ("政府域名", "Government domain"),
    "same_host": ("同一域名", "Same host"),
    "shared_reference": ("同一引用线索", "Possible common reference"),
    "reuse": ("疑似转载", "Likely text reuse"),
    "cycle": ("疑似相互引用", "Possible circular citation"),
    "subject": ("主体改变", "Entity changed"),
    "attribution": ("归属改变", "Attribution changed"),
    "period": ("时间变化", "Period changed"),
    "qualification": ("限定或语气变化", "Qualification changed"),
    "value": ("数值或单位变化", "Value / unit changed"),
    "paraphrase": ("非逐字摘录，需人工确认语义", "Paraphrase · verify meaning"),
    "missing": ("缺少原文或超出长度", "Missing or oversized text"),
    "priority": ("重要性", "Priority"),
    "original": ("原文顺序", "Document order"),
    "latest": ("最近检索", "Last search"),
    "cached": ("已复用", "Reused"),
    "added": ("已添加", "Added"),
}


def label(code):
    return t(*LABELS[code]) if code in LABELS else code


def action(c):
    if "private" in c.tags:
        return t(
            "仅向获授权的材料提供者核对。",
            "Check privately with the authorized source.",
        )
    if c.doi:
        return t(
            "比对题名、作者和年份，再检查原研究的样本、限制与更正。",
            "Match title, author and year, then inspect study limits, sample and corrections.",
        )
    if "forecast" in c.tags:
        return t(
            "查找最新修订、假设与实际结果，区分计划和执行。",
            "Compare assumptions, revisions and actual outcomes.",
        )
    if "opinion" in c.tags or "marketing" in c.tags or "inference" in c.tags:
        return t(
            "追溯判断依据，单独核查其中可测量的前提。",
            "Trace the reasoning and check measurable premises separately.",
        )
    if c.metric == "patents":
        return t(
            "索取登记号，分别查申请人、共同权利人和授权状态。",
            "Check registration numbers, co-owners and grant status separately.",
        )
    if "research" in c.tags:
        return t(
            "查原论文的方法、样本及外推范围。",
            "Inspect the original methods, sample and scope.",
        )
    if c.amounts:
        return t(
            "找到原始数据表，核对主体、期间、单位和分母。",
            "Compare entity, dates, units and denominator against the original table.",
        )
    return t(
        "找到首发材料，检查原话和上下文。",
        "Locate the earliest source and check the surrounding passage.",
    )


def formatter():
    # Bind the selected locale once, including when Streamlit serializes widget state.
    labels = {code: t(*pair) for code, pair in LABELS.items()}
    return lambda code: labels.get(code, code)
