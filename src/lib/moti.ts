import React, { useEffect, type ComponentType, type PropsWithChildren } from 'react';
import { Platform, View, type ViewProps } from 'react-native';

type MotiLikeProps = ViewProps & {
  from?: Record<string, unknown>;
  animate?: Record<string, unknown>;
  exit?: Record<string, unknown>;
  transition?: Record<string, unknown>;
  [key: string]: unknown;
};

/**
 * Moti's root export pulls `SafeAreaView` from react-native (deprecated warning),
 * and on Web `moti` pulls `framer-motion` -> `style-value-types` (missing `./numbers/index.mjs`).
 * Use a lightweight View wrapper on Web and the leaf `moti/build/components/view` on native.
 */
function WebMotiView({ from: _f, animate: _a, exit: _e, transition: _t, ...rest }: MotiLikeProps) {
  return React.createElement(View, rest);
}

export const MotiView: ComponentType<MotiLikeProps> =
  Platform.OS === 'web'
    ? WebMotiView
    : // eslint-disable-next-line @typescript-eslint/no-require-imports
      (require('moti/build/components/view') as { View: ComponentType<MotiLikeProps> }).View;

type AnimatePresenceProps = PropsWithChildren<{
  onExitComplete?: () => void;
}>;

/** Lightweight AnimatePresence shim avoiding broken framer-motion style-value-types subpaths on Metro Web. */
export function AnimatePresence({ children, onExitComplete }: AnimatePresenceProps) {
  useEffect(() => {
    if (!children && onExitComplete) {
      onExitComplete();
    }
  }, [children, onExitComplete]);
  return React.createElement(React.Fragment, null, children);
}
