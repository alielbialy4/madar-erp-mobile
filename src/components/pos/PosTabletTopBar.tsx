import React, { useMemo, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { AppText as Text } from '@/components/ui/AppText';
import { flexRow, rtlDirection, textStart } from '@/constants/layout';
import { useColors } from '@/hooks/useColors';
import type { AppColors } from '@/constants/colors';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { POS_HOLD_CARTS_ENABLED, POS_HOLD_CARTS_HEADER_VISIBLE } from '@/constants/posFeatures';
import { backArrowIcon } from '@/utils/rtl';
import {
  PosOnlineChip,
  PosShiftChip,
  posHeaderElevation,
} from '@/components/pos/posHeaderUi';
import { HeaderEndTools } from '@/components/layout/header';
import { BranchSwitcher } from '@/components/layout/BranchSwitcher';
import { useNavShell } from '@/navigation/NavShellContext';
import { useImmersiveStore } from '@/store/immersiveStore';

type Props = {
  shiftLabel: string;
  hasShift?: boolean;
  cashierName?: string | null;
  registerLabel?: string | null;
  lastSyncedLabel?: string | null;
  onExitPos: () => void;
  onSaveHoldCart?: () => void;
  onOpenHoldCarts?: () => void;
  onOpenPendingTakeaways?: () => void;
  onCashMovement?: () => void;
  onOpenTables?: () => void;
  onShiftSummary?: () => void;
  onCloseShift?: () => void;
  onCloseRegisterSession?: () => void;
  onOpenDrawer?: () => void;
  openDrawerBusy?: boolean;
};

type MenuAction = {
  key: string;
  label: string;
  icon: keyof typeof MaterialIcons.glyphMap;
  onPress?: () => void;
  destructive?: boolean;
};

function PrimaryCommandButton({
  label,
  icon,
  onPress,
  primary,
  disabled,
}: {
  label: string;
  icon: keyof typeof MaterialIcons.glyphMap;
  onPress?: () => void;
  primary?: boolean;
  disabled?: boolean;
}) {
  const c = useColors();
  const styles = useMemo(() => createStyles(c), [c]);
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.commandBtn,
        primary && styles.commandBtnPrimary,
        disabled && styles.commandBtnDisabled,
        pressed && !disabled && { opacity: 0.85 },
      ]}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <MaterialIcons name={icon} size={17} color={primary ? c.onPrimary : c.text} />
      <Text style={[styles.commandLabel, primary && styles.commandLabelPrimary]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

export function PosTabletTopBar({
  shiftLabel,
  hasShift = false,
  cashierName,
  registerLabel,
  onExitPos,
  onSaveHoldCart,
  onOpenHoldCarts,
  onOpenPendingTakeaways,
  onCashMovement,
  onOpenTables,
  onShiftSummary,
  onCloseShift,
  onCloseRegisterSession,
  onOpenDrawer,
  openDrawerBusy = false,
}: Props) {
  const c = useColors();
  const styles = useMemo(() => createStyles(c), [c]);
  const [menuOpen, setMenuOpen] = useState(false);
  const { navigate } = useNavShell();
  const immersive = useImmersiveStore((s) => s.enabled);

  // Secondary & destructive operations live in the overflow menu so the command bar
  // stays single-row and cashiers cannot accidentally tap Close Shift mid-rush.
  const { secondaryActions, destructiveActions } = useMemo(() => {
    const secondary: MenuAction[] = [];
    const destructive: MenuAction[] = [];
    if (onShiftSummary) {
      secondary.push({ key: 'summary', label: 'ملخص الوردية', icon: 'summarize', onPress: onShiftSummary });
    }
    if (onCashMovement) {
      secondary.push({ key: 'cash', label: 'حركة نقدية', icon: 'payments', onPress: onCashMovement });
    }
    if (onOpenPendingTakeaways) {
      secondary.push({
        key: 'pending-takeaways',
        label: 'طلبات السفري المعلقة',
        icon: 'takeout-dining',
        onPress: onOpenPendingTakeaways,
      });
    }
    if (onCloseRegisterSession) {
      destructive.push({
        key: 'close-register',
        label: 'إغلاق جلسة نقطة البيع',
        icon: 'point-of-sale',
        onPress: onCloseRegisterSession,
        destructive: true,
      });
    }
    if (onCloseShift) {
      destructive.push({
        key: 'close',
        label: 'إغلاق الوردية',
        icon: 'logout',
        onPress: onCloseShift,
        destructive: true,
      });
    }
    return { secondaryActions: secondary, destructiveActions: destructive };
  }, [onCashMovement, onCloseRegisterSession, onCloseShift, onOpenPendingTakeaways, onShiftSummary]);

  const primaryActions = useMemo(() => {
    const items: {
      key: string;
      label: string;
      icon: keyof typeof MaterialIcons.glyphMap;
      onPress?: () => void;
      primary?: boolean;
      disabled?: boolean;
    }[] = [];
    if (onOpenTables) {
      items.push({ key: 'tables', label: 'الطاولات', icon: 'table-restaurant', onPress: onOpenTables, primary: true });
    }
    if (onOpenHoldCarts && POS_HOLD_CARTS_ENABLED && POS_HOLD_CARTS_HEADER_VISIBLE) {
      items.push({ key: 'hold-list', label: 'السلات', icon: 'inventory-2', onPress: onOpenHoldCarts });
    }
    if (onSaveHoldCart && POS_HOLD_CARTS_ENABLED && POS_HOLD_CARTS_HEADER_VISIBLE) {
      items.push({ key: 'hold-save', label: 'حفظ', icon: 'pause-circle-outline', onPress: onSaveHoldCart });
    }
    if (onOpenDrawer) {
      items.push({
        key: 'drawer',
        label: 'الدرج',
        icon: 'account-balance-wallet',
        onPress: openDrawerBusy ? undefined : onOpenDrawer,
        disabled: openDrawerBusy,
      });
    }
    return items;
  }, [onOpenDrawer, openDrawerBusy, onOpenTables, onOpenHoldCarts, onSaveHoldCart]);

  const operatorSummary = useMemo(() => {
    const parts = [registerLabel?.trim(), cashierName?.trim()].filter(Boolean);
    return parts.join(' · ');
  }, [cashierName, registerLabel]);

  if (immersive) return null;

  const hasOverflow = secondaryActions.length > 0 || destructiveActions.length > 0;

  return (
    <>
      <View style={[styles.bar, rtlDirection]}>
        {/* Zone A — Operational Identity */}
        <View style={[styles.zoneIdentity, rtlDirection]}>
          <Pressable
            onPress={onExitPos}
            style={({ pressed }) => [styles.exitBtn, pressed && { opacity: 0.8 }]}
            accessibilityRole="button"
            accessibilityLabel="خروج من نقطة البيع"
          >
            <MaterialIcons name={backArrowIcon()} size={20} color={c.danger} />
          </Pressable>

          <View style={styles.branchSlot}>
            <BranchSwitcher density="pill" />
          </View>

          <View style={[styles.statusCluster, rtlDirection]}>
            <PosShiftChip active={hasShift} label={shiftLabel} />
            <PosOnlineChip
              compact
              onPress={() => navigate({ kind: 'more', screen: 'SyncStatus' })}
            />
            {operatorSummary ? (
              <View style={styles.operatorPill}>
                <MaterialIcons name="person-outline" size={14} color={c.textMuted} />
                <Text style={styles.operatorText} numberOfLines={1} translate={false}>
                  {operatorSummary}
                </Text>
              </View>
            ) : null}
          </View>
        </View>

        {/* Zone B — Primary Cashier Actions */}
        {primaryActions.length > 0 ? (
          <View style={[styles.zoneActions, rtlDirection]}>
            {primaryActions.map((action) => (
              <PrimaryCommandButton
                key={action.key}
                label={action.label}
                icon={action.icon}
                onPress={action.onPress}
                primary={action.primary}
                disabled={action.disabled}
              />
            ))}
          </View>
        ) : null}

        {/* Zone C — Secondary & Utility Controls */}
        <View style={[styles.zoneUtility, rtlDirection]}>
          <HeaderEndTools
            onNavigate={navigate}
            compact
            showLabels={false}
            showSeparators={false}
            include={{
              search: false,
              language: false,
              fullscreen: false,
              sync: false,
              user: false,
              notifications: true,
              theme: true,
            }}
          />

          {hasOverflow ? (
            <Pressable
              onPress={() => setMenuOpen(true)}
              style={({ pressed }) => [styles.menuBtn, pressed && { opacity: 0.8 }]}
              accessibilityRole="button"
              accessibilityLabel="إجراءات إضافية"
            >
              <MaterialIcons name="more-vert" size={22} color={c.text} />
            </Pressable>
          ) : null}
        </View>
      </View>

      <Modal visible={menuOpen} transparent animationType="fade" onRequestClose={() => setMenuOpen(false)}>
        <Pressable style={styles.menuBackdrop} onPress={() => setMenuOpen(false)}>
          <View style={[styles.menuSheet, rtlDirection]}>
            <Text style={styles.menuTitle}>إجراءات الوردية ونقطة البيع</Text>
            {secondaryActions.map((action) => (
              <Pressable
                key={action.key}
                style={({ pressed }) => [styles.menuRow, pressed && styles.menuRowPressed]}
                onPress={() => {
                  setMenuOpen(false);
                  action.onPress?.();
                }}
              >
                <MaterialIcons name={action.icon} size={20} color={c.text} />
                <Text style={styles.menuRowLabel}>{action.label}</Text>
              </Pressable>
            ))}
            {secondaryActions.length > 0 && destructiveActions.length > 0 ? (
              <View style={styles.menuDivider} />
            ) : null}
            {destructiveActions.map((action) => (
              <Pressable
                key={action.key}
                style={({ pressed }) => [styles.menuRow, pressed && styles.menuRowPressed]}
                onPress={() => {
                  setMenuOpen(false);
                  action.onPress?.();
                }}
              >
                <MaterialIcons name={action.icon} size={20} color={c.danger} />
                <Text style={[styles.menuRowLabel, styles.menuRowDanger]}>{action.label}</Text>
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

function createStyles(c: AppColors) {
  return StyleSheet.create({
    bar: {
      ...flexRow,
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs + 2,
      backgroundColor: c.surfaceHeader ?? c.surface,
      borderBottomWidth: 1,
      borderBottomColor: c.borderSubtle,
      minHeight: 60,
      ...posHeaderElevation(c),
    },
    zoneIdentity: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.sm,
      flexShrink: 1,
      minWidth: 0,
    },
    branchSlot: {
      flexShrink: 1,
      maxWidth: 268,
      overflow: 'hidden',
    },
    statusCluster: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.xs + 2,
      flexShrink: 1,
      minWidth: 0,
    },
    operatorPill: {
      ...flexRow,
      alignItems: 'center',
      gap: 5,
      height: 30,
      paddingHorizontal: spacing.sm + 2,
      borderRadius: radius.pill,
      backgroundColor: c.background,
      borderWidth: 1,
      borderColor: c.borderSubtle,
      maxWidth: 220,
      flexShrink: 1,
    },
    operatorText: {
      ...textStart,
      fontSize: typography.caption,
      fontFamily: fonts.medium,
      color: c.textMuted,
      flexShrink: 1,
    },
    zoneActions: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.sm,
      flexShrink: 0,
    },
    zoneUtility: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.xs,
      flexShrink: 0,
    },
    exitBtn: {
      width: 42,
      height: 42,
      borderRadius: radius.control,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.softDanger,
      borderWidth: 1,
      borderColor: c.softDangerBorder,
      flexShrink: 0,
    },
    commandBtn: {
      ...flexRow,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      height: 40,
      paddingHorizontal: spacing.md,
      borderRadius: radius.control,
      backgroundColor: c.background,
      borderWidth: 1,
      borderColor: c.border,
      flexShrink: 0,
    },
    commandBtnPrimary: {
      backgroundColor: c.signatureNavy,
      borderColor: c.signatureNavy,
    },
    commandBtnDisabled: {
      opacity: 0.5,
    },
    commandLabel: {
      ...textStart,
      fontSize: typography.small,
      fontFamily: fonts.bold,
      fontWeight: '700',
      color: c.text,
    },
    commandLabelPrimary: {
      color: c.onPrimary,
    },
    menuBtn: {
      width: 42,
      height: 42,
      borderRadius: radius.control,
      backgroundColor: c.background,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: c.borderSubtle,
      flexShrink: 0,
    },
    menuBackdrop: {
      flex: 1,
      backgroundColor: 'rgba(16,22,50,0.35)',
      justifyContent: 'flex-start',
      alignItems: 'flex-end',
      paddingTop: 64,
      paddingHorizontal: spacing.lg,
    },
    menuSheet: {
      minWidth: 248,
      backgroundColor: c.surface,
      borderRadius: radius.sheet,
      borderWidth: 1,
      borderColor: c.borderSubtle,
      paddingVertical: spacing.sm,
      ...Platform.select({
        ios: { shadowColor: c.shadow, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.16, shadowRadius: 24 },
        android: { elevation: 8 },
        default: {},
      }),
    },
    menuTitle: {
      ...textStart,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs,
      color: c.textCaption,
      fontSize: typography.caption,
      fontFamily: fonts.bold,
      fontWeight: '700',
    },
    menuDivider: {
      height: 1,
      backgroundColor: c.borderSubtle,
      marginVertical: spacing.xs,
    },
    menuRow: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.sm,
      minHeight: 46,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
    },
    menuRowPressed: {
      backgroundColor: c.surfaceMuted,
    },
    menuRowLabel: {
      ...textStart,
      color: c.text,
      fontSize: typography.body,
      fontFamily: fonts.bold,
      fontWeight: '700',
    },
    menuRowDanger: {
      color: c.danger,
    },
  });
}
