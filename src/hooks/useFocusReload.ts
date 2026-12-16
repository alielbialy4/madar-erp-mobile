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
): void {
  const reloadRef = useRef(reload);
  reloadRef.current = reload;
  const hasMountedFocusRef = useRef(false);
  const domainsKey = (domains ?? []).join(',');

  useFocusEffect(
    useCallback(() => {
      if (!hasMountedFocusRef.current) {
        hasMountedFocusRef.current = true;
        return undefined;
      }
      void reloadRef.current();
      return undefined;
    }, []),
  );

  useEffect(() => {
    if (!domainsKey) return undefined;
    const list = domainsKey.split(',').filter(Boolean) as InvalidatedDomain[];
    return subscribeDomainInvalidation(list, () => {
      void reloadRef.current();
    });
  }, [domainsKey]);
}
