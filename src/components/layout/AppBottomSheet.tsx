import React, { useCallback, useEffect, useState } from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useColors } from '@/hooks/useColors';
import { elevation } from '@/constants/elevation';
import { radius, spacing } from '@/constants/spacing';
import { flexRow, textStart } from '@/constants/layout';
import { fonts } from '@/constants/fonts';
import { typography } from '@/constants/typography';
import { AppText } from '@/components/ui/AppText';
import { RtlModalRoot } from '@/components/layout/RtlModalRoot';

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
  size?: 'default' | 'form' | 'wide' | 'fullscreen';
};

const SHEET_KEYBOARD_OFFSET = 12;
const FULLSCREEN_INSET_SIDE = spacing.lg;
const FULLSCREEN_INSET_TOP = spacing.xl;
const FULLSCREEN_INSET_BOTTOM = spacing.md;

export function AppBottomSheet({
  visible,
  onClose,
  children,
  title,
  subtitle,
  headerContent,
  footer,
  dismissable = true,
  scrollable = true,
  fillHeight = false,
  horizontalPadding,
  bottomPadding,
  size = 'default',
}: Props) {
  const c = useColors();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  /** On tablet/desktop (>=768px), render as a centered Web Dialog modal; on phone, render as a sleek bottom sheet. */
  const isCenteredDialog = width >= 768 || size === 'fullscreen';
  const isFullscreen = size === 'fullscreen';
  const isWideSheet = size === 'wide';
  const isFormSheet = size === 'form';
  const fullscreenInsetSide = width >= 768 ? spacing.xxl : FULLSCREEN_INSET_SIDE;
  const fullscreenInsetTop = width >= 768 ? spacing.xxxl : FULLSCREEN_INSET_TOP;

  const sheetMaxWidth = isFullscreen
    ? width - fullscreenInsetSide * 2
    : isWideSheet
      ? Math.min(width - spacing.xl * 2, 980)
      : isFormSheet
        ? Math.min(width - spacing.xl * 2, 620)
        : isCenteredDialog
          ? Math.min(width - spacing.xl * 2, 520)
          : width;

  const [backdrop] = useState(() => new Animated.Value(0));
  const [translateY] = useState(() => new Animated.Value(28));

  useEffect(() => {
    if (visible) {
      backdrop.setValue(0);
      translateY.setValue(isCenteredDialog ? 14 : 36);
      Animated.parallel([
        Animated.timing(backdrop, { toValue: 1, duration: 180, useNativeDriver: true }),
        Animated.spring(translateY, { toValue: 0, friction: 10, tension: 140, useNativeDriver: true }),
      ]).start();
    } else {
      backdrop.setValue(0);
      translateY.setValue(isCenteredDialog ? 14 : 36);
    }
  }, [visible, backdrop, translateY, isCenteredDialog]);

  const handleClose = useCallback(() => {
    if (!dismissable) return;
    Animated.parallel([
      Animated.timing(backdrop, { toValue: 0, duration: 140, useNativeDriver: true }),
      Animated.timing(translateY, { toValue: isCenteredDialog ? 14 : 36, duration: 140, useNativeDriver: true }),
    ]).start(({ finished }) => {
      if (finished) onClose();
    });
  }, [backdrop, dismissable, isCenteredDialog, onClose, translateY]);

  useEffect(() => {
    if (!visible || !dismissable || Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [visible, dismissable, handleClose]);

  const sheetMaxHeight = isFullscreen
    ? Math.max(320, height - (fullscreenInsetTop + insets.top + FULLSCREEN_INSET_BOTTOM + insets.bottom))
    : Math.round(height * (isCenteredDialog ? 0.86 : 0.9));
  const sheetMinHeight = isFormSheet && !isCenteredDialog ? Math.min(height * 0.4, 340) : undefined;
  const safeBottom = Math.max(insets.bottom, Platform.OS === 'android' ? 16 : 0);
  const padX = horizontalPadding ?? spacing.xl;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={dismissable ? handleClose : undefined}
    >
      <RtlModalRoot
        style={{
          flex: 1,
          justifyContent: isCenteredDialog ? 'center' : 'flex-end',
          alignItems: isCenteredDialog ? 'center' : 'stretch',
        }}
      >
        <Animated.View
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: c.overlay,
            opacity: backdrop,
          }}
        >
          <Pressable
            style={{ flex: 1 }}
            onPress={dismissable ? handleClose : undefined}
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
                ? { width: sheetMaxWidth, maxHeight: sheetMaxHeight }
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
                transform: [{ translateY }],
                width: '100%',
                alignSelf: 'center',
                flex: isFullscreen || fillHeight ? 1 : undefined,
                minHeight: sheetMinHeight,
                maxHeight: sheetMaxHeight,
                backgroundColor: c.surface,
                ...(isCenteredDialog
                  ? { borderRadius: radius.xl, borderWidth: 1 }
                  : { borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, borderTopWidth: 1 }),
                borderColor: c.border,
                overflow: 'hidden',
              },
              elevation(c, 'lg'),
            ]}
          >
            {dismissable && !isCenteredDialog ? (
              <View
                style={{
                  width: 36,
                  height: 4,
                  borderRadius: 2,
                  backgroundColor: c.borderStrong,
                  alignSelf: 'center',
                  marginTop: spacing.sm + 2,
                }}
              />
            ) : null}

            {headerContent ? (
              <View style={{ paddingHorizontal: padX, paddingTop: spacing.md }}>{headerContent}</View>
            ) : title || subtitle ? (
              <View
                style={{
                  ...flexRow,
                  alignItems: 'flex-start',
                  justifyContent: 'space-between',
                  gap: spacing.md,
                  paddingHorizontal: padX,
                  paddingTop: isCenteredDialog ? spacing.lg : spacing.md,
                  paddingBottom: spacing.md,
                  borderBottomWidth: 1,
                  borderBottomColor: c.borderSubtle,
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
                        color: c.text,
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
                        color: c.textMuted,
                      }}
                    >
                      {subtitle}
                    </AppText>
                  ) : null}
                </View>
                {dismissable ? (
                  <Pressable
                    onPress={handleClose}
                    hitSlop={8}
                    accessibilityRole="button"
                    accessibilityLabel={t('Close')}
                    style={({ pressed }) => ({
                      width: 32,
                      height: 32,
                      borderRadius: radius.md,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: pressed ? c.surfaceElement : c.surfaceMuted,
                      borderWidth: 1,
                      borderColor: c.borderSubtle,
                    })}
                  >
                    <MaterialIcons name="close" size={17} color={c.textMuted} />
                  </Pressable>
                ) : null}
              </View>
            ) : dismissable && isCenteredDialog ? (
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
                    width: 32,
                    height: 32,
                    borderRadius: radius.md,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: pressed ? c.surfaceElement : c.surfaceMuted,
                    borderWidth: 1,
                    borderColor: c.borderSubtle,
                  })}
                >
                  <MaterialIcons name="close" size={17} color={c.textMuted} />
                </Pressable>
              </View>
            ) : null}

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
                  paddingTop: spacing.lg,
                  paddingBottom: footer
                    ? spacing.md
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
          </Animated.View>
        </KeyboardAvoidingView>
      </RtlModalRoot>
    </Modal>
  );
}
