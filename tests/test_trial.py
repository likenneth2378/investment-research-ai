"""Check trial denominators and safeguards offline, with no API keys."""

import shutil

import pytest

from reviewer.trial import report as trial


@pytest.fixture(scope="module")
def rows():
    if not shutil.which("node"):
        pytest.skip("The text reviewer needs Node.js")
    return trial.inputs()


def test_pilot_replay(rows):
    replayed = trial.pilot(rows)
    m = trial.metrics(replayed)
    assert m["cases"] == 68 and m["problem_cases"] == 34
    assert m["first_line_matches"] == 56
    assert m["rules"] == dict(hits=7, false_alarms=7, hits_on_target_first_line=4)
    assert m["single"]["hits"] == 30
    assert m["single"]["verdicts"]["insufficient"] == 19
    assert m["context"]["verdicts"]["insufficient"] == 9
    assert m["context"]["hits"] == 31 and m["context"]["false_alarms"] == 0
    assert m["context"]["hits_on_target_first_line"] == 28
    assert m["rules_or_context"]["false_alarms"] == 7
    assert all(
        r["single"] == r["context"] or r["single"] == "insufficient" for r in replayed
    )


def test_cap_stops_before_followup_and_refuses_partial_score(rows, monkeypatch):
    sent = []

    def mock_review(task, provider, model, secret):
        sent.append(task)
        return trial.semantic.Result(
            state="done",
            reply=trial.semantic.Reply(
                id=task["id"],
                verdict="insufficient",
                draft_quote=task["draft"][:4],
                source_quote=task["passage"][:4],
                reason="Need context",
            ),
        )

    monkeypatch.setattr(trial, "getpass", lambda prompt: "fixture-key")
    monkeypatch.setattr(trial.semantic, "review", mock_review)
    with pytest.raises(SystemExit, match="Incomplete"):
        trial.live(rows, "OpenAI", "mock", 1)
    assert len(sent) == 1
    assert set(sent[0]) == {"id", "lang", "draft", "passage"}
