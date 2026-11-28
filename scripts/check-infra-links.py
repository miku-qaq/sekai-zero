"""Fetch external teaching references and verify immutable GitHub source line anchors."""
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import re
import subprocess
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urldefrag
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
INDEX = """
import {chapters,projects} from './content/infra/books/library.ts';
import {lessons} from './content/infra/catalog.ts';
import {reviews} from './content/infra/reviews.ts';
import {papers} from './content/infra/papers.ts';
import {readingMap} from './content/infra/reading-map.ts';
import {simulations} from './lib/infra-simulation.ts';
const books = [
  ...chapters.flatMap(e=>[...e.chapter.sources,...(e.chapter.links ?? [])].map(s=>s.url)),
  ...projects.flatMap(p=>p.sources.map(s=>s.url)),
];
console.log(JSON.stringify({books, all: [
  ...books,
  ...lessons.flatMap(l => l.references.map(s => s.url)),
  ...Object.values(reviews).map(r=>r.source),
  ...papers.flatMap(p => [p.url,p.code].filter(Boolean)),
  ...readingMap.flatMap(group=>group.entries.map(entry=>entry.source)),
  ...Object.values(simulations).map(s => s.source[1]),
]}));
"""
AGENTS = (
    "SEKAI-ZERO-Infra-source-check/1.0 (+https://github.com/miku-qaq/sekai-zero)",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "Mozilla/5.0",
)
GITHUB_BLOB = re.compile(r"https://github\.com/([^/]+/[^/]+)/blob/([0-9a-f]{40})/(.+)")
LINES = re.compile(r"L(\d+)(?:-L(\d+))?")


def fetch(url, *, whole_file=False):
    """Keep a response sample for documents and original bytes for source files."""
    url = quote(url, safe=":/?=&%+;,~@!$'()*")
    # GitHub negotiates its HTML view separately from its raw source endpoint.
    # Some publishers also offer distinct representations to PDF and HTML clients.
    if whole_file:
        accepts = ("*/*", "text/plain", "*/*")
    elif url.lower().endswith(".pdf"):
        accepts = ("application/pdf", "application/pdf,*/*;q=0.8", "text/html")
    else:
        accepts = ("text/html", "text/html,application/xhtml+xml,*/*;q=0.8", "text/html")
    for agent, accept in zip(AGENTS, accepts):
        request = Request(url, headers={"User-Agent": agent, "Accept": accept})
        try:
            with urlopen(request, timeout=15) as response:
                body = response.read() if whole_file else response.read(4096)
                if response.status == 200 and body:
                    return body, None
                issue = f"empty or unexpected HTTP {response.status} response"
        except HTTPError as error:
            issue = f"HTTP {error.code}"
            if error.code in (404, 410):
                break
        except (URLError, TimeoutError, OSError) as error:
            issue = str(error)
    return None, issue


def audit_document(item):
    url, anchors = item
    _, issue = fetch(url)
    broken = []
    if anchors:
        match = GITHUB_BLOB.fullmatch(url)
        if not match:
            return issue, [(anchor, "expected an immutable 40-hex GitHub commit") for anchor in anchors]
        repo, sha, path = match.groups()
        raw, source_issue = fetch(f"https://raw.githubusercontent.com/{repo}/{sha}/{path}", whole_file=True)
        if source_issue:
            return issue, [(anchor, source_issue) for anchor in anchors]
        if raw.lstrip().lower().startswith((b"<!doctype html", b"<html")):
            return issue, [(anchor, "received HTML instead of source bytes") for anchor in anchors]
        # Only LF separates source lines on GitHub. splitlines() also splits form feeds.
        lines = raw.split(b"\n")
        count = len(lines) - int(lines[-1] == b"")
        for anchor in sorted(anchors):
            bounds = LINES.fullmatch(anchor)
            if not bounds:
                broken.append((anchor, "invalid GitHub line anchor"))
                continue
            start, end = map(int, (bounds[1], bounds[2] or bounds[1]))
            if not 1 <= start <= end <= count:
                broken.append((anchor, f"line range outside 1..{count}"))
    return issue, broken


def main():
    index = subprocess.check_output(
        ["node", "--experimental-strip-types", "--input-type=module", "-e", INDEX], cwd=ROOT, text=True,
    )
    refs = json.loads(index)
    urls = sorted({urldefrag(url).url for url in refs["all"] if url.startswith(("https://", "http://"))})
    documents = {url: set() for url in urls}
    for link in refs["books"]:
        url, fragment = urldefrag(link)
        if url.startswith("https://github.com/") and fragment.startswith("L"):
            documents[url].add(fragment)

    failed_documents = failed_anchors = 0
    with ThreadPoolExecutor(max_workers=6) as pool:
        for url, (issue, broken) in zip(documents, pool.map(audit_document, documents.items())):
            if issue:
                failed_documents += 1
                print(f"{issue}: {url}", flush=True)
            for anchor, error in broken:
                print(f"{error}: {url}#{anchor}", flush=True)
            failed_anchors += len(broken)
    anchor_count = sum(map(len, documents.values()))
    print(f"{len(urls)-failed_documents}/{len(urls)} external documents returned content.")
    print(f"{anchor_count-failed_anchors}/{anchor_count} textbook and project GitHub line anchors "
          f"checked against pinned source in {sum(bool(a) for a in documents.values())} files.")
    return bool(failed_documents or failed_anchors)


if __name__ == "__main__":
    raise SystemExit(main())
