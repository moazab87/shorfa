'use client';

import { useCallback, useState } from 'react';
import { type Messages } from '@/messages';
import { isErrorEnvelope } from './api-browser';
import { fieldErrors } from './field-errors';

/** What every hey-api call returns (with throwOnError: false). */
interface ApiResult<T> {
  data?: T;
  error?: unknown;
  response?: Response;
}

export interface SubmitState {
  pending: boolean;
  /** Translated top-level message (from the API envelope, already in the request language). */
  error?: string;
  fields: Record<string, string>;
}

/**
 * Runs an API call for a form and turns failures into display state: field errors next to
 * inputs, the envelope message on top, a network message when the API cannot be reached.
 */
export function useSubmit(t: Messages) {
  const [state, setState] = useState<SubmitState>({ pending: false, fields: {} });

  const submit = useCallback(
    async <T>(call: () => Promise<ApiResult<T>>): Promise<T | undefined> => {
      setState({ pending: true, fields: {} });
      try {
        const result = await call();
        if (result.error === undefined && result.response?.ok !== false) {
          setState({ pending: false, fields: {} });
          return result.data ?? (true as T);
        }
        const envelope = isErrorEnvelope(result.error) ? result.error.error : undefined;
        const fields = fieldErrors(envelope?.details ?? [], t);
        setState({
          pending: false,
          fields,
          // Field-level problems are shown at the fields; the summary still says what happened.
          error: envelope?.message ?? t.errors.generic,
        });
        return undefined;
      } catch {
        setState({ pending: false, fields: {}, error: t.errors.network });
        return undefined;
      }
    },
    [t],
  );

  return { state, submit };
}
