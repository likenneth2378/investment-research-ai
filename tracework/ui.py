"""Streamlit adapter. Changes are explicit. Never cache private data globally."""

import os
import sqlite3
import time
from collections import Counter
from datetime import UTC, datetime
from html import escape
from pathlib import Path

import streamlit as st

from . import ai, editor, search, semantic
from .claims import briefing, clean, fidelity
from .labels import action, formatter, label, t
from .parse import FORMATS, digest
from .workspace import Project, Review, Stale, Store, location, restore

S = st.session_state
PAGES = ("overview", "files", "claims", "issues", "tools", "export")
ATTENTION = {"conflict", "date_check", "identity", "basis", "missing_basis"}


def auth():
    mode = os.getenv("TRACE_STORAGE", "session")
    if mode == "local" and st.get_option("server.address") == "127.0.0.1":
        return Store("local", location(), keep_days=0), "local"
    if mode == "oidc":
        if not getattr(st.user, "is_logged_in", False):
            st.title("Trace")
            if st.button("登录 / Sign in"):
                st.login()
            st.stop()
        user = st.user.to_dict()
        if (
            not user.get("sub")
            or not user.get("iss")
            or float(user.get("exp", 0)) <= time.time()
        ):
            st.error("登录缺少身份声明或已过期 / Missing claims or expired login")
            if st.button("退出 / Sign out"):
                st.logout()
            st.stop()
        owner = digest(user["iss"], user["sub"])
        if S.get("_identity") != owner:
            S.clear()
            S["_identity"] = owner
        if st.sidebar.button("退出 / Sign out"):
            S.clear()
            st.logout()
        return Store(owner, location(), keep_days=30), "oidc"
    if mode != "session":
        st.error("Unsafe or invalid TRACE_STORAGE / 存储配置错误")
        st.stop()
    if "_guest" not in S:
        S["_guest"] = Store("guest")
    return S["_guest"], mode


def route(page, claim=None):
    S["page"] = page
    if claim:
        S["focus"] = claim
        S["reset_filters"] = True
    st.rerun()


def switch(pid, page="overview"):
    st.query_params["project"] = pid
    for k in ("focus", "project_picker", "read_config", "active_pid", "_semantic_last"):
        S.pop(k, None)
    S["page"] = page
    st.rerun()


def start_sample(investment=False):
    if investment:
        p = Project(name=t("示例 · 星云能源", "Sample · Nebula Energy"), sample=True)
        for path in sorted((Path(__file__).parents[1] / "examples").glob("*.txt")):
            p.add(path.name, path.read_bytes())
    else:
        p = Project(
            name=t("示例 · 阅读习惯调查", "Sample · Reading habits"), sample=True
        )
        for name, zh, en in [
            (
                "survey.md",
                "春林研究院2025年样本为1200人。\n研究发现，受访者中有38%每周阅读电子书。\n本次调查仅限城市居民，不代表全国人口。",
                "Linden Institute sample size in 2025 was 1200 participants.\nThe study found that 38% of respondents read an e-book every week.\nThe sample was restricted to urban residents.",
            ),
            (
                "press.txt",
                "春林研究院2025年样本为1500人。\n据报道，受访者中有38%每周阅读电子书。\n作者认为，电子书可能成为首选阅读方式。",
                "Linden Institute sample size in 2025 was 1500 participants.\nReportedly, 38% of respondents read an e-book every week.\nThe author believes that e-books may become the first choice.",
            ),
        ]:
            p.add(name, t(zh, en).encode())
    return p


def sidebar(store, mode):
    listing = store.listing()
    names = {pid: name for pid, name, _, _ in listing}
    with st.sidebar:
        st.markdown("### Trace　/　溯证")
        st.selectbox(
            "Language / 语言",
            ["zh-CN", "en"],
            format_func=lambda x: "中文" if x == "zh-CN" else "English",
            key="lang",
            label_visibility="collapsed",
        )
        if mode == "session":
            st.caption(
                t(
                    "访客会话 · 刷新前请导出。用 python run_local.py 可在本机保存。",
                    "Guest session · export before refresh. Run python run_local.py to save locally.",
                )
            )
        elif mode == "oidc":
            st.caption(
                t("个人空间 · 30 天未更新后清理", "Private · 30 days since last edit")
            )
        else:
            st.caption(t("本机空间 · 自动保存", "Local workspace · autosaved"))
        pid = st.query_params.get("project")
        if names:
            if pid not in names:
                pid = listing[0][0]
                st.query_params["project"] = pid
            selected = st.selectbox(
                t("项目", "Project"),
                list(names),
                index=list(names).index(pid),
                format_func=lambda x: names[x] + " · " + x[:4],
                key="project_picker",
            )
            if selected != pid:
                switch(selected)
        else:
            pid = None
        with st.expander(t("新建或导入", "New or import"), expanded=not pid):
            with st.form("new", clear_on_submit=True):
                name = st.text_input(t("项目名称", "Project name"), max_chars=100)
                if (
                    st.form_submit_button(t("新建项目", "Create project"))
                    and name.strip()
                ):
                    switch(store.create(Project(name=name.strip())), "files")
            uploaded = st.file_uploader(
                t("恢复 Trace 备份", "Restore Trace backup"), type=["json"]
            )
            if uploaded and st.button(t("导入为副本", "Import as copy")):
                try:
                    restored = restore(uploaded.getvalue())
                    switch(store.create(restored))
                except (ValueError, TypeError, OverflowError):
                    st.error(
                        t(
                            "无效、过大或版本不兼容。",
                            "Invalid, oversized or incompatible backup.",
                        )
                    )
        if st.button(t("阅读调查示例", "Reading survey sample"), width="stretch"):
            switch(store.create(start_sample()))
        if st.button(t("投资研究示例", "Investment sample"), width="stretch"):
            switch(store.create(start_sample(True)))
        st.divider()
        if st.button(
            t("经典投资研究工作台 ↗", "Classic investment workspace ↗"), width="stretch"
        ):
            S["classic"] = True
            st.rerun()
        st.caption(
            t(
                "经典版保留 Matrix、图表补读与尽调 PDF，仅当前会话。",
                "Matrix, optional vision and diligence PDF · session only.",
            )
        )
    return pid


def ingestion(p, save, pid):
    st.subheader(t("添加材料", "Add documents"))
    st.caption(
        t(
            "文档只在运行应用的服务器解析。每份最多 25 MB。扫描件请先 OCR。图表、图片、页眉和复杂表格需对照原件。",
            "Parsed on the app host. 25 MB per file. OCR scans first. Check images, headers, charts and complex tables manually.",
        )
    )
    key = pid + str(S.get("ingest_count", 0))
    with st.form("add" + key, clear_on_submit=False):
        files = st.file_uploader(
            t("选择文件", "Choose files"),
            type=list(FORMATS),
            accept_multiple_files=True,
        )
        text = st.text_area(
            t("或粘贴原文", "Or paste source text"), height=120, max_chars=2_000_000
        )
        name = st.text_input(
            t("粘贴内容的标题", "Pasted document title"),
            value=t("笔记", "Notes"),
            max_chars=180,
        )
        go = st.form_submit_button(t("解析并阅读", "Analyze documents"), type="primary")
    if go:
        uploads = [(x.name, x) for x in files]
        if text.strip():
            uploads.append(((name.strip() or "Notes") + ".txt", text.encode()))
        if not uploads:
            st.info(t("请先添加文件或原文。", "Choose a file or paste text."))
            return
        if len(uploads) > 50:
            st.error(t("每批最多 50 份。", "At most 50 files per batch."))
            return
        start = time.perf_counter()
        progress = st.empty()
        lines = []
        for i, (filename, raw) in enumerate(uploads, 1):
            progress.text(f"{i}/{len(uploads)} · {filename}")
            try:
                data = raw if isinstance(raw, bytes) else raw.getvalue()
                status = p.add(
                    filename,
                    data,
                    lambda n, total, i=i, filename=filename: progress.text(
                        f"{i}/{len(uploads)} · {filename} · {n}/{total}"
                    ),
                )
            except Exception as exc:
                reason = (
                    str(exc)
                    if type(exc) is ValueError
                    and str(exc)
                    in (
                        "25 MB",
                        "Office archive limit",
                        "encrypted or >1500 pages",
                        "text limit or binary",
                        "no text / 无文字层，请先 OCR",
                        "Long unbroken passage > 5000 characters / 请先分段",
                        "50 files",
                        "claim limit",
                        "project too large",
                        "15,000 claims / 请拆分材料",
                    )
                    else type(exc).__name__
                )
                p.errors = [
                    err for err in p.errors if not err.startswith(filename + " · ")
                ] + [filename + " · " + reason]
                status = "failed"
            else:
                p.errors = [
                    err for err in p.errors if not err.startswith(filename + " · ")
                ]
            save()
            lines.append(f"{filename} · {label(status)}")
            progress.text(
                f"{i}/{len(uploads)} · {len(p.claims)} {t('条陈述', 'claims')} · {time.perf_counter() - start:.2f}s"
            )
            if status == "added" and p.docs[-1].units:
                st.text(p.docs[-1].units[0].text[:160])
        S["ingest_count"] = S.get("ingest_count", 0) + 1
        S["receipt"] = (
            f"{len(uploads)} {t('份材料', 'files')} · {time.perf_counter() - start:.2f}s\n"
            + "\n".join(lines)
        )
        route("overview" if p.docs else "files")


def documents(w):
    p = w.p
    ingestion(p, w.save, w.pid)
    if p.docs:
        st.divider()
        d = st.selectbox(
            t("已解析的材料", "Parsed documents"),
            p.docs,
            format_func=lambda d: d.name + " · " + d.sha[:7],
        )
        st.caption(
            f"{len(d.units)} {t('个有文字的单元', 'text units')} · {d.parser} · SHA-256 {d.sha}"
        )
        if sum(doc.sha == d.sha for doc in p.docs) > 1:
            st.caption(
                t(
                    "同一内容有多个来源名，不构成独立佐证。",
                    "Same bytes under different names. Count once.",
                )
            )
        if d.notices:
            st.text("\n".join(d.notices))
        n = st.number_input(
            t("查看单元", "Inspect unit"), 1, len(d.units), 1, key="unit" + d.key
        )
        st.caption(d.units[n - 1].loc)
        st.text(d.units[n - 1].text)
        if st.checkbox(
            t(
                "同时删除此文件的备注和检索记录",
                "Remove notes and searches for this file",
            ),
            key="rm" + d.key,
        ):
            if st.button(t("删除材料", "Delete document")):
                p.remove(d.key)
                S.pop("_semantic_last", None)
                w.save()
                st.rerun()


class View:
    def __init__(self, store, pid):
        self.store, self.pid = store, pid
        self.p, self.rev = store.get(pid)
        self.docs = {d.key: d for d in self.p.docs}
        self.claims = {c.id: c for c in self.p.claims}
        self.numbers = {cid: n for n, cid in enumerate(self.claims, 1)}
        self.flagged = {
            x for kind, a, b in self.p.pairs if kind in ATTENTION for x in (a, b)
        }
        self.picks = {}
        config = (pid, *self.p.read_config) if self.p.read_config else None
        if config and config[0] == pid and config[3:] == (self.p.mode, S.lang):
            for key, _, _ in ai.plan(self.p.claims, *config[1:], cached=self.p.batches):
                item = self.p.batches.get(key)
                if item and item.state == "done":
                    self.picks.update({x.id: x for x in item.picks})

    def save(self):
        self.rev = self.store.put(self.pid, self.rev, self.p)

    def ref(self, c):
        d = self.docs[c.doc]
        return f"{self.numbers[c.id]:03}   {d.name} · {d.units[c.index].loc}"

    def priority(self, c):
        return 10 * (c.id in self.picks) + 5 * (c.id in self.flagged) + c.priority

    def review(self, c):
        return self.p.reviews.get(c.id, Review())

    def status(self, c):
        check = self.p.checks.get(c.id)
        if check:
            return check.verdict if check.state == "done" else check.state
        if "private" in c.tags:
            return "private"
        if not c.eligible:
            return "not_applicable"
        return "unchecked"

    def row(self, c, key):
        with st.container(border=True):
            st.text(
                c.statement if len(c.statement) <= 360 else c.statement[:355] + " […]"
            )
            with st.container(horizontal=True, vertical_alignment="center"):
                if st.button(t("查看证据", "Inspect"), key=key + c.id, type="tertiary"):
                    route("claims", c.id)
                st.text(self.ref(c) + "  ·  " + label(self.status(c)))


def offline_editor(w, mode):
    with st.expander(t("用项目材料审稿", "Review a draft against project sources")):
        if mode != "local":
            st.caption(
                t(
                    "仅本机工作空间支持预载材料。请用 python run_local.py 启动。",
                    "Preloading sources requires a local workspace. Start with python run_local.py.",
                )
            )
            return
        st.caption(
            t(
                "只选参考材料，待审稿件稍后粘贴。最多 10 份，合计 6 万个 UTF-16 代码单元。只使用已解析文字，不含图片。",
                "Choose sources only. Paste the draft later. Up to 10 files and 60,000 UTF-16 units total. Extracted text only, no images.",
            )
        )
        selected = st.multiselect(
            t("参考材料", "Reference documents"),
            list(w.docs),
            format_func=lambda key: w.docs[key].name + " · " + w.docs[key].sha[:7],
            max_selections=editor.MAX_FILES,
            key="editor_sources_" + w.pid,
        )
        if not selected:
            return
        docs = [w.docs[key] for key in selected]
        if any(d.notices for d in docs):
            st.warning(
                t(
                    "所选材料有解析提示，请先在材料页核对原件。",
                    "Check the parsing notices in Documents against the originals.",
                )
            )
        try:
            data = editor.build_editor(docs, t("zh", "en"))
        except editor.EditorUnavailable:
            st.error(
                t(
                    "审稿器缺失或版本不兼容。请恢复仓库根目录的 Trace.html。",
                    "Missing or incompatible editor. Restore Trace.html in the repository root.",
                )
            )
            return
        except ValueError:
            st.warning(
                t(
                    "所选文字超出上限、为空或无法编码。请减少材料或检查原件，未导出任何内容。",
                    "Text is too long, empty or invalid. Select fewer sources or check the originals. Nothing was exported.",
                )
            )
            return
        st.caption(
            t(
                "用浏览器在本机打开。下载的 HTML 含所选材料明文，请勿公开分享。",
                "Open locally in your browser. This HTML contains the selected text in plaintext. Do not share it publicly.",
            )
        )
        st.download_button(
            t("下载离线审稿器", "Download offline editor"),
            data,
            "Trace-private.html",
            "application/octet-stream",
            on_click="ignore",
        )


def overview(w):
    p = w.p
    if not p.claims:
        st.info(
            t(
                "暂无可读陈述，请检查材料文字层。",
                "No claims. Check the document text layer.",
            )
        )
        return
    conflicts = [x for x in p.pairs if x[0] in {"conflict", "date_check"}]
    checked = [r for r in p.checks.values() if r.state == "done"]
    st.caption(
        t(
            f"找到 {len(conflicts)} 组数值或日期疑点，已对 {len(checked)} 条陈述进行外部检索。",
            f"{len(conflicts)} possible value or date conflicts. {len(checked)} claims searched externally.",
        )
        if p.mode != "quick"
        else t("快速阅读未运行内部对照。", "Internal comparison is off in quick read.")
    )
    if conflicts:
        a, b = map(w.claims.get, conflicts[0][1:])
        with st.container(border=True):
            st.markdown(t("**优先核对**", "**Check first**"))
            st.text(a.statement + "\n" + b.statement)
            if st.button(t("打开对照", "Open comparison")):
                route("issues")
    brief = briefing(p.claims)
    if brief:
        st.subheader(t("内容提要", "In brief"))
        for c in brief:
            st.text(c.statement + "  [" + w.ref(c) + "]")
    st.subheader(t("关键原文", "Key passages"))
    st.caption(
        t(
            "优先展示可核查数据和不同材料的要点。摘录仅代表材料中的说法。",
            "Checkable details and highlights across files. Extracts represent source statements.",
        )
    )
    ranked = sorted(p.claims, key=w.priority, reverse=True)
    shown, docs = {clean(c.statement) for c in brief}, set()
    if conflicts:
        shown.update((clean(a.statement), clean(b.statement)))
    for unique_doc in (True, False):
        for c in ranked:
            if len(shown) >= 6 + len(brief):
                break
            if clean(c.statement) in shown or (unique_doc and c.doc in docs):
                continue
            if len(c.statement) < 6 or c.statement.startswith("#"):
                continue
            shown.add(clean(c.statement))
            docs.add(c.doc)
            w.row(c, "top")
    if not docs:
        w.row(ranked[0], "fallback")
    if checked:
        st.subheader(t("核查进展", "Search results"))
        for status, n in Counter(r.verdict for r in checked).items():
            st.text(f"{label(status)} · {n}")
    st.subheader(t("下一步", "Next step"))
    lead = next(
        (c for c in ranked if w.review(c).status == "follow_up"),
        next((c for c in ranked if c.eligible and c.id not in p.checks), ranked[0]),
    )
    st.text(w.ref(lead) + "\n" + action(lead))
    if st.button(t("查看这条陈述", "Open this claim")):
        route("claims", lead.id)


def show_check(check, archived=False):
    st.text(
        f"{check.provider} · {check.query} · {label(check.mode)}\n"
        + datetime.fromtimestamp(check.timestamp, UTC).strftime("%Y-%m-%d %H:%M UTC")
        + f" · {check.seconds}s"
        + (f" · {check.credits:g} credits" if check.credits is not None else "")
    )
    if archived:
        st.caption(t("历史记录，未重新验证。", "Historical record · not reverified."))
    elif check.state != "done":
        st.warning(label(check.state))
        return
    else:
        st.markdown("**" + label(check.verdict) + "**")
        if time.time() - check.timestamp > search.TTL:
            st.caption(
                t(
                    "检索超过 24 小时，建议刷新。",
                    "Older than 24 hours. Refresh to recheck.",
                )
            )
        st.caption(
            t("来源独立性 · ", "Independence · ")
            + " / ".join(label(x) for x in check.independence.split(", "))
        )
    for s in check.sources:
        with st.container(border=True):
            st.text(s.title)
            st.text(
                f"{s.publisher or '—'} · {s.published or '—'} · {label(s.access)} · {label(s.origin)} · {t('线索组', 'Group')} {s.family}"
            )
            if s.authors:
                st.text(", ".join(s.authors))
            if s.notices:
                st.text("\n".join(s.notices))
            if s.excerpt:
                st.text(s.excerpt)
                st.text(label(s.relation))
                with st.expander(t("引文上下文", "Passage context")):
                    st.text(s.context)
            elif s.access != "metadata":
                st.caption(
                    t(
                        "未取得可用的相关原文片段。",
                        "No relevant original passage recovered.",
                    )
                )
            if not archived and search.safe_url(s.url):
                st.link_button(
                    t("打开来源", "Open source") + " · " + search.domain(s.url), s.url
                )
            else:
                st.text(s.url)
            if s.links:
                st.text(
                    t("参考 DOI 线索，尚未核对", "Cited DOIs · unchecked")
                    + "\n"
                    + "\n".join(s.links)
                )


def external(w, c):
    p = w.p
    st.subheader(t("外部证据", "External evidence"))
    if c.id in p.checks:
        show_check(p.checks[c.id])
    if c.id in p.history:
        with st.expander(t("更早的核查记录，最多五次", "Previous checks, up to five")):
            for old in p.history[c.id]:
                show_check(old, True)
    if c.id in p.imported:
        with st.expander(t("历史检索存档", "Archived search")):
            show_check(p.imported[c.id], True)
    if p.mode == "quick":
        st.caption(
            t("切换至标准或深度模式可检索。", "Switch to Standard or Deep to search.")
        )
        return
    if not c.eligible and not (c.doi and "private" not in c.tags):
        st.info(label(w.status(c)) + " · " + action(c))
        return
    providers = (
        ["Crossref"]
        if not c.eligible
        else (
            ["Crossref", "Europe PMC", "Wikipedia", "Tavily"]
            if c.doi
            else list(search.ADAPTERS)
        )
    )
    provider = st.selectbox(
        t("检索渠道", "Search provider"), providers, key="provider" + c.id
    )
    st.caption(
        {
            "Europe PMC": t(
                "生物医学论文。将公开 PMCID 交给 NCBI 取正文，额外请求最多 ",
                "Literature search. Send public PMCIDs to NCBI for up to this many additional requests: ",
            )
            + ("2" if p.mode == "deep" else "1"),
            "Wikipedia": t(
                "仅查百科导言，用于定位。建议输入实体名称。",
                "Lead paragraphs only. Try an entity name.",
            ),
            "Crossref": t(
                "查 DOI 或书目。摘要和登记信息不能证明研究结论。",
                "DOI or bibliography. Metadata and abstracts cannot verify study conclusions.",
            ),
            "Tavily": t(
                "搜索公开网页，尝试提取正文。预计消耗 ",
                "Public search with page extraction. Expected cost ",
            )
            + ("2" if p.mode == "deep" else "1")
            + " credit(s)",
        }[provider]
    )
    key = c.id + provider
    with st.form("lookup" + key):
        query = st.text_input(
            t(
                "仅发送下方查询，可先删去敏感内容",
                "Only this query is sent. Remove sensitive details.",
            ),
            value=search.keywords(c, provider),
            max_chars=300,
            disabled=not c.eligible,
        )
        secret = (
            st.text_input("Tavily API key", type="password")
            if provider == "Tavily"
            else ""
        )
        force = st.checkbox(
            t(
                "强制重新检索，忽略 24 小时内的成功记录",
                "Refresh a successful result from the last 24 h",
            )
        )
        submit = st.form_submit_button(
            t("发送查询并核查", "Send query & check"), type="primary"
        )
    if submit:
        if not query.strip() or (
            provider == "Tavily" and (not secret or secret in query)
        ):
            st.error(
                t("请填写检索词和所需的密钥。", "Provide a query and any required key.")
            )
            return
        with st.spinner(
            t("查找公开记录及原文…", "Looking for public records and passages…")
        ):
            previous = p.checks.get(c.id)
            result = search.lookup(c, provider, query, p.mode, secret, previous, force)
            if result is previous:
                st.info(
                    t(
                        "已显示最近一次成功结果，未再次请求。",
                        "Showing cached results. No request sent.",
                    )
                )
                return
            p.remember(c.id, result)
            w.save()
            st.rerun()


def semantic_review(w, c, proposed):
    """A private, user-triggered opinion, separate from all persistent evidence."""
    if w.store.owner != "local" or w.p.mode == "quick":
        return
    scope = digest(w.store.owner, w.pid, c.id)
    if not st.toggle(t("AI 语义复核", "AI second opinion"), key="opinion" + scope):
        return
    adjacent = st.checkbox(
        t("附上前后各一句", "Include adjacent sentences"),
        key="opinionContext" + scope,
        on_change=S.pop,
        args=("_semantic_last", None),
        help=t(
            "只从同一文件选取可定位的上句和下句。缺失或不连续的部分会省略。",
            "Include up to one sentence on either side from this document. Missing or discontinuous text is omitted.",
        ),
    )
    try:
        spans = semantic.source_window(w.docs[c.doc], c, adjacent)
    except ValueError:
        st.warning(
            t(
                "无法确认原文位置，未发送。",
                "Source location cannot be verified. Nothing sent.",
            )
        )
        return
    passage = "\n".join(text for _, _, text in spans)
    st.caption(
        t(
            "只发送上面的摘要和下方预览的原文。位置标记留在本机。每次点击请求一次，服务商可能收费。结果仅在本次会话显示。",
            "Only your draft and the preview below go to the provider. Locations stay local. One request per click, charges may apply. Session only.",
        )
    )
    locations = [
        f"{loc} · {start + 1}–{start + len(text)}" for loc, start, text in spans
    ]
    st.text(
        t("原文位置与字符范围 · ", "Source locations and character ranges · ")
        + " / ".join(locations)
    )
    st.text(passage)
    try:
        task = semantic.make_task(proposed, passage, t("zh", "en"))
    except ValueError:
        st.warning(
            t(
                "摘要限 3,000 字符，原文合计限 6,000 字符，均不能为空。请缩短摘要或取消附加前后文。未发送。",
                "Use a nonempty draft up to 3,000 characters and a passage up to 6,000 including context. Shorten the draft or remove context. Nothing sent.",
            )
        )
        return
    config = w.p.read_config
    providers = list(ai.PROVIDERS)
    provider = st.selectbox(
        t("服务商", "Provider"),
        providers,
        index=providers.index(config[0]) if config and config[0] in providers else 0,
        key="opinionProvider" + scope,
    )
    model = st.text_input(
        t("模型 ID", "Model ID"),
        value=config[1] if config and config[0] == provider else "",
        key="opinionModel" + scope + provider,
        max_chars=160,
    ).strip()
    key = digest(
        scope, w.p.mode, adjacent, task["id"], semantic.PROMPT, provider, model
    )
    with st.form("opinionRequest" + key, clear_on_submit=True, enter_to_submit=False):
        secret = st.text_input(provider + " API key", type="password")
        send = st.form_submit_button(
            t("发送这两段文字并复核", "Send both passages for review")
        )
    if send:
        secret = secret.strip()
        if not model or not secret or secret in model:
            st.error(
                t(
                    "请分别填写模型 ID 和密钥。",
                    "Enter the model ID and key separately.",
                )
            )
            return
        if secret in proposed or secret in passage:
            st.error(
                t(
                    "待发送的文字包含密钥，未发送。",
                    "The text contains the API key. Nothing sent.",
                )
            )
            return
        with st.spinner(t("正在核对措辞…", "Comparing wording…")):
            result = semantic.review(task, provider, model, secret)
        S["_semantic_last"] = (key, result)
    last = S.get("_semantic_last")
    if not last or last[0] != key:
        return
    result = last[1]
    if result.reply:
        reply = result.reply
        verdict = {
            "supported": t("这段原文支持该表述", "Supported by this passage"),
            "overstated": t("表述超出原文", "Stronger than the passage"),
            "contradicted": t("与原文矛盾", "Contradicts the passage"),
            "insufficient": t("仅凭此段无法判断", "Insufficient context"),
        }[reply.verdict]
        st.text(t("模型意见 · ", "Model opinion · ") + verdict)
        st.text(t("摘要 · ", "Draft · ") + reply.draft_quote)
        st.text(t("原文 · ", "Source · ") + reply.source_quote)
        st.text(reply.reason)
        st.caption(
            t(
                "已核对两处引文的位置。模型判断仍需人工确认，不改变证据状态。",
                "Both quotes matched their inputs. Review the interpretation yourself. Evidence status is unchanged.",
            )
        )
    else:
        st.warning(
            {
                "rate_limit": t(
                    "服务商限流，请稍后重试。", "Rate limited. Retry later."
                ),
                "invalid": t(
                    "回复不完整、格式错误或引文无法核对，未采纳。",
                    "Rejected an incomplete, invalid or ungrounded reply.",
                ),
                "unavailable": t(
                    "服务不可用，请检查模型、密钥或网络。",
                    "Unavailable. Check the model, key or connection.",
                ),
            }[result.state]
        )
    usage = [f"{result.seconds:.1f} s"]
    if result.input_tokens is not None:
        usage.append(f"Tokens ↑ {result.input_tokens}")
    if result.output_tokens is not None:
        usage.append(f"Tokens ↓ {result.output_tokens}")
    st.caption(" · ".join(usage))


def claim_detail(w, c):
    d = w.docs[c.doc]
    st.subheader(t("证据详情", "Evidence detail"))
    st.text(w.ref(c))
    if c.lead:
        st.text(t("前文 · ", "Preceding text · ") + c.lead)
    st.text(c.source)
    if c.focus != c.source:
        st.text(t("本条聚焦 · ", "Focus · ") + c.focus)
    if c.id in w.picks:
        st.text(t("AI 提问 · ", "AI question · ") + w.picks[c.id].question)
    st.caption("  ·  ".join(label(x) for x in c.tags))
    st.text(
        t("原文支持 · ", "Grounding · ")
        + (
            t("逐字摘录", "Literal extract")
            if c.support == "literal"
            else t("待核", "Review")
        )
        + t("    主体线索 · ", "    Subject hint · ")
        + (c.subject or "—")
        + t("    信息归属 · ", "    Attribution · ")
        + (c.attribution or t("未明确", "Unclear"))
    )
    if c.dates or c.scope or c.amounts:
        st.text(
            "  ·  ".join(
                [
                    *c.dates,
                    *c.scope,
                    *[f"{x.raw} → {x.value} {x.unit}" for x in c.amounts],
                ]
            )
        )
    if c.doi:
        st.text("DOI · " + c.doi)
    st.text(action(c))
    with st.expander(t("原文上下文与摘要核对", "Source context & summary check")):
        for u in d.units[max(0, c.index - 1) : c.index + 2]:
            st.text(u.loc + "   " + u.text)
        proposed = st.text_area(
            t("粘贴已有摘要，对比这句原文", "Compare a summary to this passage"),
            max_chars=5000,
            key="proposed" + w.pid + c.id,
        )
        if proposed:
            issues = fidelity(c.statement, proposed)
            st.text(
                " · ".join(label(x) for x in issues)
                or t("与原文一致", "Matches source wording")
            )
            semantic_review(w, c, proposed)
    related = [
        (rel, b if a == c.id else a) for rel, a, b in w.p.pairs if c.id in (a, b)
    ]
    if related:
        with st.expander(t("材料内对照", "Related passages") + f" · {len(related)}"):
            for rel, cid in related[:15]:
                st.text(
                    label(rel)
                    + "  ·  "
                    + w.ref(w.claims[cid])
                    + "\n"
                    + w.claims[cid].statement
                )
    with st.form("review" + w.pid + c.id):
        r = w.review(c)
        options = ["open", "reviewed", "follow_up"]
        status = st.radio(
            t("人工复核 · 不改变证据状态", "Review · independent of evidence"),
            options,
            format_func=formatter(),
            index=options.index(r.status),
            horizontal=True,
        )
        note = st.text_area(t("备注", "Notes"), r.note, max_chars=4000)
        if st.form_submit_button(t("保存复核", "Save review")):
            w.p.reviews[c.id] = Review(status=status, note=note)
            w.save()
            S["saved"] = c.id
            st.rerun()
    if S.pop("saved", None) == c.id:
        st.success(t("已保存", "Saved"))
    external(w, c)


def claims(w):
    names = formatter()
    if S.pop("reset_filters", False):
        for k in (
            "search",
            "sort",
            "tag",
            "review_filter",
            "verdict",
            "doc_filter",
            "selection",
        ):
            S.pop(k, None)
    cols = st.columns([3, 1])
    query = (
        cols[0]
        .text_input(
            t("搜索原文、主体、文件或备注", "Search source, entity, document or notes"),
            key="search",
        )
        .casefold()
        .strip()
    )
    order = cols[1].selectbox(
        t("排序", "Sort"),
        ["priority", "original", "latest"],
        format_func=formatter(),
        key="sort",
    )
    with st.expander(t("筛选", "Filter")):
        a, b = st.columns(2)
        tag = a.selectbox(
            t("陈述类型", "Type"),
            ["all"] + sorted({tag for c in w.p.claims for tag in c.tags}),
            format_func=formatter(),
            key="tag",
        )
        review = b.selectbox(
            t("人工复核", "Review"),
            ["all", "open", "reviewed", "follow_up"],
            format_func=formatter(),
            key="review_filter",
        )
        state = a.selectbox(
            t("外部核查", "External status"),
            ["all"] + sorted({w.status(c) for c in w.p.claims}),
            format_func=formatter(),
            key="verdict",
        )
        doc = b.selectbox(
            t("来源文件", "Document"),
            ["all", *w.docs],
            format_func=lambda x, label=names: (
                label("all") if x == "all" else w.docs[x].name + " · " + x[:5]
            ),
            key="doc_filter",
        )
    rows = [
        c
        for c in w.p.claims
        if (
            not query
            or query
            in " ".join(
                [c.source, c.subject, w.docs[c.doc].name, w.review(c).note]
            ).casefold()
        )
        and (tag == "all" or tag in c.tags)
        and (review == "all" or review == w.review(c).status)
        and (state == "all" or state == w.status(c))
        and (doc == "all" or doc == c.doc)
    ]
    if not rows:
        st.info(t("没有匹配的陈述。", "No matching claims."))
        return
    if order == "priority":
        rows.sort(key=w.priority, reverse=True)
    elif order == "latest":
        rows.sort(
            key=lambda c: w.p.checks[c.id].timestamp if c.id in w.p.checks else 0,
            reverse=True,
        )
    ids = [c.id for c in rows]
    focus = S.pop("focus", None)
    if len(ids) > 100:
        page_key = "claim_page" + w.pid
        if focus in ids:
            S[page_key] = ids.index(focus) // 100 + 1
        if S.get(page_key, 1) > (len(ids) + 99) // 100:
            S.pop(page_key, None)
        page = st.number_input(
            t("结果页，每页 100 条", "Page · 100 results each"),
            1,
            (len(ids) + 99) // 100,
            key=page_key,
        )
        ids = ids[(page - 1) * 100 : page * 100]
    if focus in ids:
        S["selection"] = focus
    if S.get("selection") not in ids:
        S.pop("selection", None)
    cid = st.selectbox(
        t("选择陈述", "Select claim") + f" · {len(rows)}",
        ids,
        key="selection",
        format_func=lambda x, label=names: (
            f"{w.numbers[x]:03}   {w.claims[x].focus[:90]}   · {label(w.status(w.claims[x]))}"
        ),
    )
    claim_detail(w, w.claims[cid])


def issues(w):
    names = formatter()
    p = w.p
    if p.mode == "quick":
        st.info(t("快速模式未运行内部对照。", "Quick read skips internal comparison."))
    else:
        st.caption(
            t(
                "数值差异只是核对线索。时间、修订和口径独立列出。",
                "Differences are leads. Dates, revisions and scope are listed separately.",
            )
        )
        kinds = Counter(x[0] for x in p.pairs)
        priority = [
            "conflict",
            "date_check",
            "identity",
            "basis",
            "missing_basis",
            "revision",
            "timeline",
            "repeat",
            "aligned",
        ]
        if kinds:
            k = st.selectbox(
                t("对照类型", "Comparison"),
                [x for x in priority if x in kinds],
                format_func=lambda x, label=names: f"{label(x)} · {kinds[x]}",
            )
            pairs = [x for x in p.pairs if x[0] == k]
            page = st.number_input(
                t("页", "Page"), 1, (len(pairs) + 4) // 5, 1, key="pair" + k
            )
            for i, (_, a, b) in enumerate(pairs[(page - 1) * 5 : page * 5]):
                st.markdown("**" + label(k) + "**")
                for side, cid in enumerate([a, b]):
                    w.row(w.claims[cid], f"pair{i}_{side}_")
        else:
            st.caption(
                t(
                    "未发现规则可比的差异。",
                    "No comparable pairs detected by the rules.",
                )
            )
    st.subheader(t("跟进清单", "Follow up"))
    follow = [
        c
        for c in p.claims
        if w.review(c).status == "follow_up" or w.status(c) in {"disputed", "counter"}
    ]
    if not follow:
        st.caption(
            t("没有标记跟进的陈述或相反证据。", "No follow-ups or counterevidence yet.")
        )
    else:
        selected = st.selectbox(
            t("需跟进", "To check"), follow, format_func=lambda c: w.ref(c)
        )
        w.row(selected, "follow")
        st.text(w.review(selected).note or action(selected))


def reading(w):
    p = w.p
    st.subheader(t("AI 精读", "AI reading"))
    st.caption(
        t(
            "默认零模型调用。启用后会把各批原句发给所选服务商，让模型选取重点并提出核查问题。费用由服务商收取，密钥不写入项目。",
            "Zero calls by default. Selected batches of sentences go to your provider for prioritization and questions. Provider charges may apply. Keys stay out of projects.",
        )
    )
    saved = p.read_config
    choices = list(ai.PROVIDERS)
    provider = st.selectbox(
        t("服务商", "Provider"),
        choices,
        index=choices.index(saved[0]) if saved and saved[0] in choices else 0,
        key="reader" + w.pid,
    )
    model = st.text_input(
        t("模型 ID", "Model ID"),
        key="model" + w.pid + provider,
        value=saved[1] if saved and saved[0] == provider else "",
        max_chars=160,
        placeholder=t(
            "请输入账户可用的模型名", "Enter a model available to your account"
        ),
    ).strip()
    if not model:
        return
    plan = list(ai.plan(p.claims, provider, model, p.mode, S.lang, cached=p.batches))
    pending = [
        job
        for job in plan
        if job[0] not in p.batches or p.batches[job[0]].state != "done"
    ]
    items = [p.batches[k] for k, _, _ in plan if k in p.batches]
    st.text(
        t("已完成批次", "Completed batches")
        + f"   {len(plan) - len(pending)} / {len(plan)}"
    )
    if items:
        elapsed = sum(b.seconds for b in items)
        st.caption(
            t("最近各批调用合计", "Latest attempts per batch") + f" · {elapsed:.1f}s"
        )
        known = [
            b
            for b in items
            if b.input_tokens is not None and b.output_tokens is not None
        ]
        st.text(
            f"Tokens ↑ {sum(b.input_tokens for b in known)}  ↓ {sum(b.output_tokens for b in known)}  ·  {len(known)}/{len(items)} "
            + t("批有用量记录", "batches reported usage")
        )
        costs = [b.cost for b in items if b.cost is not None]
        if costs:
            st.text(
                f"{sum(costs):.6f} · {len(costs)}/{len(items)} "
                + t(
                    "批次返回的 cost 字段，单位以提供商为准",
                    "reported cost fields in provider units",
                )
            )
        for b in items:
            if b.state != "done":
                st.text(f"{label(b.state)} · {w.ref(w.claims[b.ids[0]])}")
    config = (w.pid, provider, model, p.mode, S.lang)
    if pending:
        with st.form("call" + w.pid + provider):
            n = st.number_input(
                t("本次最多调用次数", "Request limit this run"),
                1,
                min(25, len(pending)),
                1,
            )
            secret = st.text_input(provider + " API key", type="password")
            run = st.form_submit_button(
                t("发送并精读待处理批次", "Send pending batches"), type="primary"
            )
        if run and secret:
            if secret in model:
                st.error(t("密钥不能用作模型名。", "A key cannot be a model name."))
                return
            p.read_config = config[1:]
            start = time.perf_counter()
            status = st.empty()
            for i, (key, group, payload) in enumerate(pending[:n], 1):
                status.text(
                    f"{i}/{n} · {w.ref(group[0])} · {time.perf_counter() - start:.1f}s"
                )
                batch = ai.read(group, payload, provider, model, S.lang, secret)
                p.batches[key] = batch
                w.save()
                if batch.state != "done":
                    break
                st.text(w.claims[batch.picks[0].id].statement)
            st.rerun()
        elif run:
            st.error(t("请输入密钥。", "Provide a key."))
    if any(b.state == "done" for b in items):
        if st.button(
            t("将这些摘录置于概览前列", "Prioritize these excerpts in the brief")
        ):
            p.read_config = config[1:]
            w.save()
            route("overview")
        picks = [pick for b in items for pick in b.picks]
        pick = st.selectbox(
            t("模型选取的原句", "Selected passages"),
            picks,
            format_func=lambda x: w.ref(w.claims[x.id]),
        )
        st.text(label(pick.role) + " · " + pick.question)
        w.row(w.claims[pick.id], "pick")


def manage(w):
    p = w.p
    st.subheader(t("管理与导出", "Manage & export"))
    st.caption(
        t(
            "备份包含解析后的原文、陈述、备注、检索结果与 AI 记录。请像原件一样保管。导入时重建陈述，历史证据仅供查看。",
            "Contains extracted text, claims, notes, searches and AI records. Protect like the originals. Import rebuilds claims and quarantines historical evidence.",
        )
    )
    st.download_button(
        t("导出工作空间", "Export workspace"),
        p.dump(),
        "trace-" + w.pid[:8] + ".json",
        "application/json",
        type="primary",
    )
    out = []
    for c in p.claims:
        r = w.review(c)
        if (
            r.status == "follow_up"
            or w.status(c) in {"counter", "disputed"}
            or (c.id in w.flagged and r.status != "reviewed")
        ):
            out.append(
                "\n".join([w.ref(c), c.source, label(w.status(c)), action(c), r.note])
            )
    st.download_button(
        t("导出待核查清单", "Export follow-up list"),
        "\n\n".join(out),
        "trace-review.txt",
        "text/plain",
        disabled=not out,
    )
    with st.form("rename" + w.pid):
        title = st.text_input(t("项目名称", "Project name"), p.name, max_chars=100)
        if st.form_submit_button(t("重命名", "Rename")) and title.strip():
            p.name = title.strip()
            w.save()
            st.rerun()
    with st.expander(t("删除项目", "Delete project")):
        if st.checkbox(
            t(
                "我确认永久删除本项目与复核记录",
                "Permanently delete this project and reviews",
            ),
            key="confirm" + w.pid,
        ):
            if st.button(t("确认删除", "Delete permanently"), key="delete" + w.pid):
                w.store.delete(w.pid, w.rev)
                st.query_params.clear()
                for key in (
                    "project_picker",
                    "active_pid",
                    "read_config",
                    "focus",
                    "receipt",
                    "_semantic_last",
                ):
                    S.pop(key, None)
                st.rerun()


def render(store, mode):
    pid = sidebar(store, mode)
    if not pid:
        st.title(t("从材料开始", "Start with your sources"))
        st.write(
            t(
                "把报告、论文或访谈放在一起读。每条陈述都能回到原文。",
                "Read reports, papers and interviews together. Trace each claim back to its source.",
            )
        )
        with st.form("first"):
            name = st.text_input(
                t("新项目名称", "New project name"),
                max_chars=100,
                value=t("我的研究", "My research"),
            )
            if (
                st.form_submit_button(
                    t("创建并添加材料", "Create & add documents"), type="primary"
                )
                and name.strip()
            ):
                switch(store.create(Project(name=name.strip())), "files")
        if st.button(
            t("试读两份有分歧的调查材料", "Explore two conflicting survey reports")
        ):
            switch(store.create(start_sample()))
        return
    w = View(store, pid)
    p = w.p
    S["active_pid"] = pid
    with st.sidebar:
        modes = list(search.DEPTH)
        selected = st.radio(
            t("分析模式", "Mode"),
            modes,
            index=modes.index(p.mode),
            format_func=formatter(),
            key="mode" + pid,
        )
        if selected != p.mode:
            p.mode = selected
            p.reindex()
            w.save()
            st.rerun()
        st.caption(
            {
                "quick": t(
                    "解析与原文摘录，不联网。", "Text and passages only. Offline."
                ),
                "standard": t(
                    "内部对照。每条按需检索 1 次，最多 3 项结果。",
                    "Compare internally. One optional search per claim, up to 3 results.",
                ),
                "deep": t(
                    "内部对照。每条按需检索 1 次，最多 7 项结果，可查看参考 DOI。",
                    "Compare internally. Up to 7 hits per search, including DOI leads.",
                ),
            }[p.mode]
        )
    st.html(
        f'<h2 style="font-size:1.5rem;line-height:1.25;padding:0;margin:0;overflow-wrap:anywhere">{escape(p.name)}</h2>'
    )
    st.caption(
        f"{len(p.docs)} "
        + t("份文件", "documents")
        + f"   /   {sum(len(d.units) for d in p.docs)} "
        + t("个文字单元", "text units")
        + f"   /   {len(p.claims)} "
        + t("条候选陈述", "candidate claims")
        + ("   ·   " + t("合成示例", "Synthetic sample") if p.sample else "")
    )
    page = S.get("page", "overview" if p.docs else "files")
    with st.container(horizontal=True, gap="small", key="navigation"):
        for name in PAGES:
            if st.button(
                label(name),
                key="nav" + name,
                type="primary" if name == page else "tertiary",
            ):
                route(name)
    if receipt := S.pop("receipt", None):
        with st.expander(t("处理记录", "Processing log")):
            st.text(receipt)
    if p.errors:
        st.warning(
            t(
                "以下材料处理失败，未纳入结果。请在材料页重新上传。",
                "Failed inputs excluded. Re-upload in Documents.",
            )
        )
        st.text("\n".join(p.errors))
    notices = sum(len(d.notices) for d in p.docs)
    if notices:
        st.caption(
            t(
                f"有 {notices} 处解析提示。请在材料页核查。",
                f"{notices} parsing notices. Inspect Documents.",
            )
        )
    if p.docs and page == ("overview" if p.claims else "files"):
        offline_editor(w, mode)
    if not p.claims and page not in {"files", "export"}:
        st.info(t("请在材料页添加有文字的文档。", "Add readable files in Documents."))
        return
    {
        "overview": overview,
        "files": documents,
        "claims": claims,
        "issues": issues,
        "tools": reading,
        "export": manage,
    }[page](w)


def run():
    try:
        st.html("""<style>
        .stMainBlockContainer {max-width: 76rem; padding-top: 3.6rem;}
        [data-testid="stText"] {font-family:inherit; overflow-wrap:anywhere; line-height:1.65;}
        .st-key-navigation {border-bottom:1px solid #d7e2e1; padding-bottom:.7rem}
        @media(max-width:700px) {
         .stMainBlockContainer {padding:3.8rem 1rem 2rem}
         .st-key-navigation button {padding:.25rem .4rem}
        }
        </style>""")
        store, mode = auth()
        if S.get("classic"):
            if st.sidebar.button("← Trace · 返回工作空间 / Back to Trace"):
                S["classic"] = False
                st.rerun()
            return True
        render(store, mode)
    except Stale:
        st.error(
            t(
                "项目已在另一窗口更改、删除或过期，请刷新。",
                "Project changed, deleted or expired. Reload before editing.",
            )
        )
    except (sqlite3.Error, OSError, ValueError):
        st.error(
            t(
                "无法读写项目。请检查磁盘、数据版本及 30 MiB 项目上限。未确认的保存请勿视为成功。",
                "Storage error. Check disk, format and 30 MiB project limit. Changes may be unsaved.",
            )
        )
    return False
