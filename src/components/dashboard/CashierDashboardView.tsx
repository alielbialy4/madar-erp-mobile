import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppBadge, SignatureCard } from '@/components/ui';
import { AppErrorState } from '@/components/feedback';
import { AttentionBand, FinancialValue, MadarSection, MetricBlock, QuickActionBar } from '@/components/madar';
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
import { money } from '@/utils/format';
import { parseApiMoneyFirst } from '@/utils/parseMoney';
import { hasPermission } from '@/utils/permissions';
import { cashierMayCloseBranchShift } from '@/utils/branchShiftCloseVisibility';
import { extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import type { ActiveShift } from '@/types/api';
import type { ActiveShiftExtended } from '@/types/shifts';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { MainTabParamList } from '@/types/navigation';
import { spacing } from '@/constants/spacing';
import { Text } from '@/components/ui/AppText';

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
  const { t } = useTranslation();
  const c = useColors();
  const ds = useMemo(() => createDashboardStyles(c), [c]);
  const user = useAuthStore((s) => s.user);
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const branchLoading = useBranchStore((s) => s.loading);
  const branchContextReady = useBranchStore((s) => s.contextReady);
  const branchContextError = useBranchStore((s) => s.contextError);
  const branchId = activeBranch?.id ?? null;
  const branchUsable = Boolean(branchId && branchContextReady && !branchLoading);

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
  const isWaiterOnly =
    userRoleNames.includes('waiter') &&
    !userRoleNames.some((r) => ['owner', 'branch_manager', 'manager', 'cashier'].includes(r));
  const isKitchenOnly =
    (userRoleNames.includes('kitchen') || userRoleNames.includes('kitchen_user')) &&
    !userRoleNames.some((r) => ['owner', 'branch_manager', 'manager', 'cashier', 'waiter'].includes(r));
  const canReadCurrentShift =
    !isKitchenOnly &&
    !isWaiterOnly &&
    hasPermission(user, ['open_shift', 'close_shift', 'manage_shifts', 'process_sales', 'access_admin_routes']);

  const heroTitle = isKitchenOnly ? 'لوحة المطبخ' : isWaiterOnly ? 'لوحة النادل' : 'لوحة الكاشير';
  const heroSubtitle = isKitchenOnly
    ? 'متابعة طلبات المطبخ النشطة وتحديث حالات التحضير والتقديم.'
    : isWaiterOnly
      ? 'إدارة طلبات الصالة والطاولات وإرسال التذاكر للمطبخ.'
      : 'إدارة الوردية الحالية ومؤشرات نقطة البيع.';

  const canOpenShift = !isWaiterOnly && !isKitchenOnly && hasPermission(user, 'open_shift');
  const canPos = !isWaiterOnly && !isKitchenOnly && hasPermission(user, 'process_sales') && branchUsable;
  const visibleShift = branchUsable && shiftContext && isBranchContextRequestCurrent(shiftContext, branchId)
    ? myShift
    : null;
  const shiftReady = Boolean(
    branchUsable &&
      (!canReadCurrentShift || (shiftContext && isBranchContextRequestCurrent(shiftContext, branchId))),
  );
  const isAdmin = Boolean(user?.is_super_admin || hasPermission(user, 'access_admin_routes'));
  const canCloseShift =
    !isWaiterOnly &&
    !isKitchenOnly &&
    branchUsable &&
    hasPermission(user, 'close_shift') &&
    cashierMayCloseBranchShift({
      isCashier: Boolean(userRoleNames.includes('cashier')),
      registerMode:
        myShift?.mode ??
        String((activeBranch?.settings as { register_mode?: string } | undefined)?.register_mode ?? 'legacy_shared_drawer'),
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
      ) return;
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
      ) setLoading(false);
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
        label={branchUsable ? activeBranch?.name ?? '—' : 'جارٍ التحقق من الفرع'}
        dotColor={c.info}
      />
      {canReadCurrentShift ? (
        <DashboardScopePill
          variant="hero"
          label={visibleShift ? 'وردية مفتوحة' : 'لا وردية'}
          dotColor={visibleShift ? c.success : c.warning}
        />
      ) : null}
    </>
  );

  if (!branchLoading && !branchContextReady && user) {
    return (
      <View style={ds.page}>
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
      <View style={ds.page}>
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

  const actions = [
    isKitchenOnly
      ? {
          id: 'kitchen',
          label: 'شاشة المطبخ (KDS)',
          icon: 'storefront' as const,
          onPress: () => navigation.navigate('MoreTab', { screen: 'Kitchen' } as never),
          tone: 'accent' as const,
        }
      : null,
    isWaiterOnly
      ? {
          id: 'waiter',
          label: 'وضع النادل (الطاولات)',
          icon: 'storefront' as const,
          onPress: () => navigation.navigate('MoreTab', { screen: 'WaiterPos' } as never),
          tone: 'accent' as const,
        }
      : null,
    canPos && shiftReady
      ? {
          id: 'pos',
          label: 'نقطة البيع',
          icon: 'storefront' as const,
          onPress: () => navigation.navigate('POSTab'),
          tone: 'accent' as const,
        }
      : null,
    branchUsable && shiftReady && canOpenShift && !visibleShift
      ? {
          id: 'open-shift',
          label: 'فتح وردية',
          icon: 'clock' as const,
          onPress: () => {
            setOpenSheetContext(captureBranchContextRequest(branchId));
            setOpenSheet(true);
          },
        }
      : null,
    canCloseShift && visibleShift
      ? {
          id: 'close-shift',
          label: 'إغلاق الوردية',
          icon: 'logout' as const,
          onPress: () => {
            setCloseSheetContext(captureBranchContextRequest(branchId));
            setCloseSheet(true);
          },
          tone: 'danger' as const,
        }
      : null,
  ].filter(Boolean) as {
    id: string;
    label: string;
    icon?: 'storefront' | 'clock' | 'logout';
    onPress: () => void;
    tone?: 'default' | 'danger' | 'accent';
  }[];

  return (
    <View style={ds.page}>
      <DashboardHero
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
              title: 'لا توجد وردية مفتوحة',
              detail: canOpenShift
                ? 'افتح وردية لتفعيل نقطة البيع ومتابعة الصندوق.'
                : 'ليس لديك صلاحية فتح وردية. راجع المشرف.',
              tone: 'warning',
              onPress: branchUsable && shiftReady && canOpenShift ? () => {
                setOpenSheetContext(captureBranchContextRequest(branchId));
                setOpenSheet(true);
              } : undefined,
            },
          ]}
        />
      ) : null}

      {visibleShift ? (
        <MadarSection title="وردية نشطة">
          <SignatureCard
            eyebrow={activeBranch?.name ?? 'الفرع النشط'}
            title={`وردية نشطة • ${visibleShift.shift_no ?? '—'}`}
            subtitle={
              `${visibleShift.vault?.name ?? 'خزينة'}${
                visibleShift.opened_at
                  ? ` · افتتحت ${new Date(visibleShift.opened_at).toLocaleString('ar-EG-u-nu-latn')}`
                  : ''
              }`
            }
            headerRight={<AppBadge label="مفتوحة" tone="success" solid />}
          >
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.lg, alignItems: 'flex-end', marginTop: spacing.xs }}>
              <View style={{ gap: 2 }}>
                <Text style={{ color: c.surfaceSignatureMuted, fontSize: 12 }}>رصيد الافتتاح</Text>
                <FinancialValue
                  amount={numFromApi(visibleShift.starting_cash)}
                  currency="ج.م"
                  level="hero"
                  inverse
                  align="start"
                  style={{ marginTop: 2 }}
                />
              </View>
              {visibleShift.expected_cash != null ? (
                <View style={{ gap: 2 }}>
                  <Text style={{ color: c.surfaceSignatureMuted, fontSize: 12 }}>النقد المتوقع بالدرج</Text>
                  <FinancialValue
                    amount={numFromApi(visibleShift.expected_cash)}
                    currency="ج.م"
                    level="large"
                    inverse
                    align="start"
                  />
                </View>
              ) : null}
            </View>
          </SignatureCard>
        </MadarSection>
      ) : null}

      <QuickActionBar actions={actions} />

      <OpenShiftSheet
        visible={openSheet && Boolean(openSheetContext) && isBranchContextRequestCurrent(openSheetContext!, branchId)}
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
        visible={closeSheet && Boolean(closeSheetContext) && isBranchContextRequestCurrent(closeSheetContext!, branchId)}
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
