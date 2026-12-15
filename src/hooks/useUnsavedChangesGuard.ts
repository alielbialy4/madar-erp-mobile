import { useCallback, useEffect, useRef, useState } from 'react';

type NavLike = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  addListener: (event: 'beforeRemove', cb: (e: { preventDefault: () => void; data: { action: any } }) => void) => () => void;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  dispatch: (action: any) => void;
};

/**
 * Prevents accidental loss of unsaved form changes when navigating back.
 * Works with both hardware back / swipe back (`beforeRemove`) and header back buttons.
 */
export function useUnsavedChangesGuard(navigation: NavLike, isDirty: boolean) {
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);
  const pendingActionRef = useRef<unknown>(null);
  const bypassRef = useRef(false);

  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove', (e) => {
      if (!isDirty || bypassRef.current) return;
      e.preventDefault();
      pendingActionRef.current = e.data.action;
      setConfirmLeaveOpen(true);
    });
    return unsubscribe;
  }, [isDirty, navigation]);

  const confirmLeave = useCallback(() => {
    setConfirmLeaveOpen(false);
    bypassRef.current = true;
    const action = pendingActionRef.current;
    pendingActionRef.current = null;
    if (action) {
      navigation.dispatch(action);
    }
  }, [navigation]);

  const cancelLeave = useCallback(() => {
    setConfirmLeaveOpen(false);
    pendingActionRef.current = null;
  }, []);

  const allowNextNavigation = useCallback(() => {
    bypassRef.current = true;
  }, []);

  return {
    confirmLeaveOpen,
    confirmLeave,
    cancelLeave,
    allowNextNavigation,
  };
}
