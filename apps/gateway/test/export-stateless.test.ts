import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app';

const VALID_PAYLOAD = {
  title: 'Batch Mo ICP-OES',
  instrument: 'ICP-OES',
  inputMode: 'in_vial_concentration',
  units: {
    solutionConcUnit: 'ppm',
    solidResultUnit: 'mg/kg',
    weightUnit: 'g',
    volumeUnit: 'mL',
    signalUnit: 'cps',
  },
  qcProfile: {
    id: '3f8a1c2e-9b7d-4bad-9bdd-2b0d7b3dcb6d',
    name: 'SOP Default',
    methodRef: 'SOP-LAB-01',
    version: 1,
    effectiveDate: '2026-10-01',
    solutionConcUnit: 'ppm',
    linearity: { minR: 0.995 },
    analytes: {
      Mo: {
        ccv: { bands: [{ maxConc: null, minRecovery: 90, maxRecovery: 110 }] },
        spike: { bands: [{ maxConc: null, minRecovery: 60, maxRecovery: 115 }] },
        duplicate: { bands: [{ maxConc: null, maxRpd: 25 }] },
      },
    },
  },
  analytes: ['Mo'],
  standards: [
    { standardName: 'Blank', readings: { Mo: { nominalConc: 0, signal: 33.25 } } },
    { standardName: 'Std 1', readings: { Mo: { nominalConc: 0.1, signal: 2279.39 } } },
    { standardName: 'Std 2', readings: { Mo: { nominalConc: 0.3, signal: 5403.57 } } },
    { standardName: 'Std 3', readings: { Mo: { nominalConc: 0.5, signal: 9132.67 } } },
    { standardName: 'Std 4', readings: { Mo: { nominalConc: 0.7, signal: 12614.31 } } },
    { standardName: 'Std 5', readings: { Mo: { nominalConc: 1.0, signal: 17610.61 } } },
  ],
  samples: [
    {
      sampleId: 'Blank Mars',
      sampleType: 'blank_method',
      weight: null,
      volume: null,
      df: null,
      readings: { Mo: 0 },
    },
    {
      sampleId: 'HKUST-1',
      sampleType: 'sample',
      weight: 0.729,
      volume: 50,
      df: 1,
      readings: { Mo: 0 },
    },
    {
      sampleId: 'PMA-1',
      sampleType: 'sample',
      weight: 0.1242,
      volume: 50,
      df: 100,
      readings: { Mo: 0.21 },
    },
  ],
};

describe('POST /api/v1/export-stateless (ADR-0012, ADR-0013)', () => {
  it('works without DB or auth cookie, evaluates via @valid-ex/math, forwards X-Excel-Service-Secret, and returns .xlsx bytes', async () => {
    const fakeXlsx = new Uint8Array([0x50, 0x4b, 0x03, 0x04]);
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(fakeXlsx, {
        status: 200,
        headers: {
          'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        },
      }),
    );

    const app = createApp({
      excelServiceUrl: 'https://excel-renderer.example.com/',
      excelServiceSecret: 'internal-secret-123',
      exportFetch: mockFetch,
    });

    const res = await app.request('/api/v1/export-stateless', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(VALID_PAYLOAD),
    });

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain(
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    expect(res.headers.get('content-disposition')).toBe(
      'attachment; filename="ValidEx_ICP-OES_Batch_Mo_ICP-OES.xlsx"',
    );
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(fakeXlsx);

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [calledUrl, calledInit] = mockFetch.mock.calls[0]!;
    expect(calledUrl).toBe('https://excel-renderer.example.com/render');
    const headers = calledInit?.headers as Record<string, string>;
    expect(headers['X-Excel-Service-Secret']).toBe('internal-secret-123');
    const forwarded = JSON.parse(String(calledInit?.body));
    expect(forwarded.qcStatus).toBe('PASSED');
    expect(forwarded.qcProfile).toEqual({
      name: 'SOP Default',
      version: 1,
      methodRef: 'SOP-LAB-01',
      minR: 0.995,
    });
  });

  it('fails closed with 503 when Excel service env is missing', async () => {
    const app = createApp({ excelServiceUrl: '', excelServiceSecret: '' });
    const res = await app.request('/api/v1/export-stateless', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(VALID_PAYLOAD),
    });

    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.code).toBe('EXCEL_SERVICE_NOT_CONFIGURED');
  });

  it('rejects solution-only row carrying non-null prep params with 400 VALIDATION_ERROR', async () => {
    const app = createApp({
      excelServiceUrl: 'https://excel-renderer.example.com',
      excelServiceSecret: 'internal-secret-123',
      exportFetch: vi.fn<typeof fetch>(),
    });

    const badPayload = {
      ...VALID_PAYLOAD,
      samples: [
        { ...VALID_PAYLOAD.samples[0]!, weight: 0.5 },
        VALID_PAYLOAD.samples[1]!,
      ],
    };

    const res = await app.request('/api/v1/export-stateless', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(badPayload),
    });

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe('VALIDATION_ERROR');
  });

  it('returns 422 METROLOGY_ERROR when batch violates @valid-ex/math rules (missing blank_method)', async () => {
    const mockFetch = vi.fn<typeof fetch>();
    const app = createApp({
      excelServiceUrl: 'https://excel-renderer.example.com',
      excelServiceSecret: 'internal-secret-123',
      exportFetch: mockFetch,
    });

    const noBlankPayload = {
      ...VALID_PAYLOAD,
      samples: [VALID_PAYLOAD.samples[1]!],
    };

    const res = await app.request('/api/v1/export-stateless', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(noBlankPayload),
    });

    expect(res.status).toBe(422);
    const body = await res.json();
    expect(body.code).toBe('METROLOGY_ERROR');
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('returns 429 RATE_LIMITED when caller exceeds per-IP limit', async () => {
    const mockFetch = vi.fn<typeof fetch>().mockImplementation(
      async () =>
        new Response(new Uint8Array([0x50, 0x4b, 0x03, 0x04]), {
          status: 200,
          headers: {
            'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          },
        }),
    );

    const app = createApp({
      excelServiceUrl: 'https://excel-renderer.example.com',
      excelServiceSecret: 'internal-secret-123',
      exportFetch: mockFetch,
      exportRateLimitMax: 2,
    });

    const send = () =>
      app.request('/api/v1/export-stateless', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '203.0.113.7' },
        body: JSON.stringify(VALID_PAYLOAD),
      });

    expect((await send()).status).toBe(200);
    expect((await send()).status).toBe(200);
    expect((await send()).status).toBe(429);
  });

  it('returns 502 without leaking secret when upstream renderer fails', async () => {
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(new Response('Boom', { status: 500 }));
    const app = createApp({
      excelServiceUrl: 'https://excel-renderer.example.com',
      excelServiceSecret: 'super-secret-do-not-leak',
      exportFetch: mockFetch,
    });

    const res = await app.request('/api/v1/export-stateless', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(VALID_PAYLOAD),
    });

    expect(res.status).toBe(502);
    const text = await res.text();
    expect(text).not.toContain('super-secret-do-not-leak');
  });

  it('returns 413 PAYLOAD_TOO_LARGE when body exceeds 1 MB', async () => {
    const app = createApp({
      excelServiceUrl: 'https://excel-renderer.example.com',
      excelServiceSecret: 'internal-secret-123',
      exportFetch: vi.fn<typeof fetch>(),
    });

    const res = await app.request('/api/v1/export-stateless', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...VALID_PAYLOAD, title: 'x'.repeat(1_050_000) }),
    });

    expect(res.status).toBe(413);
    const body = await res.json();
    expect(body.code).toBe('PAYLOAD_TOO_LARGE');
  });
});
