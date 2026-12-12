import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';
import * as Print from 'expo-print';
import {
  driverSettlementsAPI,
  type DriverSettlementDepositContext,
  type DriverSettlementDepositTarget,
  type DriverSettlementQueueDriver,
  type DriverSettlementUnsettledRow,
} from '@/api/driverSettlements';
import type { EligibleRegisterMoneySession } from '@/api/posRegisters';
import { driversAPI } from '@/api/drivers';
import { shiftsAPI } from '@/api/shifts';
import { AppBottomSheet, ListScreenLayout } from '@/components/layout';
import { AppBadge, AppButton, AppChip, AppDateRangePicker, AppIcon, AppInput, AppSelect } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { FinancialRow, FinancialValue, MadarSurface } from '@/components/madar';
import { AppBanner, ConfirmDialog, useToast } from '@/components/feedback';
import { ResourceList } from '@/components/lists';
import { RegisterDrawerSessionPicker } from '@/components/pos/RegisterDrawerSessionPicker';
import { useColors } from '@/hooks/useColors';
import { useListResource } from '@/hooks/useListResource';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { asText, dateText, money, numberText } from '@/utils/format';
import { canCreateDriverSettlement } from '@/utils/driverSettlementPermissions';
import {
  completeIdempotencyAttempt,
  idempotencyKeyForAttempt,
  resolveIdempotencyAttemptAfterError,
} from '@/utils/idempotencyAttempt';
import {
  buildDriverSettlementMoneyContext,
  driverSettlementRegisterSessionRequired,
} from '@/utils/buildDriverSettlementMoneyContext';
import { buildDriverSettlementPayload } from '@/utils/driverSettlementPayload';
import { tryAcquireSubmitLock } from '@/utils/submitLock';
import type { ApiEnvelope, ListParams } from '@/types/api';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { flexRow, textStart } from '@/constants/layout';
import { typography } from '@/constants/typography';

export function DriverSettlementsScreen({ navigation }: { navigation: any }) {
  const c = useColors();
  const toast = useToast();
  const [searchQuery, setSearchQuery] = useState('');
  const [destChip, setDestChip] = useState<'all' | 'register_drawer' | 'vault'>('all');
  const user = useAuthStore((s) => s.user);
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const viewMode = useBranchStore((s) => s.viewMode);
  const branches = useBranchStore((s) => s.branches);
  const isGlobalView = viewMode === 'global' || !activeBranch?.id;
  const branchId = activeBranch?.id ?? null;
  const [ctxBranchId, setCtxBranchId] = useState<string>(branchId ?? '');
  const effectiveCreateBranchId = branchId ?? (ctxBranchId || null);
  const resolvedCreateBranch =
    activeBranch ?? branches.find((b) => String(b.id) === String(effectiveCreateBranchId)) ?? null;
  const [liveShiftMode, setLiveShiftMode] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const shiftMode = String(liveShiftMode ?? resolvedCreateBranch?.settings?.register_mode ?? 'legacy_shared_drawer');
  const canManage = canCreateDriverSettlement(user);

  const [filterBranchId, setFilterBranchId] = useState('');
  const [filterDriverId, setFilterDriverId] = useState('');
  const [filterDateFrom, setFilterDateFrom] = useState('');
  const [filterDateTo, setFilterDateTo] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [allDrivers, setAllDrivers] = useState<{ label: string; value: string }[]>([
    { label: 'كل المندوبين', value: '' },
  ]);

  useEffect(() => {
    if (branchId) setCtxBranchId(branchId);
    else setCtxBranchId('');
  }, [branchId]);

  useEffect(() => {
    if (!effectiveCreateBranchId) {
      setLiveShiftMode(null);
      return;
    }
    let alive = true;
    shiftsAPI
      .current(effectiveCreateBranchId)
      .then((res) => {
        if (!alive) return;
        const shiftData = (res as { data?: { mode?: string | null } })?.data;
        setLiveShiftMode(shiftData?.mode ? String(shiftData.mode) : null);
      })
      .catch(() => {
        if (alive) setLiveShiftMode(null);
      });
    return () => {
      alive = false;
    };
  }, [effectiveCreateBranchId, createOpen]);

  useEffect(() => {
    driversAPI
      .getActive({ per_page: 200 })
      .then((res) => {
        const list = Array.isArray((res as any)?.data) ? (res as any).data : [];
        setAllDrivers([
          { label: 'كل المندوبين', value: '' },
          ...list.map((d: any) => ({ label: String(d.name ?? d.id), value: String(d.id) })),
        ]);
      })
      .catch(() => {});
  }, []);

  const listParams = useMemo<ListParams>(
    () => ({
      ...(branchId ? { branch_id: branchId } : filterBranchId ? { branch_id: filterBranchId } : {}),
      ...(filterDriverId ? { driver_id: filterDriverId } : {}),
      ...(filterDateFrom ? { date_from: filterDateFrom } : {}),
      ...(filterDateTo ? { date_to: filterDateTo } : {}),
    }),
    [branchId, filterBranchId, filterDateFrom, filterDateTo, filterDriverId],
  );

  const activeFilterCount = useMemo(
    () => [isGlobalView ? filterBranchId : '', filterDriverId, filterDateFrom, filterDateTo].filter(Boolean).length,
    [filterBranchId, filterDateFrom, filterDateTo, filterDriverId, isGlobalView],
  );

  const loader = useCallback(
    async (p: ListParams): Promise<ApiEnvelope<Record<string, unknown>[]>> => {
      const res = await driverSettlementsAPI.list(p);
      const rawData = (res as { data?: unknown })?.data;
      if (rawData && typeof rawData === 'object' && !Array.isArray(rawData) && 'settlements' in rawData) {
        const pageObj = rawData as {
          settlements?: Record<string, unknown>[];
          pagination?: Record<string, unknown>;
        };
        return {
          ...(res as Record<string, unknown>),
          status: 'success',
          data: Array.isArray(pageObj.settlements) ? pageObj.settlements : [],
          meta: pageObj.pagination as ApiEnvelope<Record<string, unknown>[]>['meta'],
        };
      }
      return res as ApiEnvelope<Record<string, unknown>[]>;
    },
    [],
  );
  const { items, loading, refreshing, error, refresh, loadMore } = useListResource(loader, listParams);

  const [queueDrivers, setQueueDrivers] = useState<DriverSettlementQueueDriver[]>([]);
  const [depositContext, setDepositContext] = useState<DriverSettlementDepositContext | null>(null);
  const [driverId, setDriverId] = useState('');
  const [rows, setRows] = useState<DriverSettlementUnsettledRow[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [amountReceived, setAmountReceived] = useState('');
  const [depositTarget, setDepositTarget] = useState<DriverSettlementDepositTarget>('current_drawer');
  const [vaultId, setVaultId] = useState('');
  const [confirmVault, setConfirmVault] = useState(false);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [loadingUnsettled, setLoadingUnsettled] = useState(false);
  const [queueReloadSeq, setQueueReloadSeq] = useState(0);
  const [queueSearch, setQueueSearch] = useState('');
  const [unsettledFromDate, setUnsettledFromDate] = useState('');
  const [unsettledToDate, setUnsettledToDate] = useState('');
  const [varianceConfirmOpen, setVarianceConfirmOpen] = useState(false);
  const [drawerSessionId, setDrawerSessionId] = useState('');
  const [drawerSession, setDrawerSession] = useState<EligibleRegisterMoneySession | null>(null);
  const [drawerBlocked, setDrawerBlocked] = useState(false);
  const submitLockRef = useRef(false);
  const idempotencyRef = useRef<{ current: string | null }>({ current: null });
  const needsRegisterSession = shiftMode === 'multi_register' && depositTarget === 'current_drawer';

  const dueTotal = useMemo(
    () =>
      rows
        .filter((r) => selectedIds.includes(String(r.delivery.id)))
        .reduce((sum, r) => sum + Number(r.due_preview ?? r.delivery.amount_due_from_driver ?? 0), 0),
    [rows, selectedIds],
  );

  const loadQueueForBranch = useCallback(async (targetBranchId: string | null) => {
    try {
      const res = await driverSettlementsAPI.queue(targetBranchId ? { branch_id: targetBranchId } : undefined);
      const data = extractData<Record<string, unknown>>(res) as unknown as {
        drivers?: DriverSettlementQueueDriver[];
        deposit_context?: DriverSettlementDepositContext;
      } | null;
      const drivers = data?.drivers ?? [];
      setQueueDrivers(drivers);
      const ctx = data?.deposit_context ?? null;
      setDepositContext(ctx);
      const fallbackTarget: DriverSettlementDepositTarget = ctx?.open_shift
        ? (ctx?.default_deposit_target ?? 'current_drawer')
        : 'other_vault';
      setDepositTarget(fallbackTarget);
      setVaultId(ctx?.available_vaults?.[0]?.id ? String(ctx.available_vaults[0].id) : '');
      if (drivers[0]?.driver_id) {
        setLoadingUnsettled(true);
        setDriverId(String(drivers[0].driver_id));
        setQueueReloadSeq((n) => n + 1);
      } else {
        setLoadingUnsettled(false);
        setDriverId('');
        setRows([]);
        setSelectedIds([]);
        setAmountReceived('');
      }
    } catch (err) {
      setFormError(normalizeApiError(err).message);
      setQueueDrivers([]);
      setLoadingUnsettled(false);
    }
  }, []);

  const printOrShareSettlementReceipt = async (row: Record<string, unknown>) => {
    const driverName = asText((row.driver as Record<string, unknown>)?.name ?? row.driver_name, `مندوب #${asText(row.driver_id)}`);
    const code = asText(row.settlement_code, `#${asText(row.id)}`);
    const received = money(row.amount_received ?? 0);
    const diff = Number(row.difference ?? 0);
    const destType = String(row.deposit_destination_type ?? '');
    const destLabel = destType === 'register_drawer' ? 'درج كاشير' : destType === 'vault' ? 'خزنة' : 'درج / خزنة';
    const destName = asText(row.deposit_destination_name ?? (row.vault as Record<string, unknown>)?.name, destLabel);
    const settledAt = dateText(asText(row.settled_at ?? row.created_at, new Date().toISOString()));
    const html = `<!DOCTYPE html><html dir="rtl" lang="ar"><head><meta charset="utf-8"/><style>body{font-family:'Tajawal',sans-serif;padding:16px;direction:rtl}h2{margin:0 0 8px}.row{display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px dashed rgb(204,204,204)}</style></head><body><h2>إيصال تسوية مندوب (${code})</h2><div class="row"><span>المندوب</span><strong>${driverName}</strong></div><div class="row"><span>التاريخ</span><span>${settledAt}</span></div><div class="row"><span>المبلغ المستلم</span><strong>${received}</strong></div><div class="row"><span>الفرق</span><span>${money(diff)}</span></div><div class="row"><span>وجهة الإيداع</span><span>${destLabel} — ${destName}</span></div></body></html>`;
    try {
      await Print.printAsync({ html });
    } catch {
      await Share.share({
        message: `إيصال تسوية مندوب ${code}\nالمندوب: ${driverName}\nالتاريخ: ${settledAt}\nالمبلغ المستلم: ${received}\nوجهة الإيداع: ${destLabel} (${destName})`,
      }).catch(() => {});
    }
  };

  const openCreate = async () => {
    setCreateOpen(true);
    setFormError(null);
    setQueueSearch('');
    setUnsettledFromDate('');
    setUnsettledToDate('');
    setVarianceConfirmOpen(false);
    setDriverId('');
    setRows([]);
    setSelectedIds([]);
    setAmountReceived('');
    setNotes('');
    setConfirmVault(false);
    setDrawerSessionId('');
    setDrawerSession(null);
    setDrawerBlocked(false);
    setLoadingUnsettled(false);
    idempotencyRef.current.current = null;
    if (effectiveCreateBranchId) {
      await loadQueueForBranch(effectiveCreateBranchId);
    } else {
      setQueueDrivers([]);
      setDepositContext(null);
    }
  };

  useEffect(() => {
    if (!createOpen || !driverId) return;
    let cancelled = false;
    driverSettlementsAPI
      .unsettled({
        driver_id: driverId,
        ...(effectiveCreateBranchId ? { branch_id: effectiveCreateBranchId } : {}),
        ...(unsettledFromDate ? { date_from: unsettledFromDate } : {}),
        ...(unsettledToDate ? { date_to: unsettledToDate } : {}),
      })
      .then((res) => {
        if (cancelled) return;
        const data = extractData<Record<string, unknown>>(res) as unknown as {
          deliveries?: DriverSettlementUnsettledRow[];
          totals?: { total_due_from_driver?: number };
          deposit_context?: DriverSettlementDepositContext;
        } | null;
        const deliveries = data?.deliveries ?? [];
        setRows(deliveries);
        const allIds = deliveries.map((d) => String(d.delivery.id));
        setSelectedIds(allIds);
        const due = deliveries.reduce(
          (sum, r) => sum + Number(r.due_preview ?? r.delivery.amount_due_from_driver ?? 0),
          0,
        );
        setAmountReceived(String(Number((due || Number(data?.totals?.total_due_from_driver ?? 0)).toFixed(2))));
        if (data?.deposit_context) {
          setDepositContext(data.deposit_context);
          setDepositTarget(
            data.deposit_context.open_shift
              ? (data.deposit_context.default_deposit_target ?? 'current_drawer')
              : 'other_vault',
          );
          if (data.deposit_context.available_vaults?.[0]?.id) {
            setVaultId((prev) => prev || String(data.deposit_context?.available_vaults?.[0]?.id ?? ''));
          }
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setRows([]);
          setSelectedIds([]);
          setFormError(normalizeApiError(err).message);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingUnsettled(false);
      });
    return () => {
      cancelled = true;
    };
  }, [createOpen, driverId, effectiveCreateBranchId, queueReloadSeq, unsettledFromDate, unsettledToDate]);

  const applySelectedIds = (nextIds: string[]) => {
    setSelectedIds(nextIds);
    const nextDue = rows
      .filter((r) => nextIds.includes(String(r.delivery.id)))
      .reduce((sum, r) => sum + Number(r.due_preview ?? r.delivery.amount_due_from_driver ?? 0), 0);
    setAmountReceived(String(Number(nextDue.toFixed(2))));
  };

  const toggleDelivery = (id: string) => {
    const nextIds = selectedIds.includes(id) ? selectedIds.filter((x) => x !== id) : [...selectedIds, id];
    applySelectedIds(nextIds);
  };

  const submit = async (confirmedVariance = false) => {
    if (!effectiveCreateBranchId) {
      setFormError('يجب اختيار فرع محدد قبل تسجيل تسوية المندوب.');
      return;
    }
    const moneyContext = buildDriverSettlementMoneyContext({
      shiftMode,
      depositTarget,
      drawerSession,
    });
    if (
      driverSettlementRegisterSessionRequired({
        shiftMode,
        depositTarget,
        moneyContext,
      }) ||
      (needsRegisterSession && drawerBlocked)
    ) {
      setFormError('اختر جلسة درج مفتوحة قبل إيداع تسوية المندوب في الدرج.');
      return;
    }
    const built = buildDriverSettlementPayload({
      branchId: effectiveCreateBranchId,
      driverId,
      deliveryIds: selectedIds,
      amountReceived,
      dueTotal,
      depositTarget,
      vaultId,
      confirmPhysicalVaultDeposit: confirmVault,
      hasOpenShift: Boolean(depositContext?.open_shift),
      notes,
      clientUuid: idempotencyKeyForAttempt(idempotencyRef.current),
      posRegisterId: moneyContext.pos_register_id ?? null,
      registerSessionId: moneyContext.register_session_id ?? null,
    });
    if (!built.ok) {
      const messages = {
        missing_driver: 'اختر المندوب',
        missing_deliveries: 'اختر طلبات للتسوية',
        invalid_amount: dueTotal > 0 ? 'أدخل مبلغاً مستلماً أكبر من صفر' : 'أدخل مبلغاً صالحاً',
        missing_vault: 'اختر الخزنة',
        confirm_vault_required: 'أكد إيداع النقد في الخزنة فعلياً',
        no_open_shift: 'لا توجد وردية مفتوحة لإيداع الدرج',
      } as const;
      setFormError(messages[built.error]);
      return;
    }
    if (!confirmedVariance && Math.abs(built.payload.amount_received - dueTotal) > 0.009) {
      setVarianceConfirmOpen(true);
      return;
    }
    setVarianceConfirmOpen(false);
    if (!tryAcquireSubmitLock(submitLockRef)) return;
    setBusy(true);
    setFormError(null);
    try {
      await driverSettlementsAPI.create(built.payload);
      completeIdempotencyAttempt(idempotencyRef.current);
      toast.success('تم تسجيل تسوية المندوب');
      setCreateOpen(false);
      await refresh();
    } catch (err) {
      const normalized = normalizeApiError(err);
      resolveIdempotencyAttemptAfterError(idempotencyRef.current, normalized);
      setFormError(normalized.message);
      toast.error(normalized.message);
    } finally {
      submitLockRef.current = false;
      setBusy(false);
    }
  };

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      const destType = String(item.deposit_destination_type ?? '');
      if (destChip !== 'all' && destType !== destChip) return false;
      if (!q) return true;
      const driverName = asText((item.driver as Record<string, unknown>)?.name, String(item.driver_id ?? '')).toLowerCase();
      const code = asText(item.settlement_code, String(item.id ?? '')).toLowerCase();
      const destName = asText(item.deposit_destination_name ?? (item.vault as Record<string, unknown>)?.name, '').toLowerCase();
      return driverName.includes(q) || code.includes(q) || destName.includes(q);
    });
  }, [destChip, items, searchQuery]);

  const settlementStats = useMemo(() => {
    const totalAmount = items.reduce((sum, r) => sum + Number(r.amount_received ?? 0), 0);
    const totalDeliveries = items.reduce((sum, r) => sum + Number(r.deliveries_count ?? 0), 0);
    return [
      { label: 'عدد التسويات', value: numberText(items.length) },
      { label: 'إجمالي المبالغ المستلمة', value: money(totalAmount), tone: 'success' as const },
      { label: 'طلبات مسوّاة', value: numberText(totalDeliveries) },
    ];
  }, [items]);

  return (
    <>
      <ListScreenLayout
        title="تسويات السائقين"
        subtitle="تحصيل COD وإيداع الدرج/الخزنة"
        noHeader
        onBack={navigation.goBack}
        commandsInlineOnPhone
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="بحث باسم المندوب أو رقم التسوية أو وجهة الإيداع..."
        onRefresh={refresh}
        refreshing={refreshing}
        filters={
          <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs, alignItems: 'center' }}>
            <AppChip label="الكل" active={destChip === 'all'} onPress={() => setDestChip('all')} />
            <AppChip label="درج كاشير" active={destChip === 'register_drawer'} onPress={() => setDestChip('register_drawer')} />
            <AppChip label="خزنة" active={destChip === 'vault'} onPress={() => setDestChip('vault')} />
            <AppButton
              title={activeFilterCount > 0 ? `تصفية (${numberText(activeFilterCount)})` : 'تصفية'}
              variant={activeFilterCount > 0 ? 'primary' : 'secondary'}
              leftIcon="filter-list"
              size="sm"
              onPress={() => setFilterOpen(true)}
            />
            {activeFilterCount > 0 || searchQuery.trim() || destChip !== 'all' ? (
              <AppButton
                title="مسح"
                variant="ghost"
                size="sm"
                onPress={() => {
                  setSearchQuery('');
                  setDestChip('all');
                  setFilterBranchId('');
                  setFilterDriverId('');
                  setFilterDateFrom('');
                  setFilterDateTo('');
                }}
              />
            ) : null}
          </View>
        }
        hero={{
          eyebrow: 'التوصيل · الخزينة',
          title: 'تسويات السائقين',
          subtitle: 'توريد عهد التحصيل النقدي (COD) وإيداعها في الدرج أو الخزنة',
          stats: settlementStats,
          actions: (
            <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs }}>
              <AppButton
                title="مالية التوصيل"
                variant="secondary"
                leftIcon="account-balance"
                size="sm"
                onPress={() => navigation.navigate('DeliveryFinanceDashboard')}
              />
              {canManage ? (
                <AppButton title="تسوية جديدة" leftIcon="add" size="sm" onPress={() => void openCreate()} />
              ) : null}
            </View>
          ),
          compact: true,
        }}
      >
        <ResourceList
          data={filteredItems}
          loading={loading}
          refreshing={refreshing}
          error={error}
          onRefresh={refresh}
          onEndReached={loadMore}
          header={
            <AppBanner
              tone="info"
              icon="verified-user"
              message="حماية التسوية من التكرار: يُختم كل طلب تسوية بمعرف عملية فريد تلقائياً لمنع الإيداع المزدوج عند إعادة المحاولة."
            />
          }
          emptyTitle="لا توجد تسويات مسجلة"
          emptyMessage="عند استلام عهد التحصيل من مندوبي التوصيل ستظهر التسويات وإيصالاتها هنا."
          emptyCtaLabel={canManage ? 'تسوية جديدة' : undefined}
          onEmptyCta={canManage ? () => void openCreate() : undefined}
          keyExtractor={(row, index) => String(row.id ?? index)}
          renderItem={({ item }) => {
            const destType = String(item.deposit_destination_type ?? '');
            const destBadgeLabel =
              destType === 'register_drawer' ? 'درج كاشير' : destType === 'vault' ? 'خزنة' : null;
            const driverLabel = asText((item.driver as Record<string, unknown>)?.name, String(item.driver_id ?? ''));
            const code = asText(item.settlement_code, '');
            const isDrawer = destType === 'register_drawer';
            return (
              <MadarSurface padded={false}>
                <FinancialRow
                  leading={
                    <View
                      style={[
                        styles.iconWell,
                        {
                          backgroundColor: isDrawer ? c.softInfo : c.softSuccess,
                          borderColor: isDrawer ? c.softInfoBorder : c.softSuccessBorder,
                        },
                      ]}
                    >
                      <AppIcon
                        name={isDrawer ? 'point-of-sale' : 'account-balance-wallet'}
                        size={18}
                        color={isDrawer ? c.info : c.success}
                        weight="duotone"
                      />
                    </View>
                  }
                  primary={code ? `مندوب ${driverLabel} · \u2066${code}\u2069` : `مندوب ${driverLabel}`}
                  secondary={[
                    dateText(asText(item.created_at ?? item.settled_at, '')),
                    asText(item.deposit_destination_name ?? (item.vault as Record<string, unknown>)?.name, ''),
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  amount={Number(item.amount_received ?? 0)}
                  currency="ج.م"
                  amountTone="positive"
                  showDivider={false}
                  status={
                    <View style={{ ...flexRow, gap: spacing.xs, alignItems: 'center' }}>
                      {destBadgeLabel ? (
                        <AppBadge label={destBadgeLabel} tone={isDrawer ? 'info' : 'neutral'} />
                      ) : null}
                      <AppBadge label={`${numberText(Number(item.deliveries_count ?? 0))} طلب`} tone="neutral" />
                      <AppButton
                        title="طباعة"
                        size="sm"
                        variant="secondary"
                        leftIcon="print"
                        onPress={() => void printOrShareSettlementReceipt(item)}
                      />
                    </View>
                  }
                />
              </MadarSurface>
            );
          }}
        />
      </ListScreenLayout>

      <AppBottomSheet
        visible={createOpen}
        onClose={() => !busy && setCreateOpen(false)}
        title="تسوية مندوب"
        subtitle="مراجعة الطلبات المستحقة وتحديد وجهة الإيداع النقدي"
        size="form"
        footer={
          <View style={{ ...flexRow, gap: spacing.sm }}>
            <AppButton
              title="إلغاء"
              variant="secondary"
              disabled={busy}
              onPress={() => setCreateOpen(false)}
              style={{ flex: 1 }}
            />
            <AppButton
              title="تسجيل التسوية"
              loading={busy}
              onPress={() => void submit(false)}
              style={{ flex: 2 }}
            />
          </View>
        }
      >
        <View style={{ gap: spacing.md, paddingBottom: spacing.xs }}>
          {isGlobalView && branches.length > 0 ? (
            <>
              <AppSelect
                label="الفرع *"
                value={ctxBranchId}
                options={[
                  { label: 'اختر الفرع لتنفيذ التسوية...', value: '' },
                  ...branches.map((b) => ({ label: b.name, value: String(b.id) })),
                ]}
                onChange={(val) => {
                  setCtxBranchId(val);
                  if (val) void loadQueueForBranch(val);
                }}
              />
              {!effectiveCreateBranchId ? (
                <AppBanner tone="warning" message="اختر الفرع أولاً لعرض طابور المندوبين وجهات الإيداع." />
              ) : null}
            </>
          ) : null}
          {queueDrivers.length > 3 ? (
            <AppInput
              label="بحث عن مندوب"
              value={queueSearch}
              onChangeText={setQueueSearch}
              placeholder="اسم المندوب..."
            />
          ) : null}
          <AppSelect
            label="المندوب"
            value={driverId}
            options={queueDrivers
              .filter((d) => !queueSearch.trim() || String(d.driver_name ?? '').toLowerCase().includes(queueSearch.trim().toLowerCase()))
              .map((d) => ({
                label: `${d.driver_name} · مستحق ${money(d.total_due_from_driver)}`,
                value: String(d.driver_id),
              }))}
            onChange={(value) => {
              setLoadingUnsettled(Boolean(value));
              setDriverId(value);
            }}
          />

          {driverId ? (
            <AppDateRangePicker
              title="فترة الطلبات غير المسوّاة (اختياري)"
              fromDate={unsettledFromDate}
              toDate={unsettledToDate}
              onChangeFrom={setUnsettledFromDate}
              onChangeTo={setUnsettledToDate}
              onApplyRange={(from, to) => {
                setUnsettledFromDate(from);
                setUnsettledToDate(to);
              }}
            />
          ) : null}

          <View
            style={[
              styles.summaryBar,
              { backgroundColor: c.softPrimary, borderColor: c.softPrimaryBorder },
            ]}
          >
            <View style={{ gap: 2 }}>
              <Text style={[styles.summaryLabel, { color: c.textMuted }]}>
                {`إجمالي المستحق (${numberText(selectedIds.length)} طلب محدد)`}
              </Text>
            </View>
            <FinancialValue amount={dueTotal} currency="ج.م" level="value" />
          </View>

          <View style={{ ...flexRow, justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={[textStart, { fontFamily: fonts.bold }]}>
              الطلبات غير المسوّاة {loadingUnsettled ? '(جاري التحميل…)' : ''}
            </Text>
            {rows.length > 0 ? (
              <View style={{ ...flexRow, gap: spacing.xs }}>
                <AppButton
                  title="تحديد الكل"
                  size="sm"
                  variant="ghost"
                  onPress={() => applySelectedIds(rows.map((r) => String(r.delivery.id)))}
                />
                {selectedIds.length > 0 ? (
                  <AppButton title="مسح" size="sm" variant="ghost" onPress={() => applySelectedIds([])} />
                ) : null}
              </View>
            ) : null}
          </View>
          <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs }}>
            {rows.map((row) => {
              const id = String(row.delivery.id);
              const active = selectedIds.includes(id);
              const invoice = row.delivery.sale?.invoice_number ?? id.slice(0, 8);
              return (
                <AppChip
                  key={id}
                  label={`\u2066\u200E#${invoice}\u2069 · ${money(row.due_preview ?? row.delivery.amount_due_from_driver ?? 0)}`}
                  active={active}
                  onPress={() => toggleDelivery(id)}
                />
              );
            })}
            {!loadingUnsettled && rows.length === 0 ? (
              <Text style={[textStart, { color: c.textMuted }]}>لا توجد طلبات مستحقة لهذا المندوب حالياً.</Text>
            ) : null}
          </View>

          <View style={{ ...flexRow, gap: spacing.xs, alignItems: 'flex-end' }}>
            <View style={{ flex: 1 }}>
              <AppInput
                label={`المبلغ المستلم (مستحق ${money(dueTotal)})`}
                value={amountReceived}
                onChangeText={setAmountReceived}
                keyboardType="decimal-pad"
              />
            </View>
            <AppButton
              title="مطابقة المستحق"
              size="sm"
              variant="secondary"
              onPress={() => setAmountReceived(String(Number(dueTotal.toFixed(2))))}
            />
          </View>

          <View style={{ gap: spacing.xs }}>
            <Text style={{ ...textStart, fontFamily: fonts.bold }}>وجهة الإيداع</Text>
            <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs }}>
              {depositContext?.open_shift ? (
                <AppChip
                  label="درج الوردية الحالية"
                  active={depositTarget === 'current_drawer'}
                  onPress={() => setDepositTarget('current_drawer')}
                />
              ) : null}
              <AppChip
                label="خزنة أخرى"
                active={depositTarget === 'other_vault'}
                onPress={() => setDepositTarget('other_vault')}
              />
            </View>
            {depositTarget === 'current_drawer' ? (
              <>
                <Text style={[textStart, { color: c.textMuted }]}>
                  {depositContext?.open_shift
                    ? `وردية \u2066\u200E#${depositContext.open_shift.shift_no ?? '—'}\u2069 · ${depositContext.open_shift.vault_name ?? 'درج'}`
                    : 'لا توجد وردية مفتوحة'}
                </Text>
                <RegisterDrawerSessionPicker
                  visible={needsRegisterSession}
                  required={needsRegisterSession}
                  branchId={effectiveCreateBranchId}
                  value={drawerSessionId}
                  onChange={(sessionId, session) => {
                    setDrawerSessionId(sessionId);
                    setDrawerSession(session);
                  }}
                  onAvailabilityChange={(info) => setDrawerBlocked(info.requiredBlocked)}
                />
              </>
            ) : (
              <>
                <AppSelect
                  label="الخزنة"
                  value={vaultId}
                  options={(depositContext?.available_vaults ?? []).map((v) => ({
                    label: v.name,
                    value: String(v.id),
                  }))}
                  onChange={setVaultId}
                />
                <AppChip
                  label={confirmVault ? 'تم تأكيد الإيداع الفعلي' : 'أكد إيداع النقد في الخزنة'}
                  active={confirmVault}
                  onPress={() => setConfirmVault((v) => !v)}
                />
              </>
            )}
          </View>

          <AppInput label="ملاحظات" value={notes} onChangeText={setNotes} placeholder="اختياري" />
          {formError ? <AppBanner tone="danger" message={formError} /> : null}
        </View>
      </AppBottomSheet>

      <ConfirmDialog
        visible={varianceConfirmOpen}
        title="تأكيد فرق التسوية"
        message={`المبلغ المستلم (${money(Number(amountReceived) || 0)}) يختلف عن المستحق (${money(dueTotal)}) بفارق ${money((Number(amountReceived) || 0) - dueTotal)}. هل تؤكد تسجيل التسوية بهذا الفرق؟`}
        confirmLabel="تأكيد التسوية"
        loading={busy}
        onConfirm={() => void submit(true)}
        onCancel={() => setVarianceConfirmOpen(false)}
      />

      <AppBottomSheet
        visible={filterOpen}
        onClose={() => setFilterOpen(false)}
        title="تصفية تسويات المندوبين"
        size="form"
        footer={
          <View style={{ ...flexRow, gap: spacing.sm }}>
            <AppButton
              title="مسح الفلاتر"
              variant="secondary"
              style={{ flex: 1 }}
              onPress={() => {
                setFilterBranchId('');
                setFilterDriverId('');
                setFilterDateFrom('');
                setFilterDateTo('');
              }}
            />
            <AppButton title="تطبيق" style={{ flex: 2 }} onPress={() => setFilterOpen(false)} />
          </View>
        }
      >
        <View style={{ gap: spacing.md, paddingBottom: spacing.xs }}>
          {isGlobalView ? (
            <AppSelect
              label="الفرع"
              value={filterBranchId}
              options={[
                { label: 'كل الفروع', value: '' },
                ...branches.map((b) => ({ label: b.name, value: String(b.id) })),
              ]}
              onChange={setFilterBranchId}
            />
          ) : null}
          <AppSelect
            label="المندوب"
            value={filterDriverId}
            options={allDrivers}
            onChange={setFilterDriverId}
          />
          <AppDateRangePicker
            title="فترة التسوية"
            fromDate={filterDateFrom}
            toDate={filterDateTo}
            onChangeFrom={setFilterDateFrom}
            onChangeTo={setFilterDateTo}
            onApplyRange={(from, to) => {
              setFilterDateFrom(from);
              setFilterDateTo(to);
            }}
          />
        </View>
      </AppBottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  iconWell: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryBar: {
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  summaryLabel: {
    ...textStart,
    fontFamily: fonts.bold,
    fontSize: typography.small,
  },
});
