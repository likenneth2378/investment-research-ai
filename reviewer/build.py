"""Build a standalone reviewer or a static site with optional local PDF parsing."""

import argparse
import base64
import hashlib
import json
import re
import tarfile
from pathlib import Path

BASE = Path(__file__).resolve().parent
VERSION = "6.5.438"
INTEGRITY = "vg8Pw1x+AFKy4AMDvhuWl5cOYV8d698UoEANoFFhc79hqXDnZQqnOXoxw3HG907WHOg1JYOvLhP756boddFxpA=="


def read(name):
    return (BASE / name).read_text("utf-8")


def module(name, symbol):
    code = re.sub(r"^export ", "", read(name + ".mjs"), flags=re.M)
    code = re.sub(r"^import .+ from './[a-z-]+.mjs';$", "", code, flags=re.M)
    return f"const {symbol} = (()=>{{\n{code}\nreturn {symbol};\n}})();"


def build(web=False):
    parts = [
        module("bindings", "checkBindings"),
        module("semantics", "semanticChanges"),
        module("engine", "review"),
        "const inspectDraft = review;",
        module("session", "createRecovery"),
        module("diff", "diffText"),
        module("revisions", "revisionGroups"),
        "const getPdfReader = "
        + ("()=>import('./pdf-reader.mjs');" if web else "null;"),
    ]
    html = (
        read("layout.html")
        .replace("/*styles*/", read("style.css"))
        .replace("/*engine*/", "\n".join(parts))
        .replace("/*examples*/", read("examples.js"))
        .replace("/*view*/", read("revision-panel.js") + "\n" + read("ui.js"))
    )
    if web:
        html = html.replace(
            "script-src 'unsafe-inline'",
            "script-src 'self' 'unsafe-inline'; worker-src 'self'",
        )
    assert html.count("</script>") == 2
    return html


def build_site(bundle, dest):
    """Copy only the verified browser build, never run package install hooks."""
    digest = base64.b64encode(hashlib.sha512(bundle.read_bytes()).digest()).decode()
    if digest != INTEGRITY:
        raise ValueError(f"Expected the pinned pdfjs-dist@{VERSION} npm tarball")
    dest.mkdir(exist_ok=True, parents=True)
    with tarfile.open(bundle, mode="r:gz") as archive:

        def get(name):
            return archive.extractfile("package/" + name).read()

        for name in ("pdf.min.mjs", "pdf.worker.min.mjs"):
            (dest / name).write_bytes(get("legacy/build/" + name))
        for src, name in [("LICENSE", "PDFJS"), ("cmaps/LICENSE", "CMAPS")]:
            (dest / f"LICENSE-{name}.txt").write_bytes(get(src))
        maps = {
            Path(item.name).name: base64.b64encode(
                archive.extractfile(item).read()
            ).decode()
            for item in archive.getmembers()
            if item.name.startswith("package/cmaps/") and item.name.endswith(".bcmap")
        }
        assert maps
        (dest / "pdf-cmaps.mjs").write_bytes(
            ("export default " + json.dumps(maps) + ";").encode()
        )
    (dest / "pdf-reader.mjs").write_bytes(read("pdf-reader.mjs").encode())
    (dest / "index.html").write_bytes(build(web=True).encode())


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--pdfjs", type=Path)
    parser.add_argument("--out", type=Path, default=BASE.parent / "dist")
    args = parser.parse_args()
    if args.pdfjs:
        build_site(args.pdfjs, args.out)
    else:
        (BASE.parent / "Trace.html").write_bytes(build().encode())
