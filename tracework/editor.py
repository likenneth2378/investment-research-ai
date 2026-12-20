"""Build a private, standalone copy of the offline editor from selected text."""

import json
from collections.abc import Sequence
from pathlib import Path

from .parse import Document

TEMPLATE = Path(__file__).resolve().parents[1] / "Trace.html"
MAX_FILES = 10
MAX_TEXT = 60_000
_TAG = '<script id="preload" type="application/json">'
_SLOT = _TAG + "null</script>"


class EditorUnavailable(Exception):
    """The installed editor template is missing or incompatible."""


def build_editor(documents: Sequence[Document], lang: str) -> bytes:
    """Export only source text and locations. Never embed the project or UI state."""
    if lang not in {"zh", "en"} or not 1 <= len(documents) <= MAX_FILES:
        raise ValueError("Invalid language or number of documents")
    sources = []
    size = 0
    for doc in documents:
        lines, locations = [], []
        for unit in doc.units:
            content = unit.text.replace("\r\n", "\n").replace("\r", "\n")
            # Match JavaScript's String.length, including pairs and unit separators.
            size += len(content.encode("utf-16-le")) // 2 + int(bool(lines))
            if "\x00" in content or size > MAX_TEXT:
                raise ValueError("Invalid or oversized source text")
            # Keep location numbers out of the source material seen by the matcher.
            rows = content.split("\n")
            lines.extend(rows)
            locations.extend([unit.loc] * len(rows))
        text = "\n".join(lines)
        if not text.strip():
            raise ValueError("Empty source text")
        sources.append({"name": doc.name, "text": text, "locations": locations})
    try:
        template = TEMPLATE.read_text(encoding="utf-8")
    except (OSError, UnicodeError) as exc:
        raise EditorUnavailable from exc
    if template.count(_SLOT) != 1 or template.count(_TAG) != 1:
        raise EditorUnavailable
    # An HTML parser recognizes closing script tags even inside JSON strings.
    payload = json.dumps(
        {"lang": lang, "sources": sources}, ensure_ascii=False, separators=(",", ":")
    ).replace("<", "\\u003c")
    return template.replace(_SLOT, _TAG + payload + "</script>").encode("utf-8")
