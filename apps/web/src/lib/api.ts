import type { components, operations } from '@valid-ex/contracts';

export type RegisterRequest = components['schemas']['RegisterRequest'];
export type LoginRequest = components['schemas']['LoginRequest'];
export type GoogleAuthRequest = components['schemas']['GoogleAuthRequest'];
export type AuthResponse = components['schemas']['AuthResponse'];
export type UserProfile = components['schemas']['UserProfile'];

export type InstrumentType = components['schemas']['InstrumentType'];
export type InputMode = components['schemas']['InputMode'];
export type MetrologyUnits = components['schemas']['MetrologyUnits'];
export type SampleType = components['schemas']['SampleType'];
export type DetectionZone = components['schemas']['DetectionZone'];
export type QCStatus = components['schemas']['QCStatus'];

export type RecoveryBand = components['schemas']['RecoveryBand'];
export type RpdBand = components['schemas']['RpdBand'];
export type AnalyteCriteria = components['schemas']['AnalyteCriteria'];
export type QCCriteriaProfile = components['schemas']['QCCriteriaProfile'];
export type QCCriteriaProfileInput = components['schemas']['QCCriteriaProfileInput'];
export type QcProfileRef = components['schemas']['QcProfileRef'];
export type AppliedCriteria = components['schemas']['AppliedCriteria'];

export type StandardPointReading = components['schemas']['StandardPointReading'];
export type StandardRowInput = components['schemas']['StandardRowInput'];
export type SampleRowInput = components['schemas']['SampleRowInput'];

export type CalibrationBatchRequest = components['schemas']['CalibrationBatchRequest'];
export type CalibrationBatchResponse = components['schemas']['CalibrationBatchResponse'];
export type CalibrationListResponse = components['schemas']['CalibrationListResponse'];
export type CalibrationListItem = CalibrationListResponse['data'][number];
export type CalibrationListQuery = NonNullable<
  operations['listCalibrationBatches']['parameters']['query']
>;

export type AnalyteCurveMetrics = components['schemas']['AnalyteCurveMetrics'];
export type AnalyteSampleResult = components['schemas']['AnalyteSampleResult'];
export type EvaluatedSampleRow = components['schemas']['EvaluatedSampleRow'];
export type QCViolationRecord = components['schemas']['QCViolationRecord'];
export type ErrorResponse = components['schemas']['ErrorResponse'];

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: string[];

  constructor(status: number, payload: Partial<ErrorResponse> & { message?: string }) {
    super(payload.message ?? `Request failed with status ${status}`);
    this.name = 'ApiError';
    this.status = status;
    this.code = payload.code ?? 'HTTP_ERROR';
    this.details = payload.details;
  }
}

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '/api/v1';

async function requestJson<TResponse>(
  path: string,
  init: RequestInit = {},
): Promise<TResponse> {
  const headers = new Headers(init.headers);
  if (init.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers,
    credentials: 'include',
  });

  if (response.status === 204) {
    return undefined as TResponse;
  }

  const contentType = response.headers.get('Content-Type') ?? '';
  const isJson = contentType.includes('application/json');
  const data = isJson ? await response.json() : null;

  if (!response.ok) {
    const errorPayload =
      data && typeof data === 'object' ? (data as Partial<ErrorResponse>) : {};
    throw new ApiError(response.status, errorPayload);
  }

  return data as TResponse;
}

function toQueryString(params?: Record<string, string | number | undefined>): string {
  if (!params) return '';
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) {
      search.set(key, String(value));
    }
  }
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

export const authApi = {
  register(payload: RegisterRequest): Promise<AuthResponse> {
    return requestJson<AuthResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  login(payload: LoginRequest): Promise<AuthResponse> {
    return requestJson<AuthResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  loginGoogle(payload: GoogleAuthRequest): Promise<AuthResponse> {
    return requestJson<AuthResponse>('/auth/google', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  logout(): Promise<void> {
    return requestJson<void>('/auth/logout', { method: 'POST' });
  },
  me(): Promise<UserProfile> {
    return requestJson<UserProfile>('/auth/me');
  },
};

export const calibrationsApi = {
  list(query?: CalibrationListQuery): Promise<CalibrationListResponse> {
    return requestJson<CalibrationListResponse>(
      `/calibrations${toQueryString(query)}`,
    );
  },
  create(payload: CalibrationBatchRequest): Promise<CalibrationBatchResponse> {
    return requestJson<CalibrationBatchResponse>('/calibrations', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  getById(id: string): Promise<CalibrationBatchResponse> {
    return requestJson<CalibrationBatchResponse>(
      `/calibrations/${encodeURIComponent(id)}`,
    );
  },
  delete(id: string): Promise<void> {
    return requestJson<void>(`/calibrations/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },
  getSampleExportUrl(calibrationId: string, sampleRowId: string): string {
    return `${API_BASE_URL}/calibrations/${encodeURIComponent(calibrationId)}/samples/${encodeURIComponent(sampleRowId)}/export`;
  },
  async exportSampleExcel(calibrationId: string, sampleRowId: string): Promise<Blob> {
    const response = await fetch(
      calibrationsApi.getSampleExportUrl(calibrationId, sampleRowId),
      { credentials: 'include' },
    );
    if (!response.ok) {
      const data = response.headers.get('Content-Type')?.includes('application/json')
        ? ((await response.json()) as Partial<ErrorResponse>)
        : {};
      throw new ApiError(response.status, data);
    }
    return response.blob();
  },
};

export const qcProfilesApi = {
  list(): Promise<QCCriteriaProfile[]> {
    return requestJson<QCCriteriaProfile[]>('/qc-profiles');
  },
  create(payload: QCCriteriaProfileInput): Promise<QCCriteriaProfile> {
    return requestJson<QCCriteriaProfile>('/qc-profiles', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  getById(id: string): Promise<QCCriteriaProfile> {
    return requestJson<QCCriteriaProfile>(
      `/qc-profiles/${encodeURIComponent(id)}`,
    );
  },
};
