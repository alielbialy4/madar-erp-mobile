import React, { useCallback, useEffect, useMemo } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { MotiView } from '@/lib/moti';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppText } from '@/components/ui/AppText';
import { AppButton } from '@/components/ui';
import { RtlModalRoot } from '@/components/layout/RtlModalRoot';
import { ALERT_DIALOG } from '@/constants/alertChrome';
import {
  DIALOG_GLYPH_SIZE,
  DIALOG_ICON_SIZE,
  dialogCardStyle,
  dialogToneStyle,
  type DialogIconName,
  type DialogTone,
} from '@/constants/dialogTheme';
import { flexRow, textStart } from '@/constants/layout';
import { motion } from '@/constants/motion';
import { radius, spacing } from '@/constants/spacing';
import { fonts } from '@/constants/fonts';
import { useColors } from '@/hooks/useColors';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { hapticError, hapticLight, hapticWarning } from '@/utils/haptics';

type Props = {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  loading?: boolean;
  /** @deprecated Prefer `tone`. Kept for existing call sites. */
  variant?: 'primary' | 'danger';
  tone?: DialogTone;
  icon?: DialogIconName;
  hideCancel?: boolean;
  onConfirm: () => void;
  onCancel?: () => void;
};

const DESTRUCTIVE_DIALOG_RE =
  /(?:حذف|إلغاء|عكس|رفض|إيقاف|تصفير|مسح|استرداد|تعطيل|تفريغ|فصل|delete|remove|cancel|reverse|reject|void|revoke|reset|clear)/i;

function resolveTone(
  tone: DialogTone | undefined,
  variant: 'primary' | 'danger' | undefined,
  title: string,
  confirmLabel: string,
): DialogTone {
  if (tone) return tone;
  if (variant) return variant === 'danger' ? 'danger' : 'primary';
  if (DESTRUCTIVE_DIALOG_RE.test(`${title} ${confirmLabel}`)) return 'danger';
  return 'primary';
}

export function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel = 'تأكيد',
  cancelLabel = 'إلغاء',
  loading,
  variant,
  tone,
  icon,
  hideCancel = false,
  onConfirm,
  onCancel,
}: Props) {
  const c = useColors();
  const reducedMotion = useReducedMotion();
  const { height } = useWindowDimensions();
  const resolvedTone = resolveTone(tone, variant, title, confirmLabel);
  const toneStyle = useMemo(() => dialogToneStyle(c, resolvedTone), [c, resolvedTone]);
  const cardStyle = useMemo(() => dialogCardStyle(c), [c]);
  const iconName = icon ?? toneStyle.defaultIcon;
  const showCancel = !hideCancel && typeof onCancel === 'function';
  const busy = Boolean(loading);
  const maxBodyHeight = Math.max(80, Math.min(220, height * 0.3));

  useEffect(() => {
    if (!visible) return;
    if (resolvedTone === 'danger') void hapticError();
    else if (resolvedTone === 'warning') void hapticWarning();
    else void hapticLight();
  }, [visible, resolvedTone]);

  const handleCancel = useCallback(() => {
    if (busy) return;
    onCancel?.();
  }, [busy, onCancel]);

  useEffect(() => {
    if (!visible || !showCancel || busy || Platform.OS !== 'web' || typeof document === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        handleCancel();
      }
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [busy, handleCancel, showCancel, visible]);

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={handleCancel}>
      <RtlModalRoot style={styles.overlayRoot}>
        <Pressable
          style={[styles.backdrop, { backgroundColor: c.overlay }]}
          onPress={showCancel ? handleCancel : undefined}
          accessibilityRole="button"
          accessibilityLabel={showCancel ? cancelLabel : undefined}
        />
        <MotiView
          from={reducedMotion ? { opacity: 1, scale: 1, translateY: 0 } : { opacity: 0, scale: 0.96, translateY: 8 }}
          animate={{ opacity: 1, scale: 1, translateY: 0 }}
          transition={
            reducedMotion
              ? { type: 'timing', duration: 0 }
              : { type: 'spring', ...motion.spring.snappy }
          }
          style={[cardStyle, styles.card, { overflow: 'hidden', padding: 0 }]}
        >
          <View
            accessibilityRole="alert"
            style={[
              styles.content,
              {
                backgroundColor: c.surface,
              },
            ]}
          >
            <View
              style={[
                styles.headerRow,
                {
                  backgroundColor: c.surfaceSignature,
                  borderBottomWidth: 1,
                  borderBottomColor: c.surfaceSignatureBorder,
                  paddingHorizontal: spacing.xl,
                  paddingVertical: spacing.lg,
                  alignItems: 'center',
                },
              ]}
            >
              <View
                style={[
                  styles.iconCircle,
                  {
                    backgroundColor:
                      resolvedTone === 'danger'
                        ? c.onDarkSoftDanger
                        : resolvedTone === 'warning'
                          ? c.onDarkSoftWarning
                          : c.onDarkSoftInfo,
                    borderColor:
                      resolvedTone === 'danger'
                        ? c.onDarkSoftDangerBorder
                        : resolvedTone === 'warning'
                          ? c.onDarkSoftWarningBorder
                          : c.onDarkSoftInfoBorder,
                  },
                ]}
              >
                <AppIcon
                  name={iconName}
                  size={DIALOG_GLYPH_SIZE}
                  color={
                    resolvedTone === 'danger'
                      ? c.onDarkDanger
                      : resolvedTone === 'warning'
                        ? c.onDarkWarning
                        : c.onDarkInfo
                  }
                  weight="duotone"
                />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <AppText style={[styles.title, { color: c.surfaceSignatureFg }]}>{title}</AppText>
              </View>
            </View>

            <View style={{ paddingHorizontal: spacing.xl, paddingTop: spacing.xs, paddingBottom: spacing.xl, gap: ALERT_DIALOG.gap }}>
              <ScrollView style={{ maxHeight: maxBodyHeight }} bounces={false} showsVerticalScrollIndicator={false}>
                <AppText style={[styles.message, { color: c.textSecondary }]}>{message}</AppText>
              </ScrollView>

              <View style={[styles.actions, !showCancel && styles.actionsSingle]}>
                {showCancel ? (
                  <AppButton
                    title={cancelLabel}
                    onPress={handleCancel}
                    variant="secondary"
                    size="default"
                    disabled={busy}
                    style={styles.actionBtn}
                  />
                ) : null}
                <AppButton
                  title={confirmLabel}
                  onPress={onConfirm}
                  variant={toneStyle.confirmVariant}
                  size="default"
                  loading={busy}
                  disabled={busy}
                  style={styles.actionBtn}
                />
              </View>
            </View>
          </View>
        </MotiView>
      </RtlModalRoot>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlayRoot: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: ALERT_DIALOG.screenInset,
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  card: {
    zIndex: 1,
    borderRadius: radius.feature,
  },
  content: {
    gap: ALERT_DIALOG.gap,
  },
  headerRow: {
    ...flexRow,
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  iconCircle: {
    width: DIALOG_ICON_SIZE,
    height: DIALOG_ICON_SIZE,
    borderRadius: radius.card,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  copy: {
    flex: 1,
    minWidth: 0,
    gap: spacing.sm,
    paddingTop: 2,
  },
  title: {
    fontSize: ALERT_DIALOG.titleSize,
    fontFamily: fonts.bold,
    fontWeight: '700',
    lineHeight: 26,
    ...textStart,
  },
  message: {
    fontSize: ALERT_DIALOG.messageSize,
    fontFamily: fonts.regular,
    lineHeight: ALERT_DIALOG.messageLineHeight,
    ...textStart,
  },
  actions: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.sm + 2,
    justifyContent: 'flex-end',
    flexWrap: 'nowrap',
  },
  actionsSingle: {
    justifyContent: 'flex-end',
  },
  actionBtn: {
    minWidth: ALERT_DIALOG.actionMinWidth,
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 0,
  },
});
