import { useCallback, useEffect, useState } from 'react';
import { ApiError, calibrationsApi, type CalibrationBatchResponse } from '@/lib/api';
import { getAuthErrorMessage, useAuth } from '@/features/auth/hooks/useAuth';

export function useCalibrationDetail(id: string | undefined) {
  const { clearSession } = useAuth();
  const [detailBatch, setDetailBatch] = useState<CalibrationBatchResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const loadDetail = useCallback(
    async (isCancelled: () => boolean = () => false) => {
      if (!id) {
        if (!isCancelled()) {
          setDetailBatch(null);
          setError('Calibration batch ID is missing.');
          setIsLoading(false);
        }
        return;
      }

      setDetailBatch(null);
      setIsLoading(true);
      setError(null);

      try {
        const data = await calibrationsApi.getById(id);
        if (!isCancelled()) {
          setDetailBatch(data);
        }
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          clearSession();
          return;
        }
        if (!isCancelled()) {
          setError(getAuthErrorMessage(err));
        }
      } finally {
        if (!isCancelled()) {
          setIsLoading(false);
        }
      }
    },
    [id, clearSession],
  );

  const refresh = useCallback(() => loadDetail(), [loadDetail]);

  useEffect(() => {
    let cancelled = false;
    void loadDetail(() => cancelled);

    return () => {
      cancelled = true;
    };
  }, [loadDetail]);

  return {
    detailBatch,
    error,
    isLoading,
    refresh,
  };
}
