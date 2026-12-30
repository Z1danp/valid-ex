"""Renderer Excel (.xlsx) batch-level berbasis openpyxl untuk valid-ex (ADR-0012).

Format: 1 file .xlsx = 1 batch (menggantikan format per-sampel ADR-0008):
- Sheet 1: "Summary & QC" (metadata batch, status QC/OOS, pelanggaran QC bila ada,
  dan ringkasan hasil lintas analit yang menautkan formula ke sheet tiap analit).
- Sheet per analit: "<analyte>" (tata letak & ScatterChart + Trendline meniru
  `Olah data ICP-OES.xlsx` sheet `Mo`, tanpa hardcode slope/intercept dan tanpa "0.00" palsu).

Modul ini sengaja murni stdlib + openpyxl (tanpa dependensi FastAPI/Pydantic) agar
mudah diuji secara terisolasi. Validasi kontrak HTTP berada di `main.py`.
"""

from __future__ import annotations

import io
import re
from typing import Any

from openpyxl import Workbook
from openpyxl.chart import Reference, ScatterChart, Series
from openpyxl.chart.axis import ChartLines
from openpyxl.chart.data_source import NumFmt
from openpyxl.chart.marker import Marker
from openpyxl.chart.shapes import GraphicalProperties
from openpyxl.chart.text import RichText
from openpyxl.chart.trendline import Trendline, TrendlineLabel
from openpyxl.drawing.line import LineProperties
from openpyxl.drawing.text import (
    CharacterProperties,
    Paragraph,
    ParagraphProperties,
    RichTextProperties,
)
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter

MAX_SAMPLE_ROWS = 250

CONC_FACTORS = {"ppm": 1.0, "ppb": 1e-3, "ppt": 1e-6}
VOL_FACTORS = {"L": 1.0, "mL": 1e-3}
WEIGHT_FACTORS = {"g": 1e-3, "mg": 1e-6}
RESULT_FACTORS = {"mg/kg": 1.0, "ug/kg": 1e3, "percent": 1e-4}

FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")
INVALID_SHEET_CHARS = re.compile(r"[\\/*?:\[\]]")

THIN = Side(border_style="thin", color="000000")
BORDER_ALL_THIN = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)

FILL_YELLOW = PatternFill("solid", fgColor="FFFF00")
FILL_CREAM = PatternFill("solid", fgColor="FFFFCC")
FILL_SOFT_YELLOW = PatternFill("solid", fgColor="FFFF99")
FILL_GREEN = PatternFill("solid", fgColor="CCFFCC")
FILL_BLUE = PatternFill("solid", fgColor="DAE3F3")
FILL_SOFT_BLUE = PatternFill("solid", fgColor="DEEBF7")
FILL_WARN = PatternFill("solid", fgColor="FCE4D6")

FONT_TITLE = Font(name="Calibri", size=12, bold=True)
FONT_BOLD = Font(name="Calibri", size=10, bold=True)
FONT_NORMAL = Font(name="Calibri", size=10)
FONT_SMALL = Font(name="Calibri", size=9)

ALIGN_CENTER = Alignment(horizontal="center", vertical="center", wrap_text=True)
ALIGN_LEFT = Alignment(horizontal="left", vertical="center", wrap_text=True)
ALIGN_RIGHT = Alignment(horizontal="right", vertical="center")


def sanitize_excel_text(value: str | None) -> str:
    """Anti-CWE-1236: escape karakter awal yang dapat memicu eksekusi rumus di Excel."""
    if not value:
        return ""
    if value[0] in FORMULA_PREFIXES:
        return f"'{value}"
    return value


def compute_unit_factor(units: dict[str, str]) -> float:
    """Faktor konversi dimensi eksplisit (anti-galat 1000x, Invariant D3)."""
    return (
        CONC_FACTORS[units["solutionConcUnit"]]
        * VOL_FACTORS[units["volumeUnit"]]
        * RESULT_FACTORS[units["solidResultUnit"]]
        / WEIGHT_FACTORS[units["weightUnit"]]
    )


def _unique_sheet_name(raw_name: str, used: set[str]) -> str:
    cleaned = INVALID_SHEET_CHARS.sub("_", raw_name).strip() or "Analyte"
    base = cleaned[:31]
    candidate = base
    suffix = 2
    while candidate.lower() in used:
        tag = f"_{suffix}"
        candidate = f"{base[: 31 - len(tag)]}{tag}"
        suffix += 1
    used.add(candidate.lower())
    return candidate


def _quote_sheet_name(name: str) -> str:
    return "'" + name.replace("'", "''") + "'"


def _is_solid_sample(sample_type: str) -> bool:
    return sample_type in ("sample", "spike", "duplicate")


def _text_props(size_pt: int, color_hex: str = "595959", rot: int | None = None) -> RichText:
    body_pr = RichTextProperties(rot=rot) if rot is not None else RichTextProperties()
    return RichText(
        bodyPr=body_pr,
        p=[
            Paragraph(
                pPr=ParagraphProperties(
                    defRPr=CharacterProperties(sz=size_pt * 100, b=False, solidFill=color_hex)
                ),
                endParaRPr=CharacterProperties(),
            )
        ],
    )


def _style_axis(axis, title_text: str, *, ax_pos: str, is_vertical: bool = False) -> None:
    """Samakan tampilan sumbu dengan OpenXML `Olah data ICP-OES.xlsx`."""
    axis.title = title_text
    axis.title.overlay = False
    axis.title.graphicalProperties = GraphicalProperties(noFill=True, ln=LineProperties(noFill=True))
    axis.title.txPr = _text_props(10, rot=-5400000 if is_vertical else 0)
    axis.title.tx.rich.p[0].pPr = ParagraphProperties(
        defRPr=CharacterProperties(sz=1000, b=False, solidFill="595959")
    )
    if is_vertical:
        axis.title.tx.rich.bodyPr = RichTextProperties(rot=-5400000)

    axis.delete = False
    axis.axPos = ax_pos
    axis.numFmt = NumFmt(formatCode="General", sourceLinked=False)
    axis.majorTickMark = "out"
    axis.minorTickMark = "none"
    axis.tickLblPos = "nextTo"
    axis.crosses = "autoZero"
    axis.crossBetween = "midCat"
    axis.graphicalProperties = GraphicalProperties(
        noFill=True, ln=LineProperties(solidFill="BFBFBF", w=9525)
    )
    axis.majorGridlines = ChartLines(
        spPr=GraphicalProperties(ln=LineProperties(solidFill="D9D9D9", w=9525))
    )
    axis.minorGridlines = ChartLines(
        spPr=GraphicalProperties(ln=LineProperties(solidFill="F2F2F2", w=9525))
    )
    axis.txPr = _text_props(9)


def _style_range(ws, cell_range: str, *, fill=None, border=None, font=None, alignment=None) -> None:
    for row in ws[cell_range]:
        for cell in row:
            if fill is not None:
                cell.fill = fill
            if border is not None:
                cell.border = border
            if font is not None:
                cell.font = font
            if alignment is not None:
                cell.alignment = alignment


def _build_analyte_sheet(
    ws,
    *,
    payload: dict[str, Any],
    analyte: str,
    ordered_samples: list[dict[str, Any]],
    blank_row: int,
    sample_row_by_id: dict[str, int],
    unit_factor: float,
) -> dict[str, int]:
    units = payload["units"]
    sol_unit = units["solutionConcUnit"]
    solid_unit = units["solidResultUnit"]
    wt_unit = units["weightUnit"]
    vol_unit = units["volumeUnit"]
    sig_unit = units["signalUnit"]
    input_mode = payload["inputMode"]

    standards = [s for s in payload["standards"] if analyte in s["readings"]]
    if len(standards) < 3:
        raise ValueError(f"Minimal 3 titik standar dibutuhkan untuk analit '{analyte}'.")

    # =========================================================================
    # BLOK TENGAH (dihitung lebih dulu agar koordinat regresi diketahui)
    # =========================================================================
    std_header_row = 4
    std_start_row = 5
    std_end_row = std_start_row + len(standards) - 1

    ws.cell(std_header_row, 12, "Solution Label")
    ws.cell(std_header_row, 13, f"{sanitize_excel_text(analyte)} ({sol_unit})")
    ws.cell(std_header_row, 14, f"{sanitize_excel_text(analyte)} ({sig_unit})")
    _style_range(
        ws,
        f"L{std_header_row}:N{std_header_row}",
        border=BORDER_ALL_THIN,
        font=FONT_BOLD,
        alignment=ALIGN_CENTER,
    )

    for i, st in enumerate(standards):
        r = std_start_row + i
        reading = st["readings"][analyte]
        ws.cell(r, 12, sanitize_excel_text(st["standardName"]))
        ws.cell(r, 13, reading["nominalConc"])
        ws.cell(r, 14, reading["signal"]).number_format = "0.00"
    _style_range(
        ws,
        f"L{std_start_row}:N{std_end_row}",
        fill=FILL_YELLOW,
        border=BORDER_ALL_THIN,
        font=FONT_NORMAL,
        alignment=ALIGN_CENTER,
    )

    # =========================================================================
    # BLOK KANAN: Tabel Regresi Live & LOD/LOQ (Q6:Y...)
    # =========================================================================
    ws.merge_cells("T6:W6")
    ws["T6"] = "LoD dan LoQ"
    ws["T6"].font = FONT_TITLE
    ws["T6"].alignment = ALIGN_CENTER

    ws.merge_cells("Q9:Y9")
    ws["Q9"] = f"Logam {sanitize_excel_text(analyte)}"
    _style_range(ws, "Q9:Y9", border=BORDER_ALL_THIN, font=FONT_BOLD, alignment=ALIGN_CENTER)

    headers_right = [
        "No",
        f"C ({sol_unit})",
        "Intensitas",
        "Y'",
        "y-y'",
        "(y-y')^2",
        "SB (sy/x)",
        f"LOD ({sol_unit})",
        f"LOQ ({sol_unit})",
    ]
    for offset, title in enumerate(headers_right):
        ws.cell(10, 17 + offset, title)
    _style_range(ws, "Q10:Y10", border=BORDER_ALL_THIN, font=FONT_BOLD, alignment=ALIGN_CENTER)

    reg_start = 12
    reg_end = reg_start + len(standards) - 1
    sum_row = reg_end + 1
    stats_start = sum_row + 2
    slope_cell = f"$U${stats_start}"
    intercept_cell = f"$U${stats_start + 1}"

    ws.cell(stats_start, 20, "Slope (m)")
    ws.cell(stats_start, 21, f"=SLOPE(S{reg_start}:S{reg_end},R{reg_start}:R{reg_end})").number_format = "0.0000"
    ws.cell(stats_start + 1, 20, "Intercept (b)")
    ws.cell(stats_start + 1, 21, f"=INTERCEPT(S{reg_start}:S{reg_end},R{reg_start}:R{reg_end})").number_format = "0.0000"
    ws.cell(stats_start + 2, 20, "r (CORREL)")
    ws.cell(stats_start + 2, 21, f"=CORREL(S{reg_start}:S{reg_end},R{reg_start}:R{reg_end})").number_format = "0.000000"
    ws.cell(stats_start + 3, 20, "R² (RSQ)")
    ws.cell(stats_start + 3, 21, f"=RSQ(S{reg_start}:S{reg_end},R{reg_start}:R{reg_end})").number_format = "0.000000"
    ws.cell(stats_start + 4, 20, "STEYX (cek SB)")
    ws.cell(stats_start + 4, 21, f"=STEYX(S{reg_start}:S{reg_end},R{reg_start}:R{reg_end})").number_format = "0.0000"
    _style_range(
        ws,
        f"T{stats_start}:U{stats_start + 4}",
        border=BORDER_ALL_THIN,
        font=FONT_NORMAL,
        alignment=ALIGN_CENTER,
    )
    _style_range(
        ws,
        f"T{stats_start}:T{stats_start + 4}",
        fill=FILL_SOFT_BLUE,
        font=FONT_BOLD,
        alignment=ALIGN_LEFT,
    )

    for i, st in enumerate(standards):
        r = reg_start + i
        ws.cell(r, 17, sanitize_excel_text(st["standardName"]))
        ws.cell(r, 18, f"=M{std_start_row + i}")
        ws.cell(r, 19, f"=N{std_start_row + i}").number_format = "0.00"
        ws.cell(r, 20, f"=({slope_cell}*R{r})+{intercept_cell}").number_format = "0.00"
        ws.cell(r, 21, f"=S{r}-T{r}").number_format = "0.00"
        ws.cell(r, 22, f"=U{r}^2").number_format = "0.0000"

    ws.cell(reg_start, 23, f"=SQRT(V{sum_row}/(COUNT(R{reg_start}:R{reg_end})-2))").number_format = "0.000"
    ws.cell(reg_start, 24, f"=3*W{reg_start}/{slope_cell}").number_format = "0.0000"
    ws.cell(reg_start, 25, f"=10*W{reg_start}/{slope_cell}").number_format = "0.0000"
    ws.cell(sum_row, 22, f"=SUM(V{reg_start}:V{reg_end})").number_format = "0.0000"

    _style_range(
        ws,
        f"Q{reg_start}:Y{reg_end}",
        border=BORDER_ALL_THIN,
        font=FONT_NORMAL,
        alignment=ALIGN_CENTER,
    )
    _style_range(ws, f"Q{reg_start + 1}:S{reg_end}", fill=FILL_YELLOW)
    ws.cell(sum_row, 22).border = BORDER_ALL_THIN
    ws.cell(sum_row, 22).font = FONT_BOLD

    # =========================================================================
    # BLOK KIRI: Judul & Tabel Sampel Batch (A1:G...)
    # =========================================================================
    ws.merge_cells("A1:G1")
    ws["A1"] = "FINAL REPORT"
    ws["A1"].font = FONT_TITLE
    ws["A1"].alignment = ALIGN_CENTER

    ws.merge_cells("A2:G2")
    ws["A2"] = f"{sanitize_excel_text(payload['title'])} ({payload['instrument']})"
    ws["A2"].font = FONT_TITLE
    ws["A2"].alignment = ALIGN_CENTER

    ws.merge_cells("A4:A5")
    ws["A4"] = "Sampel ID"
    ws["B4"] = "Weight"
    ws["B5"] = f"({wt_unit})"
    ws["C4"] = "Volume"
    ws["C5"] = f"({vol_unit})"
    ws.merge_cells("D4:D5")
    ws["D4"] = "dF"
    ws["E4"] = sanitize_excel_text(analyte)
    ws["E5"] = sol_unit
    ws["F4"] = "Result"
    ws["F5"] = solid_unit
    ws["G4"] = "Rec. / RPD"
    ws["G5"] = "(%)"
    _style_range(ws, "A4:G5", border=BORDER_ALL_THIN, font=FONT_BOLD, alignment=ALIGN_CENTER)

    sample_start_row = 6
    sample_end_row = sample_start_row + len(ordered_samples) - 1
    lod_row = sample_end_row + 2
    loq_row = lod_row + 1

    result_row_map: dict[str, int] = {}

    for i, s in enumerate(ordered_samples):
        r = sample_start_row + i
        sample_id = s["sampleId"]
        sample_type = s["sampleType"]
        is_solid = _is_solid_sample(sample_type)
        result_row_map[sample_id] = r

        reading = s["readings"].get(analyte)
        if reading is None:
            raise ValueError(f"Reading analit '{analyte}' tidak ditemukan pada sampel '{sample_id}'.")

        ws.cell(r, 1, sanitize_excel_text(sample_id))
        if is_solid:
            for field in ("weight", "volume", "df"):
                val = s.get(field)
                if val is None or val <= 0:
                    raise ValueError(f"Sampel '{sample_id}' ({sample_type}) wajib memiliki {field} > 0.")
            ws.cell(r, 2, s["weight"]).number_format = "0.0000"
            ws.cell(r, 3, s["volume"])
            ws.cell(r, 4, s["df"])
        else:
            ws.cell(r, 2, None)
            ws.cell(r, 3, None)
            ws.cell(r, 4, None)

        # Kolom E: konsentrasi larutan (live inverse regression bila mode raw_signal)
        if input_mode == "raw_signal":
            ws.cell(r, 5, f"=({reading}-{intercept_cell})/{slope_cell}").number_format = "0.000"
        else:
            ws.cell(r, 5, reading).number_format = "0.000"

        # Kolom F: 3-zone censoring (Invariant D3)
        if is_solid:
            c_net = f"(E{r}-E${blank_row})"
            loq_method = f"($B${loq_row}*C{r}*D{r}/B{r}*{unit_factor})"
            conc_solid = f"({c_net}*C{r}*D{r}/B{r}*{unit_factor})"
            ws.cell(
                r,
                6,
                (
                    f'=IF({c_net}<=0,"ND",'
                    f'IF({c_net}<$B${lod_row},"ND",'
                    f'IF({c_net}<$B${loq_row},"< "&TEXT({loq_method},"0.000"),'
                    f"{conc_solid})))"
                ),
            ).number_format = "0.000"
        elif sample_type == "blank_method":
            ws.cell(r, 6, "ND")
        else:
            ws.cell(r, 6, f'=TEXT(E{r},"0.000")&" {sol_unit}"')

        # Kolom G: Rec. (%) atau RPD (%)
        if sample_type == "ccv":
            expected = (s.get("expectedConc") or {}).get(analyte)
            if expected is not None and expected > 0:
                ws.cell(r, 7, f"=100*E{r}/{expected}").number_format = "0.00"
        elif sample_type == "spike":
            parent_id = s.get("parentSampleId")
            spike_added = (s.get("spikeAdded") or {}).get(analyte)
            parent_r = sample_row_by_id.get(parent_id or "")
            if parent_r is not None and spike_added is not None and spike_added > 0:
                c_spiked_net = f"(E{r}-E${blank_row})"
                c_unspiked_net = f"(E{parent_r}-E${blank_row})"
                ws.cell(
                    r, 7, f"=100*({c_spiked_net}-{c_unspiked_net})/{spike_added}"
                ).number_format = "0.00"
        elif sample_type == "duplicate":
            parent_id = s.get("parentSampleId")
            parent_r = sample_row_by_id.get(parent_id or "")
            if parent_r is not None:
                c1 = f"(E{parent_r}-E${blank_row})"
                c2 = f"(E{r}-E${blank_row})"
                mean_net = f"(({c1}+{c2})/2)"
                # Guard rata-rata <= 0 -> kosong (Invariant D4: RPD null, bukan #DIV/0!)
                ws.cell(r, 7, f'=IF({mean_net}<=0,"",100*ABS({c1}-{c2})/{mean_net})').number_format = "0.00"

    _style_range(
        ws,
        f"A{sample_start_row}:G{sample_end_row}",
        border=BORDER_ALL_THIN,
        font=FONT_NORMAL,
        alignment=ALIGN_CENTER,
    )
    _style_range(ws, f"A{sample_start_row}:A{sample_end_row}", alignment=ALIGN_LEFT)
    for i, s in enumerate(ordered_samples):
        r = sample_start_row + i
        if _is_solid_sample(s["sampleType"]):
            ws.cell(r, 1).fill = FILL_YELLOW
            ws.cell(r, 3).fill = FILL_CREAM
            ws.cell(r, 4).fill = FILL_GREEN
            ws.cell(r, 5).fill = FILL_BLUE
            ws.cell(r, 6).fill = FILL_CREAM
            ws.cell(r, 6).font = FONT_BOLD
        else:
            ws.cell(r, 5).fill = FILL_YELLOW
            ws.cell(r, 7).font = FONT_BOLD

    # Ringkasan LOD / LOQ linked ke X12 & Y12
    ws.cell(lod_row, 1, "LOD")
    ws.cell(lod_row, 2, f"=X{reg_start}").number_format = "0.0000"
    ws.cell(lod_row, 3, sol_unit).font = FONT_BOLD
    _style_range(ws, f"A{lod_row}:C{lod_row}", fill=FILL_GREEN, border=BORDER_ALL_THIN, font=FONT_NORMAL, alignment=ALIGN_CENTER)

    ws.cell(loq_row, 1, "LOQ")
    ws.cell(loq_row, 2, f"=Y{reg_start}").number_format = "0.0000"
    ws.cell(loq_row, 3, sol_unit).font = FONT_BOLD
    _style_range(ws, f"A{loq_row}:C{loq_row}", fill=FILL_SOFT_BLUE, border=BORDER_ALL_THIN, font=FONT_NORMAL, alignment=ALIGN_CENTER)

    # QC Criteria Check Box (bersumber dari payload profil QC, bukan hardcode)
    qc_start = loq_row + 2
    ws.merge_cells(start_row=qc_start, start_column=1, end_row=qc_start, end_column=4)
    ws.cell(qc_start, 1, "QC CRITERIA CHECK")
    _style_range(ws, f"A{qc_start}:D{qc_start}", border=BORDER_ALL_THIN, font=FONT_BOLD, alignment=ALIGN_CENTER)

    profile = payload["qcProfile"]
    qc_rows = [
        ("Profil QC", f"{profile['name']} (v{profile['version']})"),
        ("Method Ref", profile["methodRef"]),
        ("Calibration Curve", f"r >= {profile['minR']}"),
        ("Regulatory Status", payload["qcStatus"]),
    ]
    for idx, (label, val) in enumerate(qc_rows, start=1):
        rr = qc_start + idx
        ws.merge_cells(start_row=rr, start_column=1, end_row=rr, end_column=2)
        ws.cell(rr, 1, label)
        ws.merge_cells(start_row=rr, start_column=3, end_row=rr, end_column=4)
        ws.cell(rr, 3, sanitize_excel_text(str(val)))
        _style_range(ws, f"A{rr}:D{rr}", border=BORDER_ALL_THIN, font=FONT_SMALL, alignment=ALIGN_LEFT)
        ws.cell(rr, 3).alignment = ALIGN_CENTER

    # Legend rumus & tanda tangan
    legend_row = qc_start + len(qc_rows) + 2
    ws.cell(legend_row, 1, f"Conc.({solid_unit}) =").alignment = ALIGN_RIGHT
    ws.merge_cells(start_row=legend_row, start_column=2, end_row=legend_row, end_column=7)
    ws.cell(
        legend_row,
        2,
        f"Conc.(Sampel - Blank) {sol_unit} × V ({vol_unit}) × dF × faktor_satuan ({unit_factor:g})",
    )
    _style_range(ws, f"B{legend_row}:G{legend_row}", fill=FILL_GREEN, alignment=ALIGN_CENTER, font=FONT_SMALL)

    ws.merge_cells(start_row=legend_row + 1, start_column=2, end_row=legend_row + 1, end_column=7)
    ws.cell(legend_row + 1, 2, f"Weight ({wt_unit})")
    _style_range(ws, f"B{legend_row + 1}:G{legend_row + 1}", fill=FILL_SOFT_YELLOW, alignment=ALIGN_CENTER, font=FONT_SMALL)

    sig1 = legend_row + 3
    sig2 = sig1 + 2
    ws.cell(sig1, 1, "Analyzed by :").alignment = ALIGN_RIGHT
    ws.cell(sig1, 5, "Date :").alignment = ALIGN_RIGHT
    ws.cell(sig2, 1, "Checked by :").alignment = ALIGN_RIGHT
    ws.cell(sig2, 5, "Date :").alignment = ALIGN_RIGHT

    # =========================================================================
    # NATIVE SCATTER CHART + TRENDLINE + PERSAMAAN + R² (I21)
    # =========================================================================
    chart = ScatterChart()
    chart.roundedCorners = False
    chart.scatterStyle = "lineMarker"
    chart.legend = None
    chart.width = 15.0
    chart.height = 9.0
    chart.graphical_properties = GraphicalProperties(
        solidFill="FFFFFF", ln=LineProperties(solidFill="D9D9D9", w=9525)
    )
    chart.plot_area.graphicalProperties = GraphicalProperties(
        noFill=True, ln=LineProperties(noFill=True)
    )

    chart.title = f"Kurva Kalibrasi Standar {analyte}"
    chart.title.overlay = False
    chart.title.graphicalProperties = GraphicalProperties(noFill=True, ln=LineProperties(noFill=True))
    chart.title.tx.rich.p[0].pPr = ParagraphProperties(
        defRPr=CharacterProperties(sz=1400, b=False, solidFill="595959")
    )

    _style_axis(chart.x_axis, f"Konsentrasi ({sol_unit})", ax_pos="b", is_vertical=False)
    _style_axis(chart.y_axis, f"Intensitas ({sig_unit})", ax_pos="l", is_vertical=True)

    xvalues = Reference(ws, min_col=13, min_row=std_start_row, max_row=std_end_row)
    yvalues = Reference(ws, min_col=14, min_row=std_start_row, max_row=std_end_row)
    series = Series(yvalues, xvalues, title=analyte)
    series.graphicalProperties.line.noFill = True
    series.marker = Marker(
        symbol="circle",
        size=5,
        spPr=GraphicalProperties(
            solidFill="4472C4",
            ln=LineProperties(solidFill="4472C4", w=9525),
        ),
    )
    series.trendline = Trendline(
        trendlineType="linear",
        dispEq=True,
        dispRSqr=True,
        spPr=GraphicalProperties(
            ln=LineProperties(solidFill="4472C4", w=19050, prstDash="sysDot")
        ),
        trendlineLbl=TrendlineLabel(
            numFmt=NumFmt(formatCode="General", sourceLinked=False),
            spPr=GraphicalProperties(noFill=True, ln=LineProperties(noFill=True)),
            txPr=_text_props(9),
        ),
    )
    chart.series.append(series)
    ws.add_chart(chart, "I21")

    col_widths = {
        "A": 24, "B": 11, "C": 10, "D": 7, "E": 11, "F": 14, "G": 12,
        "H": 3, "I": 3, "J": 3, "K": 3,
        "L": 15, "M": 19, "N": 19,
        "O": 3, "P": 3,
        "Q": 16, "R": 13, "S": 13, "T": 16, "U": 14, "V": 14, "W": 11, "X": 12, "Y": 12,
    }
    for col_letter, width in col_widths.items():
        ws.column_dimensions[col_letter].width = width
    ws.row_dimensions[4].height = 20
    ws.row_dimensions[5].height = 18

    return result_row_map


def build_batch_workbook_bytes(payload: dict[str, Any]) -> bytes:
    """Render 1 batch valid-ex menjadi bytes `.xlsx` in-memory."""
    samples: list[dict[str, Any]] = payload["samples"]
    analytes: list[str] = payload["analytes"]
    if len(samples) > MAX_SAMPLE_ROWS:
        raise ValueError(f"Jumlah sampel melebihi batas {MAX_SAMPLE_ROWS} baris.")
    if not analytes:
        raise ValueError("Minimal 1 analit wajib ada.")

    blank_idx = next((i for i, s in enumerate(samples) if s["sampleType"] == "blank_method"), None)
    if blank_idx is None:
        raise ValueError("Batch wajib memiliki minimal 1 baris dengan sampleType 'blank_method'.")

    # Pastikan blank_method berada di baris pertama tabel sampel (baris 6) agar referensi rapi.
    ordered_samples = [samples[blank_idx]] + [s for i, s in enumerate(samples) if i != blank_idx]
    blank_row = 6
    sample_row_by_id = {s["sampleId"]: 6 + i for i, s in enumerate(ordered_samples)}
    unit_factor = compute_unit_factor(payload["units"])

    wb = Workbook()
    summary = wb.active
    summary.title = "Summary & QC"
    used_names = {summary.title.lower()}

    sheet_names: dict[str, str] = {}
    row_maps: dict[str, dict[str, int]] = {}
    for analyte in analytes:
        sname = _unique_sheet_name(analyte, used_names)
        sheet_names[analyte] = sname
        ws = wb.create_sheet(title=sname)
        row_maps[analyte] = _build_analyte_sheet(
            ws,
            payload=payload,
            analyte=analyte,
            ordered_samples=ordered_samples,
            blank_row=blank_row,
            sample_row_by_id=sample_row_by_id,
            unit_factor=unit_factor,
        )

    # =========================================================================
    # SHEET 1: SUMMARY & QC (cross-sheet link ke kolom Result tiap analit)
    # =========================================================================
    units = payload["units"]
    profile = payload["qcProfile"]
    qc_status = payload["qcStatus"]
    status_banner = (
        "PASSED - COMPLIANT WITH QC PROFILE"
        if qc_status == "PASSED"
        else "OOS / INVALID QC - FOR INVESTIGATION ONLY"
    )

    summary["A1"] = "VALID-EX ISO/IEC 17025 BATCH AUDIT REPORT"
    summary["A1"].font = FONT_TITLE
    summary.append(["Batch Title", sanitize_excel_text(payload["title"])])
    summary.append(["Instrument", payload["instrument"]])
    summary.append(["Input Mode", payload["inputMode"]])
    summary.append(["QC Profile", f"{sanitize_excel_text(profile['name'])} (v{profile['version']})"])
    summary.append(["Method Reference", sanitize_excel_text(profile["methodRef"])])
    summary.append(["Regulatory QC Status", status_banner])
    summary.cell(7, 2).fill = FILL_GREEN if qc_status == "PASSED" else FILL_WARN
    summary.cell(7, 2).font = FONT_BOLD
    summary.append([])

    header_row = summary.max_row + 1
    summary.append(
        [
            "Sample ID",
            "Lab Sample ID",
            "Sample Type",
            f"Weight ({units['weightUnit']})",
            f"Volume ({units['volumeUnit']})",
            "dF",
            *[f"{sanitize_excel_text(a)} ({units['solidResultUnit']})" for a in analytes],
        ]
    )
    last_col = get_column_letter(6 + len(analytes))
    _style_range(
        summary,
        f"A{header_row}:{last_col}{header_row}",
        fill=FILL_SOFT_BLUE,
        border=BORDER_ALL_THIN,
        font=FONT_BOLD,
        alignment=ALIGN_CENTER,
    )

    for s in ordered_samples:
        rr = summary.max_row + 1
        sid = s["sampleId"]
        is_solid = _is_solid_sample(s["sampleType"])
        summary.cell(rr, 1, sanitize_excel_text(sid))
        raw_lab_id = s.get("labSampleId")
        summary.cell(rr, 2, sanitize_excel_text(raw_lab_id) if raw_lab_id else "-")
        summary.cell(rr, 3, s["sampleType"])
        summary.cell(rr, 4, s.get("weight") if is_solid else "-")
        summary.cell(rr, 5, s.get("volume") if is_solid else "-")
        summary.cell(rr, 6, s.get("df") if is_solid else "-")
        for col_offset, analyte in enumerate(analytes):
            target_r = row_maps[analyte][sid]
            qsheet = _quote_sheet_name(sheet_names[analyte])
            cell = summary.cell(rr, 7 + col_offset, f"={qsheet}!F{target_r}")
            cell.number_format = "0.000"
        _style_range(
            summary,
            f"A{rr}:{last_col}{rr}",
            border=BORDER_ALL_THIN,
            font=FONT_NORMAL,
            alignment=ALIGN_CENTER,
        )
        summary.cell(rr, 1).alignment = ALIGN_LEFT

    violations = payload.get("qcViolations") or []
    if violations:
        summary.append([])
        v_title_row = summary.max_row + 1
        summary.cell(v_title_row, 1, "QC VIOLATIONS (SOFT-FLAG AUDIT LOG)").font = FONT_BOLD
        v_head_row = v_title_row + 1
        summary.append(["Rule", "Analyte", "Sample ID", "Actual", "Expected", "Message"])
        _style_range(
            summary,
            f"A{v_head_row}:F{v_head_row}",
            fill=FILL_WARN,
            border=BORDER_ALL_THIN,
            font=FONT_BOLD,
            alignment=ALIGN_CENTER,
        )
        for v in violations:
            rr = summary.max_row + 1
            summary.cell(rr, 1, sanitize_excel_text(v.get("rule")))
            summary.cell(rr, 2, sanitize_excel_text(v.get("analyte")))
            raw_v_sample_id = v.get("sampleId")
            summary.cell(rr, 3, sanitize_excel_text(raw_v_sample_id) if raw_v_sample_id else "-")
            summary.cell(rr, 4, sanitize_excel_text(v.get("actual")))
            summary.cell(rr, 5, sanitize_excel_text(v.get("expected")))
            summary.cell(rr, 6, sanitize_excel_text(v.get("message")))
            _style_range(summary, f"A{rr}:F{rr}", border=BORDER_ALL_THIN, font=FONT_SMALL, alignment=ALIGN_LEFT)

    summary.column_dimensions["A"].width = 24
    summary.column_dimensions["B"].width = 18
    summary.column_dimensions["C"].width = 15
    summary.column_dimensions["D"].width = 13
    summary.column_dimensions["E"].width = 13
    summary.column_dimensions["F"].width = 24
    for col_offset in range(len(analytes)):
        summary.column_dimensions[get_column_letter(7 + col_offset)].width = 16

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()
