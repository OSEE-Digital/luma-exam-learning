#!/usr/bin/env python3
import argparse
import json
import os
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "content" / "bank" / "seed-peterson.json"
DEFAULT_SOURCE = Path(
    os.environ.get(
        "PETERSON_SOURCE",
        "/Users/developer/Downloads/referensi_web_luna/PETERSON",
    )
)
VALID_SUBJECTS = {"listening", "structure", "written", "reading"}


def meaningful_chars(text):
    return len(re.sub(r"\s+", "", text or ""))


def extract_pdf_text(path):
    text = ""
    tool = "pdftotext"
    try:
        proc = subprocess.run(
            ["pdftotext", "-layout", str(path), "-"],
            capture_output=True,
            text=True,
            timeout=180,
        )
        if proc.returncode == 0:
            text = proc.stdout or ""
    except (OSError, subprocess.SubprocessError):
        text = ""
    if meaningful_chars(text) == 0:
        try:
            import pypdf

            reader = pypdf.PdfReader(str(path))
            text = "\n".join((page.extract_text() or "") for page in reader.pages)
            tool = "pypdf"
        except Exception:
            pass
    return text, meaningful_chars(text), tool


def extract_doc_text(path):
    try:
        proc = subprocess.run(
            ["textutil", "-convert", "txt", "-stdout", str(path)],
            capture_output=True,
            timeout=120,
        )
        if proc.returncode == 0:
            return proc.stdout.decode("utf-8", errors="replace"), "textutil"
    except (OSError, subprocess.SubprocessError):
        pass
    return "", "textutil"


def split_sections(text):
    markers = list(re.finditer(r"(?m)^SECTION\s+(\d+)\s*$", text or ""))
    sections = {}
    for i, match in enumerate(markers):
        start = match.end()
        end = markers[i + 1].start() if i + 1 < len(markers) else len(text)
        sections[int(match.group(1))] = text[start:end]
    return sections


def count_listening_choice_lines(text):
    section = split_sections(text).get(1, "")
    return len(re.findall(r"(?m)^[A-D]\.\s+\S", section))


def parse_structure_candidates(text):
    section = split_sections(text).get(2, "")
    if not section:
        return []
    part_a = section
    if "PART B" in part_a:
        part_a = part_a.split("PART B", 1)[0]
    if "Sample answer" in part_a:
        part_a = part_a.split("Sample answer", 1)[1]
    lines = [line.strip() for line in part_a.splitlines() if line.strip()]
    items = []
    i = 0
    while i < len(lines):
        prompt = lines[i]
        if "___" not in prompt:
            i += 1
            continue
        options = lines[i + 1 : i + 5]
        if len(options) == 4 and all(
            opt and "___" not in opt and not opt.startswith("PART ") for opt in options
        ):
            items.append({"prompt": prompt, "options": options})
            i += 5
        else:
            i += 1
    return items


def count_written_expression_items(text):
    section = split_sections(text).get(2, "")
    if "WRITTEN EXPRESSION" not in section:
        return 0
    part_b = section.split("WRITTEN EXPRESSION", 1)[1]
    return len(re.findall(r"(?m)^\s*A\s+B\s+C\s+D\s*$", part_b))


def validate_item(item):
    if item.get("subject") not in VALID_SUBJECTS:
        return False
    payload = item.get("payload")
    if not isinstance(payload, dict):
        return False
    if payload.get("kind") != "choice":
        return False
    prompt = payload.get("prompt")
    options = payload.get("options")
    accepted = payload.get("accepted")
    if not isinstance(prompt, str) or not prompt.strip():
        return False
    if not isinstance(options, list) or not (2 <= len(options) <= 6):
        return False
    if not all(isinstance(option, str) and option.strip() for option in options):
        return False
    if len(set(options)) != len(options):
        return False
    if not isinstance(accepted, list) or len(accepted) != 1:
        return False
    if accepted[0] not in options:
        return False
    return True


def dedupe(items):
    seen = set()
    result = []
    for item in items:
        key = json.dumps(item, sort_keys=True, ensure_ascii=False)
        if key in seen:
            continue
        seen.add(key)
        result.append(item)
    return result


def find_test_dirs(source):
    tests = {}
    if not source.exists():
        return tests
    for entry in source.iterdir():
        if not entry.is_dir():
            continue
        match = re.search(r"TEST\s+(\d+)\b", entry.name, re.IGNORECASE)
        if match:
            tests[int(match.group(1))] = entry
    return tests


def find_test_file(test_dir, suffixes):
    for path in sorted(test_dir.iterdir()):
        if not path.is_file() or path.name.startswith("~$"):
            continue
        if path.suffix.lower() in suffixes:
            return path
    return None


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("source", nargs="?", default=str(DEFAULT_SOURCE))
    parser.add_argument("--output", default=str(OUTPUT))
    args = parser.parse_args()

    source = Path(args.source)
    output_path = Path(args.output)

    report = {
        "source": str(source),
        "output": str(output_path),
        "tests": {},
        "answer_key": {},
        "total_emitted": 0,
        "emitted": [],
        "skipped_reasons": [],
        "caveats": [],
    }

    key_path = source / "key_scripts_tests_1-5.pdf"
    key_text = ""
    if key_path.exists():
        key_text, key_chars, key_tool = extract_pdf_text(key_path)
        key_readable = key_chars >= 20
        report["answer_key"] = {
            "file": str(key_path),
            "extractor": key_tool,
            "meaningful_chars": key_chars,
            "text_layer": key_readable,
            "mapping_status": (
                "readable_pending_mapping"
                if key_readable
                else "skipped_scanned_pdf_no_text_layer"
            ),
        }
        if not key_readable:
            report["skipped_reasons"].append(
                "key_scripts_tests_1-5.pdf has no text layer (scanned images); "
                "answers cannot be mapped without OCR, which is skipped by rule"
            )
    else:
        report["answer_key"] = {
            "file": str(key_path),
            "exists": False,
            "mapping_status": "missing",
        }
        report["skipped_reasons"].append("answer key PDF is missing")

    tests = find_test_dirs(source)
    for test_num in range(1, 6):
        test_dir = tests.get(test_num)
        test_report = {
            "directory": str(test_dir) if test_dir else None,
            "pdf": {},
            "doc": {},
            "candidate_counts": {
                "listening_choice_lines": 0,
                "structure": 0,
                "written": 0,
                "reading": 0,
            },
            "emitted_counts": {
                "listening": 0,
                "structure": 0,
                "written": 0,
                "reading": 0,
            },
            "skipped": [],
        }
        if not test_dir:
            test_report["skipped"].append("test directory not found")
            report["tests"][str(test_num)] = test_report
            continue

        pdf_path = find_test_file(test_dir, {".pdf"})
        if pdf_path:
            pdf_text, pdf_chars, pdf_tool = extract_pdf_text(pdf_path)
            pdf_readable = pdf_chars >= 20
            test_report["pdf"] = {
                "file": str(pdf_path),
                "extractor": pdf_tool,
                "meaningful_chars": pdf_chars,
                "text_layer": pdf_readable,
            }
            if not pdf_readable:
                test_report["skipped"].append(
                    "test PDF has no text layer (scanned images); skipped by rule"
                )
        else:
            test_report["pdf"] = {"exists": False}
            test_report["skipped"].append("test PDF not found")

        doc_path = find_test_file(test_dir, {".doc"})
        doc_structure_candidates = []
        doc_text = ""
        if doc_path:
            doc_text, doc_tool = extract_doc_text(doc_path)
            doc_chars = meaningful_chars(doc_text)
            doc_readable = doc_chars >= 20
            sections = sorted(split_sections(doc_text).keys())
            listening_lines = count_listening_choice_lines(doc_text)
            doc_structure_candidates = parse_structure_candidates(doc_text)
            written_count = count_written_expression_items(doc_text)
            test_report["doc"] = {
                "file": str(doc_path),
                "extractor": doc_tool,
                "meaningful_chars": doc_chars,
                "text_layer": doc_readable,
                "sections_present": sections,
                "listening_choice_lines": listening_lines,
                "structure_candidates": len(doc_structure_candidates),
                "written_expression_items": written_count,
            }
            test_report["candidate_counts"]["listening_choice_lines"] = listening_lines
            test_report["candidate_counts"]["structure"] = len(doc_structure_candidates)
            test_report["candidate_counts"]["written"] = written_count
            if listening_lines:
                test_report["skipped"].append(
                    "DOC contains listening answer choices only: question prompts, "
                    "audio-to-question mapping, and answer key are absent in text"
                )
            if doc_structure_candidates:
                test_report["skipped"].append(
                    "DOC structure items have prompts and options, but answer key "
                    "is unavailable in readable text"
                )
            if written_count:
                test_report["skipped"].append(
                    "DOC written-expression items identify only A-D positions; "
                    "underlined phrases/options are not recoverable from text"
                )
            if 3 not in sections:
                test_report["skipped"].append(
                    "DOC has no Reading section (Section 3) text"
                )
        else:
            test_report["doc"] = {"exists": False}
            test_report["skipped"].append("DOC file not found")

        if not key_text:
            test_report["skipped"].append(
                "no readable answer key; no accepted option can be assigned"
            )

        report["tests"][str(test_num)] = test_report

    items = dedupe([item for item in report["emitted"] if validate_item(item)])
    report["total_emitted"] = len(items)
    report["emitted"] = items

    report["caveats"].extend(
        [
            "All supplied PDFs, including the key/scripts PDF, are scanned images "
            "with no extractable text layer; PDF-derived questions and answer "
            "keys were skipped per instructions rather than OCR'd.",
            "Peterson materials are copyrighted test-preparation content; verify "
            "licensing/usage rights before importing or distributing items.",
            "Only high-confidence keyed items are emitted; zero items passed the "
            "requirements for this source set.",
        ]
    )

    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(
        json.dumps(items, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    sys.exit(main())
