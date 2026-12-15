#!/usr/bin/env python3
"""Parse diagnostic/pre/post/miniTOEFL materials into content/bank/seed-diagnostics.json."""

from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
import xml.etree.ElementTree as ET
import zipfile
from collections import Counter
from pathlib import Path

W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
S = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
R = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}"

MATERIALS_ROOT = Path("/Users/developer/Downloads/referensi_web_luna")
DEFAULT_MATERIALS = MATERIALS_ROOT / "MATERIALS"
OUTPUT_PATH = Path(__file__).resolve().parent.parent / "content/bank/seed-diagnostics.json"
KEY_FILE = "Answer Key For TOEFL_Revised.xlsx"
SUBJECTS = ("listening", "structure", "written", "reading")


def collapse(text: str) -> str:
    return " ".join(text.replace("\u00a0", " ").split())


def is_underlined(run: ET.Element) -> bool:
    rpr = run.find(W + "rPr")
    if rpr is None:
        return False
    u = rpr.find(W + "u")
    return u is not None and u.get(W + "val", "single") != "none"


def docx_paragraphs(path: Path) -> list[dict]:
    with zipfile.ZipFile(path) as zf:
        root = ET.fromstring(zf.read("word/document.xml"))
    body = root.find(W + "body")
    paragraphs: list[dict] = []

    def walk(el: ET.Element) -> None:
        if el.tag == W + "p":
            runs = []
            for r in el.iter(W + "r"):
                text = "".join(t.text or "" for t in r.findall(W + "t"))
                if text:
                    runs.append({"text": text, "u": is_underlined(r)})
            text = "".join(r["text"] for r in runs)
            paragraphs.append({"text": text, "clean": collapse(text), "runs": runs, "el": el})
        elif el.tag == W + "tbl":
            for tr in el.findall(W + "tr"):
                for tc in tr.findall(W + "tc"):
                    for child in tc:
                        walk(child)
        elif el.tag == W + "sdt":
            content = el.find(W + "sdtContent")
            if content is not None:
                for child in content:
                    walk(child)

    if body is not None:
        for child in body:
            walk(child)
    return paragraphs


def read_key_sheets(path: Path) -> dict[str, dict[str, dict[int, str]]]:
    with zipfile.ZipFile(path) as zf:
        names = set(zf.namelist())
        shared: list[str] = []
        if "xl/sharedStrings.xml" in names:
            root = ET.fromstring(zf.read("xl/sharedStrings.xml"))
            for si in root.findall(S + "si"):
                shared.append("".join(t.text or "" for t in si.iter(S + "t")))
        wb = ET.fromstring(zf.read("xl/workbook.xml"))
        rels = ET.fromstring(zf.read("xl/_rels/workbook.xml.rels"))
        relmap = {r.attrib["Id"]: r.attrib["Target"] for r in rels}
        result: dict[str, dict[str, dict[int, str]]] = {}
        for sh in wb.iter(S + "sheet"):
            name = sh.attrib["name"]
            target = relmap[sh.attrib[R + "id"]]
            if not target.startswith("xl/"):
                target = "xl/" + target.lstrip("/")
            sheet_root = ET.fromstring(zf.read(target))
            cols: dict[str, dict[int, str]] = {}
            for row in sheet_root.iter(S + "row"):
                row_num = int(row.attrib["r"])
                for c in row.findall(S + "c"):
                    v = c.find(S + "v")
                    if v is None or not v.text:
                        continue
                    value = v.text
                    if c.attrib.get("t") == "s":
                        value = shared[int(value)]
                    col = "".join(ch for ch in c.attrib.get("r", "") if ch.isalpha())
                    value = str(value).strip().upper()
                    if col and value:
                        cols.setdefault(col, {})[row_num] = value
            result[name] = cols
    return result


def key_sequence(cols: dict[int, str], count: int, label: str) -> list[str] | None:
    values = [cols.get(i) for i in range(1, count + 1)]
    if any(v not in list("ABCD") for v in values):
        return None
    return values  # type: ignore[return-value]


def is_label_only(text: str) -> bool:
    stripped = collapse(text)
    return bool(re.fullmatch(r"[A-D\s]+", stripped) and re.search(r"[A-D]", stripped))


def footer_like(text: str) -> bool:
    t = text.strip()
    return (
        not t
        or t.lower().startswith("taken from")
        or t.lower().startswith("this is the end")
        or t == "STOP"
        or t in {"STOP STOP"}
        or t.lower().startswith("section 2 only")
        or t.lower().startswith("stop")
    )


def clean_option(text: str) -> str:
    text = collapse(text)
    text = re.sub(r"^(?:\([A-D]\)|\[[A-D]\]|[A-D][.)])\s*", "", text)
    return text.strip()


def add_item(
    items: list[dict],
    stats: Counter,
    skips: Counter,
    source: str,
    subject: str,
    prompt: str,
    options: list[str],
    answer_letter: str | None,
    audio_src: str | None = None,
    explanation: str | None = None,
) -> None:
    if answer_letter not in list("ABCD"):
        skips[f"{source}/{subject}: missing/invalid key"] += 1
        return
    cleaned = [clean_option(o) for o in options]
    if not prompt or not prompt.strip():
        skips[f"{source}/{subject}: empty prompt"] += 1
        return
    if not (2 <= len(cleaned) <= 6):
        skips[f"{source}/{subject}: bad option count ({len(cleaned)})"] += 1
        return
    if any(not o for o in cleaned):
        skips[f"{source}/{subject}: empty option"] += 1
        return
    if len(set(cleaned)) != len(cleaned):
        skips[f"{source}/{subject}: duplicate option text"] += 1
        return
    idx = ord(answer_letter) - ord("A")
    if idx < 0 or idx >= len(cleaned):
        skips[f"{source}/{subject}: answer out of range"] += 1
        return
    payload: dict = {
        "kind": "choice",
        "prompt": prompt.strip(),
        "options": cleaned,
        "accepted": [cleaned[idx]],
    }
    if audio_src:
        payload["audioSrc"] = audio_src
    if explanation:
        payload["explanation"] = explanation
    items.append({"subject": subject, "payload": payload})
    stats[f"{source}/{subject}"] += 1


def split_inline_options(text: str) -> list[str]:
    line = collapse(text)
    # Some listening option paragraphs contain an A and B option on one line.
    if re.search(r"\s[B-D]\.\s", line):
        parts = re.split(r"\s+(?=[B-D]\.\s)", line)
        return [p.strip() for p in parts if p.strip()]
    return [line]


def strip_leading_option_label(text: str) -> str:
    return re.sub(r"^(?:[A-D]\.\s*)+", "", collapse(text)).strip()


def parse_pre_post_listening(
    path: Path, source: str, keys: list[str], items: list, stats: Counter, skips: Counter
) -> None:
    paras = [p["clean"] for p in docx_paragraphs(path) if p["clean"]]
    part_indices = {}
    for letter in ("A", "B", "C"):
        idx = next((i for i, t in enumerate(paras) if t == f"Part {letter}"), None)
        if idx is None:
            skips[f"{source}/listening: missing Part {letter}"] += 15
            continue
        part_indices[letter] = idx
    ranges = [("A", 1, 30, 30), ("B", 31, 38, 8), ("C", 39, 50, 12)]
    all_options: list[list[str]] = []
    for letter, q_start, q_end, q_count in ranges:
        if letter not in part_indices:
            all_options.append([])
            continue
        start = part_indices[letter]
        nexts = [v for k, v in part_indices.items() if v > start]
        end = min(nexts) if nexts else len(paras)
        segment = paras[start + 1 : end]
        expanded: list[str] = []
        for line in segment:
            expanded.extend(split_inline_options(line))
        tail = expanded[-(q_count * 4) :]
        if len(tail) != q_count * 4:
            skips[f"{source}/listening: Part {letter} option count"] += q_count
            continue
        for i in range(q_count):
            opts = [strip_leading_option_label(x) for x in tail[i * 4 : i * 4 + 4]]
            all_options.append(opts)
    if len(all_options) != 50:
        skips[f"{source}/listening: unexpected structure"] += 1
        return
    for q, options in enumerate(all_options, 1):
        if len(options) != 4 or any(not o for o in options):
            skips[f"{source}/listening: bad options group"] += 1
            continue
        add_item(
            items,
            stats,
            skips,
            source,
            "listening",
            "Listen and choose the best answer.",
            options,
            keys[q - 1] if q - 1 < len(keys) else None,
        )


def parse_mini_listening(
    path: Path, keys: list[str], items: list, stats: Counter, skips: Counter
) -> None:
    docx_path = path
    paras = [p["clean"] for p in docx_paragraphs(docx_path) if p["clean"]]
    # Part A starts at SECTION 1; Part B/C headings are embedded with directions.
    idx_b = next((i for i, t in enumerate(paras) if t.startswith("Part B")), None)
    idx_c = next((i for i, t in enumerate(paras) if t.startswith("Part C")), None)
    idx_s2 = next((i for i, t in enumerate(paras) if t.startswith("SECTION 2")), None)
    if None in (idx_b, idx_c, idx_s2):
        skips["mini/listening: missing part boundary"] += 20
        return
    ranges = [("A", 0, idx_b, 10), ("B", idx_b, idx_c, 5), ("C", idx_c, idx_s2, 5)]
    audio_map = {
        1: "MATERIALS/miniTOEFL v.1.0/2_ Listening - Part A 1-10.mp3",
        11: "MATERIALS/miniTOEFL v.1.0/4_ Listening - Part B 11-15.mp3",
        16: "MATERIALS/miniTOEFL v.1.0/6_ Listening - Part C 16-19.mp3",
        20: "MATERIALS/miniTOEFL v.1.0/7_ Listening - Part C 20.mp3",
    }

    def audio_for(q: int) -> str:
        if 1 <= q <= 10:
            return audio_map[1]
        if 11 <= q <= 15:
            return audio_map[11]
        if 16 <= q <= 19:
            return audio_map[16]
        if q == 20:
            return audio_map[20]
        return ""

    all_groups: list[list[str]] = []
    for letter, start, end, q_count in ranges:
        options: list[str] = []
        for line in paras[start:end]:
            # strip an optional leading question number
            line2 = re.sub(r"^\d+\.\s*", "", line)
            m = re.match(r"^\(([A-D])\)\s*(.*)$", line2)
            if m:
                options.append(m.group(2).strip())
        tail = options[-(q_count * 4) :]
        if len(tail) != q_count * 4:
            skips[f"mini/listening: Part {letter} option count"] += q_count
            continue
        for i in range(q_count):
            all_groups.append(tail[i * 4 : i * 4 + 4])
    if len(all_groups) != 20:
        skips["mini/listening: unexpected structure"] += 1
        return
    for q, options in enumerate(all_groups, 1):
        if len(options) != 4 or any(not o for o in options):
            skips["mini/listening: bad options group"] += 1
            continue
        add_item(
            items,
            stats,
            skips,
            "mini",
            "listening",
            "Listen and choose the best answer.",
            options,
            keys[q - 1] if q - 1 < len(keys) else None,
            audio_src=audio_for(q),
        )


def parse_pre_post_structure(
    path: Path, source: str, keys: list[str], items: list, stats: Counter, skips: Counter
) -> None:
    paras = [p["clean"] for p in docx_paragraphs(path) if p["clean"]]
    # structure starts after first "Now ... begin work on the questions."
    begins = [i for i, t in enumerate(paras) if "begin work on the questions" in t.lower()]
    written_idx = next((i for i, t in enumerate(paras) if t == "Written Expression"), None)
    if not begins or written_idx is None:
        skips[f"{source}/structure: missing boundaries"] += 15
        return
    start = begins[0] + 1
    blocks: dict[int, list[str]] = {}
    cur = None
    for line in paras[start:written_idx]:
        m = re.match(r"^(\d+)\s*\.\s*(.*)$", line)
        if m and 1 <= int(m.group(1)) <= 15:
            cur = int(m.group(1))
            blocks[cur] = []
            if m.group(2).strip():
                blocks[cur].append(m.group(2).strip())
        elif cur is not None:
            blocks[cur].append(line)
    fixes = {
        ("pre", 5): (
            "The greenhouse effect occursheat radiated from the Sun.",
            "The greenhouse effect occurs ____ heat radiated from the Sun.",
        ),
        ("pre", 15): (
            "According to the World Health Organization,any of the six mostdangerous diseases to break out, it could be cause for quarantine.",
            "According to the World Health Organization, ____ any of the six most dangerous diseases to break out, it could be cause for quarantine.",
        ),
    }
    for q in range(1, 16):
        lines = blocks.get(q, [])
        if len(lines) < 5:
            skips[f"{source}/structure: incomplete question block"] += 1
            continue
        prompt = collapse(" ".join(lines[:-4]))
        options = lines[-4:]
        for (src, num), (old, new) in fixes.items():
            if src == source and num == q and old in prompt:
                prompt = prompt.replace(old, new)
        add_item(
            items,
            stats,
            skips,
            source,
            "structure",
            prompt,
            options,
            keys[q - 1] if q - 1 < len(keys) else None,
        )


def parse_mini_structure(
    path: Path, keys: list[str], items: list, stats: Counter, skips: Counter
) -> None:
    paras = [p["clean"] for p in docx_paragraphs(path) if p["clean"]]
    begins = [i for i, t in enumerate(paras) if "begin work on the questions" in t.lower()]
    written_idx = next((i for i, t in enumerate(paras) if t.startswith("Written Expression")), None)
    if not begins or written_idx is None:
        skips["mini/structure: missing boundaries"] += 10
        return
    start = begins[0] + 1
    blocks: dict[int, list[str]] = {}
    cur = None
    for line in paras[start:written_idx]:
        m = re.match(r"^(\d+)\.\s*(.*)$", line)
        if m and 1 <= int(m.group(1)) <= 10:
            cur = int(m.group(1))
            blocks[cur] = []
            if m.group(2).strip():
                blocks[cur].append(m.group(2).strip())
        elif cur is not None:
            blocks[cur].append(line)
    for q in range(1, 11):
        lines = blocks.get(q, [])
        if len(lines) < 5:
            skips["mini/structure: incomplete question block"] += 1
            continue
        prompt = collapse(" ".join(lines[:-4]))
        options = [re.sub(r"^[a-d]\.\s*", "", x) for x in lines[-4:]]
        add_item(
            items,
            stats,
            skips,
            "mini",
            "structure",
            prompt,
            options,
            keys[q - 1] if q - 1 < len(keys) else None,
        )


def merge_underlined_runs(runs: list[dict]) -> list[str]:
    segments: list[str] = []
    cur = ""
    prev_u = False
    for run in runs:
        text = run["text"]
        if not text:
            continue
        if run["u"]:
            if prev_u:
                cur += text
            else:
                if cur.strip():
                    segments.append(collapse(cur))
                cur = text
            prev_u = True
        else:
            if prev_u and cur and text and cur[-1].isalnum() and (text[0].isalnum()):
                m = re.match(r"\S+", text)
                if m:
                    cur += m.group(0)
            if cur.strip():
                segments.append(collapse(cur))
            cur = ""
            prev_u = False
    if cur.strip():
        segments.append(collapse(cur))
    return [s for s in segments if s]


def written_sentence_from_paragraphs(paragraphs: list[dict]) -> str:
    pieces: list[str] = []
    for para in paragraphs:
        txt = para["clean"]
        if footer_like(txt) or is_label_only(txt):
            continue
        # Rebuild from runs so marker runs (standalone non-underlined A-D) are omitted.
        buf = ""
        for idx, run in enumerate(para["runs"]):
            raw = run["text"]
            stripped = raw.strip()
            if (
                not run["u"]
                and stripped in list("ABCD")
                and len(stripped) == 1
                and buf.strip()
                and (raw.startswith(" ") or buf.endswith(" "))
            ):
                continue
            buf += raw
        buf = collapse(buf)
        if buf and not footer_like(buf) and not is_label_only(buf):
            pieces.append(buf)
    sentence = collapse(" ".join(pieces))
    sentence = re.sub(r"^\s*\d+\s*\.?\s*", "", sentence)
    # Repair line-wrap artifacts where a period was inserted before a lowercase continuation.
    sentence = re.sub(r"\. ([a-z])", r" \1", sentence)
    return sentence.strip()


def parse_pre_post_written(
    path: Path, source: str, keys: list[str], items: list, stats: Counter, skips: Counter
) -> None:
    paragraphs = [p for p in docx_paragraphs(path) if p["clean"]]
    begins = [i for i, p in enumerate(paragraphs) if "begin work on the questions" in p["clean"].lower()]
    if not begins:
        skips[f"{source}/written: missing start"] += 25
        return
    start = begins[-1] + 1
    groups: dict[int, list[dict]] = {}
    cur = None
    for p in paragraphs[start:]:
        m = re.match(r"^(\d+)\s*[.\s]", p["clean"])
        if m and 16 <= int(m.group(1)) <= 40:
            cur = int(m.group(1))
            groups[cur] = [p]
        elif cur is not None:
            groups[cur].append(p)
    for q in range(16, 41):
        group = groups.get(q, [])
        segments = merge_underlined_runs([r for p in group for r in p["runs"]])
        sentence = written_sentence_from_paragraphs(group)
        # remove the question number prefix from the first paragraph's sentence text
        sentence = re.sub(r"^\s*\d+\s*\.\s*", "", sentence).strip()
        if len(segments) != 4:
            skips[f"{source}/written: not 4 underlined segments"] += 1
            continue
        if not sentence:
            skips[f"{source}/written: empty sentence"] += 1
            continue
        add_item(
            items,
            stats,
            skips,
            source,
            "written",
            sentence,
            segments,
            keys[q - 16] if q - 16 < len(keys) else None,
        )


def parse_mini_written(
    pdf_path: Path, keys: list[str], items: list, stats: Counter, skips: Counter
) -> None:
    try:
        from pypdf import PdfReader
    except Exception:
        skips["mini/written: pypdf unavailable"] += 15
        return
    # word bboxes via pdftotext -bbox-layout
    try:
        proc = subprocess.run(
            ["pdftotext", "-bbox-layout", str(pdf_path), "-"],
            check=True,
            capture_output=True,
            text=True,
        )
        raw = proc.stdout
    except Exception:
        skips["mini/written: pdftotext unavailable"] += 15
        return
    page_chunks = re.split(r"<page\b[^>]*>", raw)[1:]
    words_by_page: list[list[dict]] = []
    for chunk in page_chunks:
        ws = []
        for m in re.finditer(
            r'<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">(.*?)</word>',
            chunk,
        ):
            ws.append(
                {
                    "x0": float(m.group(1)),
                    "y0": float(m.group(2)),
                    "x1": float(m.group(3)),
                    "y1": float(m.group(4)),
                    "t": m.group(5)
                    .replace("&amp;", "&")
                    .replace("&lt;", "<")
                    .replace("&gt;", ">")
                    .replace("&#39;", "'")
                    .replace("&quot;", '"'),
                }
            )
        words_by_page.append(ws)
    reader = PdfReader(str(pdf_path))

    def page_rects(pi: int) -> list[dict]:
        data = reader.pages[pi].get_contents().get_data().decode("latin1")
        rects = []
        for a, b, c, d in re.findall(r"([\d.]+) ([\d.]+) ([\d.]+) ([\d.]+) re", data):
            x, y, w, h = map(float, (a, b, c, d))
            if h < 2 and w > 3 and 80 < x < 560 and y > 20:
                rects.append({"x0": x, "x1": x + w, "ytop": 792 - y - h})
        return rects

    wp = None
    for pi, ws in enumerate(words_by_page):
        if any(w["t"] == "Written" and w["y0"] < 130 for w in ws) and any(
            w["t"] == "Expression" for w in ws
        ):
            wp = pi
            break
    if wp is None:
        skips["mini/written: Written Expression page not found"] += 15
        return
    for q in range(11, 26):
        found = None
        for pi in range(wp, len(words_by_page)):
            for w in words_by_page[pi]:
                if w["t"] == f"{q}." and w["x0"] < 110:
                    found = (pi, w)
                    break
            if found:
                break
        if not found:
            skips["mini/written: question not found"] += 1
            continue
        pi, w0 = found
        ws = words_by_page[pi]
        y = w0["y0"]
        stop_ys = [
            w["y0"]
            for w in ws
            if w["y0"] > y + 5
            and (
                w["t"] == "STOP"
                or (re.fullmatch(r"\d+\.", w["t"]) and int(w["t"][:-1]) > q and w["x0"] < 110)
                or w["t"].startswith("GO")
            )
        ]
        endy = min(stop_ys) if stop_ys else y + 200
        region = [w for w in ws if y - 2 <= w["y0"] < endy - 1 and w["x0"] > 85 and w["y0"] < 700]
        rows: dict[float, list[dict]] = {}
        for w in region:
            rows.setdefault(round(w["y0"], 1), []).append(w)
        sent_rows: list[tuple[float, list[dict]]] = []
        label_words: list[dict] = []
        for ry in sorted(rows):
            rws = sorted(rows[ry], key=lambda z: z["x0"])
            if all(w["t"] in list("ABCD") and len(w["t"]) == 1 for w in rws):
                label_words.extend(rws)
            else:
                sent_rows.append((ry, rws))
        rects = [r for r in page_rects(pi) if y - 3 <= r["ytop"] < endy - 1]
        if len(label_words) < 4 or not rects:
            skips["mini/written: labels or underlines missing"] += 1
            continue
        # Assign each rect to the nearest label letter on the row below it.
        by_label: dict[str, list[dict]] = {L: [] for L in "ABCD"}
        for r in rects:
            cx = (r["x0"] + r["x1"]) / 2
            best = None
            for lw in label_words:
                if lw["y0"] < r["ytop"] - 3:
                    continue
                lcx = (lw["x0"] + lw["x1"]) / 2
                score = abs(lcx - cx) + max(0.0, lw["y0"] - r["ytop"] - 23) * 20
                if best is None or score < best[0]:
                    best = (score, lw["t"])
            if best:
                by_label[best[1]].append(r)
        if any(not by_label[L] for L in "ABCD"):
            skips["mini/written: A-D underline mapping incomplete"] += 1
            continue
        # Build sentence tokens with markers before the first word of each underlined group.
        seg_info: list[tuple[str, tuple[int, int], list[dict]]] = []
        ok = True
        for L in "ABCD":
            # Underlined rect group can split across adjacent words; use its min/max x on the matching row.
            rect_group = sorted(by_label[L], key=lambda r: r["x0"])
            # If multiple lines (rare), keep the first; otherwise union contiguous span.
            rows_for_group = []
            for r in rect_group:
                best_row = None
                for ridx, (ry, rws) in enumerate(sent_rows):
                    ry1 = max(w["y1"] for w in rws)
                    if ry - 3 <= r["ytop"] <= ry1 + 4:
                        best_row = ridx
                        break
                if best_row is None:
                    # nearest row vertically
                    best_row = min(
                        range(len(sent_rows)),
                        key=lambda i: min(abs(sent_rows[i][0] - r["ytop"]), abs(max(w["y1"] for w in sent_rows[i][1]) - r["ytop"])),
                    )
                rows_for_group.append((best_row, r))
            # choose earliest row for marker; assume single row segment
            row_idx = min(x[0] for x in rows_for_group)
            x0 = min(r["x0"] for r in rect_group)
            x1 = max(r["x1"] for r in rect_group)
            _, rws = sent_rows[row_idx]
            overlapping = [w for w in rws if min(w["x1"], x1) > max(w["x0"], x0) + 2]
            if not overlapping:
                ok = False
                break
            first_word = overlapping[0]
            seg_info.append((L, (row_idx, id(first_word)), overlapping))
        if not ok:
            skips["mini/written: segment text mapping failed"] += 1
            continue
        # Sort underlined segments in A-D order for the option list.
        seg_map = {L: collapse(" ".join(w["t"] for w in wlist)) for L, _, wlist in seg_info}
        options = [seg_map[L] for L in "ABCD"]
        prompt_words = []
        for ridx, (ry, rws) in enumerate(sent_rows):
            for w in rws:
                if w is w0:
                    continue
                prompt_words.append(w["t"])
        sentence = collapse(" ".join(prompt_words))
        # remove leading question number if it slipped in
        sentence = re.sub(r"^\s*\d+\s*\.\s*", "", sentence)
        if not sentence:
            skips["mini/written: empty sentence"] += 1
            continue
        add_item(
            items,
            stats,
            skips,
            "mini",
            "written",
            sentence,
            options,
            keys[q - 11] if q - 11 < len(keys) else None,
        )


def parse_reading(
    path: Path,
    source: str,
    keys: list[str],
    items: list,
    stats: Counter,
    skips: Counter,
    mini: bool = False,
) -> None:
    paras = [p["clean"] for p in docx_paragraphs(path) if p["clean"]]
    begins = [i for i, t in enumerate(paras) if "begin work on the question" in t.lower()]
    if not begins:
        skips[f"{source}/reading: missing start"] += 1
        return
    start = begins[-1] + 1
    header_re = re.compile(r"^Questions?\s+(\d+)\s*[-–—]\s*(\d+)\s*(.*)$", re.I)
    # First pass: find passage headers.
    headers: list[tuple[int, int, int, str]] = []
    for i in range(start, len(paras)):
        m = header_re.match(paras[i])
        if m:
            a, b, rest = int(m.group(1)), int(m.group(2)), m.group(3).strip()
            headers.append((i, a, b, rest))
    if not headers:
        skips[f"{source}/reading: no passage headers"] += 1
        return
    total_q = headers[-1][2]
    if len(keys) < total_q:
        skips[f"{source}/reading: answer key too short"] += total_q
        return
    for hidx, (header_pos, start_q, end_q, inline_passage) in enumerate(headers):
        next_header_pos = headers[hidx + 1][0] if hidx + 1 < len(headers) else len(paras)
        passage_parts: list[str] = []
        if inline_passage:
            passage_parts.append(inline_passage)
        body = paras[header_pos + 1 : next_header_pos]
        # Group question blocks, collecting passage paragraphs before the first question.
        blocks: dict[int, list[str]] = {}
        cur = None
        expected = start_q
        for line in body:
            if footer_like(line):
                continue
            m = re.match(r"^(\d+)\s*[.)]\s*(.*)$", line)
            if m and int(m.group(1)) == expected and start_q <= expected <= end_q:
                cur = expected
                blocks[cur] = []
                if m.group(2).strip():
                    blocks[cur].append(m.group(2).strip())
                expected += 1
            elif cur is None:
                if not m:
                    passage_parts.append(line)
            else:
                blocks[cur].append(line)
        passage = collapse("\n".join(passage_parts)) if not mini else "\n".join(passage_parts)
        passage = passage.strip()
        if not passage and not mini:
            skips[f"{source}/reading: missing passage"] += end_q - start_q + 1
            continue
        if not passage and mini:
            skips[f"{source}/reading: missing passage"] += end_q - start_q + 1
            continue
        for q in range(start_q, end_q + 1):
            lines = blocks.get(q, [])
            if len(lines) < 5:
                skips[f"{source}/reading: incomplete question block"] += 1
                continue
            prompt_lines = lines[:-4]
            option_lines = lines[-4:]
            qtext = collapse(" ".join(prompt_lines))
            qtext = re.sub(r"^\s*\d+\s*[.)]\s*", "", qtext)
            qtext = re.sub(r"^\s*\d+(?=[A-Za-z\"'])", "", qtext).strip()
            opts = []
            for opt in option_lines:
                o = clean_option(opt)
                opts.append(o)
            if not qtext:
                skips[f"{source}/reading: empty question"] += 1
                continue
            full_prompt = f"{passage}\n\n{qtext}" if passage else qtext
            add_item(
                items,
                stats,
                skips,
                source,
                "reading",
                full_prompt,
                opts,
                keys[q - 1] if q - 1 < len(keys) else None,
            )


def validate_item(item: dict, material_root: Path) -> str | None:
    if item.get("subject") not in SUBJECTS:
        return "invalid subject"
    p = item.get("payload")
    if not isinstance(p, dict):
        return "missing payload"
    if p.get("kind") != "choice":
        return "invalid kind"
    if not isinstance(p.get("prompt"), str) or not p["prompt"].strip():
        return "empty prompt"
    opts = p.get("options")
    if not isinstance(opts, list) or not (2 <= len(opts) <= 6):
        return "bad options"
    if any(not isinstance(o, str) or not o.strip() for o in opts):
        return "empty option"
    acc = p.get("accepted")
    if not isinstance(acc, list) or len(acc) != 1 or acc[0] not in opts:
        return "accepted invalid"
    if "audioSrc" in p:
        if not isinstance(p["audioSrc"], str) or not p["audioSrc"].strip():
            return "bad audioSrc"
        if not (MATERIALS_ROOT / p["audioSrc"]).exists():
            return "audioSrc missing file"
    if "explanation" in p and (not isinstance(p["explanation"], str) or not p["explanation"].strip()):
        return "bad explanation"
    return None


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--materials", default=str(DEFAULT_MATERIALS))
    parser.add_argument("--output", default=str(OUTPUT_PATH))
    args = parser.parse_args()
    materials = Path(args.materials)
    output = Path(args.output)

    keys_root = read_key_sheets(materials / KEY_FILE)
    mini_keys_sheet = keys_root.get("TOEFL MINI", {})
    pre_keys_sheet = keys_root.get("TOEFL PRE TEST", {})
    post_keys_sheet = keys_root.get("TOEFL POST TEST", {})

    def seq(sheet: dict, col: str, count: int, label: str) -> list[str]:
        s = key_sequence(sheet.get(col, {}), count, label)
        if s is None:
            raise SystemExit(f"Invalid answer key: {label}")
        return s

    keys = {
        "pre": {
            "listening": seq(pre_keys_sheet, "A", 50, "TOEFL PRE TEST/A"),
            "structure_written": seq(pre_keys_sheet, "B", 40, "TOEFL PRE TEST/B"),
            "reading": seq(pre_keys_sheet, "C", 50, "TOEFL PRE TEST/C"),
        },
        "post": {
            "listening": seq(post_keys_sheet, "A", 50, "TOEFL POST TEST/A"),
            "structure_written": seq(post_keys_sheet, "B", 40, "TOEFL POST TEST/B"),
            "reading": seq(post_keys_sheet, "C", 50, "TOEFL POST TEST/C"),
        },
        "mini": {
            "listening": seq(mini_keys_sheet, "A", 20, "TOEFL MINI/A"),
            "structure_written": seq(mini_keys_sheet, "B", 25, "TOEFL MINI/B"),
            "reading": seq(mini_keys_sheet, "C", 30, "TOEFL MINI/C"),
        },
    }

    items: list[dict] = []
    stats: Counter = Counter()
    skips: Counter = Counter()

    pre = materials / "TOEFL Pre-test"
    post = materials / "TOEFL Post-test"
    mini = materials / "miniTOEFL v.1.0"

    parse_pre_post_listening(
        pre / "LISTENING DIAGNOSTIC TEST.docx",
        "pre",
        keys["pre"]["listening"],
        items,
        stats,
        skips,
    )
    parse_pre_post_structure(
        pre / "STRUCTURE AND WRITTEN DIAGNOSTIC TEST.docx",
        "pre",
        keys["pre"]["structure_written"][:15],
        items,
        stats,
        skips,
    )
    parse_pre_post_written(
        pre / "STRUCTURE AND WRITTEN DIAGNOSTIC TEST.docx",
        "pre",
        keys["pre"]["structure_written"][15:],
        items,
        stats,
        skips,
    )
    parse_reading(
        pre / "READING DIAGNOSTIC TEST.docx",
        "pre",
        keys["pre"]["reading"],
        items,
        stats,
        skips,
    )

    parse_pre_post_listening(
        post / "LISTENING POST TEST.docx",
        "post",
        keys["post"]["listening"],
        items,
        stats,
        skips,
    )
    parse_pre_post_structure(
        post / "STRUCTURE AND WRITTEN POST TEST.docx",
        "post",
        keys["post"]["structure_written"][:15],
        items,
        stats,
        skips,
    )
    parse_pre_post_written(
        post / "STRUCTURE AND WRITTEN POST TEST.docx",
        "post",
        keys["post"]["structure_written"][15:],
        items,
        stats,
        skips,
    )
    parse_reading(
        post / "READING POST TEST.docx",
        "post",
        keys["post"]["reading"],
        items,
        stats,
        skips,
    )

    parse_mini_listening(
        mini / "Mini TOEFL v.1.0 edited.docx",
        keys["mini"]["listening"],
        items,
        stats,
        skips,
    )
    parse_mini_structure(
        mini / "Mini TOEFL v.1.0 edited.docx",
        keys["mini"]["structure_written"][:10],
        items,
        stats,
        skips,
    )
    parse_mini_written(
        mini / "Mini TOEFL v.1.0.pdf",
        keys["mini"]["structure_written"][10:],
        items,
        stats,
        skips,
    )
    parse_reading(
        mini / "Mini TOEFL v.1.0 edited.docx",
        "mini",
        keys["mini"]["reading"],
        items,
        stats,
        skips,
        mini=True,
    )

    # TOEFL-like Test Sample is a scanned PDF with no text layer; answer key.pdf is also scanned/unreadable.
    skips["toefl-like/all: scanned PDF without extractable text"] += 1

    # Deduplicate + validate final bank.
    seen: set[str] = set()
    validated: list[dict] = []
    for item in items:
        err = validate_item(item, MATERIALS_ROOT)
        if err:
            skips[f"validation:{err}"] += 1
            continue
        fingerprint = json.dumps(item, ensure_ascii=False, sort_keys=True)
        if fingerprint in seen:
            skips["duplicate"] += 1
            continue
        seen.add(fingerprint)
        validated.append(item)

    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(validated, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    by_source_subject = Counter()
    for item in validated:
        by_source_subject[item["subject"]] += 1
    print(f"Wrote {len(validated)} items to {output}")
    print("Counts by source/subject:")
    for k in sorted(stats):
        print(f"  {k}: {stats[k]}")
    print("Counts by subject:", dict(by_source_subject))
    print("Skipped / caveats:")
    for k, v in sorted(skips.items()):
        print(f"  {k}: {v}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
