"""Append source inventories and build the printable CIVORA reference.

Run with Python 3.11+ and python-docx from the repository root.
The narrative above Appendix A remains the editable source.
"""
from __future__ import annotations

import ast
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[2]
DOC = ROOT / "docs/CIVORA_PROJECT_REFERENCE.md"
WORD = DOC.with_suffix(".docx")


def route_inventory() -> str:
    lines = ["## Appendix A. HTTP route inventory", "",
             "These routes are declared in the main backend. The source location points to the handler definition. "
             "The OpenAPI page provides the complete request and response schemas. "
             "Separate applications have their own APIs and are not mounted here.", ""]
    for file in sorted((ROOT / "backend/app").rglob("*.py")):
        tree = ast.parse(file.read_text(encoding="utf-8-sig"))
        prefixes = {}
        for node in ast.walk(tree):
            if isinstance(node, ast.Assign) and isinstance(node.value, ast.Call):
                call = node.value
                if isinstance(call.func, ast.Name) and call.func.id == "APIRouter":
                    prefix = next((ast.literal_eval(k.value) for k in call.keywords
                                   if k.arg == "prefix" and isinstance(k.value, ast.Constant)), "")
                    for target in node.targets:
                        if isinstance(target, ast.Name):
                            prefixes[target.id] = prefix
        routes = []
        for node in ast.walk(tree):
            if not isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                continue
            for dec in node.decorator_list:
                if not (isinstance(dec, ast.Call) and isinstance(dec.func, ast.Attribute)
                        and isinstance(dec.func.value, ast.Name) and dec.args
                        and isinstance(dec.args[0], ast.Constant)):
                    continue
                method = dec.func.attr
                owner = dec.func.value.id
                if method.upper() not in {"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"}:
                    continue
                if owner not in prefixes and owner != "app":
                    continue
                path = prefixes.get(owner, "") + str(dec.args[0].value)
                routes.append((node.lineno, method.upper(), path, node.name))
        if routes:
            lines += [f"### {file.relative_to(ROOT).as_posix()}", ""]
            for line, method, path, name in sorted(routes):
                lines.append(f"- {method} {path} — {name}(), line {line}.")
            lines.append("")
    return "\n".join(lines)


def source_inventory() -> str:
    lines = ["## Appendix B. Source file inventory", "",
             "The following inventory lists application source and test files. "
             "Generated bundles, dependency directories, local databases and environment files are excluded.", ""]
    groups = [
        ("Current browser application", "civora/src", {".ts", ".tsx", ".css", ".json"}),
        ("Main backend", "backend/app", {".py"}),
        ("Backend tests", "backend/tests", {".py"}),
        ("Earlier browser application", "frontend/src", {".ts", ".tsx", ".css", ".json"}),
        ("Standalone Studio", "living-city-studio", {".py", ".js", ".css", ".html"}),
        ("Standalone CityOS", "living-city-agent-os", {".py", ".ts", ".tsx", ".css", ".json"}),
    ]
    excluded = {".venv", "venv", "node_modules", "dist", "__pycache__", ".pytest_cache", ".git"}
    for label, folder, extensions in groups:
        base = ROOT / folder
        if not base.exists():
            continue
        lines += [f"### {label}", ""]
        for path in sorted(base.rglob("*")):
            if path.is_file() and path.suffix in extensions and not excluded.intersection(path.parts):
                lines.append(f"- {path.relative_to(ROOT).as_posix()}")
        lines.append("")
    return "\n".join(lines)


def implementation_inventory() -> str:
    lines = ["## Appendix C. Core implementation reference", "",
             "Signatures and descriptions below are extracted from the current Python source. "
             "Line numbers refer to the checked-in file at generation time.", ""]
    files = ["planning/scenario.py", "planning/evaluation.py", "planning/assurance.py", "planning/investigation.py",
             "planning/api.py", "sim/masterplan_engine.py", "agent_lab/workflow.py"]
    for relative in files:
        file = ROOT / "backend/app" / relative
        tree = ast.parse(file.read_text(encoding="utf-8-sig"))
        lines += [f"### backend/app/{relative}", ""]
        for node in tree.body:
            if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
                signature = ast.unparse(node.args)
                lines.append(f"- {node.name}({signature}) — line {node.lineno}.")
                if ast.get_docstring(node):
                    lines.append(f"  {ast.get_docstring(node).splitlines()[0]}")
            elif isinstance(node, ast.ClassDef):
                lines.append(f"- Class {node.name} — line {node.lineno}.")
        lines.append("")
    data = json.loads((ROOT / "backend/data/behala_masterplan.json").read_text(encoding="utf-8-sig"))
    lines += ["### Bundled masterplan fields", "",
              "Counts describe the bundled file. Field names come from the first record in each list.", ""]
    for key, value in data.items():
        if isinstance(value, list) and value and isinstance(value[0], dict):
            lines.append(f"- {key} ({len(value)} records) — {', '.join(value[0])}.")
        elif isinstance(value, dict):
            lines.append(f"- {key} — {', '.join(value)}.")
        else:
            lines.append(f"- {key} — {type(value).__name__}.")
    return "\n".join(lines)


def build_word(markdown: str) -> None:
    from docx import Document
    from docx.enum.text import WD_ALIGN_PARAGRAPH
    from docx.oxml import OxmlElement
    from docx.oxml.ns import qn
    from docx.shared import Inches, Pt, RGBColor

    doc = Document()
    section = doc.sections[0]
    section.page_width = Inches(8.5)
    section.page_height = Inches(11)
    section.top_margin = section.bottom_margin = Inches(1)
    section.left_margin = section.right_margin = Inches(1)
    normal = doc.styles["Normal"]
    normal.font.name = "Times New Roman"
    normal.font.size = Pt(12)
    normal.paragraph_format.space_after = Pt(6)
    normal.paragraph_format.line_spacing = 1.1
    for style_name in ("Title", "Heading 1", "Heading 2", "Heading 3"):
        style = doc.styles[style_name]
        style.font.name = "Times New Roman"
        style.font.color.rgb = RGBColor.from_string("000000")
    for border in doc.styles["Title"].element.xpath("./w:pPr/w:pBdr/w:bottom"):
        border.set(qn("w:val"), "nil")
    doc.styles["Title"].font.size = Pt(19)
    doc.styles["Heading 1"].font.size = Pt(15)
    doc.styles["Heading 2"].font.size = Pt(13)
    doc.styles["Heading 3"].font.size = Pt(11)
    footer = section.footer.paragraphs[0]
    footer.alignment = WD_ALIGN_PARAGRAPH.CENTER
    field = OxmlElement("w:fldSimple")
    field.set(qn("w:instr"), "PAGE")
    footer._p.append(field)
    lines = markdown.splitlines()
    i = 0
    fenced = False
    while i < len(lines):
        line = lines[i]
        if line.startswith("~~~"):
            fenced = not fenced
            i += 1
            continue
        if fenced or line.startswith("    "):
            p = doc.add_paragraph()
            p.paragraph_format.space_after = Pt(2)
            r = p.add_run(line if fenced else line[4:])
            r.font.name = "Times New Roman"
            r.font.size = Pt(10)
        elif line.startswith("#"):
            match = re.match(r"^(#+) (.*)", line)
            if match:
                depth = len(match[1])
                doc.add_heading(match[2], level=min(depth - 1, 3))
        elif line.startswith("|") and i + 1 < len(lines) and re.match(r"^\|[\s:|\-]+\|$", lines[i + 1]):
            rows = [line]
            i += 2
            while i < len(lines) and lines[i].startswith("|"):
                rows.append(lines[i])
                i += 1
            cells = [[c.strip() for c in row.strip("|").split("|")] for row in rows]
            table = doc.add_table(rows=0, cols=max(map(len, cells)))
            table.style = "Table Grid"
            for row in cells:
                target = table.add_row().cells
                for cell, value in zip(target, row):
                    cell.text = value
                    for run in cell.paragraphs[0].runs:
                        run.font.size = Pt(9)
            table.rows[0]._tr.get_or_add_trPr().append(OxmlElement("w:tblHeader"))
            continue
        elif line.startswith("- "):
            doc.add_paragraph(line[2:], style="List Bullet")
        elif re.match(r"^\d+\. ", line):
            doc.add_paragraph(re.sub(r"^\d+\. ", "", line), style="List Number")
        elif line.strip():
            doc.add_paragraph(line)
        i += 1
    doc.core_properties.title = "CIVORA Project Reference"
    doc.core_properties.subject = "Architecture, workflow, features and technical reference"
    doc.save(WORD)


if __name__ == "__main__":
    narrative = DOC.read_text(encoding="utf-8").split("## Appendix A.", 1)[0].rstrip()
    full = narrative + "\n\n" + route_inventory() + "\n\n" + source_inventory() + "\n\n" + implementation_inventory() + "\n"
    DOC.write_text(full, encoding="utf-8")
    build_word(full)
    print(f"Created {DOC} and {WORD}")
