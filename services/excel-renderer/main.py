"""Endpoint FastAPI untuk Vercel Python Runtime — renderer `.xlsx` batch valid-ex.

Keamanan:
- Wajib header `X-Excel-Service-Secret` yang cocok dengan env `EXCEL_SERVICE_SECRET`.
- Bila env `EXCEL_SERVICE_SECRET` kosong/belum diset, endpoint fail-closed (HTTP 503).
"""

from __future__ import annotations

import hmac
import os
import re
from typing import Literal

from fastapi import FastAPI, Header, HTTPException, Response
from pydantic import BaseModel, ConfigDict, Field, model_validator

from generate_report import MAX_SAMPLE_ROWS, build_batch_workbook_bytes

app = FastAPI(title="valid-ex Excel Renderer", version="0.1.0")

SAFE_FILENAME_CHARS = re.compile(r"[^A-Za-z0-9._-]+")
SOLID_SAMPLE_TYPES = ("sample", "spike", "duplicate")


class StrictBaseModel(BaseModel):
    model_config = ConfigDict(allow_inf_nan=False)


class MetrologyUnits(StrictBaseModel):
    solutionConcUnit: Literal["ppm", "ppb", "ppt"]
    solidResultUnit: Literal["mg/kg", "ug/kg", "percent"]
    weightUnit: Literal["g", "mg"]
    volumeUnit: Literal["mL", "L"]
    signalUnit: Literal["cps", "intensity", "peak_area", "abs"]


class StandardPointReading(StrictBaseModel):
    nominalConc: float
    signal: float


class StandardRowInput(StrictBaseModel):
    standardName: str = Field(min_length=1)
    readings: dict[str, StandardPointReading]


class SampleRowInput(StrictBaseModel):
    sampleId: str = Field(min_length=1)
    labSampleId: str | None = None
    sampleType: Literal["sample", "blank_method", "ccv", "spike", "duplicate"]
    parentSampleId: str | None = None
    weight: float | None = Field(default=None, gt=0)
    volume: float | None = Field(default=None, gt=0)
    df: float | None = Field(default=None, gt=0)
    spikeAdded: dict[str, float] | None = None
    expectedConc: dict[str, float] | None = None
    readings: dict[str, float]

    @model_validator(mode="after")
    def validate_prep_params_by_type(self) -> "SampleRowInput":
        if self.sampleType in SOLID_SAMPLE_TYPES:
            if self.weight is None or self.volume is None or self.df is None:
                raise ValueError(
                    f"weight, volume, and df are required (> 0) for sampleType '{self.sampleType}'."
                )
        else:
            if self.weight is not None or self.volume is not None or self.df is not None:
                raise ValueError(
                    f"weight, volume, and df must be null for solution-only sampleType '{self.sampleType}'."
                )
        return self


class QcProfileSummary(StrictBaseModel):
    name: str = Field(min_length=1)
    version: int = Field(ge=1)
    methodRef: str = Field(min_length=1)
    minR: float


class QcViolationItem(StrictBaseModel):
    rule: str
    analyte: str
    sampleId: str | None = None
    actual: str
    expected: str
    message: str


class BatchExportRequest(StrictBaseModel):
    title: str = Field(min_length=1)
    instrument: Literal["ICP-MS", "ICP-OES"]
    inputMode: Literal["raw_signal", "in_vial_concentration"]
    units: MetrologyUnits
    qcStatus: Literal["PASSED", "INVALID_QC"]
    qcProfile: QcProfileSummary
    qcViolations: list[QcViolationItem] = Field(default_factory=list)
    analytes: list[str] = Field(min_length=1)
    standards: list[StandardRowInput] = Field(min_length=3)
    samples: list[SampleRowInput] = Field(min_length=1, max_length=MAX_SAMPLE_ROWS)


def _verify_internal_secret(provided: str | None) -> None:
    expected = os.environ.get("EXCEL_SERVICE_SECRET", "")
    if not expected:
        raise HTTPException(
            status_code=503,
            detail="EXCEL_SERVICE_SECRET belum dikonfigurasi pada service renderer.",
        )
    if not provided or not hmac.compare_digest(provided, expected):
        raise HTTPException(status_code=401, detail="Unauthorized internal request.")


def _safe_filename_part(value: str) -> str:
    cleaned = SAFE_FILENAME_CHARS.sub("_", value).strip("_")
    return cleaned[:60] or "batch"


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/render")
def render_batch_excel(
    payload: BatchExportRequest,
    x_excel_service_secret: str | None = Header(default=None, alias="X-Excel-Service-Secret"),
) -> Response:
    _verify_internal_secret(x_excel_service_secret)
    try:
        xlsx_bytes = build_batch_workbook_bytes(payload.model_dump())
    except ValueError as err:
        raise HTTPException(status_code=422, detail=str(err)) from err

    filename = (
        f"ValidEx_{_safe_filename_part(payload.instrument)}"
        f"_{_safe_filename_part(payload.title)}.xlsx"
    )
    return Response(
        content=xlsx_bytes,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
