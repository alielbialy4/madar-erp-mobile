import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { AnimatePresence, MotiView } from '@/lib/moti';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { AppText } from '@/components/ui/AppText';
import { flexRow, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { motion } from '@/constants/motion';
import {
  TOAST_ACTION_BG,
  TOAST_ACTION_BORDER,
  TOAST_ACTION_FG,
  TOAST_CLOSE_BG,
  TOAST_CLOSE_BORDER,
  TOAST_DURATION_MS,
  TOAST_ERROR_DURATION_MS,
  TOAST_ICON_CIRCLE,
  TOAST_MAX_VISIBLE,
  TOAST_MAX_WIDTH,
  TOAST_SHELL,
  TOAST_STACK_OFFSET,
  toastToneStyle,
  type ToastTone,
} from '@/constants/toastTheme';
import { useColors } from '@/hooks/useColors';
import { shouldDedupeToast } from '@/hooks/useListResourceGuards';
import { hapticError, hapticLight, hapticSuccess, hapticWarning } from '@/utils/haptics';

type ToastItem = {
  id: number;
  message: string;
  tone: ToastTone;
  actionLabel?: string;
  onAction?: () => void;
};

type ToastContextValue = {
  show: (message: string, tone?: ToastTone, action?: { label: string; onPress: () => void }) => void;
  success: (message: string) => void;
  error: (message: string) => void;
};

const ToastContext = createContext<ToastContextValue | null>(null);

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within AppToastProvider');
  return ctx;
}

export function useOptionalToast(): ToastContextValue | null {
  return useContext(ToastContext);
}

function fireHaptic(tone: ToastTone) {
  switch (tone) {
    case 'success':
      void hapticSuccess();
      break;
    case 'error':
      void hapticError();
      break;
    case 'warning':
      void hapticWarning();
      break;
    default:
      void hapticLight();
  }
}

function PremiumToastPill({
  item,
  stackIndex,
  onDismiss,
}: {
  item: ToastItem;
  stackIndex: number;
  onDismiss: (id: number) => void;
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const tone = toastToneStyle(c, item.tone);
  const [visible, setVisible] = useState(true);
  const dismissedRef = useRef(false);

  const dragY = useSharedValue(0);
  const progress = useSharedValue(1);
  const durationMs = item.tone === 'error' || item.tone === 'warning'
    ? TOAST_ERROR_DURATION_MS
    : TOAST_DURATION_MS;

  const dismiss = useCallback(() => {
    if (dismissedRef.current) return;
    dismissedRef.current = true;
    setVisible(false);
  }, []);

  const finishDismiss = useCallback(() => {
    onDismiss(item.id);
  }, [item.id, onDismiss]);

  useEffect(() => {
    fireHaptic(item.tone);
    progress.value = withTiming(0, { duration: durationMs });
    const timer = setTimeout(() => dismiss(), durationMs);
    return () => clearTimeout(timer);
  }, [item.id, item.tone, durationMs, dismiss, progress]);

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .onUpdate((e) => {
          if (e.translationY < 0) {
            dragY.value = e.translationY;
          }
        })
        .onEnd((e) => {
          if (e.translationY < -40 || e.velocityY < -500) {
            runOnJS(dismiss)();
          } else {
            dragY.value = withSpring(0, { damping: 18, stiffness: 220 });
          }
        }),
    [dismiss, dragY],
  );

  const dragStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: dragY.value }],
  }));

  const progressStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: progress.value }],
  }));

  return (
    <AnimatePresence onExitComplete={finishDismiss}>
      {visible ? (
        <MotiView
          key={item.id}
          from={{ opacity: 0, translateY: -16, scale: 0.94 }}
          animate={{ opacity: 1, translateY: 0, scale: 1 }}
          exit={{ opacity: 0, translateY: -20, scale: 0.96 }}
          transition={{ type: 'spring', ...motion.spring.snappy }}
          style={{
            width: '100%',
            maxWidth: TOAST_MAX_WIDTH,
            alignSelf: 'center',
            marginTop: stackIndex === 0 ? insets.top + spacing.md : TOAST_STACK_OFFSET,
          }}
        >
          <GestureDetector gesture={pan}>
            <Animated.View style={dragStyle}>
              <View
                style={[
                  styles.card,
                  {
                    backgroundColor: tone.bg,
                    borderColor: tone.border,
                    shadowColor: TOAST_SHELL.shadowColor,
                    shadowOffset: TOAST_SHELL.shadowOffset,
                    shadowOpacity: TOAST_SHELL.shadowOpacity,
                    shadowRadius: TOAST_SHELL.shadowRadius,
                    elevation: TOAST_SHELL.elevation,
                  },
                ]}
              >
                <View
                  style={[
                    styles.iconTile,
                    {
                      backgroundColor: TOAST_ICON_CIRCLE.backgroundColor,
                      borderColor: TOAST_ICON_CIRCLE.borderColor,
                    },
                  ]}
                >
                  <MaterialIcons name={tone.icon} size={20} color={tone.fg} />
                </View>

                <AppText style={[styles.message, textStart, { color: tone.fg }]} numberOfLines={3}>
                  {item.message}
                </AppText>

                {item.actionLabel && item.onAction ? (
                  <Pressable
                    onPress={() => {
                      item.onAction?.();
                      dismiss();
                    }}
                    style={({ pressed }) => [
                      styles.actionChip,
                      pressed && { opacity: 0.85, transform: [{ scale: 0.96 }] },
                    ]}
                    accessibilityRole="button"
                    accessibilityLabel={item.actionLabel}
                  >
                    <AppText style={styles.actionLabel} numberOfLines={1}>
                      {item.actionLabel}
                    </AppText>
                  </Pressable>
                ) : null}

                <Pressable
                  onPress={dismiss}
                  hitSlop={8}
                  style={({ pressed }) => [
                    styles.closeBtn,
                    pressed && { opacity: 0.8, transform: [{ scale: 0.94 }] },
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel="Dismiss"
                >
                  <MaterialIcons name="close" size={16} color={tone.fg} />
                </Pressable>

                <View style={styles.progressTrack} pointerEvents="none">
                  <Animated.View style={[styles.progressFill, progressStyle]} />
                </View>
              </View>
            </Animated.View>
          </GestureDetector>
        </MotiView>
      ) : null}
    </AnimatePresence>
  );
}

export function AppToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const idRef = useRef(0);
  const lastShownRef = useRef<Map<string, number>>(new Map());

  const dismiss = useCallback((id: number) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const show = useCallback((message: string, tone: ToastTone = 'info', action?: { label: string; onPress: () => void }) => {
    const trimmed = message.trim();
    if (!trimmed) return;
    if (shouldDedupeToast(lastShownRef.current, `${tone}:${trimmed}`, Date.now())) {
      return;
    }
    const id = ++idRef.current;
    setItems((prev) => [
      ...prev.slice(-(TOAST_MAX_VISIBLE - 1)),
      { id, message: trimmed, tone, actionLabel: action?.label, onAction: action?.onPress },
    ]);
  }, []);

  const value = useMemo<ToastContextValue>(
    () => ({
      show,
      success: (message) => show(message, 'success'),
      error: (message) => show(message, 'error'),
    }),
    [show],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <View pointerEvents="box-none" style={styles.overlay}>
        {items.map((item, index) => (
          <PremiumToastPill key={item.id} item={item} stackIndex={index} onDismiss={dismiss} />
        ))}
      </View>
    </ToastContext.Provider>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: spacing.md,
    alignItems: 'center',
    zIndex: 9999,
  },
  card: {
    ...flexRow,
    position: 'relative',
    alignItems: 'center',
    gap: 12,
    minHeight: 54,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 11,
    paddingHorizontal: 14,
    overflow: 'hidden',
  },
  iconTile: {
    width: 38,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  message: {
    flex: 1,
    minWidth: 0,
    fontFamily: fonts.bold,
    fontWeight: '700',
    fontSize: 13.5,
    lineHeight: 19,
  },
  actionChip: {
    flexShrink: 0,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs + 2,
    borderRadius: radius.md,
    backgroundColor: TOAST_ACTION_BG,
    borderWidth: 1,
    borderColor: TOAST_ACTION_BORDER,
    maxWidth: 120,
  },
  actionLabel: {
    color: TOAST_ACTION_FG,
    fontFamily: fonts.bold,
    fontWeight: '700',
    fontSize: typography.tiny,
  },
  closeBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: TOAST_CLOSE_BG,
    borderWidth: 1,
    borderColor: TOAST_CLOSE_BORDER,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  progressTrack: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 2.5,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
  progressFill: {
    height: '100%',
    width: '100%',
    backgroundColor: 'rgba(255, 255, 255, 0.55)',
  },
});
