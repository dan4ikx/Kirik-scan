'use client';

import { useEffect, useState } from 'react';
import { api } from './ledger';

export function useApi(path) {
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    api(path, controller.signal).then(
      (data) => { if (!controller.signal.aborted) setResult({ path, attempt, data }); },
      (error) => { if (!controller.signal.aborted) setResult({ path, attempt, error }); },
    );
    return () => controller.abort();
  }, [path, attempt]);

  const current = result?.path === path && result.attempt === attempt ? result : null;
  return { ...current, loading: !current, retry: () => setAttempt((value) => value + 1) };
}
