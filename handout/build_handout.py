# /// script
# requires-python = ">=3.10"
# dependencies = ["markdown>=3.5", "segno>=1.6"]
# ///
"""Build the printable participant handout (PDF) from README.md.

README.md stays the single source of truth: edit it, then rebuild with

    uv run handout/build_handout.py [--repo-url URL] [--event NAME] [--browser PATH]

An installed Microsoft Edge or Google Chrome prints the PDF in headless mode, so
no LaTeX or browser download is needed. The QR code and links point to
--repo-url (default: the git remote "origin").
"""

from __future__ import annotations

import argparse
import base64
import mimetypes
import os
import re
import shutil
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET
from pathlib import Path
from xml.dom import minidom

import markdown
import segno
from markdown.extensions import Extension
from markdown.preprocessors import Preprocessor
from markdown.treeprocessors import Treeprocessor

ROOT = Path(__file__).resolve().parent.parent
README = ROOT / "README.md"
DEFAULT_OUT = Path(__file__).resolve().parent / "agentic-ai-for-analysts-handout.pdf"
DEFAULT_EVENT = "Agentic Data Engineering Winter Bootcamp"
ARROW = "──►"
BROWSERS = [
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    r"%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe",
    r"%ProgramFiles%\Microsoft\Edge\Application\msedge.exe",
    r"%ProgramFiles%\Google\Chrome\Application\chrome.exe",
    r"%LocalAppData%\Google\Chrome\Application\chrome.exe",
    "microsoft-edge",
    "microsoft-edge-stable",
    "google-chrome",
    "chromium",
    "chromium-browser",
]

FONT = '"Segoe UI", -apple-system, "Helvetica Neue", Arial, sans-serif'
CSS = """
@page {
  size: A4;
  margin: 13mm 14mm 15mm;
  @bottom-left { content: __TITLE__; font: 7.5pt __FONT__; color: #6e7781; }
  @bottom-right { content: counter(page) " / " counter(pages); font: 7.5pt __FONT__; color: #6e7781; }
}
:root { --accent: #0f6cbd; --ink: #1f2328; --muted: #57606a; --line: #d0d7de; --code: #f6f8fa; --prompt: #eef5fc; --note: #fff8e5; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; color: var(--ink); font: 9.5pt/1.45 __FONT__; }
a { color: var(--accent); text-decoration: none; }
.eyebrow { color: var(--muted); font-size: 8pt; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; }
.qr { float: right; width: 40mm; margin: 0 0 3mm 6mm; text-align: center; }
.qr img { display: block; width: 25mm; height: 25mm; margin: 0 auto 1.5mm; }
.qr-caption { color: var(--muted); font-size: 7pt; line-height: 1.3; overflow-wrap: anywhere; }
.qr-caption strong { display: block; color: var(--ink); font-size: 8pt; }
h1 { margin: 1.5mm 0 3mm; color: var(--accent); font-size: 22pt; line-height: 1.15; text-wrap: balance; }
h2 { margin: 6mm 0 2.5mm; padding-bottom: 1.2mm; border-bottom: 1.2pt solid var(--accent); font-size: 14pt; break-after: avoid; }
h3 { margin: 5mm 0 2mm; font-size: 11.5pt; break-after: avoid; }
p { margin: 0 0 2.5mm; }
.lead-in { margin: 3.5mm 0 1.5mm; break-after: avoid; }
ul, ol { margin: 0 0 3mm; padding-left: 6mm; }
li { margin-bottom: 1mm; }
code { font-family: "Cascadia Mono", "SF Mono", Menlo, Consolas, monospace; font-size: 0.88em; }
p code, li code, td code { padding: 0.2mm 1mm; border-radius: 1mm; background: var(--code); overflow-wrap: anywhere; }
pre { margin: 0 0 3mm; padding: 2.2mm 3mm; border: 0.75pt solid var(--line); border-left: 3pt solid #8c959f; border-radius: 1.5mm; background: var(--code); line-height: 1.4; break-inside: avoid; }
pre, pre code { white-space: pre-wrap; overflow-wrap: anywhere; }
pre:has(code.language-text) { border-left-color: var(--accent); background: var(--prompt); }
blockquote { margin: 0 0 3mm; padding: 2mm 3mm; border-left: 3pt solid #d4a72c; border-radius: 1.5mm; background: var(--note); break-inside: avoid; }
blockquote p:last-child { margin-bottom: 0; }
table { width: 100%; margin: 1mm 0 4mm; border-collapse: collapse; font-size: 0.92em; }
th, td { padding: 1.4mm 2mm; border: 0.75pt solid var(--line); text-align: left; vertical-align: top; }
th { background: #f0f4f9; }
tr { break-inside: avoid; }
figure { margin: 2mm 0 4mm; text-align: center; break-inside: avoid; }
figure img { max-width: 100%; max-height: 66mm; border: 0.75pt solid var(--line); border-radius: 1.5mm; }
figcaption { margin-top: 1.2mm; color: var(--muted); font-size: 8.5pt; }
.flow { display: flex; clear: both; margin: 4mm 0 5mm; break-inside: avoid; }
.flow .step { flex: 1 1 0; padding: 2.2mm 1.5mm; border: 0.75pt solid var(--accent); border-radius: 2mm; background: #f3f8fd; text-align: center; }
.flow .step strong { display: block; color: var(--accent); font-size: 8.5pt; line-height: 1.2; }
.flow .step span { display: block; margin-top: 1mm; color: var(--muted); font-size: 7.5pt; line-height: 1.25; }
.flow .arrow { flex: 0 0 4.5mm; align-self: center; color: var(--accent); font-size: 11pt; text-align: center; }
"""


def git(*args: str) -> str:
    try:
        return subprocess.run(
            ["git", "-C", str(ROOT), *args], capture_output=True, text=True, check=True
        ).stdout.strip()
    except (OSError, subprocess.CalledProcessError):
        return ""


def default_repo_url() -> str:
    remote = git("remote", "get-url", "origin")
    match = re.match(
        r"^(?:[a-z+]+://)?(?:[^@/]+@)?github\.com[:/](.+?)(?:\.git)?/?$", remote
    )
    if match:
        return f"https://github.com/{match.group(1)}"
    return remote.removesuffix(".git") if remote.startswith("https://") else ""


def find_browser(explicit: str | None) -> str:
    for candidate in [explicit] if explicit else BROWSERS:
        path = os.path.expandvars(candidate)
        if os.path.isfile(path):
            return path
        if found := shutil.which(path):
            return found
    sys.exit(
        "No Microsoft Edge or Google Chrome found. Pass --browser with the path to one."
    )


def data_uri(path: Path) -> str:
    mime = mimetypes.guess_type(path.name)[0] or "application/octet-stream"
    return f"data:{mime};base64,{base64.b64encode(path.read_bytes()).decode()}"


def css_string(text: str) -> str:
    return '"' + text.replace("\\", "\\\\").replace('"', '\\"') + '"'


def flow_element(block: list[str]) -> ET.Element | None:
    """The README's pipeline: one line of names joined by arrows, one line of (notes)."""
    rows = [line for line in block if line.strip()]
    if len(rows) != 2 or ARROW not in rows[0]:
        return None
    names = [name.strip() for name in rows[0].split(ARROW)]
    notes = re.findall(r"\(([^)]*)\)", rows[1])
    if len(names) != len(notes):
        return None
    flow = ET.Element("div", {"class": "flow"})
    for index, (name, note) in enumerate(zip(names, notes)):
        if index:
            ET.SubElement(flow, "div", {"class": "arrow"}).text = "→"
        step = ET.SubElement(flow, "div", {"class": "step"})
        ET.SubElement(step, "strong").text = name
        ET.SubElement(step, "span").text = note
    return flow


class FlowPreprocessor(Preprocessor):
    """Draws the ASCII pipeline diagram as boxes, because it is too wide for a page."""

    def run(self, lines: list[str]) -> list[str]:
        out, index = [], 0
        while index < len(lines):
            if lines[index].strip() == "```text":
                end = next(
                    (
                        j
                        for j in range(index + 1, len(lines))
                        if lines[j].strip() == "```"
                    ),
                    None,
                )
                flow = flow_element(lines[index + 1 : end]) if end else None
                if flow is not None:
                    out += [
                        "",
                        self.md.htmlStash.store(
                            ET.tostring(flow, encoding="unicode", method="html")
                        ),
                        "",
                    ]
                    index = end + 1
                    continue
            out.append(lines[index])
            index += 1
        return out


class HandoutTree(Treeprocessor):
    """Print tweaks: captioned figures, labels kept with their block, embedded images, absolute links, QR code."""

    def __init__(self, md: markdown.Markdown, repo_url: str, branch: str):
        super().__init__(md)
        self.repo_url = repo_url
        self.branch = branch

    def run(self, root: ET.Element) -> None:
        for para in list(root.iter("p")):
            children = list(para)
            if (
                len(children) != 1
                or (para.text or "").strip()
                or (children[0].tail or "").strip()
            ):
                continue
            if children[0].tag == "img":
                para.tag = "figure"
                ET.SubElement(para, "figcaption").text = children[0].get("alt", "")
            elif children[0].tag == "strong":
                para.set("class", "lead-in")
        for img in root.iter("img"):
            src = img.get("src", "")
            if src and not re.match(r"^[a-z][a-z0-9+.-]*:", src, re.IGNORECASE):
                img.set("src", data_uri(ROOT / src))
        for link in root.iter("a"):
            href = link.get("href", "")
            if (
                self.repo_url
                and href
                and not re.match(r"^(?:[a-z][a-z0-9+.-]*:|#)", href, re.IGNORECASE)
            ):
                link.set("href", f"{self.repo_url}/blob/{self.branch}/{href}")
        if self.repo_url:
            # After the title, so the title keeps the full width and the QR code sits beside the intro.
            title = next((child for child in root if child.tag == "h1"), None)
            root.insert(
                list(root).index(title) + 1 if title is not None else 0,
                qr_aside(self.repo_url),
            )


class HandoutExtension(Extension):
    def __init__(self, repo_url: str, branch: str):
        super().__init__()
        self.repo_url = repo_url
        self.branch = branch

    def extendMarkdown(self, md: markdown.Markdown) -> None:
        # Runs before fenced_code (25); the tree pass runs after inline parsing (20).
        md.preprocessors.register(FlowPreprocessor(md), "handout_flow", 27)
        md.treeprocessors.register(
            HandoutTree(md, self.repo_url, self.branch), "handout_tree", 15
        )


def qr_aside(repo_url: str) -> ET.Element:
    box = ET.Element("div", {"class": "qr"})
    qr = segno.make(repo_url, error="m")
    ET.SubElement(
        box,
        "img",
        {
            "src": qr.svg_data_uri(dark="#1f2328", border=0, omitsize=True),
            "alt": "QR code to the lab files",
        },
    )
    caption = ET.SubElement(box, "div", {"class": "qr-caption"})
    ET.SubElement(caption, "strong").text = "Lab files"
    link = ET.SubElement(caption, "a", {"href": repo_url})
    segments = repo_url.removeprefix("https://").split("/")
    link.text = segments[0]
    for segment in segments[1:]:
        ET.SubElement(link, "wbr").tail = "/" + segment
    return box


def build_html(readme: str, event: str, repo_url: str, branch: str) -> str:
    md = markdown.Markdown(
        extensions=["extra", "sane_lists", HandoutExtension(repo_url, branch)],
        output_format="html",
    )
    content = md.convert(readme)
    heading = re.search(r"^# (.+)$", readme, re.MULTILINE)
    title = heading.group(1).strip() if heading else "Participant handout"

    page = ET.Element("html", {"lang": "en"})
    head = ET.SubElement(page, "head")
    ET.SubElement(head, "meta", {"charset": "utf-8"})
    ET.SubElement(head, "title").text = f"{title} (participant handout)"
    ET.SubElement(head, "style").text = CSS.replace(
        "__TITLE__", css_string(title)
    ).replace("__FONT__", FONT)
    body = ET.SubElement(page, "body")
    eyebrow = ET.SubElement(body, "div", {"class": "eyebrow"})
    eyebrow.text = f"{event} · Participant handout" if event else "Participant handout"
    marker = "HANDOUT-CONTENT-MARKER"
    eyebrow.tail = marker
    doctype = (
        minidom.getDOMImplementation().createDocumentType("html", None, None).toxml()
    )
    return doctype + ET.tostring(page, encoding="unicode", method="html").replace(
        marker, content
    )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument(
        "--repo-url",
        help='lab files URL for the QR code and links (default: git remote "origin"; "" omits them)',
    )
    parser.add_argument(
        "--event", default=DEFAULT_EVENT, help="event name above the title"
    )
    parser.add_argument("--browser", help="path to Microsoft Edge or Google Chrome")
    parser.add_argument("--out", type=Path, default=DEFAULT_OUT, help="PDF to write")
    args = parser.parse_args()

    repo_url = (
        default_repo_url() if args.repo_url is None else args.repo_url.rstrip("/")
    )
    branch = git("rev-parse", "--abbrev-ref", "HEAD") or "main"
    document = build_html(
        README.read_text(encoding="utf-8"), args.event, repo_url, branch
    )
    browser = find_browser(args.browser)
    out = args.out.resolve()
    out.unlink(missing_ok=True)
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
        page = Path(tmp, "handout.html")
        page.write_text(document, encoding="utf-8")
        result = subprocess.run(
            [
                browser,
                "--headless",
                "--disable-gpu",
                "--no-first-run",
                "--no-default-browser-check",
                f"--user-data-dir={Path(tmp, 'profile')}",
                "--no-pdf-header-footer",
                "--generate-pdf-document-outline",
                f"--print-to-pdf={out}",
                page.as_uri(),
            ],
            capture_output=True,
            check=False,
            text=True,
            timeout=180,
        )
    if not out.exists():
        sys.exit(f"Printing failed with {browser}:\n{result.stderr.strip()[-2000:]}")
    print(
        f"Wrote {out} ({out.stat().st_size // 1024} KB), lab files link: {repo_url or 'none'}"
    )


if __name__ == "__main__":
    main()
