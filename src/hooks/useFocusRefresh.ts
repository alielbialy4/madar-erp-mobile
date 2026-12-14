import { useCallback, useRef } from 'react';
import { useFocusEffect } from '@react-navigation/native';

/**
 * Re-runs a resource refresh when returning focus to an already-mounted screen
 * (skips initial mount so initial fetch hooks don't double-request).
 */
export function useFocusRefresh(refresh: () => void | Promise<unknown>) {
  const focusedOnceRef = useRef(false);
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;

  useFocusEffect(
    useCallback(() => {
      if (!focusedOnceRef.current) {
        focusedOnceRef.current = true;
        return;
      }
      void refreshRef.current();
    }, []),
  );
}
