import { ApiError, calibrationsApi, type CalibrationListResponse } from '@/lib/api';
import { useAuth, getAuthErrorMessage } from '@/features/auth/hooks/useAuth';
import { useState, useEffect, useCallback } from 'react';

export function useCalibrationList() {
  const { clearSession } = useAuth();
  const [batches, setBatches] = useState<CalibrationListResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const loadBatches = useCallback(
    async (isCancelled: () => boolean = () => false) => {
      setIsLoading(true);
      setError(null);

      try {
        const data = await calibrationsApi.list();
        if (!isCancelled()) {
          setBatches(data);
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
    [clearSession],
  );

  const refresh = useCallback(() => loadBatches(), [loadBatches])

  useEffect(() => {
    let cancelled = false;
    void loadBatches(() => cancelled);

    return () => {
      cancelled = true;
    };
  }, [loadBatches]);

  return {
    batches,
    error,
    isLoading,
    refresh,
    setBatches
  };
}
