"""Check teaching sources via the system proxy configuration without downloading full papers."""
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import subprocess
from urllib.error import HTTPError, URLError
from urllib.parse import urldefrag
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
INDEX = """
import {lessons} from './content/infra/catalog.ts';
import {reviews} from './content/infra/reviews.ts';
import {papers} from './content/infra/papers.ts';
import {simulations} from './lib/infra-simulation.ts';
console.log(JSON.stringify([
  ...lessons.flatMap(l => l.references.map(s => s.url)),
  ...Object.values(reviews).map(r=>r.source),
  ...papers.flatMap(p => [p.url,p.code].filter(Boolean)),
  ...Object.values(simulations).map(s => s.source[1]),
]));
"""


def check(url):
    for attempt in range(2):
        try:
            request = Request(url, headers={"User-Agent": "Mozilla/5.0 (compatible; SEKAI-Infra-LinkCheck/1.0)"})
            with urlopen(request, timeout=12) as response:
                if response.status == 200 and response.read(512):
                    return url, None
                return url, f"unexpected or empty HTTP {response.status} response"
        except HTTPError as error:
            if error.code < 500 or attempt:
                return url, f"HTTP {error.code}"
        except (URLError, TimeoutError, OSError) as error:
            if attempt:
                return url, str(error)


def main():
    index = subprocess.check_output(
        ["node", "--experimental-strip-types", "--input-type=module", "-e", INDEX],
        cwd=ROOT, text=True,
    )
    urls = sorted({urldefrag(url).url for url in json.loads(index)})
    with ThreadPoolExecutor(max_workers=5) as pool:
        failures = [(url, issue) for url, issue in pool.map(check, urls) if issue]
    for url, issue in failures:
        print(f"{issue}: {url}")
    print(f"{len(urls)-len(failures)}/{len(urls)} external documents returned content. "
          "Review fragment targets and source claims separately.")
    return bool(failures)


if __name__ == "__main__":
    raise SystemExit(main())
