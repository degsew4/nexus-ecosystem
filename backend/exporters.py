"""Export the Amharic name-ledger records to xlsx / csv / json / markdown / pdf.

Photos are intentionally excluded — only the contact data fields are exported.
"""
from __future__ import annotations

import csv
import io
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List, Tuple

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

FONT_PATH = Path(__file__).parent / "assets" / "fonts" / "NotoSansEthiopic-Regular.ttf"
PDF_FONT = "Ethiopic"
_font_registered = False

# (key, header label in Amharic)
COLUMNS: List[Tuple[str, str]] = [
    ("full_name", "ሙሉ ስም"),
    ("phone", "ስልክ ቁጥር"),
    ("quantity", "ብዛት"),
    ("claim", "ይገባኛል"),
    ("status", "ሁኔታ"),
]


def _status(rec: Dict) -> str:
    return "ተመልሷል" if rec.get("returned") else "አልተመለሰም"


def _row_values(rec: Dict) -> List[str]:
    return [
        str(rec.get("full_name", "") or ""),
        str(rec.get("phone", "") or ""),
        str(rec.get("quantity", 0) or 0),
        str(rec.get("claim", "") or ""),
        _status(rec),
    ]


def _stamp() -> str:
    return datetime.now(timezone.utc).strftime("%Y%m%d_%H%M")


def _ensure_font() -> None:
    global _font_registered
    if not _font_registered:
        pdfmetrics.registerFont(TTFont(PDF_FONT, str(FONT_PATH)))
        _font_registered = True


def _to_xlsx(records: List[Dict]) -> bytes:
    wb = Workbook()
    ws = wb.active
    ws.title = "የስም ዝርዝር"
    header_fill = PatternFill("solid", fgColor="1F2937")
    header_font = Font(bold=True, color="FFFFFF")
    ws.append([label for _, label in COLUMNS])
    for cell in ws[1]:
        cell.fill = header_fill
        cell.font = header_font
        cell.alignment = Alignment(horizontal="center")
    for rec in records:
        ws.append(_row_values(rec))
    widths = [28, 18, 8, 22, 14]
    for i, w in enumerate(widths, start=1):
        ws.column_dimensions[chr(64 + i)].width = w
    ws.freeze_panes = "A2"
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def _to_csv(records: List[Dict]) -> bytes:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow([label for _, label in COLUMNS])
    for rec in records:
        writer.writerow(_row_values(rec))
    # BOM so Excel opens UTF-8 (Amharic) correctly
    return b"\xef\xbb\xbf" + buf.getvalue().encode("utf-8")


def _to_json(records: List[Dict]) -> bytes:
    data = [
        {
            "full_name": rec.get("full_name", ""),
            "phone": rec.get("phone", ""),
            "quantity": rec.get("quantity", 0),
            "claim": rec.get("claim", ""),
            "returned": bool(rec.get("returned")),
        }
        for rec in records
    ]
    return json.dumps(data, ensure_ascii=False, indent=2).encode("utf-8")


def _to_markdown(records: List[Dict]) -> bytes:
    lines = ["# የስም ዝርዝር", ""]
    lines.append("| " + " | ".join(label for _, label in COLUMNS) + " |")
    lines.append("| " + " | ".join(["---"] * len(COLUMNS)) + " |")
    for rec in records:
        cells = [v.replace("|", "\\|") for v in _row_values(rec)]
        lines.append("| " + " | ".join(cells) + " |")
    lines.append("")
    return "\n".join(lines).encode("utf-8")


def _to_pdf(records: List[Dict]) -> bytes:
    _ensure_font()
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf, pagesize=landscape(A4),
        leftMargin=14 * mm, rightMargin=14 * mm, topMargin=14 * mm, bottomMargin=14 * mm,
    )
    title_style = ParagraphStyle("title", fontName=PDF_FONT, fontSize=16, leading=20, spaceAfter=10)
    cell_style = ParagraphStyle("cell", fontName=PDF_FONT, fontSize=10, leading=13)
    head_style = ParagraphStyle("head", fontName=PDF_FONT, fontSize=11, leading=14, textColor=colors.white)

    elements = [Paragraph("የስም ዝርዝር", title_style), Spacer(1, 4)]

    header = [Paragraph(label, head_style) for _, label in COLUMNS]
    data = [header]
    for rec in records:
        data.append([Paragraph(v, cell_style) for v in _row_values(rec)])

    table = Table(data, colWidths=[80 * mm, 45 * mm, 22 * mm, 60 * mm, 35 * mm], repeatRows=1)
    table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1F2937")),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#9CA3AF")),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F3F4F6")]),
    ]))
    elements.append(table)
    doc.build(elements)
    return buf.getvalue()


_EXPORTERS = {
    "xlsx": (_to_xlsx, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "xlsx"),
    "csv": (_to_csv, "text/csv; charset=utf-8", "csv"),
    "json": (_to_json, "application/json; charset=utf-8", "json"),
    "md": (_to_markdown, "text/markdown; charset=utf-8", "md"),
    "pdf": (_to_pdf, "application/pdf", "pdf"),
}


def export_records(records: List[Dict], fmt: str) -> Tuple[bytes, str, str]:
    """Return (content_bytes, media_type, filename) for the requested format."""
    fmt = (fmt or "").lower().strip()
    if fmt not in _EXPORTERS:
        raise ValueError(f"Unsupported export format: {fmt}")
    builder, media_type, ext = _EXPORTERS[fmt]
    content = builder(records)
    filename = f"ayine_{_stamp()}.{ext}"
    return content, media_type, filename
