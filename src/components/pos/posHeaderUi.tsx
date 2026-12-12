import React, { useMemo } from 'react';
import { Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppText as Text } from '@/components/ui/AppText';
import { flexRow, rtlDirection, textStart } from '@/constants/layout';
import { useColors } from '@/hooks/useColors';
import type { AppColors } from '@/constants/colors';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { useNetworkStore } from '@/store/networkStore';
import { chevronForwardIcon } from '@/utils/rtl';
import { numberText } from '@/utils/format';

export function posHeaderElevation(c: AppColors) {
  return Platform.select({
    ios: { shadowColor: c.shadow, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 8 },
    android: { elevation: 3 },
    default: {},
  });
}

export function PosBranchMark({ size = 'md' }: { size?: 'sm' | 'md' }) {
  const c = useColors();
  const dim = size === 'sm' ? 32 : 40;
  const icon = size === 'sm' ? 16 : 20;
  return (
    <View
      style={{
        width: dim,
        height: dim,
        borderRadius: radius.control,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: c.surfaceHeaderControlBg,
        borderWidth: 1,
        borderColor: c.surfaceHeaderBorder,
      }}
    >
      <AppIcon name="storefront" size={icon} color={c.surfaceHeaderFg} />
    </View>
  );
}

export function PosOnlineChip({ compact }: { compact?: boolean }) {
  const c = useColors();
  const isOnline = useNetworkStore((s) => s.isOnline);
  const styles = useMemo(() => createChipStyles(c), [c]);
  return (
    <View style={[styles.chip, isOnline ? styles.chipOnline : styles.chipOffline, compact && styles.chipCompact]}>
      <View style={[styles.dot, { backgroundColor: isOnline ? c.onDarkSuccess : c.onDarkDanger }]} />
      <Text style={[styles.chipText, isOnline ? styles.chipTextOnline : styles.chipTextOffline]}>
        {isOnline ? 'متصل' : 'غير متصل'}
      </Text>
    </View>
  );
}

export function PosShiftChip({ active, label }: { active: boolean; label: string }) {
  const c = useColors();
  const styles = useMemo(() => createChipStyles(c), [c]);
  return (
    <View style={[styles.chip, active ? styles.chipShiftOpen : styles.chipShiftClosed]}>
      <AppIcon
        name={active ? 'check-circle' : 'schedule'}
        size={13}
        color={active ? c.onDarkSuccess : c.onDarkWarning}
        weight="fill"
      />
      <Text style={[styles.chipText, active ? styles.chipTextShiftOpen : styles.chipTextShiftClosed]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

function createChipStyles(c: AppColors) {
  return StyleSheet.create({
    chip: {
      ...flexRow,
      alignItems: 'center',
      gap: 5,
      paddingHorizontal: spacing.sm,
      paddingVertical: 4,
      borderRadius: radius.pill,
      borderWidth: 1,
      backgroundColor: c.surfaceHeaderControlBg,
      maxWidth: 150,
    },
    chipCompact: { paddingHorizontal: spacing.sm, paddingVertical: 4 },
    chipOnline: { borderColor: c.onDarkSoftSuccessBorder, backgroundColor: c.onDarkSoftSuccess },
    chipOffline: { borderColor: c.onDarkSoftDangerBorder, backgroundColor: c.onDarkSoftDanger },
    chipShiftOpen: { borderColor: c.onDarkSoftSuccessBorder, backgroundColor: c.onDarkSoftSuccess },
    chipShiftClosed: { borderColor: c.onDarkSoftWarningBorder, backgroundColor: c.onDarkSoftWarning },
    dot: { width: 6, height: 6, borderRadius: 3 },
    chipText: { fontSize: typography.tiny, fontFamily: fonts.bold, fontWeight: '700' },
    chipTextOnline: { color: c.onDarkSoftSuccessFg },
    chipTextOffline: { color: c.onDarkSoftDangerFg },
    chipTextShiftOpen: { color: c.onDarkSoftSuccessFg },
    chipTextShiftClosed: { color: c.onDarkSoftWarningFg },
  });
}

export function usePosHeaderBarStyle() {
  const c = useColors();
  return useMemo(
    () =>
      StyleSheet.create({
        bar: {
          backgroundColor: c.surfaceHeader ?? c.surface,
          borderBottomWidth: 1,
          borderBottomColor: c.surfaceHeaderBorder,
          paddingHorizontal: spacing.md,
          paddingTop: spacing.sm + 2,
          paddingBottom: spacing.md,
          gap: spacing.sm,
          ...posHeaderElevation(c),
        },
        title: {
          ...textStart,
          fontSize: typography.caption,
          fontFamily: fonts.bold,
          fontWeight: '700',
          color: c.surfaceHeaderMuted,
          letterSpacing: 0.3,
        },
        branchName: {
          ...textStart,
          fontSize: typography.body,
          fontFamily: fonts.extraBold,
          fontWeight: '800',
          color: c.surfaceHeaderFg,
        },
        meta: {
          ...textStart,
          fontSize: typography.tiny,
          fontFamily: fonts.medium,
          color: c.surfaceHeaderMuted,
        },
      }),
    [c],
  );
}

export type PosMenuActionItem = {
  key: string;
  label: string;
  icon: string;
  onPress?: () => void;
  badge?: number | string;
  tone?: 'neutral' | 'accent' | 'danger';
};

export function PosActionMenuModal({
  visible,
  onClose,
  title,
  subtitle,
  actions,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string | null;
  actions: PosMenuActionItem[];
}) {
  const c = useColors();
  const styles = useMemo(() => createMenuStyles(c), [c]);
  const forwardIcon = chevronForwardIcon();
  const standardActions = useMemo(() => actions.filter((a) => a.tone !== 'danger'), [actions]);
  const dangerActions = useMemo(() => actions.filter((a) => a.tone === 'danger'), [actions]);

  const renderActionRow = (action: PosMenuActionItem, index: number) => {
    const isDanger = action.tone === 'danger';
    const isAccent = action.tone === 'accent';
    const disabled = !action.onPress;
    return (
      <React.Fragment key={action.key}>
        {index > 0 ? <View style={styles.divider} /> : null}
        <Pressable
          disabled={disabled}
          onPress={() => {
            onClose();
            action.onPress?.();
          }}
          accessibilityRole="button"
          accessibilityLabel={action.label}
          style={({ pressed }) => [
            styles.row,
            pressed && styles.rowPressed,
            disabled && styles.rowDisabled,
          ]}
        >
          <View
            style={[
              styles.iconWell,
              isDanger
                ? styles.iconWellDanger
                : isAccent
                  ? styles.iconWellAccent
                  : styles.iconWellDefault,
            ]}
          >
            <AppIcon
              name={action.icon}
              size={18}
              color={isDanger ? c.danger : isAccent ? c.primaryForeground : c.primary}
              weight="duotone"
            />
          </View>
          <Text style={[styles.rowLabel, isDanger && styles.rowLabelDanger]} numberOfLines={1}>
            {action.label}
          </Text>
          {action.badge !== undefined && action.badge !== null && String(action.badge) !== '' ? (
            <View style={[styles.badgePill, isDanger && styles.badgePillDanger]}>
              <Text numeric style={styles.badgeText}>
                {typeof action.badge === 'number' ? numberText(action.badge) : action.badge}
              </Text>
            </View>
          ) : null}
          <AppIcon
            name={forwardIcon}
            size={16}
            color={isDanger ? c.danger : c.textCaption}
            weight="bold"
          />
        </Pressable>
      </React.Fragment>
    );
  };

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      <Pressable style={[styles.backdrop, rtlDirection]} onPress={onClose}>
        <Pressable onPress={(e) => e.stopPropagation()} style={styles.sheet}>
          <View style={styles.header}>
            <View style={styles.headerStart}>
              <View style={styles.headerBadge}>
                <AppIcon name="tune" size={16} color={c.surfaceNavyAccent} weight="duotone" />
              </View>
              <View style={styles.headerCopy}>
                <Text style={styles.headerTitle} numberOfLines={1}>
                  {title}
                </Text>
                {subtitle ? (
                  <Text style={styles.headerSubtitle} numberOfLines={1}>
                    {subtitle}
                  </Text>
                ) : null}
              </View>
            </View>
            <Pressable
              onPress={onClose}
              style={({ pressed }) => [styles.closeBtn, pressed && styles.closeBtnPressed]}
              accessibilityRole="button"
              accessibilityLabel="close"
            >
              <AppIcon name="close" size={16} color={c.surfaceHeaderFg} weight="bold" />
            </Pressable>
          </View>

          <View style={styles.body}>
            {standardActions.map((action, idx) => renderActionRow(action, idx))}
            {standardActions.length > 0 && dangerActions.length > 0 ? (
              <View style={styles.groupBand} />
            ) : null}
            {dangerActions.map((action, idx) => renderActionRow(action, idx))}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function createMenuStyles(c: AppColors) {
  return StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: c.overlay,
      justifyContent: 'flex-start',
      alignItems: 'flex-end',
      paddingTop: 66,
      paddingHorizontal: spacing.md,
    },
    sheet: {
      width: '86%',
      minWidth: 268,
      maxWidth: 324,
      backgroundColor: c.surface,
      borderRadius: radius.xl,
      borderWidth: 1,
      borderColor: c.border,
      overflow: 'hidden',
      ...Platform.select({
        ios: { shadowColor: c.shadow, shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.22, shadowRadius: 24 },
        android: { elevation: 10 },
        default: {},
      }),
    },
    header: {
      ...flexRow,
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm + 4,
      backgroundColor: c.surfaceHeader,
      borderBottomWidth: 1,
      borderBottomColor: c.surfaceHeaderBorder,
    },
    headerStart: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.sm,
      flex: 1,
      minWidth: 0,
    },
    headerBadge: {
      width: 32,
      height: 32,
      borderRadius: radius.control,
      backgroundColor: c.surfaceHeaderControlBg,
      borderWidth: 1,
      borderColor: c.surfaceHeaderBorder,
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },
    headerCopy: {
      flex: 1,
      minWidth: 0,
      gap: 1,
    },
    headerTitle: {
      ...textStart,
      fontSize: typography.small,
      fontFamily: fonts.extraBold,
      fontWeight: '800',
      color: c.surfaceHeaderFg,
    },
    headerSubtitle: {
      ...textStart,
      fontSize: typography.micro,
      fontFamily: fonts.medium,
      color: c.surfaceHeaderMuted,
    },
    closeBtn: {
      width: 30,
      height: 30,
      borderRadius: radius.control,
      backgroundColor: c.surfaceHeaderControlBg,
      borderWidth: 1,
      borderColor: c.surfaceHeaderBorder,
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },
    closeBtnPressed: {
      backgroundColor: c.surfaceHeaderControlPressed,
    },
    body: {
      backgroundColor: c.surface,
      paddingVertical: spacing.xs,
    },
    row: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.sm + 2,
      minHeight: 48,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm + 2,
      backgroundColor: c.surface,
    },
    rowPressed: {
      backgroundColor: c.surfaceHover,
    },
    rowDisabled: {
      opacity: 0.5,
    },
    iconWell: {
      width: 34,
      height: 34,
      borderRadius: radius.control,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },
    iconWellDefault: {
      backgroundColor: c.softPrimary,
      borderColor: c.softPrimaryBorder,
    },
    iconWellAccent: {
      backgroundColor: c.primary,
      borderColor: c.primary,
    },
    iconWellDanger: {
      backgroundColor: c.softDanger,
      borderColor: c.softDangerBorder,
    },
    rowLabel: {
      ...textStart,
      flex: 1,
      minWidth: 0,
      color: c.text,
      fontSize: typography.small,
      fontFamily: fonts.bold,
      fontWeight: '700',
    },
    rowLabelDanger: {
      color: c.danger,
    },
    badgePill: {
      minWidth: 24,
      height: 24,
      paddingHorizontal: 7,
      borderRadius: radius.pill,
      backgroundColor: c.primary,
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    },
    badgePillDanger: {
      backgroundColor: c.danger,
    },
    badgeText: {
      fontSize: typography.tiny,
      fontFamily: fonts.bold,
      fontWeight: '700',
      color: c.primaryForeground,
    },
    divider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: c.borderSubtle,
      marginHorizontal: spacing.md,
    },
    groupBand: {
      height: 6,
      backgroundColor: c.background,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderColor: c.borderSubtle,
      marginVertical: 2,
    },
  });
}
