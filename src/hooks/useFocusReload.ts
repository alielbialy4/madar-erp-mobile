import { useCallback, useEffect, useRef } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  subscribeDomainInvalidation,
  type InvalidatedDomain,
} from '@/services/cache/domainInvalidation';

/**
 * Re-runs a screen loader when returning focus after initial mount and whenever
 * a matching domain invalidation is emitted from a sibling/child mutation.
 */
export function useFocusReload(
  reload: () => void | Promise<void>,
  domains?: readonly InvalidatedDomain[],
  options?: { minFocusIntervalMs?: number },
): void {
  const reloadRef = useRef(reload);
  reloadRef.current = reload;
  const hasMountedFocusRef = useRef(false);
  const isFocusedRef = useRef(false);
  const dirtyRef = useRef(false);
  const inFlightRef = useRef(false);
  const queuedAfterFlightRef = useRef(false);
  const lastReloadAtRef = useRef(0);
  const minFocusIntervalMs = options?.minFocusIntervalMs ?? 5000;
  const domainsKey = (domains ?? []).join(',');

  const runReload = useCallback(async () => {
    if (inFlightRef.current) {
      queuedAfterFlightRef.current = true;
      return;
    }
    inFlightRef.current = true;
    try {
      do {
        queuedAfterFlightRef.current = false;
        dirtyRef.current = false;
        lastReloadAtRef.current = Date.now();
        await reloadRef.current();
      } while (queuedAfterFlightRef.current && isFocusedRef.current);
    } finally {
      inFlightRef.current = false;
      queuedAfterFlightRef.current = false;
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      isFocusedRef.current = true;
      if (!hasMountedFocusRef.current) {
        hasMountedFocusRef.current = true;
        lastReloadAtRef.current = Date.now();
        return () => {
          isFocusedRef.current = false;
        };
      }
      const elapsed = Date.now() - lastReloadAtRef.current;
      if (dirtyRef.current || elapsed >= minFocusIntervalMs) {
        void runReload();
      }
      return () => {
        isFocusedRef.current = false;
      };
    }, [minFocusIntervalMs, runReload]),
  );

  useEffect(() => {
    if (!domainsKey) return undefined;
    const list = domainsKey.split(',').filter(Boolean) as InvalidatedDomain[];
    return subscribeDomainInvalidation(list, () => {
      dirtyRef.current = true;
      if (isFocusedRef.current) {
        void runReload();
      }
    });
  }, [domainsKey, runReload]);
}
