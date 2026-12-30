import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';
import type { components } from '@valid-ex/contracts';
import { evaluateCalibration } from '@valid-ex/math';
import { validateContract } from '../middleware/validate';

const MAX_EXPORT_BODY_BYTES = 1_000_000; // 1 MB — selaras dengan batas 250 sampel (Invariant T2)
const DEFAULT_RATE_LIMIT_MAX = 20;
const DEFAULT_RATE_LIMIT_WINDOW_MS = 60_000;
const UPSTREAM_TIMEOUT_MS = 25_000;
const SAFE_FILENAME_CHARS = /[^A-Za-z0-9._-]+/g;

export type ExportStatelessDeps = {
  excelServiceUrl?: string;
  excelServiceSecret?: string;
  fetchImpl?: typeof fetch;
  rateLimitMax?: number;
  rateLimitWindowMs?: number;
};

// ============================================================================
// Type-Anchored Zod Schemas (Dikunci ke @valid-ex/contracts)
// ============================================================================
const MetrologyUnitsSchema: z.ZodType<components['schemas']['MetrologyUnits']> = z.object({
  solutionConcUnit: z.enum(['ppb', 'ppm', 'ppt']),
  solidResultUnit: z.enum(['mg/kg', 'ug/kg', 'percent']),
  weightUnit: z.enum(['g', 'mg']),
  volumeUnit: z.enum(['mL', 'L']),
  signalUnit: z.enum(['cps', 'intensity', 'peak_area', 'abs']),
});

const RecoveryBandSchema: z.ZodType<components['schemas']['RecoveryBand']> = z.object({
  maxConc: z.number().finite().nullable(),
  minRecovery: z.number().finite(),
  maxRecovery: z.number().finite(),
});

const RpdBandSchema: z.ZodType<components['schemas']['RpdBand']> = z.object({
  maxConc: z.number().finite().nullable(),
  maxRpd: z.number().finite(),
});

const AnalyteCriteriaSchema: z.ZodType<components['schemas']['AnalyteCriteria']> = z.object({
  ccv: z.object({ bands: z.array(RecoveryBandSchema).min(1) }),
  spike: z.object({ bands: z.array(RecoveryBandSchema).min(1) }),
  duplicate: z.object({ bands: z.array(RpdBandSchema).min(1) }),
});

const QcCriteriaProfileSchema: z.ZodType<components['schemas']['QCCriteriaProfile']> = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(1),
  methodRef: z.string().trim().min(1),
  version: z.number().int().min(1),
  effectiveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  solutionConcUnit: z.enum(['ppb', 'ppm', 'ppt']).nullable().optional(),
  linearity: z.object({
    minR: z.number().finite(),
  }),
  analytes: z.record(z.string(), AnalyteCriteriaSchema),
});

const StandardPointReadingSchema: z.ZodType<components['schemas']['StandardPointReading']> =
  z.object({
    nominalConc: z.number().finite(),
    signal: z.number().finite(),
  });

const StandardRowInputSchema: z.ZodType<components['schemas']['StandardRowInput']> = z.object({
  standardName: z.string().min(1),
  readings: z.record(z.string(), StandardPointReadingSchema),
});

const SampleRowInputSchema: z.ZodType<components['schemas']['SampleRowInput']> = z
  .object({
    sampleId: z.string().min(1),
    labSampleId: z.string().nullable().optional(),
    sampleType: z.enum(['sample', 'blank_method', 'ccv', 'spike', 'duplicate']),
    parentSampleId: z.string().nullable().optional(),
    spikeAdded: z.record(z.string(), z.number().finite()).nullable().optional(),
    expectedConc: z.record(z.string(), z.number().finite()).nullable().optional(),
    weight: z.number().finite().positive().nullable(),
    volume: z.number().finite().positive().nullable(),
    df: z.number().finite().positive().nullable(),
    readings: z.record(z.string(), z.number().finite()),
  })
  .superRefine((row, ctx) => {
    const isSolid =
      row.sampleType === 'sample' || row.sampleType === 'spike' || row.sampleType === 'duplicate';

    if (isSolid) {
      for (const field of ['weight', 'volume', 'df'] as const) {
        if (row[field] === null) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [field],
            message: `${field} is required (> 0) for sampleType ${row.sampleType}`,
          });
        }
      }
      return;
    }

    if (row.weight !== null || row.volume !== null || row.df !== null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['weight'],
        message: `weight, volume, and df must be null for solution-only sampleType ${row.sampleType}`,
      });
    }
  });

const StatelessExportRequestSchema: z.ZodType<components['schemas']['StatelessExportRequest']> =
  z.object({
    title: z.string().trim().min(1),
    instrument: z.enum(['ICP-MS', 'ICP-OES']),
    inputMode: z.enum(['raw_signal', 'in_vial_concentration']),
    units: MetrologyUnitsSchema,
    qcProfile: QcCriteriaProfileSchema,
    analytes: z.array(z.string().min(1)).min(1),
    standards: z.array(StandardRowInputSchema).min(4),
    samples: z.array(SampleRowInputSchema).min(1).max(250),
  });

function safeFilenamePart(value: string): string {
  const cleaned = value.replace(SAFE_FILENAME_CHARS, '_').replace(/^_+|_+$/g, '');
  return cleaned.slice(0, 60) || 'batch';
}

function getClientIp(headers: Headers): string {
  const forwarded = headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  return headers.get('x-real-ip')?.trim() || 'unknown';
}

export function createExportStatelessRoutes(deps: ExportStatelessDeps = {}) {
  const router = new Hono();
  const fetchImpl = deps.fetchImpl ?? fetch;
  const rateLimitMax = deps.rateLimitMax ?? DEFAULT_RATE_LIMIT_MAX;
  const rateLimitWindowMs = deps.rateLimitWindowMs ?? DEFAULT_RATE_LIMIT_WINDOW_MS;

  // Catatan: rate limiter in-memory ini bersifat per-instance (reset saat cold start Vercel).
  // Untuk proteksi multi-instance skala produksi, kombinasikan dengan WAF/edge rate limit.
  const buckets = new Map<string, { count: number; resetAt: number }>();

  router.post(
    '/',
    bodyLimit({
      maxSize: MAX_EXPORT_BODY_BYTES,
      onError: (c) =>
        c.json(
          {
            code: 'PAYLOAD_TOO_LARGE',
            message: `Export request exceeds ${MAX_EXPORT_BODY_BYTES} bytes limit.`,
          },
          413,
        ),
    }),
    async (c, next) => {
      const now = Date.now();
      const ip = getClientIp(c.req.raw.headers);
      const entry = buckets.get(ip);

      if (!entry || now >= entry.resetAt) {
        buckets.set(ip, { count: 1, resetAt: now + rateLimitWindowMs });
      } else if (entry.count >= rateLimitMax) {
        return c.json(
          {
            code: 'RATE_LIMITED',
            message: 'Too many export requests. Please retry shortly.',
          },
          429,
        );
      } else {
        entry.count += 1;
      }

      await next();
    },
    validateContract('json', StatelessExportRequestSchema),
    async (c) => {
      const serviceUrl = deps.excelServiceUrl?.trim();
      const serviceSecret = deps.excelServiceSecret;
      if (!serviceUrl || !serviceSecret) {
        return c.json(
          {
            code: 'EXCEL_SERVICE_NOT_CONFIGURED',
            message: 'Excel export service is not configured.',
          },
          503,
        );
      }

      const body = c.req.valid('json');

      // Single source of truth: evaluasi metrologi tetap di @valid-ex/math, bukan di Python.
      let evaluated: ReturnType<typeof evaluateCalibration>;
      try {
        evaluated = evaluateCalibration({
          title: body.title,
          instrument: body.instrument,
          inputMode: body.inputMode,
          units: body.units,
          analytes: body.analytes,
          standards: body.standards,
          samples: body.samples,
          qcProfile: body.qcProfile,
        });
      } catch (err) {
        return c.json({ code: 'METROLOGY_ERROR', message: (err as Error).message }, 422);
      }

      const rendererPayload = {
        title: body.title,
        instrument: body.instrument,
        inputMode: body.inputMode,
        units: body.units,
        qcStatus: evaluated.qcStatus,
        qcProfile: {
          name: body.qcProfile.name,
          version: body.qcProfile.version,
          methodRef: body.qcProfile.methodRef,
          minR: body.qcProfile.linearity.minR,
        },
        qcViolations: evaluated.qcViolations.map((v) => ({
          rule: v.rule,
          analyte: v.analyte,
          sampleId: v.sampleId,
          actual: v.actual,
          expected: v.expected,
          message: v.message,
        })),
        analytes: body.analytes,
        standards: body.standards,
        samples: body.samples,
      };

      const targetUrl = `${serviceUrl.replace(/\/+$/, '')}/render`;
      let upstream: Response;
      try {
        upstream = await fetchImpl(targetUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Excel-Service-Secret': serviceSecret,
          },
          body: JSON.stringify(rendererPayload),
          signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
        });
      } catch {
        return c.json(
          {
            code: 'EXCEL_SERVICE_UNAVAILABLE',
            message: 'Failed to reach Excel renderer service.',
          },
          502,
        );
      }

      if (!upstream.ok) {
        const status = upstream.status === 422 ? 422 : 502;
        return c.json(
          {
            code: status === 422 ? 'RENDER_VALIDATION_ERROR' : 'EXCEL_SERVICE_ERROR',
            message: `Excel renderer service returned HTTP ${upstream.status}.`,
          },
          status,
        );
      }

      const bytes = await upstream.arrayBuffer();
      const filename = `ValidEx_${safeFilenamePart(body.instrument)}_${safeFilenamePart(body.title)}.xlsx`;

      return new Response(bytes, {
        status: 200,
        headers: {
          'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'Content-Disposition': `attachment; filename="${filename}"`,
          'Cache-Control': 'no-store',
        },
      });
    },
  );

  return router;
}
