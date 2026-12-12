import React, { useCallback, useEffect, useMemo, useState, type ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { flexRow, textStart } from '@/constants/layout';
import { AppText as Text } from '@/components/ui/AppText';
import { shiftsAPI } from '@/api/shifts';
import { useBranchStore } from '@/store/branchStore';
import { AppScreen, ModuleHeader } from '@/components/layout';
import { AppBadge, AppButton, AppChip, AppIcon, AppSectionHeader } from '@/components/ui';
import { FinancialRow, MadarSurface, MetricBlock, QuickActionBar } from '@/components/madar';
import { AppEmptyState, AppErrorState, AppLoadingState, AppBanner } from '@/components/feedback';
import { CloseShiftSheet } from '@/components/shifts/CloseShiftSheet';
import { OpenShiftSheet } from '@/components/shifts/OpenShiftSheet';
import {
  ShiftFilterSheet,
  countActiveShiftFilters,
  createDefaultShiftFilters,
  type ShiftListFilters,
} from '@/components/shifts/ShiftFilterSheet';
import { ShiftSummarySheet } from '@/components/shifts/ShiftSummarySheet';
import { extractArray, extractData, extractPagination } from '@/utils/data';
import { dateText, money, numberText } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import { formatShiftLabel } from '@/utils/shiftLabel';
import { parseApiMoneyFirst } from '@/utils/parseMoney';
import { dateDaysAgoLocal, todayLocalDateString } from '@/utils/dateLocal';
import { useColors } from '@/hooks/useColors';
import { usePermissions } from '@/hooks/usePermissions';
import { hasRole } from '@/utils/permissions';
import { cashierMayCloseBranchShift } from '@/utils/branchShiftCloseVisibility';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import type { ActiveShiftExtended, CurrentMeta, ShiftFilterUser, ShiftListRow } from '@/types/shifts';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { MoreStackParamList } from '@/types/navigation';

type ShiftScreenProps = NativeStackScreenProps<MoreStackParamList, 'ShiftManagement'>;

function shiftAccountabilitySubtitle(row: ShiftListRow): string {
  const parts: string[] = [
    row.branch?.name ?? '—',
    row.user?.name ?? String(row.user_id),
    row.mode === 'multi_register' ? 'أدراج متعددة' : 'درج مشترك',
  ];
  if (row.mode === 'multi_register') {
    if (row.register_count) parts.push(`${numberText(row.register_count)} أدراج`);
    if (row.session_count) parts.push(`${numberText(row.session_count)} جلسات`);
    if (row.open_session_count) parts.push(`${numberText(row.open_session_count)} مفتوحة`);
    const shortage = Number(row.total_shortage ?? 0);
    const overage = Number(row.total_overage ?? 0);
    if (Number.isFinite(shortage) && shortage > 0) parts.push(`عجز ${money(shortage)}`);
    if (Number.isFinite(overage) && overage > 0) parts.push(`زيادة ${money(overage)}`);
  }
  return parts.join('\u200F · \u200F');
}

export function ShiftScreen({ navigation }: ShiftScreenProps) {
  const c = useColors();
  const { can, user } = usePermissions();
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const viewMode = useBranchStore((s) => s.viewMode);
  const isGlobalView = viewMode === 'global';

  const defaultFiltersMemo = useMemo(() => createDefaultShiftFilters(), []);
  const [filters, setFilters] = useState<ShiftListFilters>(() => createDefaultShiftFilters());
  const activeFilterCount = useMemo(
    () => countActiveShiftFilters(filters, defaultFiltersMemo),
    [defaultFiltersMemo, filters],
  );
  const [filterOpen, setFilterOpen] = useState(false);
  const [filterUsers, setFilterUsers] = useState<ShiftFilterUser[]>([]);
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<ShiftListRow[]>([]);
  const [pagination, setPagination] = useState({ current_page: 1, last_page: 1 });
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  const [currentShift, setCurrentShift] = useState<ActiveShiftExtended | null>(null);
  const [currentMeta, setCurrentMeta] = useState<CurrentMeta | null>(null);
  const [currentLoading, setCurrentLoading] = useState(false);

  const [openSheet, setOpenSheet] = useState(false);
  const [closeSheet, setCloseSheet] = useState(false);
  const [summaryShiftId, setSummaryShiftId] = useState<string | null>(null);
  const [summaryBranchId, setSummaryBranchId] = useState<string | null>(null);

  const isAdmin = Boolean(user?.is_super_admin || can('access_admin_routes') || hasRole(user, ['admin']));
  const isCashier = !isAdmin && !can('manage_shifts') && hasRole(user, ['cashier', 'Cashier']);
  const canViewShiftsPage = can(['manage_shifts', 'open_shift', 'close_shift', 'process_sales', 'access_admin_routes']);
  const canOpen = can(['open_shift', 'manage_shifts', 'access_admin_routes', 'process_sales']);
  const canViewShiftSummary = isAdmin || can('manage_shifts') || !isCashier;
  const canRegisterManager = can([
    'view_register_session_reconciliation',
    'access_admin_routes',
  ]);
  const branches = useBranchStore((s) => s.branches);
  const currencyLabel =
    (activeBranch as { currency?: string } | null)?.currency ??
    ((user as unknown as { tenant?: { currency?: string } } | null)?.tenant?.currency) ??
    'ج.م';

  const effectiveBranchForCurrent = useMemo(() => {
    if (!isGlobalView && activeBranch?.id) return activeBranch.id;
    if (isGlobalView && filters.branch_id) return filters.branch_id;
    return activeBranch?.id ?? null;
  }, [isGlobalView, activeBranch?.id, filters.branch_id]);

  const listBranchId = useMemo(() => {
    if (isGlobalView && filters.branch_id) return filters.branch_id;
    return undefined;
  }, [isGlobalView, filters.branch_id]);

  const filterUsersBranchParam = useMemo(() => {
    if (isGlobalView) return listBranchId;
    return activeBranch?.id;
  }, [isGlobalView, listBranchId, activeBranch?.id]);

  const styles = useMemo(
    () =>
      StyleSheet.create({
        container: { maxWidth: 1160, width: '100%', alignSelf: 'center', gap: spacing.lg },
        subtitle: { color: c.textMuted, fontSize: typography.small, ...textStart },
        currentRow: { ...flexRow, flexWrap: 'wrap', gap: spacing.sm },
        currentItem: {
          flex: 1,
          minWidth: 180,
          gap: 4,
          padding: spacing.sm,
          borderRadius: radius.md,
          backgroundColor: c.surfaceMuted,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: c.borderSubtle,
        },
        currentLabel: { color: c.textMuted, fontSize: typography.tiny, ...textStart },
        currentValue: { color: c.text, fontWeight: '800', ...textStart },
        actions: { ...flexRow, flexWrap: 'wrap', gap: spacing.sm },
        historySection: { gap: spacing.sm },
        pager: { ...flexRow, justifyContent: 'space-between', alignItems: 'center', paddingTop: spacing.sm },
        pagerText: { color: c.textMuted, fontSize: typography.small },
      }),
    [c],
  );

  const loadFilterUsers = useCallback(async () => {
    try {
      const res = await shiftsAPI.filterUsers(
        filterUsersBranchParam ? { branch_id: filterUsersBranchParam } : undefined,
      );
      setFilterUsers(extractArray<ShiftFilterUser>(res));
    } catch {
      setFilterUsers([]);
    }
  }, [filterUsersBranchParam]);

  const loadList = useCallback(async () => {
    setListLoading(true);
    setListError(null);
    try {
      const userNum = parseInt(filters.user_id.trim(), 10);
      const [sortBy, sortDir] = (filters.sort_option || 'opened_at:desc').split(':') as [string, 'asc' | 'desc'];
      const res = await shiftsAPI.list({
        page,
        per_page: 20,
        from_date: filters.from_date,
        to_date: filters.to_date,
        status: filters.status === 'all' ? undefined : filters.status,
        branch_id: listBranchId,
        mode: filters.mode === 'all' ? undefined : filters.mode,
        has_variance: filters.has_variance || undefined,
        user_id: Number.isFinite(userNum) && userNum > 0 ? userNum : undefined,
        sort_by: sortBy || 'opened_at',
        sort_dir: sortDir || 'desc',
      });
      setRows(extractArray<ShiftListRow>(res));
      const pag = extractPagination(res);
      if (pag) {
        setPagination({
          current_page: pag.current_page ?? page,
          last_page: pag.last_page ?? 1,
        });
      }
    } catch (err) {
      setListError(normalizeApiError(err).message);
      setRows([]);
    } finally {
      setListLoading(false);
    }
  }, [page, filters, listBranchId]);

  const loadCurrent = useCallback(async () => {
    if (!effectiveBranchForCurrent) {
      setCurrentShift(null);
      setCurrentMeta(null);
      return;
    }
    setCurrentLoading(true);
    try {
      const res = await shiftsAPI.current(effectiveBranchForCurrent);
      const shift = extractData<ActiveShiftExtended | null>(res) ?? null;
      setCurrentShift(shift);
      setCurrentMeta((res as { meta?: CurrentMeta }).meta ?? null);
    } catch {
      setCurrentShift(null);
      setCurrentMeta(null);
    } finally {
      setCurrentLoading(false);
    }
  }, [effectiveBranchForCurrent, isGlobalView]);

  const refreshAll = useCallback(async () => {
    await Promise.all([loadList(), loadCurrent(), loadFilterUsers()]);
  }, [loadList, loadCurrent, loadFilterUsers]);

  useEffect(() => {
    void loadFilterUsers();
  }, [loadFilterUsers]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  useEffect(() => {
    void loadCurrent();
  }, [loadCurrent]);

  useFocusEffect(
    useCallback(() => {
      void refreshAll();
    }, [refreshAll]),
  );

  const openSummary = (row: ShiftListRow) => {
    if (!canViewShiftSummary) return;
    const rawBranch =
      row.branch_id ??
      row.branch?.id ??
      (filters.branch_id || null) ??
      (!isGlobalView ? activeBranch?.id : null) ??
      null;
    setSummaryShiftId(String(row.id));
    setSummaryBranchId(rawBranch != null ? String(rawBranch) : null);
  };

  const statusBadge = (status: string) => (
    <AppBadge label={status === 'open' ? 'مفتوحة' : 'مغلقة'} tone={status === 'open' ? 'success' : 'default'} />
  );

  const canCloseCurrent =
    currentShift &&
    cashierMayCloseBranchShift({
      isCashier,
      registerMode:
        currentShift.mode ??
        String((activeBranch?.settings as { register_mode?: string } | undefined)?.register_mode ?? 'legacy_shared_drawer'),
      canManageShifts: can(['manage_shifts', 'access_admin_routes']),
    }) &&
    (currentMeta?.can_close_shift !== false || can(['manage_shifts', 'access_admin_routes']));

  const vaultLedger =
    currentShift?.status === 'open'
      ? parseApiMoneyFirst(currentShift.vault?.balance, currentShift.vault)
      : null;
  const drawerExpected =
    currentShift?.status === 'open' ? parseApiMoneyFirst(currentShift.expected_cash) : null;

  if (!canViewShiftsPage) {
    return (
      <AppScreen title="الورديات" onBack={navigation.goBack}>
        <AppBanner tone="warning" message="تتطلب هذه الشاشة صلاحية إدارة الورديات." />
      </AppScreen>
    );
  }

  const currentQuickActions: ComponentProps<typeof QuickActionBar>['actions'] = currentShift ? [
    ...(canViewShiftSummary ? [{
      id: 'summary',
      label: 'ملخص الوردية',
      icon: 'assessment' as const,
      tone: 'accent' as const,
      onPress: () => {
        setSummaryShiftId(currentShift.id);
        setSummaryBranchId(currentShift.branch_id ?? currentShift.branch?.id ?? effectiveBranchForCurrent);
      },
    }] : []),
    ...(canRegisterManager ? [
      {
        id: 'registers',
        label: 'لوحة إدارة الأدراج',
        icon: 'point-of-sale' as const,
        onPress: () => navigation.navigate('RegisterManagerDashboard'),
      },
      {
        id: 'reconcile',
        label: 'مراجعة التسويات',
        icon: 'fact-check' as const,
        onPress: () => navigation.navigate('RegisterReconciliation'),
      },
    ] : []),
    ...(canCloseCurrent ? [{
      id: 'close',
      label: 'إغلاق الوردية',
      icon: 'lock' as const,
      tone: 'danger' as const,
      onPress: () => setCloseSheet(true),
    }] : []),
  ] : [];

  return (
    <AppScreen
      title="الورديات"
      noHeader
      refreshing={listLoading && !listError}
      onRefresh={() => void refreshAll()}
    >
      <View style={styles.container}>
        <ModuleHeader
          eyebrow="الرقابة النقدية"
          title="الورديات"
          subtitle="الحالة الحالية، النقد المتوقع، الإغلاق، وسجل الورديات."
          compact
          onBack={navigation.goBack}
          onRefresh={() => void refreshAll()}
          refreshing={listLoading || currentLoading}
          actions={
            <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs }}>
              {canOpen && !currentShift ? (
                <AppButton
                  title="فتح وردية"
                  leftIcon="add"
                  size="sm"
                  onPress={() => setOpenSheet(true)}
                />
              ) : null}
              <AppButton
                title={activeFilterCount > 0 ? `تصفية (${numberText(activeFilterCount)})` : 'تصفية'}
                leftIcon="filter-list"
                variant={activeFilterCount > 0 ? 'primary' : 'secondary'}
                size="sm"
                onPress={() => setFilterOpen(true)}
              />
              {activeFilterCount > 0 ? (
                <AppButton
                  title="إعادة تعيين"
                  leftIcon="refresh"
                  variant="ghost"
                  size="sm"
                  onPress={() => {
                    setFilters(createDefaultShiftFilters());
                    setPage(1);
                  }}
                />
              ) : null}
            </View>
          }
          stats={[
            { label: 'الحالة الحالية', value: currentShift ? 'مفتوحة' : 'لا توجد', tone: currentShift ? 'success' : 'warning' },
            { label: 'السجلات', value: rows.length },
            { label: 'الصفحة', value: `${pagination.current_page}/${pagination.last_page}` },
          ]}
        />

        <MadarSurface style={{ gap: spacing.md }}>
          <AppSectionHeader title="الوردية الحالية" />
          {currentLoading ? (
            <AppLoadingState />
          ) : !effectiveBranchForCurrent ? (
            <AppEmptyState title="اختر فرعاً" message="حدد فرعاً لعرض الوردية المفتوحة (من الفلاتر أو مبدّل الفرع)." />
          ) : currentShift ? (
            <>
              <View style={{ ...flexRow, alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
                <View style={{ ...flexRow, alignItems: 'center', gap: spacing.sm, flex: 1 }}>
                  <View
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: radius.md,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: c.softSuccess,
                      borderWidth: StyleSheet.hairlineWidth,
                      borderColor: c.softSuccessBorder,
                    }}
                  >
                    <AppIcon name="point-of-sale" size={20} color={c.success} />
                  </View>
                  <Text style={[styles.currentValue, { fontSize: typography.entityTitle, flex: 1 }]}>
                    {formatShiftLabel(currentShift, currentShift.id, currentShift.branch?.name)}
                  </Text>
                </View>
                {statusBadge(currentShift.status ?? 'open')}
              </View>
              <View style={styles.currentRow}>
                <MetricBlock
                  label="نقدية الافتتاح"
                  value={currentShift.starting_cash ?? 0}
                  currency={currencyLabel}
                  level="B"
                  style={{ flex: 1, minWidth: 165 }}
                />
                <MetricBlock
                  label="النقد المتوقع"
                  value={drawerExpected ?? currentShift.starting_cash ?? 0}
                  currency={currencyLabel}
                  level="B"
                  tone="positive"
                  style={{ flex: 1, minWidth: 165 }}
                />
                <MetricBlock
                  label="رصيد الخزنة"
                  value={vaultLedger ?? '—'}
                  currency={vaultLedger != null ? currencyLabel : undefined}
                  level="B"
                  tone="info"
                  style={{ flex: 1, minWidth: 165 }}
                />
              </View>
              <View style={styles.currentRow}>
                <View style={styles.currentItem}>
                  <Text style={styles.currentLabel}>الخزنة</Text>
                  <Text style={styles.currentValue}>{currentShift.vault?.name ?? (currentShift.mode === 'multi_register' ? 'أدراج متعددة' : '—')}</Text>
                </View>
                <View style={styles.currentItem}>
                  <Text style={styles.currentLabel}>وقت الافتتاح</Text>
                  <Text style={styles.currentValue}>{dateText(currentShift.opened_at)}</Text>
                </View>
              </View>
              {currentQuickActions.length > 0 ? <QuickActionBar actions={currentQuickActions} /> : null}
            </>
          ) : (
            <View style={{ gap: spacing.md }}>
              <AppEmptyState title="لا توجد وردية مفتوحة" message="افتح وردية جديدة للبدء." />
              {canOpen ? (
                <View style={{ alignSelf: 'flex-start' }}>
                  <AppButton title="فتح وردية" leftIcon="add" onPress={() => setOpenSheet(true)} />
                </View>
              ) : null}
              {canRegisterManager ? (
                <View style={styles.actions}>
                  <AppButton
                    title="لوحة إدارة الأدراج"
                    variant="secondary"
                    size="sm"
                    leftIcon="point-of-sale"
                    onPress={() => navigation.navigate('RegisterManagerDashboard')}
                  />
                  <AppButton
                    title="مراجعة التسويات"
                    variant="secondary"
                    size="sm"
                    leftIcon="fact-check"
                    onPress={() => navigation.navigate('RegisterReconciliation')}
                  />
                </View>
              ) : null}
            </View>
          )}
        </MadarSurface>

        <View style={styles.historySection}>
          <View style={{ ...flexRow, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
            <AppSectionHeader title="سجل الورديات" />
            <View style={{ ...flexRow, flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs }}>
              <AppChip
                label="الكل"
                active={filters.status === 'all' && !filters.has_variance}
                onPress={() => { setFilters((f) => ({ ...f, status: 'all', has_variance: false })); setPage(1); }}
              />
              <AppChip
                label="مفتوحة"
                active={filters.status === 'open'}
                onPress={() => { setFilters((f) => ({ ...f, status: f.status === 'open' ? 'all' : 'open' })); setPage(1); }}
              />
              <AppChip
                label="مغلقة"
                active={filters.status === 'closed'}
                onPress={() => { setFilters((f) => ({ ...f, status: f.status === 'closed' ? 'all' : 'closed' })); setPage(1); }}
              />
              <AppChip
                label="بها فروقات"
                active={filters.has_variance}
                onPress={() => { setFilters((f) => ({ ...f, has_variance: !f.has_variance })); setPage(1); }}
              />
            </View>
          </View>
          {listLoading ? <AppLoadingState /> : null}
          {listError ? <AppErrorState message={listError} onRetry={loadList} /> : null}
          {!listLoading && !listError && rows.length === 0 ? (
            <MadarSurface>
              <AppEmptyState title="لا توجد ورديات" message="غيّر الفترة أو الفلاتر." />
            </MadarSurface>
          ) : null}
          {!listLoading && !listError && rows.length ? (
            <MadarSurface padded={false}>
              {rows.map((row, idx) => {
                const isRowOpen = row.status === 'open';
                return (
                  <FinancialRow
                    key={row.id}
                    leading={(
                      <View
                        style={{
                          width: 38,
                          height: 38,
                          borderRadius: radius.md,
                          alignItems: 'center',
                          justifyContent: 'center',
                          backgroundColor: isRowOpen ? c.softSuccess : row.has_individual_variances ? c.softWarning : c.surfaceMuted,
                          borderWidth: StyleSheet.hairlineWidth,
                          borderColor: isRowOpen ? c.softSuccessBorder : row.has_individual_variances ? c.softWarningBorder : c.borderSubtle,
                        }}
                      >
                        <AppIcon
                          name={row.mode === 'multi_register' ? 'view-module' : 'point-of-sale'}
                          size={18}
                          color={isRowOpen ? c.success : row.has_individual_variances ? c.warning : c.textMuted}
                        />
                      </View>
                    )}
                    primary={formatShiftLabel(row, row.id, row.branch?.name)}
                    secondary={shiftAccountabilitySubtitle(row)}
                    meta={dateText(row.opened_at)}
                    amount={Number(row.drawer_balance ?? row.starting_cash ?? 0)}
                    currency={currencyLabel}
                    showDivider={idx < rows.length - 1}
                    status={
                      row.has_individual_variances ? (
                        <View style={{ ...flexRow, gap: spacing.xs }}>
                          <AppBadge label="فروقات فردية" tone="warning" />
                          {statusBadge(row.status)}
                        </View>
                      ) : (
                        statusBadge(row.status)
                      )
                    }
                    onPress={canViewShiftSummary ? () => openSummary(row) : undefined}
                  />
                );
              })}
            </MadarSurface>
          ) : null}

          {pagination.last_page > 1 ? (
            <View style={styles.pager}>
              <Text style={styles.pagerText}>
                صفحة {pagination.current_page} من {pagination.last_page}
              </Text>
              <View style={{ ...flexRow, gap: spacing.sm }}>
                <AppButton
                  title="السابق"
                  variant="secondary"
                  size="sm"
                  disabled={page <= 1}
                  onPress={() => setPage((p) => Math.max(1, p - 1))}
                />
                <AppButton
                  title="التالي"
                  variant="secondary"
                  size="sm"
                  disabled={page >= pagination.last_page}
                  onPress={() => setPage((p) => p + 1)}
                />
              </View>
            </View>
          ) : null}
        </View>

        {canOpen && currentShift ? (
          <View style={{ alignSelf: 'flex-start' }}>
            <AppButton title="فتح وردية أخرى" variant="secondary" leftIcon="add" onPress={() => setOpenSheet(true)} />
          </View>
        ) : null}
      </View>

      <ShiftFilterSheet
        visible={filterOpen}
        filters={filters}
        filterUsers={filterUsers}
        showBranchFilter={isGlobalView}
        onClose={() => setFilterOpen(false)}
        onApply={(next) => {
          setFilters(next);
          setPage(1);
        }}
      />

      <OpenShiftSheet
        visible={openSheet}
        branchId={effectiveBranchForCurrent}
        registerMode={
          ((branches.find((b) => String(b.id) === String(effectiveBranchForCurrent ?? '')) ?? activeBranch)?.settings as { register_mode?: string } | undefined)?.register_mode === 'multi_register'
            ? 'multi_register'
            : 'legacy_shared_drawer'
        }
        onClose={() => setOpenSheet(false)}
        onSuccess={() => void refreshAll()}
      />

      {canCloseCurrent ? (
      <CloseShiftSheet
        visible={closeSheet}
        shift={currentShift}
        isAdmin={isAdmin}
        onClose={() => setCloseSheet(false)}
        onSuccess={() => void refreshAll()}
      />
      ) : null}

      {canViewShiftSummary ? (
        <ShiftSummarySheet
          visible={!!summaryShiftId}
          shiftId={summaryShiftId}
          branchId={summaryBranchId}
          onClose={() => {
            setSummaryShiftId(null);
            setSummaryBranchId(null);
          }}
        />
      ) : null}
    </AppScreen>
  );
}
