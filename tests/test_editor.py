import json
import re
import shutil
import subprocess
from html.parser import HTMLParser

import pytest
from streamlit.testing.v1 import AppTest

from reviewer.build import build
from tracework import editor
from tracework.parse import Unit, parse

SLOT = '<script id="preload" type="application/json">null</script>'
FIXTURE_HTML = f"<!doctype html>{SLOT}<main>Trace</main>"


class Bundle(HTMLParser):
    def __init__(self, html):
        super().__init__()
        self.tags = []
        self.feed(html)
        self.close()

    def handle_starttag(self, tag, attrs):
        self.tags.append((tag, dict(attrs)))


def test_offline_bundle_is_current_and_private_by_default():
    html = editor.TEMPLATE.read_text(encoding="utf-8")
    assert html == build(), "Regenerate Trace.html with python reviewer/build.py"
    assert html.count(SLOT) == 1
    tags = Bundle(html).tags
    assert sum(attrs.get("id") == "preload" for _, attrs in tags) == 1
    policies = [
        attrs["content"]
        for tag, attrs in tags
        if tag == "meta" and attrs.get("http-equiv") == "Content-Security-Policy"
    ]
    assert len(policies) == 1
    rules = {rule.strip() for rule in policies[0].split(";")}
    assert {"default-src 'none'", "connect-src 'none'", "form-action 'none'"} <= rules
    # A normal outbound link requires an explicit click. Nothing loads remotely.
    for tag, attrs in tags:
        if tag != "a":
            for key in ("href", "src", "srcset", "poster", "action"):
                assert key not in attrs or attrs[key].startswith("data:")
    assert not re.search(
        r"\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|import)\s*\(",
        html,
    )


def test_real_template_accepts_preload_without_modifying_the_runtime():
    text = '来源</script><script>alert("example")</script>\n页面 & source'
    result = editor.build_editor([parse("source.txt", text.encode())], "zh")
    assert payload(result, build()) == {
        "lang": "zh",
        "sources": [{"name": "source.txt", "text": text, "locations": ["L1", "L2"]}],
    }


def test_reviewer_node_suite():
    node = shutil.which("node")
    if not node:
        pytest.skip("Node is not installed")
    version = subprocess.check_output([node, "--version"], text=True, timeout=10)
    if tuple(map(int, version.strip().lstrip("v").split(".")[:2])) < (18, 1):
        pytest.skip("Node 18.1 or newer is needed for node --test")
    root = editor.TEMPLATE.parent
    tests = sorted(root.glob("reviewer/*.test.mjs"))
    assert tests
    subprocess.run([node, "--test", *tests], cwd=root, check=True, timeout=60)


@pytest.fixture
def template(tmp_path, monkeypatch):
    path = tmp_path / "Trace.html"
    path.write_text(FIXTURE_HTML, encoding="utf-8")
    monkeypatch.setattr(editor, "TEMPLATE", path)
    return path


def payload(data, original=FIXTURE_HTML):
    html = data.decode("utf-8")
    prefix, content = html.split('<script id="preload" type="application/json">')
    raw, suffix = content.split("</script>", 1)
    assert prefix + SLOT + suffix == original
    assert "<" not in raw
    return json.loads(raw)


@pytest.mark.parametrize("lang", ["zh", "en"])
def test_text_and_names_are_data_only(template, lang):
    attack = '</ScRiPt><script>alert("你好")</script><!--'
    doc = parse(attack + ".txt", (attack + "\n\n\t🍐&\\u003C").encode())
    doc.notices.append("private parsing diagnostic")
    output = editor.build_editor([doc], lang)
    assert payload(output) == {
        "lang": lang,
        "sources": [
            {
                "name": doc.name,
                "text": attack + "\n\t🍐&\\u003C",
                "locations": ["L1", "L3"],
            }
        ],
    }
    assert SLOT in template.read_text(encoding="utf-8")


def test_multiline_pages(template):
    doc = parse("test.txt", b"text")
    doc.units = [
        Unit(loc="p.1", text="A\r\nB\n"),
        Unit(loc="p.3", text="C\rD"),
    ]
    source = payload(editor.build_editor([doc], "en"))["sources"][0]
    assert source["text"] == "A\nB\n\nC\nD"
    assert source["locations"] == ["p.1"] * 3 + ["p.3"] * 2


def test_js_limit_counts_surrogate_pairs_and_newlines(template):
    a = parse("a.txt", ("🍐" * 29999).encode())
    b = parse("b.txt", b"X")
    assert len(payload(editor.build_editor([a, b, b], "en"))["sources"]) == 3
    with pytest.raises(ValueError):
        editor.build_editor([a, parse("c.txt", b"x\ny")], "en")
    with pytest.raises(ValueError):
        editor.build_editor([a, b, b, b], "en")
    with pytest.raises(ValueError):
        editor.build_editor([b] * 11, "zh")
    assert len(payload(editor.build_editor([b] * 10, "zh"))["sources"]) == 10
    with pytest.raises(ValueError):
        editor.build_editor([], "zh")
    with pytest.raises(ValueError):
        editor.build_editor([b], "fr")


@pytest.mark.parametrize(
    "body", [None, SLOT * 2, "invalid", SLOT.replace("null", "{}")]
)
def test_fail_closed_on_bad_template(template, body):
    if body is None:
        template.unlink()
    else:
        template.write_text(body, encoding="utf-8")
    with pytest.raises(editor.EditorUnavailable):
        editor.build_editor([parse("x.txt", b"source")], "en")


def panel(lang, mode):
    from types import SimpleNamespace

    import streamlit as st

    from tracework.parse import parse
    from tracework.ui import offline_editor

    st.session_state["lang"] = lang
    docs = {
        "a": parse("source.txt", b"Source material"),
        "b": parse("draft.txt", b"Not a source"),
    }
    offline_editor(SimpleNamespace(pid="test", docs=docs), mode)


@pytest.mark.parametrize(
    ("lang", "title", "warning"),
    [("zh-CN", "用项目材料审稿", "明文"), ("en", "Review a draft", "plaintext")],
)
def test_selection_is_opt_in(template, monkeypatch, lang, title, warning):
    seen = []
    build = editor.build_editor

    def capture(docs, ui_lang):
        output = build(docs, ui_lang)
        seen.append(payload(output))
        return output

    monkeypatch.setattr(editor, "build_editor", capture)
    app = AppTest.from_function(panel, args=(lang, "local")).run()
    assert not app.exception and app.expander[0].label.startswith(title)
    assert not app.multiselect[0].value and not app.get("download_button")
    app.multiselect[0].select("a").run()
    assert not app.exception and len(app.get("download_button")) == 1
    assert any(warning in x.value for x in app.caption)
    assert seen == [
        {
            "lang": lang[:2],
            "sources": [
                {"name": "source.txt", "text": "Source material", "locations": ["L1"]}
            ],
        }
    ]
    app.multiselect[0].unselect("a").run()
    assert not app.exception and not app.get("download_button")


@pytest.mark.parametrize("mode", ["oidc", "session"])
def test_hosted_mode_never_generates_private_html(mode):
    app = AppTest.from_function(panel, args=("en", mode)).run()
    assert not app.exception and not app.multiselect and not app.get("download_button")
    assert "python run_local.py" in app.caption[0].value


def test_pdf_reader_is_lazy_and_same_origin_only_in_web_build():
    html = build(web=True)
    assert html.count(SLOT) == 1
    assert "const getPdfReader = ()=>import('./pdf-reader.mjs');" in html
    assert "const getPdfReader = null;" in build()
    (policy,) = [
        attrs["content"]
        for tag, attrs in Bundle(html).tags
        if tag == "meta" and attrs.get("http-equiv") == "Content-Security-Policy"
    ]
    assert {
        "script-src 'self' 'unsafe-inline'",
        "worker-src 'self'",
        "connect-src 'none'",
        "form-action 'none'",
    } <= {rule.strip() for rule in policy.split(";")}


def test_static_site_rejects_changed_pdf_bundle_before_writing(tmp_path):
    from reviewer.build import build_site

    bundle = tmp_path / "pdfjs.tgz"
    dest = tmp_path / "dist"
    bundle.write_bytes(b"wrong package")
    with pytest.raises(ValueError, match="pinned pdfjs-dist"):
        build_site(bundle, dest)
    assert not dest.exists()
