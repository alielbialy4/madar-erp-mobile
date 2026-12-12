import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Animated, Modal, Platform, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppText as Text } from '@/components/ui/AppText';
import { flexRow, rtlDirection, textStart } from '@/constants/layout';
import { useColors } from '@/hooks/useColors';
import type { AppColors } from '@/constants/colors';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { backArrowIcon } from '@/utils/rtl';
import { PosOnlineChip, PosShiftChip, usePosHeaderBarStyle } from '@/components/pos/posHeaderUi';
import { HeaderEndTools } from '@/components/layout/header';
import { BranchSwitcher } from '@/components/layout/BranchSwitcher';
import { useNavShell } from '@/navigation/NavShellContext';
import { useImmersiveStore } from '@/store/immersiveStore';

type MobileTab = 'catalog' | 'cart';

type Props = {
  mobileTab: MobileTab;
  onMobileTabChange: (tab: MobileTab) => void;
  cartCount: number;
  shiftLabel: string;
  hasShift?: boolean;
  branchName?: string | null;
  cashierName?: string;
  lastSyncedLabel?: string | null;
  showMobileTabs?: boolean;
  onExit?: () => void;
  cartPulse?: boolean;
  onShiftSummary?: () => void;
  onCloseShift?: () => void;
  onOpenDrawer?: () => void;
  openDrawerBusy?: boolean;
  onCashMovement?: () => void;
  registerLabel?: string | null;
  sessionLabel?: string | null;
  onCloseRegisterSession?: () => void;
  onOpenTables?: () => void;
  onOpenPendingTakeaways?: () => void;
  pendingTakeawaysCount?: number;
};

export function PosTopBar({
  mobileTab,
  onMobileTabChange,
  cartCount,
  shiftLabel,
  hasShift = false,
  branchName,
  cashierName,
  lastSyncedLabel,
  showMobileTabs = true,
  onExit,
  cartPulse,
  onShiftSummary,
  onCloseShift,
  onOpenDrawer,
  openDrawerBusy = false,
  onCashMovement,
  registerLabel,
  sessionLabel,
  onCloseRegisterSession,
  onOpenTables,
  onOpenPendingTakeaways,
  pendingTakeawaysCount = 0,
}: Props) {
  const c = useColors();
  const bar = usePosHeaderBarStyle();
  const styles = useMemo(() => createStyles(c), [c]);
  const [cartScale] = useState(() => new Animated.Value(1));
  const [menuOpen, setMenuOpen] = useState(false);
  const { navigate } = useNavShell();
  const immersive = useImmersiveStore((s) => s.enabled);
  const { width } = useWindowDimensions();
  const { i18n } = useTranslation();
  const lang = (i18n.resolvedLanguage ?? i18n.language ?? 'ar').slice(0, 2);
  const L = useCallback((ar: string, en: string, fr: string) => (lang === 'fr' ? fr : lang === 'en' ? en : ar), [lang]);
  const wideBar = width >= 560;
  const splitStatusRow = !wideBar;

  const menuActions = useMemo(() => {
    const items: { key: string; label: string; icon: string; onPress?: () => void }[] = [];
    if (onShiftSummary) items.push({ key: 'summary', label: L('ملخص الوردية', 'Shift summary', 'Résumé du service'), icon: 'summarize', onPress: onShiftSummary });
    if (onOpenDrawer) {
      items.push({
        key: 'drawer',
        label: L('فتح الدرج', 'Open drawer', 'Ouvrir le tiroir'),
        icon: 'account-balance-wallet',
        onPress: openDrawerBusy ? undefined : onOpenDrawer,
      });
    }
    if (onCloseShift) items.push({ key: 'close', label: L('إغلاق الوردية', 'Close shift', 'Fermer le service'), icon: 'logout', onPress: onCloseShift });
    if (onCloseRegisterSession) {
      items.push({ key: 'close-register', label: L('إغلاق جلسة نقطة البيع', 'Close POS session', 'Fermer la session de caisse'), icon: 'point-of-sale', onPress: onCloseRegisterSession });
    }
    if (onOpenTables) items.push({ key: 'tables', label: L('الطاولات', 'Tables', 'Tables'), icon: 'table-restaurant', onPress: onOpenTables });
    if (onOpenPendingTakeaways) {
      const base = L('التيك أواي المعلق', 'Pending takeaways', 'À emporter en attente');
      items.push({
        key: 'pending-takeaways',
        label: pendingTakeawaysCount > 0 ? `${base} (${pendingTakeawaysCount})` : base,
        icon: 'schedule',
        onPress: onOpenPendingTakeaways,
      });
    }
    if (onCashMovement) items.push({ key: 'cash', label: L('حركة نقدية', 'Cash movement', 'Mouvement espèces'), icon: 'payments', onPress: onCashMovement });
    return items;
  }, [L, onShiftSummary, onOpenDrawer, openDrawerBusy, onCloseShift, onCloseRegisterSession, onOpenTables, onOpenPendingTakeaways, pendingTakeawaysCount, onCashMovement]);

  useEffect(() => {
    if (!menuOpen || Platform.OS !== 'web' || typeof document === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setMenuOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [menuOpen]);

  useEffect(() => {
    if (!cartPulse) return;
    Animated.sequence([
      Animated.spring(cartScale, { toValue: 1.12, friction: 4, tension: 200, useNativeDriver: true }),
      Animated.spring(cartScale, { toValue: 1, friction: 5, tension: 160, useNativeDriver: true }),
    ]).start();
  }, [cartPulse, cartScale]);

  const isUuidLike = (val?: string | null) =>
    Boolean(val && /^[0-9a-f]{8}-[0-9a-f-]{12,}$/i.test(val.trim()));

  const formattedRegLabel =
    registerLabel && !isUuidLike(registerLabel) ? registerLabel.trim() : null;

  const formattedSessionLabel =
    sessionLabel && !isUuidLike(sessionLabel)
      ? sessionLabel.trim()
      : sessionLabel
        ? L('جلسة نشطة', 'Session active', 'Session active')
        : null;

  const compactSyncedLabel = useMemo(() => {
    if (!lastSyncedLabel) return null;
    if (width >= 560) return `${L('مزامنة', 'Sync', 'Sync')} ${lastSyncedLabel}`;
    const timeMatch = lastSyncedLabel.match(/(\d{1,2}:\d{2}\s*(?:ص|م|AM|PM)?)/i);
    return timeMatch
      ? `${L('مزامنة', 'Sync', 'Sync')} ${timeMatch[1]}`
      : null;
  }, [L, lastSyncedLabel, width]);

  if (immersive) return null;

  const operatorLabel = [
    cashierName,
    formattedRegLabel ? `${L('صندوق', 'Reg', 'Caisse')} ${formattedRegLabel}` : null,
    formattedSessionLabel,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <View style={bar.bar}>
      <View style={styles.mainRow}>
        {onExit ? (
          <Pressable onPress={onExit} style={styles.exitBtn} accessibilityRole="button" accessibilityLabel={L('خروج', 'Exit', 'Quitter')}>
            <AppIcon name={backArrowIcon()} size={19} color={c.surfaceHeaderFg} />
          </Pressable>
        ) : null}

        <View style={styles.branchSlot}>
          <BranchSwitcher density={wideBar ? 'pill' : 'icon'} />
        </View>

        <View style={styles.identity}>
          {wideBar ? (
            <Text style={bar.branchName} numberOfLines={1}>
              {L('نقطة البيع', 'Point of Sale', 'Point de vente')}
            </Text>
          ) : (
            <>
              <Text style={styles.eyebrow} numberOfLines={1}>
                {L('نقطة البيع', 'Point of Sale', 'Point de vente')}
              </Text>
              <Text style={bar.branchName} numberOfLines={1}>
                {branchName?.trim() || L('بدون فرع', 'No branch', 'Aucune succursale')}
              </Text>
            </>
          )}
        </View>

        {wideBar ? (
          <View style={styles.chips}>
            <PosShiftChip active={hasShift} label={shiftLabel} />
            <PosOnlineChip compact />
          </View>
        ) : null}

        <HeaderEndTools
          onNavigate={navigate}
          compact
          pillIcons
          showLabels={false}
          showSeparators={false}
          include={
            width < 1100
              ? {
                  search: false,
                  sync: false,
                  fullscreen: false,
                  language: false,
                  theme: false,
                  user: false,
                  notifications: true,
                }
              : {
                  search: false,
                  sync: false,
                  notifications: true,
                }
          }
        />

        {menuActions.length > 0 ? (
          <Pressable
            onPress={() => setMenuOpen(true)}
            style={styles.menuBtn}
            accessibilityLabel={L('إجراءات الوردية', 'Shift actions', 'Actions du service')}
          >
            <AppIcon name="more-vert" size={19} color={c.surfaceHeaderFg} weight="bold" />
          </Pressable>
        ) : null}
      </View>

      {splitStatusRow || operatorLabel || compactSyncedLabel ? (
        <View style={styles.telemetryStrip}>
          {splitStatusRow ? (
            <View style={styles.chips}>
              <PosShiftChip active={hasShift} label={shiftLabel} />
              <PosOnlineChip compact />
            </View>
          ) : null}

          {operatorLabel || compactSyncedLabel ? (
            <View style={styles.telemetryMetaRow}>
              {operatorLabel ? (
                <View style={styles.telemetryItem}>
                  <AppIcon name="person-outline" size={13} color={c.surfaceNavyAccent} />
                  <Text style={styles.telemetryText} numberOfLines={1}>
                    {operatorLabel}
                  </Text>
                </View>
              ) : null}
              {compactSyncedLabel ? (
                <View style={styles.telemetryItem}>
                  <AppIcon name="schedule" size={13} color={c.surfaceNavyAccent} />
                  <Text style={styles.telemetrySyncText} numberOfLines={1}>
                    {compactSyncedLabel}
                  </Text>
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
      ) : null}

      {showMobileTabs ? (
        <View style={styles.segment}>
          <Pressable
            onPress={() => onMobileTabChange('catalog')}
            style={[styles.segmentItem, mobileTab === 'catalog' && styles.segmentItemActive]}
          >
            <AppIcon name="grid-view" size={17} color={mobileTab === 'catalog' ? c.primaryForeground : c.surfaceHeaderMuted} weight={mobileTab === 'catalog' ? 'fill' : 'regular'} />
            <Text style={[styles.segmentLabel, mobileTab === 'catalog' && styles.segmentLabelActive]}>{L('الكتالوج', 'Catalog', 'Catalogue')}</Text>
          </Pressable>

          <Pressable
            onPress={() => onMobileTabChange('cart')}
            style={[styles.segmentItem, mobileTab === 'cart' && styles.segmentItemActive]}
          >
            <Animated.View style={[styles.cartTabInner, { transform: [{ scale: cartScale }] }]}>
              <AppIcon name="shopping-cart" size={17} color={mobileTab === 'cart' ? c.primaryForeground : c.surfaceHeaderMuted} weight={mobileTab === 'cart' ? 'fill' : 'regular'} />
              <Text style={[styles.segmentLabel, mobileTab === 'cart' && styles.segmentLabelActive]}>{L('السلة', 'Cart', 'Panier')}</Text>
              {cartCount > 0 ? (
                <View style={[styles.cartBadge, mobileTab === 'cart' && styles.cartBadgeOnActive]}>
                  <Text numeric style={[styles.cartBadgeText, mobileTab === 'cart' && styles.cartBadgeTextOnActive]}>{cartCount > 99 ? '99+' : cartCount}</Text>
                </View>
              ) : null}
            </Animated.View>
          </Pressable>
        </View>
      ) : null}

      <Modal visible={menuOpen} transparent animationType="none" onRequestClose={() => setMenuOpen(false)}>
        <Pressable style={styles.menuBackdrop} onPress={() => setMenuOpen(false)}>
          <View style={[styles.menuSheet, rtlDirection]}>
            <Text style={styles.menuTitle}>{L('إجراءات الوردية', 'Shift actions', 'Actions du service')}</Text>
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
    </View>
  );
}

function createStyles(c: AppColors) {
  const segmentShadow = Platform.select({
    ios: { shadowColor: c.shadow, shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.1, shadowRadius: 3 },
    android: { elevation: 2 },
    default: {},
  });

  return StyleSheet.create({
    mainRow: { ...flexRow, alignItems: 'center', gap: spacing.sm },
    branchSlot: { flexShrink: 0 },
    exitBtn: {
      width: 36,
      height: 36,
      borderRadius: radius.control,
      backgroundColor: c.surfaceHeaderControlBg,
      borderWidth: 1,
      borderColor: c.surfaceHeaderBorder,
      alignItems: 'center',
      justifyContent: 'center',
    },
    identity: { flex: 1, minWidth: 72, gap: 1 },
    eyebrow: {
      ...textStart,
      fontSize: typography.micro,
      fontFamily: fonts.bold,
      fontWeight: '700',
      color: c.surfaceNavyAccent,
    },
    chips: { ...flexRow, alignItems: 'center', gap: spacing.xs, flexShrink: 0 },
    telemetryStrip: {
      ...flexRow,
      flexWrap: 'wrap',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.xs,
      paddingHorizontal: spacing.sm,
      paddingVertical: 7,
      borderRadius: radius.lg,
      backgroundColor: c.surfaceNavy,
      borderWidth: 1,
      borderColor: c.surfaceNavyBorder,
    },
    telemetryMetaRow: {
      ...flexRow,
      flexWrap: 'wrap',
      flex: 1,
      minWidth: 160,
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    telemetryItem: {
      ...flexRow,
      alignItems: 'center',
      gap: 4,
      flexShrink: 1,
    },
    telemetryText: {
      ...textStart,
      fontSize: typography.tiny,
      fontFamily: fonts.medium,
      color: c.surfaceHeaderMuted,
      flexShrink: 1,
    },
    telemetrySyncText: {
      ...textStart,
      fontSize: typography.tiny,
      fontFamily: fonts.bold,
      color: c.surfaceHeaderFg,
    },
    segment: {
      ...flexRow,
      backgroundColor: c.surfaceNavy,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: c.surfaceNavyBorder,
      padding: 3,
      gap: 3,
      width: '100%',
      maxWidth: 500,
      alignSelf: 'center',
    },
    segmentItem: {
      flex: 1,
      ...flexRow,
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
      minHeight: 36,
      borderRadius: radius.md,
    },
    segmentItemActive: {
      backgroundColor: c.primary,
      borderWidth: 1,
      borderColor: c.primary,
      ...segmentShadow,
    },
    segmentLabel: {
      fontSize: typography.small,
      fontFamily: fonts.medium,
      fontWeight: '600',
      color: c.surfaceHeaderMuted,
    },
    segmentLabelActive: {
      color: c.primaryForeground,
      fontFamily: fonts.bold,
      fontWeight: '700',
    },
    cartTabInner: { ...flexRow, alignItems: 'center', gap: spacing.xs, position: 'relative' },
    cartBadge: {
      minWidth: 18,
      height: 18,
      paddingHorizontal: 4,
      borderRadius: radius.pill,
      backgroundColor: c.primary,
      alignItems: 'center',
      justifyContent: 'center',
      marginStart: -2,
    },
    cartBadgeOnActive: {
      backgroundColor: c.primaryForeground,
    },
    cartBadgeText: {
      fontSize: 10,
      fontFamily: fonts.bold,
      fontWeight: '700',
      color: c.primaryForeground,
      writingDirection: 'ltr',
    },
    cartBadgeTextOnActive: {
      color: c.primary,
    },
    menuBtn: {
      width: 36,
      height: 36,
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
      borderRadius: radius.xl,
      borderWidth: 1,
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
