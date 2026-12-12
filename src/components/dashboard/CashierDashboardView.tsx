import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppBadge, AppButton, AppIcon, SignatureCard } from '@/components/ui';
import { AppErrorState } from '@/components/feedback';
import { AttentionBand, FinancialValue } from '@/components/madar';
import { OpenShiftSheet } from '@/components/shifts/OpenShiftSheet';
import { CloseShiftSheet } from '@/components/shifts/CloseShiftSheet';
import { DashboardHero } from './DashboardHero';
import { DashboardScopePill } from './DashboardScopePill';
import { DashboardSkeleton } from './DashboardSkeleton';
import { createDashboardStyles } from './dashboardStyles';
import { useColors } from '@/hooks/useColors';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import {
  captureBranchContextRequest,
  isBranchContextRequestCurrent,
  type BranchContextRequestSnapshot,
} from '@/services/session/generation';
import { shiftsAPI } from '@/api/shifts';
import { dateText } from '@/utils/format';
import { parseApiMoneyFirst } from '@/utils/parseMoney';
import { hasPermission } from '@/utils/permissions';
import { cashierMayCloseBranchShift } from '@/utils/branchShiftCloseVisibility';
import { extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import type { ActiveShift } from '@/types/api';
import type { ActiveShiftExtended } from '@/types/shifts';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { MainTabParamList } from '@/types/navigation';
import { SIDEBAR_FOOTER_BTN_BG } from '@/constants/sidebarLayout';
import { flexRow, textStart } from '@/constants/layout';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { Text } from '@/components/ui/AppText';
import { chevronForwardIcon } from '@/utils/rtl';

type Shell = {
  lastUpdatedLabel: string;
  isLoading?: boolean;
  onRefresh: () => void;
};

type Props = {
  shell: Shell;
  navigation: BottomTabNavigationProp<MainTabParamList>;
};

function numFromApi(v: string | number | null | undefined): number {
  return parseApiMoneyFirst(v) ?? 0;
}

function toExtendedShift(shift: ActiveShift): ActiveShiftExtended {
  return {
    id: shift.id,
    mode: shift.mode,
    shift_no: shift.shift_no,
    branch_id: shift.branch_id,
    vault_id: shift.vault_id,
    vault: shift.vault,
    opened_at: shift.opened_at,
    starting_cash: shift.starting_cash,
    expected_cash: shift.expected_cash,
    drawer_ledger_enabled: shift.drawer_ledger_enabled,
    accounting_model: shift.accounting_model,
    status: shift.status,
  };
}

export function CashierDashboardView({ shell, navigation }: Props) {
  const { t, i18n } = useTranslation();
  const c = useColors();
  const { width } = useWindowDimensions();
  const isWide = width >= 760;
  const ds = useMemo(() => createDashboardStyles(c), [c]);
  const user = useAuthStore((s) => s.user);
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const branchLoading = useBranchStore((s) => s.loading);
  const branchContextReady = useBranchStore((s) => s.contextReady);
  const branchContextError = useBranchStore((s) => s.contextError);
  const branchId = activeBranch?.id ?? null;
  const branchUsable = Boolean(branchId && branchContextReady && !branchLoading);

  const langPrefix = (i18n.resolvedLanguage ?? i18n.language ?? 'ar').slice(0, 2);
  const L = (ar: string, en: string, fr: string) =>
    langPrefix === 'fr' ? fr : langPrefix === 'en' ? en : ar;

  const [myShift, setMyShift] = useState<ActiveShift | null>(null);
  const [shiftContext, setShiftContext] = useState<BranchContextRequestSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [openSheet, setOpenSheet] = useState(false);
  const [closeSheet, setCloseSheet] = useState(false);
  const [openSheetContext, setOpenSheetContext] = useState<BranchContextRequestSnapshot | null>(null);
  const [closeSheetContext, setCloseSheetContext] = useState<BranchContextRequestSnapshot | null>(null);
  const shiftRequestEpoch = useRef(0);

  const userRoleNames = useMemo(
    () =>
      (user?.roles ?? []).map((r) =>
        String(typeof r === 'string' ? r : (r as { name?: string })?.name ?? '').toLowerCase(),
      ),
    [user?.roles],
  );

  const canReadCurrentShift = hasPermission(user, [
    'open_shift',
    'close_shift',
    'manage_shifts',
    'process_sales',
    'access_admin_routes',
  ]);

  const heroTitle = L('لوحة الكاشير', 'Cashier Workspace', 'Espace Caissier');
  const heroSubtitle = L(
    'متابعة الوردية الحالية، رصيد الصندوق، والانتقال السريع لنقطة البيع وفواتير اليوم.',
    'Monitor your active shift, drawer balance, and launch Point of Sale.',
    'Suivez votre service actif, la caisse et lancez le point de vente.',
  );

  const canOpenShift = hasPermission(user, 'open_shift');
  const canPos = hasPermission(user, 'process_sales') && branchUsable;
  const canSales = hasPermission(user, ['process_sales', 'void_receipt', 'manage_layaway']);
  const canDining = hasPermission(user, 'manage_dining');

  const visibleShift =
    branchUsable && shiftContext && isBranchContextRequestCurrent(shiftContext, branchId)
      ? myShift
      : null;
  const shiftReady = Boolean(
    branchUsable &&
      (!canReadCurrentShift || (shiftContext && isBranchContextRequestCurrent(shiftContext, branchId))),
  );
  const isAdmin = Boolean(user?.is_super_admin || hasPermission(user, 'access_admin_routes'));
  const canCloseShift =
    branchUsable &&
    hasPermission(user, 'close_shift') &&
    cashierMayCloseBranchShift({
      isCashier: Boolean(userRoleNames.includes('cashier')),
      registerMode:
        myShift?.mode ??
        String(
          (activeBranch?.settings as { register_mode?: string } | undefined)?.register_mode ??
            'legacy_shared_drawer',
        ),
      canManageShifts:
        hasPermission(user, 'manage_shifts') || hasPermission(user, 'access_admin_routes'),
    });

  const load = useCallback(async () => {
    if (branchLoading || !branchContextReady) return;
    const requestEpoch = ++shiftRequestEpoch.current;
    const requestContext = captureBranchContextRequest(branchId);
    if (!branchId || !canReadCurrentShift) {
      setMyShift(null);
      setShiftContext(requestContext);
      setLoadError(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);
    try {
      const cur = await shiftsAPI.current(branchId);
      if (
        requestEpoch !== shiftRequestEpoch.current ||
        !isBranchContextRequestCurrent(requestContext, useBranchStore.getState().activeBranch?.id ?? null)
      )
        return;
      const shift = extractData<ActiveShift | null>(cur) ?? null;
      setMyShift(shift);
      setShiftContext(requestContext);
    } catch (err) {
      if (
        requestEpoch === shiftRequestEpoch.current &&
        isBranchContextRequestCurrent(requestContext, useBranchStore.getState().activeBranch?.id ?? null)
      ) {
        setLoadError(normalizeApiError(err).message);
        setMyShift(null);
        setShiftContext(null);
      }
    } finally {
      if (
        requestEpoch === shiftRequestEpoch.current &&
        isBranchContextRequestCurrent(requestContext, useBranchStore.getState().activeBranch?.id ?? null)
      )
        setLoading(false);
    }
  }, [branchId, branchContextReady, branchLoading, canReadCurrentShift]);

  useEffect(() => {
    if (branchLoading || !branchContextReady) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void load();
    });
    return () => {
      active = false;
    };
  }, [branchContextReady, branchLoading, load]);

  const handleRefresh = () => {
    shell.onRefresh();
    if (!branchLoading && branchContextReady) void load();
    else if (!branchLoading && user) void useBranchStore.getState().bootstrap(user);
  };

  const retryBranchContext = () => {
    if (user) void useBranchStore.getState().bootstrap(user);
  };

  const scopeBadges = (
    <>
      <DashboardScopePill
        variant="hero"
        label={branchUsable ? activeBranch?.name ?? '—' : L('جارٍ التحقق من الفرع', 'Checking branch', 'Vérification...')}
        dotColor={c.info}
      />
      {canReadCurrentShift ? (
        <DashboardScopePill
          variant="hero"
          label={visibleShift ? L('وردية مفتوحة', 'Shift Open', 'Service ouvert') : L('لا وردية', 'No Open Shift', 'Aucun service')}
          dotColor={visibleShift ? c.success : c.warning}
        />
      ) : null}
    </>
  );

  if (!branchLoading && !branchContextReady && user) {
    return (
      <View style={[ds.page, styles.fullWidth]}>
        <DashboardHero
          title={heroTitle}
          subtitle={heroSubtitle}
          scopeBadges={scopeBadges}
          lastUpdatedLabel={shell.lastUpdatedLabel}
          isLoading={false}
          onRefresh={handleRefresh}
        />
        <AppErrorState
          message={branchContextError ?? t('No branches available')}
          onRetry={retryBranchContext}
        />
      </View>
    );
  }

  if ((loading || branchLoading || !branchContextReady || (branchUsable && !shiftReady)) && !visibleShift && !loadError) {
    return (
      <View style={[ds.page, styles.fullWidth]}>
        <DashboardHero
          title={heroTitle}
          subtitle={heroSubtitle}
          scopeBadges={scopeBadges}
          lastUpdatedLabel={shell.lastUpdatedLabel}
          isLoading
          onRefresh={handleRefresh}
        />
        <DashboardSkeleton variant="cashier" />
      </View>
    );
  }

  const quickTiles: {
    id: string;
    title: string;
    subtitle: string;
    icon: 'point-of-sale' | 'receipt' | 'table-restaurant' | 'schedule';
    toneBg: string;
    toneBorder: string;
    toneIcon: string;
    onPress: () => void;
  }[] = [
    ...(canPos && shiftReady
      ? [
          {
            id: 'pos',
            title: L('فتح نقطة البيع', 'Open Point of Sale', 'Ouvrir la caisse'),
            subtitle: L('إصدار فواتير سريعة، طاولات، وتيك أواي', 'Fast checkout, dine-in & takeaway', 'Encaissement rapide'),
            icon: 'point-of-sale' as const,
            toneBg: c.softPrimary,
            toneBorder: c.softPrimaryBorder,
            toneIcon: c.accent,
            onPress: () => navigation.navigate('POSTab'),
          },
        ]
      : []),
    ...(canSales
      ? [
          {
            id: 'sales',
            title: L('سجل المبيعات والمرتجعات', 'Sales & Refunds', 'Ventes & retours'),
            subtitle: L('مراجعة فواتير الفرع وطباعة الإيصالات', 'Inspect branch invoices & receipts', 'Factures et reçus'),
            icon: 'receipt' as const,
            toneBg: c.softSuccess,
            toneBorder: c.softSuccessBorder,
            toneIcon: c.success,
            onPress: () => navigation.navigate('SalesTab'),
          },
        ]
      : []),
    ...(canDining
      ? [
          {
            id: 'dining',
            title: L('الصالة والطاولات', 'Dining Floor & Tables', 'Salle & tables'),
            subtitle: L('متابعة حالة الطاولات وطلبات النادل', 'Active tables & waiter orders', 'Tables actives'),
            icon: 'table-restaurant' as const,
            toneBg: c.softWarning,
            toneBorder: c.softWarningBorder,
            toneIcon: c.warning,
            onPress: () => navigation.navigate('MoreTab', { screen: 'Dining' }),
          },
        ]
      : []),
    {
      id: 'shifts',
      title: L('إدارة الورديات', 'Shift Management', 'Gestion des services'),
      subtitle: L('تفاصيل الصندوق وحركات النقد والمطابقة', 'Drawer movements & reconciliation', 'Mouvements de caisse'),
      icon: 'schedule' as const,
      toneBg: c.softInfo,
      toneBorder: c.softInfoBorder,
      toneIcon: c.info,
      onPress: () => navigation.navigate('MoreTab', { screen: 'ShiftManagement' }),
    },
  ];

  return (
    <View style={[ds.page, styles.fullWidth]}>
      <DashboardHero
        eyebrow={activeBranch?.name ?? L('مساحة الكاشير', 'Cashier Desk', 'Poste caissier')}
        title={heroTitle}
        subtitle={heroSubtitle}
        scopeBadges={scopeBadges}
        lastUpdatedLabel={shell.lastUpdatedLabel}
        isLoading={loading || shell.isLoading}
        onRefresh={handleRefresh}
      />

      {loadError ? <AppErrorState message={loadError} onRetry={() => void load()} /> : null}

      {canReadCurrentShift && !loading && shiftReady && branchUsable && !visibleShift && !loadError ? (
        <AttentionBand
          items={[
            {
              id: 'need-shift',
              title: L('لا توجد وردية مفتوحة', 'No Active Shift Open', 'Aucun service ouvert'),
              detail: canOpenShift
                ? L(
                    'افتح وردية لتفعيل نقطة البيع ومتابعة الصندوق.',
                    'Open a shift to activate Point of Sale and drawer tracking.',
                    'Ouvrez un service pour activer le point de vente.',
                  )
                : L(
                    'ليس لديك صلاحية فتح وردية. راجع المشرف.',
                    'You do not have permission to open a shift. Contact your manager.',
                    'Contactez votre responsable pour ouvrir un service.',
                  ),
              tone: 'warning',
              onPress:
                branchUsable && shiftReady && canOpenShift
                  ? () => {
                      setOpenSheetContext(captureBranchContextRequest(branchId));
                      setOpenSheet(true);
                    }
                  : undefined,
            },
          ]}
        />
      ) : null}

      {visibleShift ? (
        <SignatureCard
          eyebrow={activeBranch?.name ?? L('الفرع النشط', 'Active Branch', 'Succursale active')}
          title={`${L('الوردية الحالية', 'Active Shift', 'Service actif')} ${visibleShift.shift_no != null ? `#${visibleShift.shift_no}` : ''}`}
          subtitle={[
            visibleShift.vault?.name ?? L('الخزينة الرئيسية', 'Main Vault', 'Caisse principale'),
            visibleShift.opened_at
              ? `${L('افتتحت', 'Opened', 'Ouvert')} ${dateText(visibleShift.opened_at)}`
              : null,
          ]
            .filter(Boolean)
            .join(' · ')}
          headerRight={<AppBadge label={L('نشطة', 'Open', 'Ouvert')} tone="success" solid />}
          footer={
            <View style={styles.cardActionsFooter}>
              {canPos && shiftReady ? (
                <AppButton
                  title={L('فتح نقطة البيع', 'Open Point of Sale', 'Ouvrir la caisse')}
                  variant="accent"
                  leftIcon="point-of-sale"
                  onPress={() => navigation.navigate('POSTab')}
                />
              ) : null}
              <AppButton
                title={L('تفاصيل الوردية', 'Shift details', 'Détails du service')}
                variant="secondary"
                leftIcon="schedule"
                onPress={() => navigation.navigate('MoreTab', { screen: 'ShiftManagement' })}
              />
              {canCloseShift ? (
                <AppButton
                  title={L('إغلاق الوردية', 'Close shift', 'Fermer le service')}
                  variant="danger"
                  leftIcon="logout"
                  onPress={() => {
                    setCloseSheetContext(captureBranchContextRequest(branchId));
                    setCloseSheet(true);
                  }}
                />
              ) : null}
            </View>
          }
        >
          <View style={styles.shiftMetricsGrid}>
            <View
              style={[
                styles.shiftStatTile,
                { borderColor: c.surfaceSignatureBorder, backgroundColor: SIDEBAR_FOOTER_BTN_BG },
              ]}
            >
              <Text style={[styles.shiftStatLabel, { color: c.surfaceSignatureMuted }]}>
                {L('رصيد الافتتاح', 'Opening Cash', 'Fond de caisse')}
              </Text>
              <FinancialValue
                amount={numFromApi(visibleShift.starting_cash)}
                currency="ج.م"
                level="large"
                inverse
                align="start"
              />
            </View>

            <View
              style={[
                styles.shiftStatTile,
                { borderColor: c.surfaceSignatureBorder, backgroundColor: SIDEBAR_FOOTER_BTN_BG },
              ]}
            >
              <Text style={[styles.shiftStatLabel, { color: c.surfaceSignatureMuted }]}>
                {L('النقد المتوقع بالدرج', 'Expected Drawer Cash', 'Espèces attendues')}
              </Text>
              <FinancialValue
                amount={numFromApi(visibleShift.expected_cash ?? visibleShift.starting_cash)}
                currency="ج.م"
                level="large"
                inverse
                align="start"
              />
            </View>

            <View
              style={[
                styles.shiftStatTile,
                { borderColor: c.surfaceSignatureBorder, backgroundColor: SIDEBAR_FOOTER_BTN_BG },
              ]}
            >
              <Text style={[styles.shiftStatLabel, { color: c.surfaceSignatureMuted }]}>
                {L('الصندوق المرتبط', 'Assigned Vault', 'Caisse associée')}
              </Text>
              <Text style={[styles.shiftVaultName, { color: c.surfaceSignatureFg }]} numberOfLines={1}>
                {visibleShift.vault?.name ?? L('درج نقطة البيع', 'POS Cash Drawer', 'Tiroir-caisse')}
              </Text>
            </View>
          </View>
        </SignatureCard>
      ) : branchUsable && shiftReady && canOpenShift ? (
        <View style={[styles.noShiftActionCard, { backgroundColor: c.surface, borderColor: c.borderSubtle }]}>
          <AppButton
            title={L('فتح وردية جديدة الآن', 'Open New Shift Now', 'Ouvrir un nouveau service')}
            variant="primary"
            size="lg"
            leftIcon="schedule"
            onPress={() => {
              setOpenSheetContext(captureBranchContextRequest(branchId));
              setOpenSheet(true);
            }}
          />
        </View>
      ) : null}

      {/* Cashier Primary Operational Tiles */}
      <View style={styles.tilesGrid}>
        {quickTiles.map((tile) => (
          <Pressable
            key={tile.id}
            onPress={tile.onPress}
            accessibilityRole="button"
            accessibilityLabel={tile.title}
            style={({ pressed }) => [
              styles.opTile,
              isWide ? styles.opTileHalf : styles.opTileFull,
              {
                backgroundColor: pressed ? c.softPrimary : c.surface,
                borderColor: pressed ? c.softPrimaryBorder : c.borderSubtle,
              },
            ]}
          >
            <View
              style={[
                styles.opTileIcon,
                { backgroundColor: tile.toneBg, borderColor: tile.toneBorder },
              ]}
            >
              <AppIcon name={tile.icon} size={20} color={tile.toneIcon} weight="duotone" />
            </View>
            <View style={styles.opTileCopy}>
              <Text style={[styles.opTileTitle, { color: c.text }]} numberOfLines={1}>
                {tile.title}
              </Text>
              <Text style={[styles.opTileSub, { color: c.textMuted }]} numberOfLines={1}>
                {tile.subtitle}
              </Text>
            </View>
            <AppIcon name={chevronForwardIcon()} size={16} color={c.textCaption} />
          </Pressable>
        ))}
      </View>

      <OpenShiftSheet
        visible={
          openSheet &&
          Boolean(openSheetContext) &&
          isBranchContextRequestCurrent(openSheetContext!, branchId)
        }
        branchId={branchId}
        onClose={() => {
          setOpenSheet(false);
          setOpenSheetContext(null);
        }}
        onSuccess={() => {
          setOpenSheet(false);
          setOpenSheetContext(null);
          void load();
        }}
      />

      {canCloseShift ? (
        <CloseShiftSheet
          visible={
            closeSheet &&
            Boolean(closeSheetContext) &&
            isBranchContextRequestCurrent(closeSheetContext!, branchId)
          }
          shift={visibleShift ? toExtendedShift(visibleShift) : null}
          isAdmin={isAdmin}
          onClose={() => {
            setCloseSheet(false);
            setCloseSheetContext(null);
          }}
          onSuccess={() => {
            setCloseSheet(false);
            setCloseSheetContext(null);
            void load();
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fullWidth: {
    width: '100%',
  },
  shiftMetricsGrid: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.md,
    marginTop: spacing.xs,
  },
  shiftStatTile: {
    flexGrow: 1,
    flexBasis: '30%',
    minWidth: 160,
    borderRadius: radius.lg,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 4,
    gap: 4,
  },
  shiftStatLabel: {
    ...textStart,
    fontSize: typography.caption,
    fontFamily: fonts.medium,
  },
  shiftVaultName: {
    ...textStart,
    fontSize: typography.cardTitle,
    fontFamily: fonts.bold,
    marginTop: 2,
  },
  cardActionsFooter: {
    ...flexRow,
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
  },
  noShiftActionCard: {
    borderRadius: radius.xxl,
    borderWidth: 1,
    padding: spacing.lg,
    alignItems: 'flex-start',
  },
  tilesGrid: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.md,
    width: '100%',
  },
  opTile: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md + 2,
    borderRadius: radius.xl,
    borderWidth: 1,
  },
  opTileHalf: {
    flexGrow: 1,
    flexBasis: '48%',
    minWidth: 280,
  },
  opTileFull: {
    width: '100%',
    flexBasis: '100%',
  },
  opTileIcon: {
    width: 42,
    height: 42,
    borderRadius: radius.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  opTileCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  opTileTitle: {
    ...textStart,
    fontSize: 14,
    fontFamily: fonts.bold,
  },
  opTileSub: {
    ...textStart,
    fontSize: typography.caption,
    fontFamily: fonts.regular,
  },
});
