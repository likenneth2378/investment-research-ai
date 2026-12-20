from pathlib import Path

import pytest
import streamlit as st
from streamlit.testing.v1 import AppTest

from main import build_claim_ledger, render_html
from tracework.workspace import Store

APP = str(Path(__file__).parents[1] / "app.py")


@pytest.fixture(autouse=True)
def guest(monkeypatch):
    monkeypatch.setenv("TRACE_STORAGE", "session")


def start():
    a = AppTest.from_file(APP, default_timeout=15).run()
    assert not a.exception and not a.error
    return a


def click(a, text):
    next(b for b in a.button if b.label == text).click().run()
    assert not a.exception and not a.error


def test_new_session_restores_review(tmp_path, monkeypatch):
    monkeypatch.setenv("TRACE_STORAGE", "local")
    monkeypatch.setenv("TRACE_DIR", str(tmp_path))
    original = st.get_option
    monkeypatch.setattr(
        st,
        "get_option",
        lambda name: "127.0.0.1" if name == "server.address" else original(name),
    )
    a = start()
    click(a, "试读两份有分歧的调查材料")
    click(a, "查看证据")
    next(r for r in a.radio if r.label.startswith("人工复核")).set_value("reviewed")
    next(f for f in a.text_area if f.label == "备注").set_value("Check the denominator")
    click(a, "保存复核")
    b = start()
    click(b, "查看证据")
    assert (
        next(f for f in b.text_area if f.label == "备注").value
        == "Check the denominator"
    )
    assert (
        next(r for r in b.radio if r.label.startswith("人工复核")).value == "reviewed"
    )
    db = Store("local", tmp_path / "projects.sqlite3")
    assert not db.get(db.listing()[0][0])[0].checks
    for page in ["对照与跟进", "材料", "AI 精读", "管理与导出"]:
        click(b, page)


def test_paste_english_and_guest():
    a = start()
    a.selectbox(key="lang").select("en").run()
    click(a, "Create & add documents")
    a.text_area[0].set_value(
        "Acme revenue was USD 1 million in 2025.\nAcme revenue was USD 2 million in 2025."
    )
    click(a, "Analyze documents")
    click(a, "Open comparison")
    click(a, "Inspect")
    assert any("USD" in x.value for x in a.text)
    assert not start().session_state["_guest"].listing()


def test_classic_and_cli():
    a = start()
    click(a, "经典投资研究工作台 ↗")
    click(a, "Run Demo")
    assert any("Facts 12" in x.value for x in a.caption)
    assert len(a.get("download_button")) == 2
    items = build_claim_ledger(demo=True)
    items[0]["source_text"] = "<b>untrusted</b>"
    assert "&lt;b&gt;untrusted" in render_html(items)


def test_fails_closed(monkeypatch):
    monkeypatch.setenv("TRACE_STORAGE", "typo")
    a = AppTest.from_file(APP, default_timeout=15).run()
    assert a.error and not a.button
