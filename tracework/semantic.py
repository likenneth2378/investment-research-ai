"""One opt-in comparison. All locations come from Trace, never the model."""

import json
import re
import time
from collections import deque
from contextlib import nullcontext
from hashlib import sha256
from pathlib import Path
from typing import Literal

from pydantic import Field

from .ai import PROVIDERS
from .claims import Claim, sentences
from .parse import Document, Record

PROMPT = (
    (Path(__file__).parents[1] / "reviewer" / "semantic-prompt.txt")
    .read_text(encoding="utf-8")
    .strip()
)
MAX_DRAFT = 3000
MAX_PASSAGE = 6000

# Keep generated fields plain text, even when used by a non-Streamlit caller.
_UNSAFE = re.compile(
    r"[\x00-\x1f\x7f-\x9f\ud800-\udfff\u2028-\u202e\u2066-\u2069]"
    r"|://|www\.|\b(?:mailto|javascript|data):|\b[\w-]+\.[a-z]{2,}\b"
    r"|[<>\x60]|\[[^\]]*\]\s*[\[(]|\*\*|__|~~|^\s*(?:#+|[-+*])\s|\*[^*]+\*",
    re.I,
)


class Reply(Record):
    id: str = Field(pattern=r"^[0-9a-f]{16}$")
    verdict: Literal["supported", "overstated", "contradicted", "insufficient"]
    draft_quote: str = Field(min_length=1, max_length=240)
    source_quote: str = Field(min_length=1, max_length=240)
    reason: str = Field(min_length=1, max_length=300)


class Result(Record):
    state: Literal["done", "invalid", "rate_limit", "unavailable"] = "unavailable"
    reply: Reply | None = None
    input_tokens: int | None = None
    output_tokens: int | None = None
    seconds: float = 0.0


def source_window(
    document: Document, claim: Claim, adjacent: bool = False
) -> list[tuple[str, int, str]]:
    """Return literal (location, zero-based offset, sentence) spans in source order."""
    units = document.units
    i = claim.index
    if (
        document.key != claim.doc
        or claim.support != "literal"
        or not 0 <= i < len(units)
        or claim.start < 0
        or units[i].text[claim.start : claim.start + len(claim.source)] != claim.source
    ):
        raise ValueError("Invalid source anchor")
    center = (units[i].loc, claim.start, claim.source)
    if not adjacent:
        return [center]

    def spans(j):
        unit = units[j]
        for offset, text in sentences(unit.text):
            if unit.text[offset : offset + len(text)] != text:
                raise ValueError("Unverified neighbor")
            yield unit.loc, offset, text

    def at_boundary(direction):
        j = i + direction
        if not 0 <= j < len(units):
            return None
        # Don't jump over blank/skipped pages or infer reading order across
        # separate shapes, tables or other nonsequential locations.
        left, right = (re.fullmatch(r"(L|¶|p\.)([0-9]+)", units[k].loc) for k in (i, j))
        if (
            not left
            or not right
            or left[1] != right[1]
            or int(right[2]) - int(left[2]) != direction
        ):
            return None
        if direction == 1:
            neighbor = next(spans(j), None)
        else:
            tail = deque(spans(j), maxlen=1)
            neighbor = tail[0] if tail else None
        # A whole page or a wrapped line without a sentence boundary is
        # unreliable context. Do not send it as a neighboring sentence.
        if (
            right[1] == "p."
            and neighbor
            and (
                neighbor[2] == units[j].text.strip()
                or not re.search(r'[。！？.!?；;：:][”」"]?$', neighbor[2])
            )
        ):
            return None
        return neighbor

    # Iterate raw sentence positions once. A sentence may produce many claim
    # focuses, all referring to this single span.
    stream = spans(i)
    before = None
    for current in stream:
        if current == center:
            break
        before = current
    else:
        raise ValueError("Ambiguous sentence boundary")
    before = before or at_boundary(-1)
    after = next(stream, None) or at_boundary(1)
    return [span for span in (before, center, after) if span is not None]


def make_task(draft: str, passage: str, lang: str) -> dict:
    """Do not trim or truncate text. The visible original is the citation boundary."""
    if lang not in ("zh", "en") or any(
        not isinstance(text, str) or len(text) > limit or not text.strip()
        for text, limit in ((draft, MAX_DRAFT), (passage, MAX_PASSAGE))
    ):
        raise ValueError("Invalid or oversized comparison")
    text = json.dumps([lang, draft, passage], ensure_ascii=False, separators=(",", ":"))
    key = sha256(text.encode("utf-8")).hexdigest()[:16]
    return {"id": key, "lang": lang, "draft": draft, "passage": passage}


def _unique(pairs):
    data = dict(pairs)
    if len(data) != len(pairs):
        raise ValueError("Duplicate field")
    return data


def _checked_task(task: dict) -> dict:
    canonical = make_task(task["draft"], task["passage"], task["lang"])
    if canonical != task:
        raise ValueError("Comparison input changed")
    return canonical


def validate_reply(raw: str, task: dict) -> Reply:
    """Reject partial, stale or ungrounded answers. Never repair invalid quotes."""
    if not isinstance(raw, str) or len(raw) > 10000:
        raise ValueError("Invalid model output")
    try:
        task = _checked_task(task)
        reply = Reply.model_validate(json.loads(raw, object_pairs_hook=_unique))
        if (
            reply.id == task["id"]
            and reply.draft_quote in task["draft"]
            and reply.source_quote in task["passage"]
            and all(
                value.strip() and not _UNSAFE.search(value)
                for value in (reply.draft_quote, reply.source_quote, reply.reason)
            )
        ):
            return reply
    except (ValueError, TypeError, RecursionError, KeyError):
        pass
    raise ValueError("Invalid or ungrounded model output")


def _client(provider, secret):
    from openai import DefaultHttpxClient, OpenAI

    return OpenAI(
        api_key=secret,
        base_url=PROVIDERS[provider],
        timeout=45,
        max_retries=0,
        http_client=DefaultHttpxClient(follow_redirects=False),
    )


def review(task: dict, provider: str, model: str, secret: str, client=None) -> Result:
    """Send one comparison only. Never expose provider response/error text on failure."""
    result = Result()
    start = time.perf_counter()
    try:
        canonical = _checked_task(task)
        payload = json.dumps(canonical, ensure_ascii=False)
        if (
            provider not in PROVIDERS
            or not secret
            or secret.strip() != secret
            or any(
                secret in value
                for value in (model, PROMPT, payload, *canonical.values())
            )
            or not model.strip()
            or len(model) > 160
        ):
            raise ValueError("Invalid request")
        budget = "max_completion_tokens" if provider == "OpenAI" else "max_tokens"
        with (
            _client(provider, secret) if client is None else nullcontext(client)
        ) as api:
            response = api.chat.completions.create(
                model=model,
                messages=[
                    {"role": "system", "content": PROMPT},
                    {"role": "user", "content": payload},
                ],
                **{budget: 1024},
            )
        usage = getattr(response, "usage", None)
        for name, attr in (
            ("input_tokens", "prompt_tokens"),
            ("output_tokens", "completion_tokens"),
        ):
            count = getattr(usage, attr, None)
            if type(count) is int and count >= 0:
                setattr(result, name, count)
        choice = response.choices[0]
        if choice.finish_reason != "stop" or getattr(choice.message, "refusal", None):
            raise ValueError("Incomplete")
        reply = validate_reply(choice.message.content, canonical)
        if any(secret in value for value in reply.model_dump().values()):
            raise ValueError("Unsafe response")
        result.reply = reply
        result.state = "done"
    except (AttributeError, KeyError, TypeError, IndexError, ValueError):
        result.state = "invalid"
    except Exception as exc:
        if getattr(exc, "status_code", None) == 429:
            result.state = "rate_limit"
    result.seconds = round(time.perf_counter() - start, 3)
    return result
