"""Text layers only. Locations refer to the input, never a filtered line array."""

from hashlib import sha256
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile

from pydantic import BaseModel, ConfigDict, Field

FORMATS = ("txt", "md", "markdown", "pdf", "docx", "pptx")
PARSER = "text-3"
MAX_CHARS = 2_000_000
MAX_UNITS = 40000


class Record(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


class Unit(Record):
    loc: str = Field(min_length=1, max_length=180)
    text: str = Field(min_length=1, max_length=MAX_CHARS)


class Document(Record):
    name: str = Field(min_length=1, max_length=255)
    sha: str = Field(pattern="^[a-f0-9]{64}$")
    parser: str = Field(max_length=40)
    units: list[Unit] = Field(min_length=1, max_length=MAX_UNITS)
    notices: list[str] = Field(max_length=MAX_UNITS)

    @property
    def key(self):
        return digest(self.parser, self.name, self.sha)


def digest(*fields):
    return sha256("\0".join(map(str, fields)).encode()).hexdigest()


def identity(name, data):
    return digest(PARSER, name, sha256(data).hexdigest())


def preflight(data, extension):
    if len(data) > 25 * 1024**2:
        raise ValueError("25 MB")
    if extension in ("docx", "pptx"):
        with ZipFile(BytesIO(data)) as archive:
            entries = archive.infolist()
            if len(entries) > 6000 or sum(x.file_size for x in entries) > 96 * 1024**2:
                raise ValueError("Office archive limit")


def decode(data):
    if data.startswith((b"\xff\xfe", b"\xfe\xff")):
        return data.decode("utf-16")
    try:
        return data.decode("utf-8-sig")
    except UnicodeError:
        return data.decode("gb18030")


def parse(name, data, progress=None):
    ext = Path(name).suffix.lower()[1:]
    if ext not in FORMATS:
        raise ValueError("format")
    preflight(data, ext)
    units, notices = [], []
    size = 0

    def add(loc, content):
        nonlocal size
        if not content.strip():
            return
        size += len(content)
        if size > MAX_CHARS or len(units) >= MAX_UNITS or "\x00" in content:
            raise ValueError("text limit or binary")
        units.append(Unit(loc=loc, text=content))

    def table(loc, rows):
        for i, row in enumerate(rows, 1):
            cells = [c.text for c in row.cells]
            if any(c.strip() for c in cells):
                add(f"{loc} · R{i}", " | ".join(cells))

    if ext in ("txt", "md", "markdown"):
        for i, line in enumerate(decode(data).splitlines(), 1):
            add(f"L{i}", line)
    elif ext == "pdf":
        import pymupdf

        with pymupdf.open(stream=data, filetype="pdf") as doc:
            if doc.needs_pass or len(doc) > 1500:
                raise ValueError("encrypted or >1500 pages")
            for i, page in enumerate(doc, 1):
                text = "".join(
                    b[4] for b in page.get_text("blocks", sort=True) if b[6] == 0
                )
                add(f"p.{i}", text)
                if not text.strip():
                    notices.append(f"p.{i} · no text / 无文字层")
                elif page.get_images() or len(text.strip()) < 35:
                    notices.append(f"p.{i} · check layout or images / 留意版式或图像")
                if progress and (i % 10 == 0 or i == len(doc)):
                    progress(i, len(doc))
    elif ext == "docx":
        import docx
        from docx.text.paragraph import Paragraph

        doc = docx.Document(BytesIO(data))
        p = t = 0
        for block in doc.iter_inner_content():
            if isinstance(block, Paragraph):
                p += 1
                add(f"¶{p}", block.text)
            else:
                t += 1
                table(f"T{t}", block.rows)
        if doc.inline_shapes:
            notices.append("Images omitted / 未读取插图")
    else:
        from pptx import Presentation
        from pptx.enum.shapes import MSO_SHAPE_TYPE

        def walk(shapes, prefix):
            for i, shape in enumerate(shapes, 1):
                loc = f"{prefix} · #{i}"
                if shape.shape_type == MSO_SHAPE_TYPE.GROUP:
                    walk(shape.shapes, loc)
                elif shape.has_table:
                    table(loc, shape.table.rows)
                elif shape.has_text_frame:
                    add(loc, shape.text)
                else:
                    notices.append(f"{loc} · non-text / 非文字对象")

        for i, slide in enumerate(Presentation(BytesIO(data)).slides, 1):
            count = len(units)
            walk(slide.shapes, f"Slide {i}")
            if count == len(units):
                notices.append(f"Slide {i} · no text / 无文字")
    if not units:
        raise ValueError("no text / 无文字层，请先 OCR")
    return Document(
        name=name,
        sha=sha256(data).hexdigest(),
        parser=PARSER,
        units=units,
        notices=notices,
    )
