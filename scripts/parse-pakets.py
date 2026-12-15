#!/usr/bin/env python3
"""Parse TOEFL Paket 1/2/3 paper tests into content/bank/seed-pakets.json."""

from __future__ import annotations

import argparse
import json
import re
import sys
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
DEFAULT_MATERIALS = Path("/Users/developer/Downloads/referensi_web_luna/MATERIALS")
OUTPUT_PATH = Path(__file__).resolve().parent.parent / "content/bank/seed-pakets.json"
SENTENCE_END_RE = re.compile(r"[.?!][\"')\]]*$")


def collapse(text: str) -> str:
    return " ".join(text.split())


def is_underlined(run: ET.Element) -> bool:
    rpr = run.find(W + "rPr")
    if rpr is None:
        return False
    u = rpr.find(W + "u")
    return u is not None and u.get(W + "val", "single") != "none"


def parse_paragraph(p: ET.Element) -> dict:
    runs = []
    for r in p.iter(W + "r"):
        text = "".join(t.text or "" for t in r.findall(W + "t"))
        if text:
            runs.append((text, is_underlined(r)))

    segments = []
    buf = ""
    for text, underlined in runs:
        if underlined:
            buf += text
        else:
            if buf.strip():
                segments.append(collapse(buf))
            buf = ""
    if buf.strip():
        segments.append(collapse(buf))

    chars = [
        (ch, underlined) for text, underlined in runs for ch in text if not ch.isspace()
    ]
    starts_underlined = chars[0][1] if chars else False
    ends_underlined = chars[-1][1] if chars else False

    return {
        "text": "".join(t.text or "" for t in p.iter(W + "t")),
        "segments": segments,
        "starts_underlined": starts_underlined,
        "ends_underlined": ends_underlined,
    }


def extract_paragraphs(docx_path: Path) -> list[dict]:
    with zipfile.ZipFile(docx_path) as zf:
        root = ET.fromstring(zf.read("word/document.xml"))
    body = root.find(W + "body")
    paragraphs = []

    def walk(element: ET.Element) -> None:
        if element.tag == W + "p":
            paragraphs.append(parse_paragraph(element))
        elif element.tag == W + "tbl":
            for tr in element.findall(W + "tr"):
                for tc in tr.findall(W + "tc"):
                    for child in tc:
                        walk(child)
        elif element.tag == W + "sdt":
            content = element.find(W + "sdtContent")
            if content is not None:
                for child in content:
                    walk(child)

    if body is not None:
        for child in body:
            walk(child)
    return paragraphs


def find_docx(folder: Path, answer_key: bool) -> Path:
    candidates = []
    for path in sorted(folder.glob("*.docx")):
        if path.name.startswith("~$"):
            continue
        is_key = "answer" in path.name.lower()
        if is_key == answer_key:
            candidates.append(path)
    if not candidates:
        raise FileNotFoundError(
            f"No {'answer key' if answer_key else 'test paper'} docx in {folder}"
        )
    return candidates[0]


def parse_answer_key(paragraphs: list[dict]) -> dict[str, dict[int, str]]:
    texts = [p["text"].strip() for p in paragraphs]

    def section_index(marker: str, start: int = 0) -> int:
        for i in range(start, len(texts)):
            if marker in texts[i].upper():
                return i
        raise ValueError(f"Missing section marker: {marker}")

    sec1 = section_index("SECTION 1")
    sec2 = section_index("SECTION 2", sec1 + 1)
    sec3 = section_index("SECTION 3", sec2 + 1)

    def collect(start: int, end: int) -> dict[int, str]:
        answers: dict[int, str] = {}
        for text in texts[start:end]:
            matches = re.findall(r"(\d+)\s*[.)]\s*([A-D])", text)
            if not matches and re.fullmatch(r"\d+\s+[A-D]", text):
                matches = re.findall(r"(\d+)\s+([A-D])", text)
            for num, letter in matches:
                answers[int(num)] = letter
        return answers

    structure_start = None
    written_start = None
    for i in range(sec2, sec3):
        stripped = texts[i].strip()
        if stripped == "Structure":
            structure_start = i
        elif stripped == "Written Expression":
            written_start = i
    if structure_start is None or written_start is None:
        raise ValueError("Answer key missing Structure/Written Expression headings")

    result = {
        "listening": collect(sec1 + 1, sec2),
        "structure": collect(structure_start + 1, written_start),
        "written": collect(written_start + 1, sec3),
        "reading": collect(sec3 + 1, len(texts)),
    }
    expected = {"listening": 50, "structure": 15, "written": 25, "reading": 50}
    for subject, count in expected.items():
        if len(result[subject]) != count:
            raise ValueError(
                f"Answer key {subject} has {len(result[subject])} answers, expected {count}"
            )
    return result


def clean_reading_text(text: str) -> str:
    text = collapse(text)
    text = re.sub(r"^\d+(?=[A-Za-z\"'])", "", text).strip()
    text = re.sub(r"^\([A-D]\)\s*", "", text).strip()
    text = re.sub(r"^[A-D]\)\s*", "", text).strip()
    return text


def build_audio_map(folder: Path) -> dict[int, str]:
    audio_dir = folder / "Listening Recordings"
    mapping: dict[int, str] = {}
    if not audio_dir.is_dir():
        return mapping
    for mp3 in sorted(audio_dir.glob("*.mp3")):
        match = re.search(r"_(\d+)\s*[-–—]\s*(\d+)\.mp3$", mp3.name, re.I)
        if not match:
            continue
        start, end = int(match.group(1)), int(match.group(2))
        rel = f"MATERIALS/{folder.name}/Listening Recordings/{mp3.name}"
        for number in range(start, end + 1):
            mapping.setdefault(number, rel)
    return mapping


def is_written_label(text: str) -> bool:
    stripped = text.strip()
    return bool(re.fullmatch(r"[A-D\s]+", stripped)) and bool(
        re.search(r"[A-D]", stripped)
    )


def clean_written_line(text: str) -> str:
    text = collapse(text)
    return re.sub(r"^[A-D]{2,4}(?=[a-z])", "", text).strip()


def add_item(
    items: list,
    skips: dict,
    subject: str,
    prompt: str,
    options: list[str],
    answer_letter: str | None,
    audio_src: str | None = None,
) -> None:
    if answer_letter is None:
        skips[f"{subject}:missing answer"] += 1
        return
    if not prompt:
        skips[f"{subject}:empty prompt"] += 1
        return
    cleaned_options = []
    for option in options:
        cleaned = collapse(option)
        cleaned = re.sub(r"^\([A-D]\)\s*", "", cleaned).strip()
        cleaned = re.sub(r"^[A-D]\)\s*", "", cleaned).strip()
        cleaned_options.append(cleaned)
    if len(cleaned_options) not in range(2, 7):
        skips[f"{subject}:bad option count"] += 1
        return
    if any(not option for option in cleaned_options):
        skips[f"{subject}:empty option"] += 1
        return
    idx = ord(answer_letter) - ord("A")
    if idx < 0 or idx >= len(cleaned_options):
        skips[f"{subject}:answer out of range"] += 1
        return
    payload = {
        "kind": "choice",
        "prompt": prompt,
        "options": cleaned_options,
        "accepted": [cleaned_options[idx]],
    }
    if audio_src:
        payload["audioSrc"] = audio_src
    items.append({"subject": subject, "payload": payload})


def parse_test_package(
    folder: Path, audio_root: Path | None = None
) -> tuple[list, dict]:
    paper_path = find_docx(folder, answer_key=False)
    key_path = find_docx(folder, answer_key=True)
    paper = extract_paragraphs(paper_path)
    key = parse_answer_key(extract_paragraphs(key_path))
    texts = [p["text"] for p in paper]
    skips: dict[str, int] = {}
    items: list = []

    def bump(reason: str) -> None:
        skips[reason] = skips.get(reason, 0) + 1

    def find_exact(label: str, start: int = 0) -> int:
        for i in range(start, len(texts)):
            if texts[i].strip() == label:
                return i
        raise ValueError(f"Missing heading {label!r} in {paper_path}")

    section2 = find_exact("SECTION 2")
    structure_start = find_exact("Structure", section2)
    written_start = find_exact("Written Expression", structure_start + 1)
    reading_start = find_exact("Reading Comprehension", written_start + 1)

    # ---------------- Listening ----------------
    listening_start = find_exact("Part A")
    part_b = find_exact("Part B", listening_start + 1)
    part_c = None
    for i in range(part_b + 1, section2):
        stripped = texts[i].strip()
        if stripped.startswith("Directions:") and "talks" in stripped.lower():
            part_c = i
            break
    if part_c is None:
        raise ValueError(f"Could not find Part C directions in {paper_path}")

    option_marker_re = re.compile(r"Options?", re.I)

    def parse_listening_region(start: int, end: int) -> list[tuple[int, list[str]]]:
        markers = [
            i for i in range(start, end) if option_marker_re.fullmatch(texts[i].strip())
        ]
        if not markers:
            return []
        marker_set = set(markers)
        candidates = [
            i
            for i in range(markers[0], end)
            if texts[i].strip() and i not in marker_set
        ]
        assigned: set[int] = set()
        groups: list[tuple[int, list[str]]] = []

        for marker in markers:
            picked = []
            for idx in candidates:
                if idx <= marker or idx in assigned:
                    continue
                picked.append(idx)
                if len(picked) == 4:
                    break
            if len(picked) == 4:
                assigned.update(picked)
                groups.append((picked[0], [texts[i].strip() for i in picked]))

        leftover = [i for i in candidates if i not in assigned]
        pos = 0
        while pos + 4 <= len(leftover):
            chunk = leftover[pos : pos + 4]
            assigned.update(chunk)
            groups.append((chunk[0], [texts[i].strip() for i in chunk]))
            pos += 4
        if pos < len(leftover):
            bump("listening:extra option line dropped")
        groups.sort(key=lambda item: item[0])
        return groups

    listening_groups: list[list[str]] = []
    for region_start, region_end in (
        (listening_start, part_b),
        (part_b, part_c),
        (part_c, section2),
    ):
        for _, group in parse_listening_region(region_start, region_end):
            listening_groups.append(group)

    if len(listening_groups) != 50:
        raise ValueError(
            f"Listening produced {len(listening_groups)} option groups, expected 50 in {paper_path}"
        )

    audio_map = build_audio_map(folder)
    for number in range(1, 51):
        options = listening_groups[number - 1]
        if len(options) != 4:
            bump("listening:option group size != 4")
            continue
        add_item(
            items,
            skips,
            "listening",
            "Listen and choose the best answer.",
            options,
            key["listening"].get(number),
            audio_map.get(number),
        )

    # ---------------- Structure ----------------
    nonempty_structure = [
        i for i in range(structure_start, written_start) if texts[i].strip()
    ]
    last_example = None
    for pos, idx in enumerate(nonempty_structure):
        if "should choose" in texts[idx].lower():
            last_example = pos
    if last_example is None:
        raise ValueError(f"Could not find Structure examples in {paper_path}")
    structure_body = nonempty_structure[last_example + 1 :]
    if len(structure_body) != 15 * 5:
        raise ValueError(
            f"Structure body has {len(structure_body)} paragraphs, expected 75 in {paper_path}"
        )
    for q in range(1, 16):
        chunk = structure_body[(q - 1) * 5 : q * 5]
        prompt = collapse(texts[chunk[0]])
        options = [texts[i].strip() for i in chunk[1:]]
        add_item(
            items,
            skips,
            "structure",
            prompt,
            options,
            key["structure"].get(q),
        )

    # ---------------- Written Expression ----------------
    nonempty_written = [
        i for i in range(written_start, reading_start) if texts[i].strip()
    ]
    start_pos = None
    for pos, idx in enumerate(nonempty_written):
        if "As soon as you understand the directions" in texts[idx]:
            start_pos = pos
            break
    if start_pos is None:
        raise ValueError(f"Could not find Written Expression start in {paper_path}")
    written_indices = [
        idx
        for idx in nonempty_written[start_pos + 1 :]
        if not is_written_label(texts[idx])
    ]

    written_items: list[tuple[list[str], list[str]]] = []
    cur_lines: list[str] = []
    cur_segments: list[str] = []
    prev_ended_underlined = False

    for pos, idx in enumerate(written_indices):
        para = paper[idx]
        text = clean_written_line(para["text"])
        segments = list(para["segments"])
        if not text and not segments:
            continue
        if (
            cur_segments
            and prev_ended_underlined
            and para["starts_underlined"]
            and segments
        ):
            joiner = (
                ""
                if (cur_segments[-1].endswith(" ") or segments[0].startswith(" "))
                else " "
            )
            cur_segments[-1] = cur_segments[-1] + joiner + segments[0]
            segments = segments[1:]
        cur_segments.extend(segments)
        cur_lines.append(text)
        prev_ended_underlined = para["ends_underlined"]

        if len(cur_segments) > 4:
            written_items.append((cur_lines, ["__INVALID__"]))
            cur_lines = []
            cur_segments = []
            prev_ended_underlined = False
            continue

        if len(cur_segments) == 4:
            finalize = bool(SENTENCE_END_RE.search(text))
            if not finalize:
                next_text = ""
                if pos + 1 < len(written_indices):
                    next_text = clean_written_line(
                        paper[written_indices[pos + 1]]["text"]
                    )
                if not next_text or not next_text[0].islower():
                    finalize = True
            if finalize:
                written_items.append((cur_lines, cur_segments))
                cur_lines = []
                cur_segments = []
                prev_ended_underlined = False

    if cur_lines or cur_segments:
        written_items.append((cur_lines, cur_segments))

    if len(written_items) != 25:
        raise ValueError(
            f"Written Expression produced {len(written_items)} items, expected 25 in {paper_path}"
        )

    for offset, (lines, segments) in enumerate(written_items):
        q = 16 + offset
        prompt = collapse(" ".join(lines))
        if len(segments) != 4 or "__INVALID__" in segments:
            bump("written:not 4 underlined segments")
            continue
        add_item(
            items,
            skips,
            "written",
            prompt,
            segments,
            key["written"].get(q),
        )

    # ---------------- Reading ----------------
    header_re = re.compile(r"^Questions?\s+(\d+)\s*[-–—]\s*(\d+)\s*$", re.I)
    headers = []
    for i in range(reading_start, len(texts)):
        match = header_re.match(texts[i].strip())
        if match:
            headers.append((i, int(match.group(1)), int(match.group(2))))

    for hpos, (header_idx, start_q, end_q) in enumerate(headers):
        next_idx = headers[hpos + 1][0] if hpos + 1 < len(headers) else len(texts)
        block = [
            texts[i].strip()
            for i in range(header_idx + 1, next_idx)
            if texts[i].strip()
        ]
        nq = end_q - start_q + 1
        question_block = block[-(nq * 5) :]
        if len(question_block) != nq * 5:
            for q in range(start_q, end_q + 1):
                bump("reading:incomplete question block")
            continue
        passage_paragraphs = []
        for para in block[: len(block) - nq * 5]:
            cleaned = re.sub(r"^\d+\s*", "", para.strip()).strip()
            if cleaned:
                passage_paragraphs.append(cleaned)
        passage_text = "\n\n".join(passage_paragraphs)
        for offset in range(nq):
            q = start_q + offset
            group = question_block[offset * 5 : offset * 5 + 5]
            question_text = clean_reading_text(group[0])
            prompt = (
                f"{passage_text}\n\n{question_text}" if passage_text else question_text
            )
            options = [clean_reading_text(x) for x in group[1:]]
            add_item(
                items,
                skips,
                "reading",
                prompt,
                options,
                key["reading"].get(q),
            )

    return items, skips


def validate_payload(item: dict) -> str | None:
    if item.get("subject") not in {"listening", "structure", "written", "reading"}:
        return "invalid subject"
    payload = item.get("payload")
    if not isinstance(payload, dict):
        return "missing payload"
    if payload.get("kind") != "choice":
        return "invalid kind"
    prompt = payload.get("prompt")
    if not isinstance(prompt, str) or not prompt.strip():
        return "empty prompt"
    options = payload.get("options")
    if not isinstance(options, list) or not (2 <= len(options) <= 6):
        return "invalid options count"
    if any(not isinstance(o, str) or not o.strip() for o in options):
        return "empty option"
    accepted = payload.get("accepted")
    if not isinstance(accepted, list) or len(accepted) != 1:
        return "invalid accepted"
    if accepted[0] not in options:
        return "accepted not in options"
    if "audioSrc" in payload and (
        not isinstance(payload["audioSrc"], str) or not payload["audioSrc"].strip()
    ):
        return "invalid audioSrc"
    return None


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "materials_dir",
        nargs="?",
        default=str(DEFAULT_MATERIALS),
        help="Source MATERIALS directory containing TOEFL_1/2/3",
    )
    args = parser.parse_args()
    materials_root = Path(args.materials_dir)
    if not materials_root.is_dir():
        print(f"Materials directory not found: {materials_root}", file=sys.stderr)
        return 1

    all_items: list = []
    total_skips: dict[str, int] = {}
    seen: set[tuple] = set()
    duplicates = 0

    for n in (1, 2, 3):
        folder = materials_root / f"TOEFL_{n}"
        if not folder.is_dir():
            raise FileNotFoundError(f"Missing test folder: {folder}")
        items, skips = parse_test_package(folder, materials_root)
        for reason, count in skips.items():
            total_skips[reason] = total_skips.get(reason, 0) + count
        for item in items:
            error = validate_payload(item)
            if error:
                total_skips[f"validation:{error}"] = (
                    total_skips.get(f"validation:{error}", 0) + 1
                )
                continue
            key = (
                item["payload"]["prompt"],
                tuple(item["payload"]["options"]),
            )
            if key in seen:
                duplicates += 1
                continue
            seen.add(key)
            all_items.append(item)

    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_PATH.write_text(
        json.dumps(all_items, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )

    counts = {s: 0 for s in ("listening", "structure", "written", "reading")}
    for item in all_items:
        counts[item["subject"]] += 1
    print(f"Wrote {len(all_items)} items to {OUTPUT_PATH}")
    print("Counts:", counts)
    if duplicates:
        print("Duplicates skipped:", duplicates)
    if total_skips:
        print("Skipped:", total_skips)
    else:
        print("Skipped: none")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
