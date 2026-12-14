import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';
import { create } from 'zustand';

type ReducedMotionOverrideState = {
  override: boolean | null;
  setOverride: (val: boolean | null) => void;
};

export const useReducedMotionStore = create<ReducedMotionOverrideState>((set) => ({
  override: null,
  setOverride: (override) => set({ override }),
}));

/**
 * Respects OS `AccessibilityInfo.isReduceMotionEnabled()`, Web `prefers-reduced-motion: reduce`,
 * and optional Design Lab override for testing reduced-motion behavior.
 */
export function useReducedMotion(): boolean {
  const override = useReducedMotionStore((s) => s.override);
  const [systemReduced, setSystemReduced] = useState<boolean>(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }
    return false;
  });

  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
      const onChange = (e: MediaQueryListEvent) => setSystemReduced(e.matches);
      setSystemReduced(mql.matches);
      if (typeof mql.addEventListener === 'function') {
        mql.addEventListener('change', onChange);
        return () => mql.removeEventListener('change', onChange);
      }
      return undefined;
    }

    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (mounted) setSystemReduced(Boolean(enabled));
      })
      .catch(() => {});

    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      if (mounted) setSystemReduced(Boolean(enabled));
    });

    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);

  return override !== null ? override : systemReduced;
}
