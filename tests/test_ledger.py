from io import BytesIO
from pathlib import Path

import docx
import pymupdf
import pytest
from pptx import Presentation
from pptx.util import Inches

from tracework.claims import analyze, compare, extract, fidelity, findings
from tracework.parse import parse
from tracework.workspace import Project

ROOT = Path(__file__).parents[1]


def test_original_demo_preserves_attribution_and_caveats():
    p = Project(name="test")
    for file in sorted((ROOT / "examples").glob("*.txt")):
        p.add(file.name, file.read_bytes())
    assert {x[0] for x in p.pairs} == {"revision", "timeline"}
    ip = [c for c in p.claims if "11项核心专利" in c.source]
    assert len(ip) == 2 and ip[0].id != ip[1].id
    assert all(c.attribution == "公司称" and "合作开发" in c.statement for c in ip)
    assert ip[0].amounts[0].value == "11" and ip[1].amounts[0].value == "5"
    assert not any("独立持有" in c.statement for c in p.claims)
    assert any(
        "尚未形成已授权" in c.statement and "negative" in c.tags for c in p.claims
    )


@pytest.mark.parametrize(
    ("text", "flag"),
    [
        ("作者认为这项研究有价值。", "opinion"),
        ("According to the report, there were 31 cases.", "reported"),
        ("公司称涉及11项专利。", "attributed"),
        ("实验结果存在局限。", "limitation"),
        ("在特定测试环境下，效率可能提高。", "forecast"),
        ("This confidential memo is for internal use only.", "private"),
        ("The company claims it has 11 patents.", "attributed"),
        ("该平台是行业领先的产品。", "marketing"),
        ("因此这意味着增长。", "inference"),
        ("作者写道“这是重要发现”。", "quote"),
    ],
)
def test_tags(text, flag):
    c = analyze(text)
    assert flag in c.tags
    if flag in ("opinion", "marketing", "private", "inference", "forecast"):
        assert not c.eligible


@pytest.mark.parametrize(
    ("source", "summary", "issue"),
    [
        ("公司称目前涉及11项核心专利。", "公司拥有11项核心专利。", "attribution"),
        ("预计营收增长5%。", "营收增长5%。", "qualification"),
        (
            "Acme reported revenue of USD 50 million.",
            "Beta reported revenue of USD 50 million.",
            "subject",
        ),
        ("2025年3月完成。", "2025年5月完成。", "period"),
        ("同比增长2%。", "同比增长2个百分点。", "value"),
        ("未经审计的营收为300万元。", "营收为300万元。", "qualification"),
        ("在特定测试环境下效率为98%。", "效率为98%。", "qualification"),
        ("", "Summary", "missing"),
        ("可用于医疗。", "已用于医疗。", "paraphrase"),
    ],
)
def test_summary(source, summary, issue):
    assert issue in fidelity(source, summary)
    if source:
        assert not fidelity(source, source)


@pytest.mark.parametrize(
    ("left", "right", "expected"),
    [
        ("甲公司2024年营收为1亿元。", "甲公司2024年营收为10000万元。", "aligned"),
        ("甲公司2024年营收为1亿元。", "甲公司2024年营收为2亿元。", "conflict"),
        ("甲公司2024年营收为1亿元。", "乙公司2024年营收为2亿元。", ""),
        ("甲公司2024年营收为1亿元。", "甲公司2025年营收为2亿元。", "timeline"),
        ("甲公司2024年营收为1亿元。", "甲公司2024年营收为1亿美元。", "basis"),
        ("甲公司2024年营收为1亿元。", "甲公司2024年预计营收为1亿元。", "basis"),
        ("甲公司2024年同比营收增长1%。", "甲公司2024年环比营收增长2%。", "basis"),
        ("甲公司2024年营收为1亿元。", "甲公司2024年营收修订为2亿元。", "revision"),
        ("甲公司成立于2025年5月。", "甲公司成立于2025年6月。", "date_check"),
        (
            "Acme revenue was USD 1 million in 2024.",
            "Acme revenue was USD 1,000,000 in 2024.",
            "aligned",
        ),
        ("公司2025年营收为4万元。", "公司2025年营收为6万元。", "identity"),
        (
            "Acme revenue was USD 1 million.",
            "Acme revenue was USD 2 million.",
            "missing_basis",
        ),
    ],
)
def test_comparison(left, right, expected):
    assert compare(analyze(left, doc="1"), analyze(right, doc="2")) == expected


def test_dates_are_not_amounts_and_vice_versa():
    c = analyze("截至2025年12月31日，营收为2000万元。")
    assert c.dates == ["2025-12-31"] and c.amounts[0].value == "20000000"
    assert analyze("2025-03-01").dates == analyze("2025年3月1日").dates == ["2025-3-1"]
    assert analyze("2025年1200人").amounts[0].value == "1200"
    assert analyze("USD 2025 million").amounts[0].value == "2025000000"
    assert analyze("5个百分点").amounts[0].unit == "pp"


def test_unicode_locations_and_stable_anchors():
    doc = parse("x.md", "标题\n\n公司称涉及11项专利，其中3项待审。已经披露。".encode())
    assert doc.units[1].loc == "L3"
    a = extract(doc)
    assert len(a) == 3 and a == extract(doc)
    for c in a:
        assert doc.units[c.index].text[c.start : c.start + len(c.source)] == c.source
    assert findings([a[0], a[0].model_copy(update={"id": "copy"})]) == [
        ("repeat", a[0].id, "copy")
    ]


def test_pdf_empty_pages_and_text_layers():
    with pymupdf.open() as pdf:
        pdf.new_page().insert_text((40, 80), "Claim from page one.")
        pdf.new_page()
        doc = parse("a.pdf", pdf.tobytes())
        assert doc.units[0].loc == "p.1" and any("p.2" in n for n in doc.notices)
    with pymupdf.open() as pdf:
        pdf.new_page()
        with pytest.raises(ValueError, match="OCR"):
            parse("blank.pdf", pdf.tobytes())


def test_office_tables_and_order():
    f = BytesIO()
    d = docx.Document()
    d.add_paragraph("")
    d.add_paragraph("Before")
    d.add_table(rows=1, cols=2).cell(0, 1).text = "23 people"
    d.add_paragraph("After")
    d.save(f)
    doc = parse("a.docx", f.getvalue())
    assert [u.loc for u in doc.units] == ["¶2", "T1 · R1", "¶3"]
    assert "23 people" in doc.units[1].text
    slides = Presentation()
    slide = slides.slides.add_slide(slides.slide_layouts[6])
    slide.shapes.add_table(1, 1, Inches(1), Inches(1), Inches(2), Inches(2)).table.cell(
        0, 0
    ).text = "23 people"
    f = BytesIO()
    slides.save(f)
    doc = parse("a.pptx", f.getvalue())
    assert doc.units[0].loc == "Slide 1 · #1 · R1" and doc.units[0].text == "23 people"


def test_attribution_on_its_own_line_is_preserved():
    doc = parse("x.txt", "公司称：\n已完成11项研究。".encode())
    c = extract(doc)[0]
    assert c.lead == "公司称：" and c.attribution == "公司称" and c.index == 1
    assert "attribution" in fidelity(c.statement, c.source)


def test_summary_never_writes_new_claims():
    from tracework.claims import briefing

    doc = parse(
        "x.txt",
        "本研究探讨居民阅读习惯。\n研究发现，38%的受访者阅读电子书。\n本次调查仅限城市居民。".encode(),
    )
    items = extract(doc)
    assert [c.statement for c in briefing(items)] == [u.text for u in doc.units]


def test_numbers_inside_entity_names_are_not_dates_or_quantities():
    claims = [
        analyze(f"企业{i}公司2025年营收为{i + 1}万元。")
        for i in (1, 1900, 2000, 2024, 2025, 2099)
    ]
    assert all(c.dates == ["2025"] and len(c.amounts) == 1 for c in claims)
    assert len({c.subject for c in claims}) == len(claims)
    assert not findings(claims)
    assert (
        compare(claims[3], analyze("企业2024公司2025年营收为3000万元。")) == "conflict"
    )
