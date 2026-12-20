import json
import time
from types import SimpleNamespace

import pytest

from tracework import ai
from tracework.search import lookup
from tracework.workspace import Project, Review, Stale, Store, restore

DATA = "公司称目前涉及11项核心专利。".encode()


def project():
    p = Project(name="Private")
    p.add("source.md", DATA)
    return p


def test_identity_isolation_delete_and_concurrent_updates(tmp_path):
    file = tmp_path / "trace.sqlite"
    a, b = Store("a", file), Store("b", file)
    pid = a.create(project())
    p, v = a.get(pid)
    assert b.listing() == []
    for fn in (lambda: b.get(pid), lambda: b.delete(pid, v), lambda: b.put(pid, v, p)):
        with pytest.raises(Stale):
            fn()
    p.reviews[p.claims[0].id] = Review(note="my note", status="reviewed")
    nv = a.put(pid, v, p)
    restored = Store("a", file).get(pid)[0]
    assert restored.reviews == p.reviews
    with pytest.raises(Stale):
        a.put(pid, v, p)
    a.delete(pid, nv)
    assert a.listing() == []
    with pytest.raises(Stale):
        a.put(pid, nv, restored)


def test_expiry_and_guest():
    assert Store("guest").listing() == []
    a = Store("guest")
    a.create(project())
    assert Store("guest").listing() == []


def test_expiry(tmp_path):
    path = tmp_path / "store.db"
    a = Store("user", path)
    a.create(project())
    with a.db() as db:
        db.execute("UPDATE projects SET updated=?", (time.time() - 31 * 86400,))
    assert Store("user", path).listing() == []


def test_import_rebuilds_not_trusts_results():
    p = project()
    c = p.claims[0]
    p.reviews[c.id] = Review(note="check", status="reviewed")
    p.checks[c.id] = lookup(
        c, "Wikipedia", "q", "standard", adapter=lambda *a: ([], None)
    )
    p.claims[0].statement = "invented"
    q = restore(p.dump())
    assert q.claims[0].statement == DATA.decode() and q.reviews == p.reviews
    assert not q.checks and q.imported == p.checks
    q.remove(q.docs[0].key)
    assert not (q.claims or q.docs or q.reviews or q.imported)


def test_version_and_secrets_rejected():
    for field, value in [
        ("api_key", "secret"),
        ("rules", "obsolete"),
        ("schema_version", 999),
    ]:
        d = json.loads(project().dump())
        d[field] = value
        with pytest.raises(ValueError):
            restore(json.dumps(d).encode())


def test_content_filename_and_mode():
    p = project()
    assert p.add("source.md", DATA) == "cached"
    assert p.add("other.md", DATA) == "added"
    assert p.add("source.md", DATA + b" More data.") == "added"
    assert len({d.key for d in p.docs}) == 3
    assert p.pairs[0][0] == "repeat"
    p.mode = "quick"
    p.reindex()
    assert not p.pairs
    with pytest.raises(ValueError):
        p.add("bad.txt", b"")
    assert len(p.docs) == 3


def test_model_cache_boundaries():
    p = project()
    params = ("OpenAI", "model", "standard", "en")
    k, g, body = next(ai.plan(p.claims, *params))
    assert len(g) == 1 and g[0].id in body
    for i in range(4):
        other = list(params)
        other[i] += "x"
        assert next(ai.plan(p.claims, *other))[0] != k
    p.add("clone.txt", DATA)
    assert len(next(ai.plan(p.claims, *params))[1]) == 1


@pytest.mark.parametrize(("valid", "expected"), [(True, "done"), (False, "invalid")])
def test_ai_rejects_unanchored_refs(valid, expected):
    p = project()
    key, group, payload = next(ai.plan(p.claims, "OpenAI", "model", "standard", "en"))

    def create(**kwargs):
        choice = SimpleNamespace(
            finish_reason="stop",
            message=SimpleNamespace(
                content=json.dumps(
                    {
                        "picks": [
                            {
                                "id": group[0].id if valid else "invented",
                                "question": "Who reported this?",
                                "role": "finding",
                            }
                        ]
                    }
                )
            ),
        )
        return SimpleNamespace(
            choices=[choice],
            usage=SimpleNamespace(prompt_tokens=100, completion_tokens=30),
        )

    client = SimpleNamespace(
        chat=SimpleNamespace(completions=SimpleNamespace(create=create))
    )
    result = ai.read(group, payload, "OpenAI", "model", "en", "dummy-secret", client)
    assert result.state == expected and result.input_tokens == 100
    p.batches[key] = result
    assert b"dummy-secret" not in p.dump()


def test_append_retains_completed_batches_only():
    p = project()
    args = ("OpenAI", "model", "standard", "zh-CN")
    k, g, _ = next(ai.plan(p.claims, *args))
    batch = ai.Batch(
        ids=[g[0].id],
        provider=args[0],
        model=args[1],
        state="done",
        picks=[ai.Pick(id=g[0].id, role="context", question="核对谁？")],
    )
    p.batches[k] = batch
    p.add("extra.md", "第二份文件新增事实。".encode())
    jobs = list(ai.plan(p.claims, *args, cached=p.batches))
    assert len(jobs) == 2 and jobs[0][0] == k and len(jobs[1][1]) == 1
    batch.state = "invalid"
    jobs = list(ai.plan(p.claims, *args, cached=p.batches))
    assert len(jobs) == 1 and len(jobs[0][1]) == 2


def test_failed_search_retains_prior_evidence_as_history():
    p = project()
    c = p.claims[0]
    success = lookup(c, "Wikipedia", "ok", "standard", adapter=lambda *a: ([], None))
    p.remember(c.id, success)
    p.remember(c.id, lookup(c, "Tavily", "fail", "standard"))
    assert p.history[c.id] == [success] and p.checks[c.id].state == "unavailable"
    p.remove(p.docs[0].key)
    assert not p.history and not p.checks
