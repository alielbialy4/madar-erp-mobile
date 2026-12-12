import React, { useEffect, useMemo, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppIcon } from '@/components/ui/AppIcon';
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
  tablesActive?: boolean;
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
  icon: string;
  onPress?: () => void;
};

function QuickAction({
  label,
  icon,
  onPress,
  accent,
}: {
  label: string;
  icon: string;
  onPress?: () => void;
  accent?: boolean;
}) {
  const c = useColors();
  const styles = useMemo(() => createStyles(c), [c]);
  return (
    <Pressable
      onPress={onPress}
      style={[styles.quickActionBtn, accent && styles.quickActionAccent]}
      accessibilityRole="button"
    >
      <View style={[styles.quickActionIcon, accent && styles.quickActionIconAccent]}>
        <AppIcon name={icon} size={15} color={accent ? c.primaryForeground : c.surfaceHeaderFg} weight={accent ? 'duotone' : 'regular'} />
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
  tablesActive = false,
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

  const { i18n } = useTranslation();
  const lang = (i18n.resolvedLanguage ?? i18n.language ?? 'ar').slice(0, 2);
  const L = (ar: string, en: string, fr: string) => (lang === 'fr' ? fr : lang === 'en' ? en : ar);
  // Keep the operational actions on one clean row until there is enough room.
  // At 1440–1535px the full set clips at the start of the horizontal scroller.
  const compactToolbar = width < 1536;
  const compactMetaSync = useMemo(() => {
    if (!lastSyncedLabel) return null;
    if (width >= 1360) return `${L('آخر مزامنة', 'Last sync', 'Dernière synchro')} ${lastSyncedLabel}`;
    const timeMatch = lastSyncedLabel.match(/(\d{1,2}:\d{2}\s*(?:ص|م|AM|PM)?)/i);
    return timeMatch
      ? `${L('مزامنة', 'Sync', 'Sync')} ${timeMatch[1]}`
      : `${L('مزامنة', 'Sync', 'Sync')} ${lastSyncedLabel}`;
  }, [L, lastSyncedLabel, width]);

  const metaParts = [cashierName, compactMetaSync].filter(Boolean);

  useEffect(() => {
    if (!menuOpen || Platform.OS !== 'web' || typeof document === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setMenuOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [menuOpen]);

  const menuActions = useMemo(() => {
    const items: MenuAction[] = [];
    if (onCashMovement) items.push({ key: 'cash', label: L('حركة نقدية', 'Cash movement', 'Mouvement espèces'), icon: 'payments', onPress: onCashMovement });
    if (compactToolbar && onShiftSummary) {
      items.push({ key: 'summary', label: L('ملخص الوردية', 'Shift summary', 'Résumé du service'), icon: 'summarize', onPress: onShiftSummary });
    }
    if (compactToolbar && onCloseRegisterSession) {
      items.push({ key: 'close-register', label: L('إغلاق الصندوق', 'Close register', 'Fermer la caisse'), icon: 'point-of-sale', onPress: onCloseRegisterSession });
    }
    if (compactToolbar && onCloseShift) {
      items.push({ key: 'close', label: L('إغلاق الوردية', 'Close shift', 'Fermer le service'), icon: 'logout', onPress: onCloseShift });
    }
    return items;
  }, [compactToolbar, lang, onCashMovement, onCloseRegisterSession, onCloseShift, onShiftSummary]);

  const toolbarActions = useMemo(() => {
    const items: {
      key: string;
      label: string;
      icon: string;
      onPress?: () => void;
      accent?: boolean;
    }[] = [];
    if (onOpenTables) items.push({ key: 'tables', label: L('الطاولات', 'Tables', 'Tables'), icon: 'table-restaurant', onPress: onOpenTables, accent: tablesActive });
    if (onOpenPendingTakeaways) {
      items.push({
        key: 'pending-takeaways',
        label: pendingTakeawaysCount > 0 ? `${L('تيك أواي', 'Takeaway', 'À emporter')} (${pendingTakeawaysCount})` : L('تيك أواي', 'Takeaway', 'À emporter'),
        icon: 'schedule',
        onPress: onOpenPendingTakeaways,
        accent: pendingTakeawaysCount > 0,
      });
    }
    if (onOpenHoldCarts && POS_HOLD_CARTS_ENABLED) {
      items.push({ key: 'hold-list', label: L('السلات', 'Held carts', 'Paniers'), icon: 'inventory-2', onPress: onOpenHoldCarts });
    }
    if (onSaveHoldCart && POS_HOLD_CARTS_ENABLED) {
      items.push({ key: 'hold-save', label: L('حفظ', 'Hold', 'Mettre en attente'), icon: 'pause-circle-outline', onPress: onSaveHoldCart });
    }
    if (onOpenDrawer) {
      items.push({
        key: 'drawer',
        label: L('فتح الدرج', 'Open drawer', 'Ouvrir tiroir'),
        icon: 'account-balance-wallet',
        onPress: openDrawerBusy ? undefined : onOpenDrawer,
      });
    }
    if (!compactToolbar && onShiftSummary) {
      items.push({ key: 'summary', label: L('ملخص الوردية', 'Shift summary', 'Résumé du service'), icon: 'summarize', onPress: onShiftSummary });
    }
    if (!compactToolbar && onCloseRegisterSession) {
      items.push({ key: 'close-register', label: L('إغلاق الصندوق', 'Close register', 'Fermer la caisse'), icon: 'point-of-sale', onPress: onCloseRegisterSession });
    }
    if (!compactToolbar && onCloseShift) {
      items.push({ key: 'close', label: L('إغلاق الوردية', 'Close shift', 'Fermer le service'), icon: 'logout', onPress: onCloseShift });
    }
    return items;
  }, [compactToolbar, lang, onShiftSummary, onOpenDrawer, openDrawerBusy, onCloseRegisterSession, onCloseShift, onOpenTables, tablesActive, onOpenPendingTakeaways, pendingTakeawaysCount, onOpenHoldCarts, onSaveHoldCart]);

  if (immersive) return null;

  return (
    <>
      <View style={[styles.bar, rtlDirection]}>
        <Pressable
          onPress={onExitPos}
          style={styles.exitBtn}
          accessibilityRole="button"
          accessibilityLabel={L('خروج من نقطة البيع', 'Exit POS', 'Quitter la caisse')}
        >
          <AppIcon name={backArrowIcon()} size={20} color={c.surfaceHeaderFg} />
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
          pillIcons
          showLabels={false}
          showSeparators={false}
          include={
            width < 1380
              ? {
                  search: false,
                  sync: false,
                  fullscreen: false,
                  language: false,
                  theme: false,
                  user: true,
                  notifications: true,
                }
              : { search: false, sync: false, notifications: true }
          }
        />

        {menuActions.length > 0 ? (
          <Pressable
            onPress={() => setMenuOpen(true)}
            style={styles.shiftMenuPill}
            accessibilityRole="button"
            accessibilityLabel={L('إجراءات الوردية والصندوق', 'Shift & register actions', 'Actions service & caisse')}
          >
            <AppIcon name="tune" size={16} color={c.surfaceHeaderFg} weight="duotone" />
            <Text style={styles.quickActionLabel} numberOfLines={1}>
              {L('الوردية', 'Shift', 'Service')}
            </Text>
            <AppIcon name="expand-more" size={14} color={c.surfaceHeaderMuted} />
          </Pressable>
        ) : null}
      </View>

      <Modal visible={menuOpen} transparent animationType="none" onRequestClose={() => setMenuOpen(false)}>
        <Pressable style={styles.menuBackdrop} onPress={() => setMenuOpen(false)}>
          <View style={[styles.menuSheet, rtlDirection]}>
            <Text style={styles.menuTitle}>{L('إجراءات إضافية', 'More actions', 'Plus d’actions')}</Text>
            {menuActions.map((action) => (
              <Pressable
                key={action.key}
                style={styles.menuRow}
                onPress={() => {
                  setMenuOpen(false);
                  action.onPress?.();
                }}
              >
                <AppIcon name={action.icon} size={20} color={c.accent} weight="duotone" />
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
      borderBottomColor: c.surfaceHeaderBorder,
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
      backgroundColor: c.surfaceHeaderControlBg,
      borderWidth: 1,
      borderColor: c.surfaceHeaderBorder,
      flexShrink: 0,
    },
    center: { flexShrink: 0, maxWidth: 220, gap: 2, overflow: 'hidden' },
    chips: { ...flexRow, alignItems: 'center', gap: spacing.xs, flexShrink: 0 },
    quickActionBtn: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.xs,
      paddingHorizontal: spacing.sm,
      paddingVertical: 5,
      borderRadius: radius.button,
      backgroundColor: c.surfaceHeaderControlBg,
      borderWidth: 1,
      borderColor: c.surfaceHeaderBorder,
      flexShrink: 0,
    },
    quickActionAccent: {
      backgroundColor: c.primary,
      borderColor: c.primary,
    },
    quickActionIcon: {
      width: 24,
      height: 24,
      borderRadius: radius.sm,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.surfaceHeader,
    },
    quickActionIconAccent: {
      backgroundColor: c.primaryPressed,
    },
    quickActionLabel: {
      ...textStart,
      fontSize: typography.tiny,
      fontFamily: fonts.bold,
      fontWeight: '700',
      color: c.surfaceHeaderFg,
    },
    quickActionLabelAccent: {
      color: c.primaryForeground,
    },
    shiftMenuPill: {
      ...flexRow,
      alignItems: 'center',
      gap: 4,
      height: 36,
      paddingHorizontal: spacing.sm,
      borderRadius: radius.button,
      backgroundColor: c.surfaceHeaderControlBg,
      borderWidth: 1,
      borderColor: c.surfaceHeaderBorder,
      flexShrink: 0,
    },
    menuBtn: {
      width: 40,
      height: 40,
      borderRadius: radius.control,
      backgroundColor: c.surfaceHeaderControlBg,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 1,
      borderColor: c.surfaceHeaderBorder,
      flexShrink: 0,
    },
    menuBackdrop: {
      flex: 1,
      backgroundColor: c.overlay,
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
