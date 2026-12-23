import { useCallback, useEffect, useState } from 'react';
import {
  ApiError,
  qcProfilesApi,
  type QCCriteriaProfile,
  type QCCriteriaProfileInput,
} from '@/lib/api';
import { getAuthErrorMessage, useAuth } from '@/features/auth/hooks/useAuth';

interface UseQcProfilesOptions {
  enabled?: boolean;
}

export function useQcProfiles(options: UseQcProfilesOptions = {}) {
  const { enabled = true } = options;
  const { clearSession } = useAuth();
  const [profiles, setProfiles] = useState<QCCriteriaProfile[]>([]);
  const [isLoading, setIsLoading] = useState(enabled);
  const [error, setError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  const loadProfiles = useCallback(
    async (isCancelled: () => boolean = () => false) => {
      setIsLoading(true);
      setError(null);

      try {
        const data = await qcProfilesApi.list();
        if (!isCancelled()) {
          setProfiles(data);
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

  useEffect(() => {
    if (!enabled) {
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    void loadProfiles(() => cancelled);

    return () => {
      cancelled = true;
    };
  }, [enabled, loadProfiles]);

  const refresh = useCallback(() => loadProfiles(), [loadProfiles]);

  const createProfile = useCallback(
    async (payload: QCCriteriaProfileInput): Promise<QCCriteriaProfile> => {
      setIsCreating(true);
      try {
        const created = await qcProfilesApi.create(payload);
        setProfiles((prev) => {
          const exists = prev.some((p) => p.id === created.id);
          return exists
            ? prev.map((p) => (p.id === created.id ? created : p))
            : [created, ...prev];
        });
        return created;
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          clearSession();
        }
        throw err;
      } finally {
        setIsCreating(false);
      }
    },
    [clearSession],
  );

  return {
    profiles,
    isLoading,
    error,
    isCreating,
    refresh,
    createProfile,
  };
}
