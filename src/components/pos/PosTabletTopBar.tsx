import React, { useMemo, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { AppText as Text } from '@/components/ui/AppText';
import { flexRow, rtlDirection, textStart } from '@/constants/layout';
import { useColors } from '@/hooks/useColors';
import type { AppColors } from '@/constants/colors';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { POS_HOLD_CARTS_ENABLED } from '@/constants/posFeatures';
import { backArrowIcon } from '@/utils/rtl';
import {
  PosOnlineChip,
  PosShiftChip,
  posHeaderElevation,
  usePosHeaderBarStyle,
} from '@/components/pos/posHeaderUi';
import { HeaderEndTools } from '@/components/layout/header';
import { BranchSwitcher } from '@/components/layout/BranchSwitcher';
import { useNavShell } from '@/navigation/NavShellContext';
import { useImmersiveStore } from '@/store/immersiveStore';

type Props = {
  shiftLabel: string;
  hasShift?: boolean;
  cashierName?: string | null;
  lastSyncedLabel?: string | null;
  onExitPos: () => void;
  onSaveHoldCart?: () => void;
  onOpenHoldCarts?: () => void;
  onCashMovement?: () => void;
  onOpenTables?: () => void;
  onShiftSummary?: () => void;
  onCloseShift?: () => void;
  onCloseRegisterSession?: () => void;
  onOpenDrawer?: () => void;
  openDrawerBusy?: boolean;
  onOpenPendingTakeaways?: () => void;
  pendingTakeawaysCount?: number;
};

type MenuAction = {
  key: string;
  label: string;
  icon: keyof typeof MaterialIcons.glyphMap;
  onPress?: () => void;
};

function QuickAction({
  label,
  icon,
  onPress,
  accent,
}: {
  label: string;
  icon: keyof typeof MaterialIcons.glyphMap;
  onPress?: () => void;
  accent?: boolean;
}) {
  const { width } = useWindowDimensions();
  const compactBranch = width < 1380;
  const c = useColors();
  const styles = useMemo(() => createStyles(c), [c]);
  return (
    <Pressable
      onPress={onPress}
      style={[styles.quickActionBtn, accent && styles.quickActionAccent]}
      accessibilityRole="button"
    >
      <View style={[styles.quickActionIcon, accent && styles.quickActionIconAccent]}>
        <MaterialIcons name={icon} size={16} color={accent ? c.accent : c.text} />
      </View>
      <Text style={[styles.quickActionLabel, accent && styles.quickActionLabelAccent]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

export function PosTabletTopBar({
  shiftLabel,
  hasShift = false,
  cashierName,
  lastSyncedLabel,
  onExitPos,
  onSaveHoldCart,
  onOpenHoldCarts,
  onCashMovement,
  onOpenTables,
  onShiftSummary,
  onCloseShift,
  onCloseRegisterSession,
  onOpenDrawer,
  openDrawerBusy = false,
  onOpenPendingTakeaways,
  pendingTakeawaysCount = 0,
}: Props) {
  const { width } = useWindowDimensions();
  const compactBranch = width < 1380;
  const c = useColors();
  const bar = usePosHeaderBarStyle();
  const styles = useMemo(() => createStyles(c), [c]);
  const [menuOpen, setMenuOpen] = useState(false);
  const { navigate } = useNavShell();
  const immersive = useImmersiveStore((s) => s.enabled);

  const metaParts = [cashierName, lastSyncedLabel ? `آخر مزامنة ${lastSyncedLabel}` : null].filter(Boolean);

  const menuActions = useMemo(() => {
    const items: MenuAction[] = [];
    if (onCashMovement) items.push({ key: 'cash', label: 'حركة نقدية', icon: 'payments', onPress: onCashMovement });
    return items;
  }, [onCashMovement]);

  const toolbarActions = useMemo(() => {
    const items: {
      key: string;
      label: string;
      icon: keyof typeof MaterialIcons.glyphMap;
      onPress?: () => void;
      accent?: boolean;
    }[] = [];
    if (onShiftSummary) items.push({ key: 'summary', label: 'ملخص الوردية', icon: 'summarize', onPress: onShiftSummary });
    if (onOpenDrawer) {
      items.push({
        key: 'drawer',
        label: 'فتح الدرج',
        icon: 'account-balance-wallet',
        onPress: openDrawerBusy ? undefined : onOpenDrawer,
      });
    }
    if (onCloseRegisterSession) {
      items.push({ key: 'close-register', label: 'إغلاق الصندوق', icon: 'point-of-sale', onPress: onCloseRegisterSession });
    }
    if (onCloseShift) items.push({ key: 'close', label: 'إغلاق الوردية', icon: 'logout', onPress: onCloseShift });
    if (onOpenTables) items.push({ key: 'tables', label: 'الطاولات', icon: 'table-restaurant', onPress: onOpenTables, accent: true });
    if (onOpenPendingTakeaways) {
      items.push({
        key: 'pending-takeaways',
        label: pendingTakeawaysCount > 0 ? `تيك أواي (${pendingTakeawaysCount})` : 'تيك أواي',
        icon: 'schedule',
        onPress: onOpenPendingTakeaways,
        accent: pendingTakeawaysCount > 0,
      });
    }
    if (onOpenHoldCarts && POS_HOLD_CARTS_ENABLED) {
      items.push({ key: 'hold-list', label: 'السلات', icon: 'inventory-2', onPress: onOpenHoldCarts });
    }
    if (onSaveHoldCart && POS_HOLD_CARTS_ENABLED) {
      items.push({ key: 'hold-save', label: 'حفظ', icon: 'pause-circle-outline', onPress: onSaveHoldCart });
    }
    return items;
  }, [onShiftSummary, onOpenDrawer, openDrawerBusy, onCloseRegisterSession, onCloseShift, onOpenTables, onOpenPendingTakeaways, pendingTakeawaysCount, onOpenHoldCarts, onSaveHoldCart]);

  if (immersive) return null;

  return (
    <>
      <View style={[styles.bar, rtlDirection]}>
        <Pressable onPress={onExitPos} style={styles.exitBtn} accessibilityRole="button" accessibilityLabel="خروج من نقطة البيع">
          <MaterialIcons name={backArrowIcon()} size={20} color={c.danger} />
        </Pressable>

        <View style={styles.branchSlot}>
          <BranchSwitcher density={compactBranch ? 'icon' : 'pill'} />
        </View>

        <View style={styles.main}>
          <View style={styles.center}>
            <View style={styles.chips}>
              <PosShiftChip active={hasShift} label={shiftLabel} />
              <PosOnlineChip compact />
            </View>
            {metaParts.length > 0 ? (
              <Text style={bar.meta} numberOfLines={1}>
                {metaParts.join(' · ')}
              </Text>
            ) : null}
          </View>

          {toolbarActions.length > 0 ? (
            <View style={styles.actionsWrap}>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.actionsScroll}
                contentContainerStyle={[styles.actionsRow, rtlDirection]}
              >
                {toolbarActions.map((action) => (
                  <QuickAction
                    key={action.key}
                    label={action.label}
                    icon={action.icon}
                    onPress={action.onPress}
                    accent={action.accent}
                  />
                ))}
              </ScrollView>
            </View>
          ) : null}
        </View>

        <HeaderEndTools
          onNavigate={navigate}
          compact
          showLabels={false}
          showSeparators={false}
          include={
            width < 1240
              ? {
                  search: false,
                  sync: false,
                  fullscreen: false,
                  language: false,
                  theme: false,
                  user: false,
                  notifications: true,
                }
              : { search: false, sync: false, notifications: true }
          }
        />

        {menuActions.length > 0 ? (
          <Pressable onPress={() => setMenuOpen(true)} style={styles.menuBtn} accessibilityLabel="إجراءات إضافية">
            <MaterialIcons name="more-vert" size={22} color={c.text} />
          </Pressable>
        ) : null}
      </View>

      <Modal visible={menuOpen} transparent animationType="fade" onRequestClose={() => setMenuOpen(false)}>
        <Pressable style={styles.menuBackdrop} onPress={() => setMenuOpen(false)}>
          <View style={[styles.menuSheet, rtlDirection]}>
            <Text style={styles.menuTitle}>إجراءات إضافية</Text>
            {menuActions.map((action) => (
              <Pressable
                key={action.key}
                style={styles.menuRow}
                onPress={() => {
                  setMenuOpen(false);
                  action.onPress?.();
                }}
              >
                <MaterialIcons name={action.icon} size={20} color={c.text} />
                <Text style={styles.menuRowLabel}>{action.label}</Text>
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
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm + 2,
      backgroundColor: c.surfaceHeader ?? c.surface,
      borderBottomWidth: 1,
      borderBottomColor: c.border,
      minHeight: 58,
      ...posHeaderElevation(c),
    },
    branchSlot: { flexShrink: 0 },
    main: {
      flex: 1,
      minWidth: 0,
      ...flexRow,
      alignItems: 'center',
      gap: spacing.sm,
      overflow: 'hidden',
    },
    actionsWrap: {
      flex: 1,
      minWidth: 0,
      overflow: 'hidden',
    },
    actionsScroll: {
      width: '100%',
      flexGrow: 0,
    },
    actionsRow: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.xs,
      paddingVertical: 2,
    },
    exitBtn: {
      width: 40,
      height: 40,
      borderRadius: radius.control,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.surface,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.danger,
      flexShrink: 0,
    },
    center: { flexShrink: 0, maxWidth: 286, gap: 2, overflow: 'hidden' },
    chips: { ...flexRow, alignItems: 'center', gap: spacing.xs, flexShrink: 0 },
    quickActionBtn: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.xs,
      paddingHorizontal: spacing.sm,
      paddingVertical: 5,
      borderRadius: radius.button,
      backgroundColor: c.surface,
      borderWidth: 1,
      borderColor: c.border,
      flexShrink: 0,
    },
    quickActionAccent: {
      backgroundColor: c.softPrimary,
      borderColor: c.softPrimaryBorder,
    },
    quickActionIcon: {
      width: 24,
      height: 24,
      borderRadius: radius.sm,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.surfaceMuted,
    },
    quickActionIconAccent: {
      borderColor: c.accent,
    },
    quickActionLabel: {
      ...textStart,
      fontSize: typography.tiny,
      fontFamily: fonts.bold,
      fontWeight: '700',
      color: c.text,
    },
    quickActionLabelAccent: {
      color: c.accent,
    },
    menuBtn: {
      width: 40,
      height: 40,
      borderRadius: radius.control,
      backgroundColor: c.surface,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.borderSubtle,
      flexShrink: 0,
    },
    menuBackdrop: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.35)',
      justifyContent: 'flex-start',
      alignItems: 'flex-end',
      paddingTop: 64,
      paddingHorizontal: spacing.lg,
    },
    menuSheet: {
      minWidth: 220,
      backgroundColor: c.surface,
      borderRadius: radius.sheet,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.borderSubtle,
      paddingVertical: spacing.sm,
      gap: spacing.xs,
      ...Platform.select({
        ios: { shadowColor: c.shadow, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.15, shadowRadius: 24 },
        android: { elevation: 8 },
        default: {},
      }),
    },
    menuTitle: {
      ...textStart,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs,
      color: c.textMuted,
      fontSize: typography.tiny,
      fontFamily: fonts.bold,
      fontWeight: '700',
    },
    menuRow: { ...flexRow, alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
    menuRowLabel: { ...textStart, color: c.text, fontSize: typography.body, fontFamily: fonts.medium, fontWeight: '600' },
  });
}
