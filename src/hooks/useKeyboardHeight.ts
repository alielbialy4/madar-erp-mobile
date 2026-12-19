import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';

/**
 * Shared module-level keyboard height subscription (PERF-003).
 * Ensures Android/iOS register at most ONE native keyboard listener pair
 * regardless of how many forms or modals call useKeyboardHeight().
 */
type Listener = (height: number) => void;
const listeners = new Set<Listener>();
let currentHeight = 0;
let showSub: ReturnType<typeof Keyboard.addListener> | null = null;
let hideSub: ReturnType<typeof Keyboard.addListener> | null = null;

function ensureNativeListeners(): void {
  if (showSub || hideSub) return;
  const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
  const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
  showSub = Keyboard.addListener(showEvent, (event) => {
    const next = event.endCoordinates?.height ?? 0;
    if (next === currentHeight) return;
    currentHeight = next;
    listeners.forEach((fn) => fn(next));
  });
  hideSub = Keyboard.addListener(hideEvent, () => {
    if (currentHeight === 0) return;
    currentHeight = 0;
    listeners.forEach((fn) => fn(0));
  });
}

function teardownIfUnused(): void {
  if (listeners.size > 0) return;
  showSub?.remove();
  hideSub?.remove();
  showSub = null;
  hideSub = null;
  currentHeight = 0;
}

/** Tracks visible keyboard height for scroll padding adjustments. */
export function useKeyboardHeight(enabled = true): number {
  const [height, setHeight] = useState(() => (enabled ? currentHeight : 0));

  useEffect(() => {
    if (!enabled) {
      setHeight(0);
      return;
    }
    ensureNativeListeners();
    setHeight(currentHeight);
    listeners.add(setHeight);
    return () => {
      listeners.delete(setHeight);
      teardownIfUnused();
    };
  }, [enabled]);

  return enabled ? height : 0;
}
