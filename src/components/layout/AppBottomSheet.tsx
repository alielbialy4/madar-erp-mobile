import React, { useCallback, useEffect } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  View,
  useWindowDimensions,
} from 'react-native';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useColors } from '@/hooks/useColors';
import { SurfaceProvider } from '@/providers/SurfaceContext';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { elevation } from '@/constants/elevation';
import { motion } from '@/constants/motion';
import { radius, spacing } from '@/constants/spacing';
import { flexRow, textStart } from '@/constants/layout';
import { fonts } from '@/constants/fonts';
import { typography } from '@/constants/typography';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppText } from '@/components/ui/AppText';
import { RtlModalRoot } from '@/components/layout/RtlModalRoot';
import { haptics } from '@/utils/haptics';

type Props = {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
  title?: string;
  subtitle?: string;
  headerContent?: React.ReactNode;
  footer?: React.ReactNode;
  scrollable?: boolean;
  fillHeight?: boolean;
  horizontalPadding?: number;
  bottomPadding?: number;
  dismissable?: boolean;
  preventDismiss?: boolean;
  size?: 'compact' | 'default' | 'form' | 'wide' | 'fullscreen';
};

const SHEET_KEYBOARD_OFFSET = 12;
const FULLSCREEN_INSET_SIDE = spacing.lg;
const FULLSCREEN_INSET_TOP = spacing.xl;
const FULLSCREEN_INSET_BOTTOM = spacing.md;
const DISMISS_DRAG_THRESHOLD = 84;

export function AppBottomSheet({
  visible,
  onClose,
  children,
  title,
  subtitle,
  headerContent,
  footer,
  dismissable = true,
  preventDismiss = false,
  scrollable = true,
  fillHeight = false,
  horizontalPadding,
  bottomPadding,
  size = 'default',
}: Props) {
  const c = useColors();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const { width, height } = useWindowDimensions();

  const canDismiss = dismissable && !preventDismiss;
  /** On tablet/desktop (>=768px), render as an adaptive centered dialog; on phone, render as a Reanimated bottom sheet. */
  const isCenteredDialog = width >= 768 || size === 'fullscreen';
  const isFullscreen = size === 'fullscreen';
  const isWideSheet = size === 'wide';
  const isFormSheet = size === 'form';
  const isCompactSheet = size === 'compact';
  const fullscreenInsetSide = width >= 768 ? spacing.xxl : FULLSCREEN_INSET_SIDE;
  const fullscreenInsetTop = width >= 768 ? spacing.xxxl : FULLSCREEN_INSET_TOP;

  const sheetMaxWidth = isFullscreen
    ? width - fullscreenInsetSide * 2
    : isWideSheet
      ? Math.min(width - spacing.xl * 2, 980)
      : isFormSheet
        ? Math.min(width - spacing.xl * 2, 620)
        : isCompactSheet && isCenteredDialog
          ? Math.min(width - spacing.xl * 2, 440)
          : isCenteredDialog
            ? Math.min(width - spacing.xl * 2, 520)
            : width;

  const backdrop = useSharedValue(0);
  const translateY = useSharedValue(isCenteredDialog ? 14 : 44);

  useEffect(() => {
    const startOffset = isCenteredDialog ? 14 : 44;
    if (visible) {
      if (reducedMotion) {
        backdrop.value = 1;
        translateY.value = 0;
      } else {
        backdrop.value = 0;
        translateY.value = startOffset;
        backdrop.value = withTiming(1, { duration: motion.duration.fast });
        translateY.value = withSpring(0, motion.reanimatedSpring.sheet);
      }
    } else {
      backdrop.value = 0;
      translateY.value = startOffset;
    }
  }, [backdrop, isCenteredDialog, reducedMotion, translateY, visible]);

  const finishClose = useCallback(() => {
    onClose();
  }, [onClose]);

  const handleClose = useCallback(() => {
    if (!canDismiss) return;
    if (reducedMotion) {
      onClose();
      return;
    }
    const exitOffset = isCenteredDialog ? 14 : 56;
    backdrop.value = withTiming(0, { duration: motion.duration.fast });
    translateY.value = withTiming(exitOffset, { duration: motion.duration.fast }, (finished) => {
      if (finished) {
        runOnJS(finishClose)();
      }
    });
  }, [backdrop, canDismiss, finishClose, isCenteredDialog, onClose, reducedMotion, translateY]);

  useEffect(() => {
    if (!visible || !canDismiss || Platform.OS !== 'web' || typeof document === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        handleClose();
      }
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [visible, canDismiss, handleClose]);

  const notifyGestureDismiss = useCallback(() => {
    haptics.gestureComplete();
    finishClose();
  }, [finishClose]);

  const panGesture = Gesture.Pan()
    .enabled(canDismiss && !isCenteredDialog)
    .onUpdate((event) => {
      translateY.value = Math.max(0, event.translationY);
    })
    .onEnd((event) => {
      if (event.translationY > DISMISS_DRAG_THRESHOLD || event.velocityY > 900) {
        backdrop.value = withTiming(0, { duration: motion.duration.fast });
        translateY.value = withTiming(height * 0.45, { duration: motion.duration.fast }, (finished) => {
          if (finished) {
            runOnJS(notifyGestureDismiss)();
          }
        });
      } else {
        translateY.value = withSpring(0, motion.reanimatedSpring.sheet);
      }
    });

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: backdrop.value,
  }));

  const sheetAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));

  const sheetMaxHeight = isFullscreen
    ? Math.max(320, height - (fullscreenInsetTop + insets.top + FULLSCREEN_INSET_BOTTOM + insets.bottom))
    : Math.round(height * (isCompactSheet ? 0.65 : isCenteredDialog ? 0.86 : 0.9));
  const sheetMinHeight = isFormSheet && !isCenteredDialog ? Math.min(height * 0.4, 340) : undefined;
  const safeBottom = Math.max(insets.bottom, Platform.OS === 'android' ? 16 : 0);
  const padX = horizontalPadding ?? spacing.xl;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={canDismiss ? handleClose : undefined}
    >
      <RtlModalRoot
        style={{
          flex: 1,
          justifyContent: isCenteredDialog ? 'center' : 'flex-end',
          alignItems: isCenteredDialog ? 'center' : 'stretch',
        }}
      >
        <Animated.View
          style={[
            {
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              backgroundColor: c.overlay,
            },
            backdropStyle,
          ]}
        >
          <Pressable
            style={{ flex: 1 }}
            onPress={canDismiss ? handleClose : undefined}
            accessible={false}
          />
        </Animated.View>

        <KeyboardAvoidingView
          style={
            isFullscreen
              ? {
                  flex: 1,
                  width: sheetMaxWidth,
                  marginTop: fullscreenInsetTop + insets.top,
                  marginBottom: FULLSCREEN_INSET_BOTTOM + insets.bottom,
                }
              : isCenteredDialog
                ? {
                    width: sheetMaxWidth,
                    maxHeight: sheetMaxHeight,
                    ...(fillHeight ? { height: sheetMaxHeight } : {}),
                  }
                : fillHeight
                  ? { height: sheetMaxHeight }
                  : { maxHeight: sheetMaxHeight }
          }
          behavior={Platform.select({ ios: 'padding', android: undefined })}
          keyboardVerticalOffset={Platform.OS === 'ios' ? insets.bottom + SHEET_KEYBOARD_OFFSET : 0}
          pointerEvents="box-none"
        >
          <Animated.View
            style={[
              {
                width: '100%',
                alignSelf: 'center',
                flex: isFullscreen || fillHeight ? 1 : undefined,
                minHeight: sheetMinHeight,
                maxHeight: sheetMaxHeight,
                backgroundColor: c.surface,
                ...(isCenteredDialog
                  ? { borderRadius: radius.feature, borderWidth: 1 }
                  : {
                      borderTopLeftRadius: radius.sheet,
                      borderTopRightRadius: radius.sheet,
                      borderTopWidth: 1,
                    }),
                borderColor: c.border,
                overflow: 'hidden',
              },
              elevation(c, 'lg'),
              sheetAnimatedStyle,
            ]}
          >
            {canDismiss && !isCenteredDialog ? (
              <GestureDetector gesture={panGesture}>
                <View
                  style={{
                    width: '100%',
                    paddingTop: spacing.sm + 2,
                    paddingBottom: spacing.xs,
                    alignItems: 'center',
                    backgroundColor: title || subtitle ? c.surfaceSignature : c.surface,
                  }}
                >
                  <View
                    style={{
                      width: 40,
                      height: 4,
                      borderRadius: radius.pill,
                      backgroundColor: title || subtitle ? c.surfaceSignatureBorder : c.borderStrong,
                    }}
                  />
                </View>
              </GestureDetector>
            ) : null}

            {headerContent ? (
              <View style={{ paddingHorizontal: padX, paddingTop: horizontalPadding === 0 ? 0 : spacing.md }}>{headerContent}</View>
            ) : title || subtitle ? (
              <View
                style={{
                  ...flexRow,
                  alignItems: 'flex-start',
                  justifyContent: 'space-between',
                  gap: spacing.md,
                  paddingHorizontal: padX,
                  paddingTop: isCenteredDialog ? spacing.lg : spacing.sm + 2,
                  paddingBottom: spacing.md,
                  backgroundColor: c.surfaceSignature,
                  borderBottomWidth: 1,
                  borderBottomColor: c.surfaceSignatureBorder,
                }}
              >
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  {title ? (
                    <AppText
                      style={{
                        ...textStart,
                        fontFamily: fonts.bold,
                        fontWeight: '700',
                        fontSize: typography.h4,
                        color: c.surfaceSignatureFg,
                      }}
                    >
                      {title}
                    </AppText>
                  ) : null}
                  {subtitle ? (
                    <AppText
                      style={{
                        ...textStart,
                        fontFamily: fonts.regular,
                        fontSize: typography.small,
                        color: c.surfaceSignatureMuted,
                      }}
                    >
                      {subtitle}
                    </AppText>
                  ) : null}
                </View>
                {canDismiss ? (
                  <Pressable
                    onPress={handleClose}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={t('Close')}
                    style={({ pressed }) => ({
                      width: 34,
                      height: 34,
                      borderRadius: radius.control,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: pressed ? c.surfaceNavyPressed : c.surfaceNavyElevated,
                      borderWidth: 1,
                      borderColor: c.surfaceNavyBorder,
                    })}
                  >
                    <AppIcon name="close" size={16} color={c.surfaceSignatureFg} />
                  </Pressable>
                ) : null}
              </View>
            ) : canDismiss && isCenteredDialog ? (
              <View
                style={{
                  ...flexRow,
                  justifyContent: 'flex-end',
                  paddingHorizontal: padX,
                  paddingTop: spacing.md,
                }}
              >
                <Pressable
                  onPress={handleClose}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={t('Close')}
                  style={({ pressed }) => ({
                    width: 34,
                    height: 34,
                    borderRadius: radius.control,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: pressed ? c.surfaceElement : c.surfaceMuted,
                    borderWidth: 1,
                    borderColor: c.borderSubtle,
                  })}
                >
                  <AppIcon name="close" size={16} color={c.textMuted} />
                </Pressable>
              </View>
            ) : null}

            <SurfaceProvider tier="light">
              {scrollable ? (
                <ScrollView
                  style={{
                    flex: isFullscreen ? 1 : undefined,
                    flexGrow: isFullscreen || fillHeight || Boolean(footer) ? 1 : 0,
                    flexShrink: 1,
                    minHeight: 0,
                  }}
                  contentContainerStyle={{
                    paddingHorizontal: padX,
                    paddingTop: spacing.lg,
                    paddingBottom: footer
                      ? spacing.md
                      : bottomPadding ?? (isCenteredDialog ? spacing.lg : Math.max(spacing.xl, safeBottom + spacing.sm)),
                    gap: spacing.md,
                    flexGrow: isFullscreen ? 1 : undefined,
                  }}
                  keyboardShouldPersistTaps="handled"
                  keyboardDismissMode="on-drag"
                  showsVerticalScrollIndicator={isFullscreen || isCenteredDialog}
                  bounces={isFullscreen}
                  nestedScrollEnabled
                >
                  {children}
                </ScrollView>
              ) : (
                <View
                  style={{
                    flex: isFullscreen || fillHeight ? 1 : undefined,
                    minHeight: 0,
                    paddingHorizontal: padX,
                    paddingTop: horizontalPadding === 0 ? 0 : spacing.lg,
                    paddingBottom: footer
                      ? horizontalPadding === 0
                        ? 0
                        : spacing.md
                      : bottomPadding ?? (isCenteredDialog ? spacing.lg : Math.max(spacing.xl, safeBottom + spacing.sm)),
                  }}
                >
                  {children}
                </View>
              )}

              {footer ? (
                <View
                  style={{
                    paddingHorizontal: padX,
                    paddingTop: spacing.md,
                    paddingBottom: bottomPadding ?? (isCenteredDialog ? spacing.lg : Math.max(spacing.lg, safeBottom + spacing.xs)),
                    borderTopWidth: 1,
                    borderTopColor: c.borderSubtle,
                    backgroundColor: c.surface,
                  }}
                >
                  {footer}
                </View>
              ) : null}
            </SurfaceProvider>
          </Animated.View>
        </KeyboardAvoidingView>
      </RtlModalRoot>
    </Modal>
  );
}
