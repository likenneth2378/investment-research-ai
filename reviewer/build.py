"""Bundle a file:// compatible reviewer with no remote assets or runtime imports."""

import re
from pathlib import Path

BASE = Path(__file__).resolve().parent


def read(name):
    return (BASE / name).read_text("utf-8")


def build():
    engine = re.sub(r"^export ", "", read("engine.mjs"), flags=re.M)
    engine = f"const inspectDraft = (()=>{{\n{engine}\nreturn review;\n}})();"
    html = (
        read("layout.html")
        .replace("/*styles*/", read("style.css"))
        .replace("/*engine*/", engine)
        .replace("/*examples*/", read("examples.js"))
        .replace("/*view*/", read("ui.js"))
    )
    assert html.count("</script>") == 2
    return html


if __name__ == "__main__":
    (BASE.parent / "Trace.html").write_bytes(build().encode("utf-8"))
