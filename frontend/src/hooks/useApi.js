import { useCallback, useEffect, useRef, useState } from 'react';
import api from '../services/api';

/**
 * Small data-fetching hook with loading / error / refetch.
 *
 *   const { data, loading, error, refetch } = useApi('/products', { business_id });
 */
export default function useApi(path, params = null, { enabled = true, deps = [] } = {}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(Boolean(enabled && path));
  const [error, setError] = useState(null);
  const mounted = useRef(true);
  const keyRef = useRef('');

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const run = useCallback(
    async (silent = false) => {
      if (!path || !enabled) return null;
      if (!silent) setLoading(true);
      setError(null);
      try {
        const res = await api.get(path, params);
        if (mounted.current) setData(res);
        return res;
      } catch (err) {
        if (mounted.current) setError(err);
        return null;
      } finally {
        if (mounted.current && !silent) setLoading(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [path, JSON.stringify(params), enabled, ...deps]
  );

  const serializedKey = JSON.stringify([path, params, enabled]);

  // Auto-fetch when path, params, or enabled state changes
  useEffect(() => {
    if (serializedKey === keyRef.current) return;
    keyRef.current = serializedKey;
    if (path && enabled) run();
    else {
      setLoading(false);
      setData(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serializedKey, path, enabled]);

  return {
    data,
    loading,
    error,
    refetch: () => run(true),
    setData,
  };
}

/** Fetch helper for imperative actions with busy state. */
export function useAction(fn) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const run = useCallback(
    async (...args) => {
      setBusy(true);
      setError(null);
      try {
        const res = await fn(...args);
        return res;
      } catch (err) {
        setError(err);
        throw err;
      } finally {
        setBusy(false);
      }
    },
    [fn]
  );

  return { run, busy, error, setError };
}
