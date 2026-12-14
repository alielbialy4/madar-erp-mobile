import React, { useEffect, type ComponentType, type PropsWithChildren } from 'react';
import { View, type ViewProps } from 'react-native';

type MotiLikeProps = ViewProps & {
  from?: Record<string, unknown>;
  animate?: Record<string, unknown>;
  exit?: Record<string, unknown>;
  transition?: Record<string, unknown>;
  [key: string]: unknown;
};

function WebMotiView({ from: _f, animate: _a, exit: _e, transition: _t, ...rest }: MotiLikeProps) {
  return React.createElement(View, rest);
}

export const MotiView: ComponentType<MotiLikeProps> = WebMotiView;

type AnimatePresenceProps = PropsWithChildren<{
  onExitComplete?: () => void;
}>;

export function AnimatePresence({ children, onExitComplete }: AnimatePresenceProps) {
  useEffect(() => {
    if (!children && onExitComplete) {
      onExitComplete();
    }
  }, [children, onExitComplete]);
  return React.createElement(React.Fragment, null, children);
}
