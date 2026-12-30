import { ApiError, type CalibrationBatchRequest, type CalibrationBatchResponse, calibrationsApi  } from "@/lib/api";
import { useAuth, getAuthErrorMessage } from "@/features/auth/hooks/useAuth";
import { useState, useRef, useCallback } from "react";

// soon try idempotent key

export function useCalibrationCreate() {
  const { clearSession } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState<boolean>(false);
  const inFlightRef = useRef(false)

  const createBatch = useCallback(
    async(payload: CalibrationBatchRequest): Promise<CalibrationBatchResponse | null> => {
        if (inFlightRef.current) return null;

        inFlightRef.current = true;
        setIsCreating(true)
        setError(null)

        try {
          return await calibrationsApi.create(payload);
        } catch (err) {
          if (err instanceof ApiError && err.status === 401) {
            clearSession();
            return null;
          }
          setError(getAuthErrorMessage(err));
          throw err;
        } finally {
            inFlightRef.current = false
            setIsCreating(false)
        }
    }, [clearSession])

    return {
        createBatch,
        error,
        isCreating
    }

}