"""Reproducible offline micro-benchmark. No SDK calls, API keys or user files."""

from pathlib import Path
from statistics import median
from tempfile import TemporaryDirectory
from time import perf_counter

import pymupdf

from tracework.ai import plan
from tracework.parse import parse
from tracework.workspace import Project, Store


def fixture():
    with pymupdf.open() as pdf:
        for i in range(60):
            page = pdf.new_page()
            page.insert_text(
                (48, 72), f"Acme revenue in 2024 was USD {i + 10} million.\n" * 10
            )
        return pdf.tobytes()


def measure(label, fn):
    fn()
    times = []
    for _ in range(5):
        t = perf_counter()
        fn()
        times.append(1000 * (perf_counter() - t))
    print(f"{label:<32} {median(times):8.2f} ms")


def run():
    pdf = fixture()
    examples = [
        (f.name, f.read_bytes())
        for f in sorted((Path(__file__).parent / "examples").glob("*.txt"))
    ]

    def index(files):
        p = Project(name="Benchmark")
        for fn, body in files:
            p.add(fn, body)
        return p

    measure("60-page PDF text", lambda: parse("benchmark.pdf", pdf))
    measure("60-page PDF text + ledger", lambda: index([("benchmark.pdf", pdf)]))
    p = index([("benchmark.pdf", pdf)])
    assert len(p.docs[0].units) == 60 and len(p.claims) == 600
    measure("Repeat in loaded project", lambda: p.add("benchmark.pdf", pdf))
    with TemporaryDirectory() as folder:
        store = Store("bench", Path(folder) / "test.sqlite3")
        pid = store.create(p)
        measure("SQLite load + validate", lambda: store.get(pid))
    measure("Six TXT parse", lambda: [parse(*f) for f in examples])
    measure("Six TXT parse + ledger", lambda: index(examples))
    demo = index(examples)
    print("Six TXT claims:", len(demo.claims))
    print(
        "Optional reading batches:",
        len(list(plan(demo.claims, "OpenAI", "example", "standard", "en"))),
    )
    print("Network calls: 0")


if __name__ == "__main__":
    run()
