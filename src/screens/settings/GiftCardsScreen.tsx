import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { AppBottomSheet, ListScreenLayout } from '@/components/layout';
import { AppAmountInput, AppBadge, AppButton, AppChip, AppDatePicker, AppDateRangePicker, AppIcon, AppInput, AppPicker, AppSelect } from '@/components/ui';
import { FinancialRow, MetricBlock } from '@/components/madar';
import { AppBanner, useToast } from '@/components/feedback';
import { ResourceList } from '@/components/lists';
import { giftCardsAPI } from '@/api/giftCards';
import { customersAPI } from '@/api/customers';
import { useColors } from '@/hooks/useColors';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useListResource } from '@/hooks/useListResource';
import { useFocusRefresh } from '@/hooks/useFocusRefresh';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { hasPermission } from '@/utils/permissions';
import { extractArray, extractData } from '@/utils/data';
import { asText, calendarDateText, money } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import { flexRow } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import type { Customer } from '@/types/api';

const STATUS_OPTIONS = [
  { label: 'كل الحالات', value: '' },
  { label: 'نشطة', value: 'active' },
  { label: 'مستخدمة جزئياً', value: 'partially_used' },
  { label: 'مستخدمة بالكامل', value: 'used' },
  { label: 'منتهية الصلاحية', value: 'expired' },
  { label: 'ملغاة', value: 'cancelled' },
];

const SORT_OPTIONS = [
  { label: 'الأحدث أولاً', value: 'created_at:desc' },
  { label: 'الأقدم أولاً', value: 'created_at:asc' },
  { label: 'الأعلى رصيداً', value: 'current_balance:desc' },
  { label: 'الأقرب انتهاءً', value: 'expires_at:asc' },
];

function cardStatusLabel(status?: unknown): string {
  switch (String(status ?? '')) {
    case 'active': return 'نشطة';
    case 'partially_used': return 'مستخدمة جزئياً';
    case 'used':
    case 'redeemed': return 'مستخدمة بالكامل';
    case 'expired': return 'منتهية';
    case 'cancelled': return 'ملغاة';
    default: return asText(status, '—');
  }
}

function cardStatusTone(status?: unknown): 'success' | 'info' | 'warning' | 'danger' {
  switch (String(status ?? '')) {
    case 'active': return 'success';
    case 'partially_used': return 'info';
    case 'used':
    case 'redeemed': return 'info';
    case 'expired': return 'warning';
    default: return 'danger';
  }
}

export function GiftCardsScreen({ navigation }: { navigation: any }) {
  const c = useColors();
  const toast = useToast();
  const user = useAuthStore((s) => s.user);
  const branch = useBranchStore((s) => s.activeBranch);
  const branches = useBranchStore((s) => s.branches);
  const viewMode = useBranchStore((s) => s.viewMode);
  const canManage = hasPermission(user, 'manage_gift_cards');

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [filterBranchId, setFilterBranchId] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [sortChoice, setSortChoice] = useState('created_at:desc');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const debounced = useDebouncedValue(query);
  const [stats, setStats] = useState<Record<string, unknown> | null>(null);
  const [customers, setCustomers] = useState<Customer[]>([]);

  const [createOpen, setCreateOpen] = useState(false);
  const [balance, setBalance] = useState('');
  const [code, setCode] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [branchId, setBranchId] = useState(viewMode === 'branch' && branch?.id ? String(branch.id) : '');
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const advancedFilterCount = useMemo(
    () =>
      [
        viewMode === 'global' ? filterBranchId : '',
        fromDate,
        toDate,
        sortChoice !== 'created_at:desc' ? sortChoice : '',
      ].filter(Boolean).length,
    [filterBranchId, fromDate, sortChoice, toDate, viewMode],
  );

  const hasAnyFilter = Boolean(query.trim() || statusFilter || advancedFilterCount > 0);

  const clearFilters = () => {
    setQuery('');
    setStatusFilter('');
    setFilterBranchId('');
    setFromDate('');
    setToDate('');
    setSortChoice('created_at:desc');
  };

  const listParams = useMemo(() => {
    const [sort_by, sort_dir] = sortChoice.split(':');
    return {
      sort_by,
      sort_dir,
      ...(debounced ? { search: debounced } : {}),
      ...(statusFilter ? { status: statusFilter } : {}),
      ...(viewMode === 'global' && filterBranchId ? { branch_id: filterBranchId } : {}),
      ...(fromDate ? { from_date: fromDate } : {}),
      ...(toDate ? { to_date: toDate } : {}),
    };
  }, [debounced, filterBranchId, fromDate, sortChoice, statusFilter, toDate, viewMode]);

  const { items, loading, refreshing, error: listError, refresh, loadMore } = useListResource<Record<string, unknown>>(
    (p) => giftCardsAPI.getAll(p) as never,
    listParams,
  );
  useFocusRefresh(refresh);

  const loadStats = useCallback(() => {
    void giftCardsAPI.statistics().then((res) => setStats(extractData(res) as Record<string, unknown> | null)).catch(() => setStats(null));
  }, []);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  useEffect(() => {
    if (!createOpen) return;
    setBranchId(viewMode === 'branch' && branch?.id ? String(branch.id) : '');
    void customersAPI.getAll({ per_page: 50 }).then((res) => setCustomers(extractArray<Customer>(res))).catch(() => setCustomers([]));
  }, [branch?.id, createOpen, viewMode]);

  const customerOptions = useMemo(
    () => [
      { label: 'بدون عميل محدد', value: '' },
      ...customers.map((cust) => ({ label: `${cust.name}${cust.phone ? ` · \u2066${cust.phone}\u2069` : ''}`, value: String(cust.id) })),
    ],
    [customers],
  );

  const createCard = async () => {
    if (!canManage) {
      setError('ليس لديك صلاحية لإصدار بطاقات الهدايا.');
      return;
    }
    const amt = Number(balance);
    if (!Number.isFinite(amt) || amt <= 0) {
      setError('أدخل رصيداً موجباً أكبر من صفر.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await giftCardsAPI.create({
        initial_balance: amt,
        branch_id: viewMode === 'branch' ? (branch?.id ? String(branch.id) : null) : (branchId || null),
        ...(code.trim() ? { code: code.trim() } : {}),
        ...(expiresAt.trim() ? { expires_at: expiresAt.trim() } : {}),
        ...(customerId ? { purchased_by_customer_id: Number(customerId) } : {}),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
      });
      toast.success('تم إصدار بطاقة الهدية بنجاح');
      setCreateOpen(false);
      setBalance('');
      setCode('');
      setExpiresAt('');
      setCustomerId(null);
      setNotes('');
      await refresh();
      loadStats();
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <ListScreenLayout
      title="بطاقات الهدايا"
      subtitle="إصدار البطاقات مسبقة الدفع ومتابعة الأرصدة والاسترداد"
      searchValue={query}
      onSearchChange={setQuery}
      searchPlaceholder="بحث بالكود أو الملاحظات..."
      onBack={navigation.goBack}
      onRefresh={() => { void refresh(); loadStats(); }}
      refreshing={refreshing}
      fab={canManage ? { onPress: () => setCreateOpen(true), label: 'إنشاء بطاقة' } : undefined}
      filters={
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.actions}>
          {STATUS_OPTIONS.map((opt) => (
            <AppChip
              key={opt.value || 'all'}
              label={opt.label}
              active={statusFilter === opt.value}
              onPress={() => setStatusFilter(opt.value)}
            />
          ))}
          <AppChip
            label="الفلاتر"
            count={advancedFilterCount > 0 ? advancedFilterCount : undefined}
            active={advancedFilterCount > 0}
            onPress={() => setFiltersOpen(true)}
          />
          {hasAnyFilter ? <AppChip label="مسح" active={false} onPress={clearFilters} /> : null}
        </ScrollView>
      }
      hero={{
        eyebrow: 'التسويق وبرامج العملاء',
        title: 'بطاقات الهدايا',
        subtitle: 'إصدار البطاقات ومتابعة الرصيد القائم والمستبدل في نقاط البيع',
        stats: [
          { label: 'مصدرة', value: Number(stats?.total_issued ?? items.length) },
          { label: 'نشطة', value: Number(stats?.total_active ?? stats?.active_count ?? stats?.active ?? 0) },
        ],
        actions: (
          <View style={styles.actions}>
            {canManage ? (
              <AppButton title="بطاقة جديدة" size="sm" leftIcon="add" onPress={() => setCreateOpen(true)} />
            ) : null}
            <AppButton
              title="تقرير بطاقات الهدايا"
              size="sm"
              variant="secondary"
              leftIcon="assessment"
              onPress={() => navigation.navigate('ReportViewer', { reportId: 'gift-cards' })}
            />
          </View>
        ),
        compact: true,
      }}
    >
      <ResourceList
        data={items}
        loading={loading}
        refreshing={refreshing}
        error={listError}
        onRefresh={refresh}
        onEndReached={loadMore}
        emptyTitle="لا توجد بطاقات هدايا"
        emptyCtaLabel={canManage ? 'إنشاء بطاقة' : undefined}
        onEmptyCta={canManage ? () => setCreateOpen(true) : undefined}
        keyExtractor={(item, i) => String(item.id ?? i)}
        header={
          stats ? (
            <View style={styles.kpiRow}>
              <MetricBlock
                label="رصيد قائم متاح"
                value={Number(stats.total_outstanding_balance ?? stats.total_balance ?? stats.total_remaining ?? 0)}
                currency="ج.م"
                level="B"
                tone="info"
                style={styles.kpiCell}
              />
              <MetricBlock
                label="إجمالي المستبدل"
                value={Number(stats.total_redeemed_amount ?? 0)}
                currency="ج.م"
                level="B"
                tone="positive"
                style={styles.kpiCell}
              />
            </View>
          ) : undefined
        }
        renderItem={({ item, index }) => {
          const curBal = Number(item.current_balance ?? item.remaining_balance ?? 0);
          const initBal = Number(item.initial_balance ?? 0);
          return (
            <FinancialRow
              primary={`\u2066${asText(item.code)}\u2069`}
              secondary={`القيمة الأصلية: ${money(initBal)}`}
              meta={
                [
                  item.expires_at ? `تنتهي ${calendarDateText(String(item.expires_at))}` : 'بدون تاريخ انتهاء',
                  item.notes ? String(item.notes) : null,
                ]
                  .filter(Boolean)
                  .join('\u200F · \u200F') || undefined
              }
              leading={
                <View style={[styles.iconBox, { backgroundColor: c.softPrimary, borderColor: c.accentBorder }]}>
                  <AppIcon name="card-giftcard" size={19} color={c.accent} weight="duotone" />
                </View>
              }
              amount={curBal}
              currency="ج.م"
              status={<AppBadge label={cardStatusLabel(item.status)} tone={cardStatusTone(item.status)} dot />}
              showDivider={index < items.length - 1}
              onPress={() => navigation.navigate('GiftCardDetail', { id: String(item.id) })}
            />
          );
        }}
      />

      <AppBottomSheet
        visible={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title="تصفية بطاقات الهدايا"
        size="form"
        footer={
          <View style={styles.actions}>
            <AppButton
              title="مسح الفلاتر"
              variant="secondary"
              style={{ flex: 1 }}
              onPress={() => {
                clearFilters();
                setFiltersOpen(false);
              }}
            />
            <AppButton title="تطبيق" style={{ flex: 1 }} onPress={() => setFiltersOpen(false)} />
          </View>
        }
      >
        <View style={{ gap: spacing.md }}>
          <AppSelect label="الحالة" value={statusFilter} options={STATUS_OPTIONS} onChange={setStatusFilter} />
          {viewMode === 'global' ? (
            <AppSelect
              label="الفرع"
              value={filterBranchId}
              options={[{ label: 'كل الفروع', value: '' }, ...branches.map((b) => ({ label: b.name, value: String(b.id) }))]}
              onChange={setFilterBranchId}
            />
          ) : null}
          <AppSelect label="الترتيب" value={sortChoice} options={SORT_OPTIONS} onChange={setSortChoice} />
          <AppDateRangePicker
            title="تاريخ الإصدار"
            fromDate={fromDate}
            toDate={toDate}
            onChangeFrom={setFromDate}
            onChangeTo={setToDate}
            onApplyRange={(from, to) => {
              setFromDate(from);
              setToDate(to);
            }}
          />
        </View>
      </AppBottomSheet>

      <AppBottomSheet
        visible={createOpen}
        onClose={() => { if (!busy) setCreateOpen(false); }}
        title="إصدار بطاقة هدية"
        size="form"
        footer={
          <View style={styles.actions}>
            <AppButton
              title="إلغاء"
              variant="secondary"
              style={{ flex: 1 }}
              disabled={busy}
              onPress={() => setCreateOpen(false)}
            />
            <AppButton
              title="إصدار البطاقة"
              style={{ flex: 1 }}
              onPress={() => void createCard()}
              loading={busy}
            />
          </View>
        }
      >
        <View style={{ gap: spacing.md }}>
          <AppAmountInput label="الرصيد الافتتاحي" value={balance} onChangeText={setBalance} required />
          <AppInput label="كود مخصص (اختياري)" value={code} onChangeText={setCode} autoCapitalize="characters" />
          <AppDatePicker
            label="تاريخ الانتهاء (اختياري)"
            value={expiresAt}
            onChange={setExpiresAt}
            minimumDate={(() => {
              const d = new Date();
              d.setDate(d.getDate() + 1);
              d.setHours(0, 0, 0, 0);
              return d;
            })()}
          />
          <AppPicker label="العميل المشتري (اختياري)" value={customerId} options={customerOptions} onChange={setCustomerId} />
          {viewMode === 'global' ? (
            <AppSelect
              label="الفرع"
              value={branchId}
              options={[{ label: 'كل الفروع', value: '' }, ...branches.map((b) => ({ label: b.name, value: String(b.id) }))]}
              onChange={setBranchId}
            />
          ) : null}
          <AppInput label="ملاحظات (اختياري)" value={notes} onChangeText={setNotes} multiline />
          {error ? <AppBanner tone="danger" message={error} onDismiss={() => setError(null)} /> : null}
        </View>
      </AppBottomSheet>
    </ListScreenLayout>
  );
}

const styles = StyleSheet.create({
  actions: {
    ...flexRow,
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  kpiRow: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
  },
  kpiCell: {
    flex: 1,
    minWidth: 190,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: radius.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginEnd: spacing.xs,
  },
});
