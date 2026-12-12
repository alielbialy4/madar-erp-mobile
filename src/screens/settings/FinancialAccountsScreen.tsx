import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { AppIcon } from '@/components/ui/AppIcon';
import { financialAccountsAPI, type SimplePaymentAccountPayload } from '@/api/financialAccounts';
import { AppBottomSheet, ListScreenLayout, MasterDetailLayout } from '@/components/layout';
import { ResourceList } from '@/components/lists';
import { AppAmountInput, AppBadge, AppButton, AppChip, AppInput, AppSelect, AppSwitch, AppText } from '@/components/ui';
import { FinancialValue } from '@/components/madar';
import { useToast } from '@/components/feedback';
import { FinancialAccountDetailScreen } from '@/screens/settings/FinancialAccountDetailScreen';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useListResource } from '@/hooks/useListResource';
import { useFocusRefresh } from '@/hooks/useFocusRefresh';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { useColors } from '@/hooks/useColors';
import { isTablet } from '@/constants/responsive';
import { flexRow, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { money } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import { extractData } from '@/utils/data';
import { canUseGlobalView, hasPermission } from '@/utils/permissions';
import { navigationRef } from '@/navigation/navigationRef';
import { chevronForwardIcon } from '@/utils/rtl';
import { paymentMethodLabel } from '@/utils/vaultLabels';
import type { FinancialAccount } from '@/types/api';

type Navigation = {
  navigate: (screen: 'FinancialAccountDetail', params: { id: string; name?: string }) => void;
};

type AccountTab = 'all' | 'cash' | 'card' | 'instapay' | 'wallet' | 'bank' | 'gateway';

const ACCOUNT_TABS: { key: AccountTab; label: string; paymentMethod?: string }[] = [
  { key: 'all', label: 'الكل' },
  { key: 'cash', label: 'نقدي وأدراج', paymentMethod: 'cash' },
  { key: 'card', label: 'بطاقات', paymentMethod: 'card' },
  { key: 'instapay', label: 'إنستا باي', paymentMethod: 'instapay' },
  { key: 'wallet', label: 'محافظ إلكترونية', paymentMethod: 'electronic_wallet' },
  { key: 'bank', label: 'تحويل بنكي', paymentMethod: 'bank_transfer' },
  { key: 'gateway', label: 'بوابات دفع', paymentMethod: 'payment_gateway' },
];

const PAYMENT_METHOD_OPTIONS: { label: string; value: SimplePaymentAccountPayload['simple_payment_method'] }[] = [
  { label: 'بطاقة بنكية / POS', value: 'card' },
  { label: 'إنستا باي (InstaPay)', value: 'instapay' },
  { label: 'محفظة إلكترونية', value: 'electronic_wallet' },
  { label: 'تحويل بنكي', value: 'bank_transfer' },
  { label: 'بوابة دفع إلكتروني', value: 'payment_gateway' },
];

const STATUS_OPTS = [
  { label: 'كل الحالات', value: 'all' },
  { label: 'نشط فقط', value: '1' },
  { label: 'متوقف فقط', value: '0' },
];

function accountCapabilities(account: FinancialAccount): string {
  return [
    account.allow_sales !== false ? 'مبيعات' : null,
    account.allow_expenses ? 'مصروفات' : null,
    account.allow_deposits ? 'إيداع' : null,
    account.allow_withdrawals ? 'سحب' : null,
    account.allow_transfers ? 'تحويل' : null,
  ].filter(Boolean).join(' · ');
}

function accountScope(account: FinancialAccount): string {
  if (account.branch_scope === 'all_branches') return 'كل الفروع';
  if (account.branch_scope === 'selected_branches') {
    const count = account.branch_links?.length ?? 0;
    if (count === 1) return 'فرع واحد محدد';
    if (count === 2) return 'فرعان محددان';
    return `${count} فروع محددة`;
  }
  return 'نطاق غير محدد';
}

function FinancialAccountRow({
  account,
  onPress,
  selected,
}: {
  account: FinancialAccount;
  onPress: () => void;
  selected?: boolean;
}) {
  const c = useColors();
  const styles = useMemo(() => createStyles(c), [c]);
  const active = account.is_active !== false;
  const hasBalance = account.balance != null;
  const capabilities = accountCapabilities(account);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: Boolean(selected) }}
      accessibilityLabel={`${account.name}، ${hasBalance ? money(account.balance, account.currency ?? 'ج.م') : 'الرصيد غير متاح'}`}
      style={({ pressed }) => [
        styles.row,
        selected && styles.rowSelected,
        pressed && styles.rowPressed,
      ]}
    >
      <View style={[styles.accountMark, active && styles.accountMarkActive]}>
        <AppIcon name="account-balance-wallet" size={19} color={active ? c.accent : c.textCaption} weight={active ? 'duotone' : 'regular'} />
      </View>

      <View style={styles.body}>
        <View style={styles.titleRow}>
          <AppText style={styles.title} numberOfLines={1}>{account.name}</AppText>
          <AppBadge
            label={!active ? 'متوقف' : account.is_default ? 'افتراضي' : 'نشط'}
            tone={!active ? 'danger' : account.is_default ? 'info' : 'success'}
            dot
          />
        </View>
        <AppText style={styles.identity} numberOfLines={1}>
          {[account.provider_name, account.masked_identifier, paymentMethodLabel(account.payment_method)].filter(Boolean).join(' · ') || 'حساب مالي'}
        </AppText>
        <AppText style={styles.scope} numberOfLines={1}>
          {accountScope(account)}{capabilities ? ` · ${capabilities}` : ''}
        </AppText>
        {(account.reconciliation as { has_warning?: boolean } | null | undefined)?.has_warning === true ? (
          <View style={styles.warningRow}>
            <AppIcon name="warning-amber" size={14} color={c.warning} weight="fill" />
            <AppText style={styles.warning}>يحتاج مراجعة مطابقة</AppText>
          </View>
        ) : null}
      </View>

      <View style={styles.valueColumn}>
        <FinancialValue
          amount={hasBalance ? Number(account.balance) : '—'}
          currency={hasBalance ? (account.currency ?? 'ج.م') : undefined}
          level="inline"
          tone={hasBalance ? 'default' : 'muted'}
        />
        <AppText style={styles.balanceLabel}>الرصيد الحالي</AppText>
      </View>
      <AppIcon name={chevronForwardIcon()} size={16} color={c.textCaption} weight="bold" />
    </Pressable>
  );
}

export function FinancialAccountsScreen({
  navigation,
  route,
}: {
  navigation: Navigation;
  route?: { params?: { initialTab?: string } };
}) {
  const c = useColors();
  const toast = useToast();
  const styles = useMemo(() => createStyles(c), [c]);
  const { width } = useWindowDimensions();
  const tablet = isTablet(width);
  const user = useAuthStore((s) => s.user);
  const viewMode = useBranchStore((s) => s.viewMode);
  const branches = useBranchStore((s) => s.branches);
  const canManage = hasPermission(user, ['manage_financial_accounts', 'manage_treasuries', 'access_admin_routes']);
  const canSwitchToGlobal = canUseGlobalView(user);
  const isGlobal = viewMode === 'global';

  const initialTabKey = (ACCOUNT_TABS.some((t) => t.key === route?.params?.initialTab)
    ? route?.params?.initialTab
    : 'all') as AccountTab;

  const [activeTab, setActiveTab] = useState<AccountTab>(initialTabKey);
  const [statusFilter, setStatusFilter] = useState<'all' | '1' | '0'>('all');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedName, setSelectedName] = useState<string | undefined>();

  const [createMode, setCreateMode] = useState<'cash' | 'payment' | null>(null);
  const [createName, setCreateName] = useState('');
  const [cashBranchId, setCashBranchId] = useState('');
  const [useAsDrawer, setUseAsDrawer] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<SimplePaymentAccountPayload['simple_payment_method']>('card');
  const [paymentScope, setPaymentScope] = useState<'all' | 'selected' | 'unlinked'>('all');
  const [paymentBranchIds, setPaymentBranchIds] = useState<string[]>([]);
  const [openingBalance, setOpeningBalance] = useState('');
  const [createDefault, setCreateDefault] = useState(false);
  const [createActive, setCreateActive] = useState(true);
  const [createNotes, setCreateNotes] = useState('');
  const [createAllowSales, setCreateAllowSales] = useState(true);
  const [createAllowRefunds, setCreateAllowRefunds] = useState(true);
  const [createAllowExpenses, setCreateAllowExpenses] = useState(true);
  const [createAllowPayroll, setCreateAllowPayroll] = useState(true);
  const [createAllowSupplierPayments, setCreateAllowSupplierPayments] = useState(true);
  const [createAllowPurchasePayments, setCreateAllowPurchasePayments] = useState(true);
  const [createAllowDeposits, setCreateAllowDeposits] = useState(true);
  const [createAllowWithdrawals, setCreateAllowWithdrawals] = useState(true);
  const [createAllowTransfers, setCreateAllowTransfers] = useState(true);
  const [createSaving, setCreateSaving] = useState(false);

  const debounced = useDebouncedValue(query);
  const activeTabMeta = ACCOUNT_TABS.find((t) => t.key === activeTab);
  const params = useMemo(
    () => ({
      ...(debounced ? { search: debounced } : {}),
      ...(activeTabMeta?.paymentMethod ? { payment_method: activeTabMeta.paymentMethod } : {}),
      ...(statusFilter !== 'all' ? { is_active: statusFilter === '1' } : {}),
      per_page: 50,
    }),
    [activeTabMeta?.paymentMethod, debounced, statusFilter],
  );
  const { items, loading, refreshing, error, refresh, loadMore } = useListResource<FinancialAccount>(
    financialAccountsAPI.list,
    params,
  );
  useFocusRefresh(refresh);

  useEffect(() => {
    if (!tablet || items.length === 0) return;
    if (selectedId == null || !items.some((acc) => String(acc.id) === String(selectedId))) {
      setSelectedId(String(items[0].id));
      setSelectedName(items[0].name);
    }
  }, [tablet, items, selectedId]);

  const activeCount = items.filter((account) => account.is_active !== false).length;
  const balanceCount = items.filter((account) => account.balance != null).length;
  const warningCount = items.filter(
    (account) => (account.reconciliation as { has_warning?: boolean } | null | undefined)?.has_warning === true,
  ).length;
  const methodBalances = useMemo(() => {
    const groups: { key: string; label: string; total: number; count: number }[] = [
      { key: 'cash', label: 'نقدي وأدراج', total: 0, count: 0 },
      { key: 'card', label: 'بطاقات', total: 0, count: 0 },
      { key: 'instapay', label: 'إنستا باي', total: 0, count: 0 },
      { key: 'electronic_wallet', label: 'محافظ إلكترونية', total: 0, count: 0 },
      { key: 'bank_transfer', label: 'بنكي', total: 0, count: 0 },
      { key: 'payment_gateway', label: 'بوابات دفع', total: 0, count: 0 },
    ];
    const byMethod = new Map(groups.map((g) => [g.key, g]));
    for (const acc of items) {
      if (acc.is_active === false || acc.balance == null) continue;
      const g = byMethod.get(String(acc.payment_method ?? ''));
      if (g) {
        g.total += Number(acc.balance) || 0;
        g.count += 1;
      }
    }
    return groups;
  }, [items]);

  const openCreate = (mode: 'cash' | 'payment') => {
    if (!isGlobal) {
      if (canSwitchToGlobal) {
        void (async () => {
          await useBranchStore.getState().switchBranch(null);
          if (navigationRef.isReady()) {
            navigationRef.navigate('MoreTab', { screen: 'FinancialAccounts' });
          }
        })();
        return;
      }
      toast.error('إنشاء الخزن ووسائل الدفع مسموح من العرض العام (Global View) فقط.');
      return;
    }
    setCreateName('');
    setCashBranchId(branches[0]?.id ? String(branches[0].id) : '');
    setUseAsDrawer(false);
    setPaymentMethod('card');
    setPaymentScope('all');
    setPaymentBranchIds([]);
    setOpeningBalance('');
    setCreateDefault(false);
    setCreateActive(true);
    setCreateNotes('');
    setCreateAllowSales(true);
    setCreateAllowRefunds(true);
    setCreateAllowExpenses(true);
    setCreateAllowPayroll(true);
    setCreateAllowSupplierPayments(true);
    setCreateAllowPurchasePayments(true);
    setCreateAllowDeposits(true);
    setCreateAllowWithdrawals(true);
    setCreateAllowTransfers(true);
    setCreateMode(mode);
  };

  const togglePaymentBranch = (id: string) => {
    setPaymentBranchIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const submitCreate = async () => {
    if (!createName.trim()) {
      toast.error('أدخل اسم الحساب المالي.');
      return;
    }
    if (createMode === 'payment' && paymentScope === 'selected' && paymentBranchIds.length === 0) {
      toast.error('اختر فرعاً واحداً على الأقل أو غيّر النطاق.');
      return;
    }
    setCreateSaving(true);
    try {
      const opening = openingBalance.trim() ? Number(openingBalance) : undefined;
      if (createMode === 'cash') {
        await financialAccountsAPI.createSimpleCash({
          name: createName.trim(),
          branch_id: cashBranchId || null,
          ...(opening != null && Number.isFinite(opening) ? { opening_balance: opening } : {}),
          use_as_pos_drawer: useAsDrawer,
          is_default: createDefault,
          is_active: createActive,
          notes: createNotes.trim() || null,
        });
      } else {
        const createRes = await financialAccountsAPI.createSimplePayment({
          name: createName.trim(),
          simple_payment_method: paymentMethod,
          available_for_all_branches: paymentScope === 'all',
          is_unlinked_main_account: paymentScope === 'unlinked',
          ...(paymentScope === 'selected' ? { branch_ids: paymentBranchIds } : {}),
          ...(opening != null && Number.isFinite(opening) ? { opening_balance: opening } : {}),
          is_default: createDefault,
          is_active: createActive,
          notes: createNotes.trim() || null,
        });
        const created = extractData<FinancialAccount>(createRes);
        if (created?.id) {
          const branchScope: 'selected_branches' | 'all_branches' =
            paymentScope === 'all' || created.branch_scope === 'all_branches'
              ? 'all_branches'
              : 'selected_branches';
          await financialAccountsAPI
            .update(String(created.id), {
              name: createName.trim(),
              account_type: String(created.account_type || 'bank_account'),
              payment_method: String(created.payment_method || paymentMethod),
              currency: String(created.currency || 'EGP'),
              branch_scope: branchScope,
              branch_ids: paymentScope === 'selected' ? paymentBranchIds : [],
              is_active: createActive,
              is_default_global: createDefault,
              allow_sales: createAllowSales,
              allow_refunds: createAllowRefunds,
              allow_expenses: createAllowExpenses,
              allow_payroll: createAllowPayroll,
              allow_supplier_payments: createAllowSupplierPayments,
              allow_purchase_payments: createAllowPurchasePayments,
              allow_deposits: createAllowDeposits,
              allow_withdrawals: createAllowWithdrawals,
              allow_transfers: createAllowTransfers,
              notes: createNotes.trim() || null,
            })
            .catch(() => {});
        }
      }
      toast.success('تم إنشاء الحساب المالي بنجاح');
      setCreateMode(null);
      await refresh();
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setCreateSaving(false);
    }
  };

  const openAccount = (account: FinancialAccount) => {
    if (tablet) {
      setSelectedId(String(account.id));
      setSelectedName(account.name);
      return;
    }
    navigation.navigate('FinancialAccountDetail', { id: String(account.id), name: account.name });
  };

  return (
    <ListScreenLayout
      title="الحسابات المالية"
      subtitle="الأرصدة والحركة التشغيلية حسب الصلاحية ونطاق الفرع"
      noHeader
      searchValue={query}
      onSearchChange={setQuery}
      searchPlaceholder="بحث باسم الحساب أو مقدم الخدمة..."
      onRefresh={refresh}
      refreshing={refreshing}
      contentStyle={tablet ? { flex: 1 } : undefined}
      filters={
        <View style={{ gap: spacing.xs }}>
          <View style={styles.tabWrap}>
            {methodBalances.map((group) => (
              <View
                key={`bal-${group.key}`}
                style={{
                  paddingHorizontal: spacing.md,
                  paddingVertical: spacing.xs + 3,
                  borderRadius: radius.lg,
                  borderWidth: 1,
                  borderColor: c.borderSubtle,
                  backgroundColor: c.surfaceMuted,
                  minWidth: 118,
                  flexGrow: tablet ? 1 : 0,
                  gap: 2,
                }}
              >
                <AppText style={{ ...textStart, color: c.textMuted, fontFamily: fonts.medium, fontSize: typography.micro }}>
                  {group.label} ({group.count})
                </AppText>
                <FinancialValue amount={group.total} currency="ج.م" level="mini" align="start" />
              </View>
            ))}
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabStrip}>
            {ACCOUNT_TABS.map((tab) => (
              <AppChip
                key={tab.key}
                label={tab.label}
                active={activeTab === tab.key}
                onPress={() => setActiveTab(tab.key)}
              />
            ))}
            {STATUS_OPTS.slice(1).map((opt) => (
              <AppChip
                key={`st-${opt.value}`}
                label={opt.label}
                active={statusFilter === opt.value}
                onPress={() =>
                  setStatusFilter((prev) => (prev === opt.value ? 'all' : (opt.value as '1' | '0')))
                }
              />
            ))}
            {activeTab !== 'all' || statusFilter !== 'all' || query ? (
              <AppChip
                label="مسح الفلاتر"
                active={false}
                onPress={() => {
                  setActiveTab('all');
                  setStatusFilter('all');
                  setQuery('');
                }}
              />
            ) : null}
          </ScrollView>
        </View>
      }
      hero={{
        eyebrow: 'المالية',
        title: 'الحسابات المالية',
        subtitle: isGlobal
          ? 'افتح الحساب لمراجعة النشاط أو أنشئ خزنة ووسيلة دفع جديدة.'
          : 'افتح الحساب لمراجعة النشاط أو تنفيذ إيداع وسحب وتحويل مصرح به.',
        stats: [
          { label: 'حسابات ظاهرة', value: items.length },
          { label: 'نشطة', value: activeCount, tone: 'success' },
          { label: 'رصيد متاح', value: balanceCount },
          { label: 'مراجعة مطابقة', value: warningCount, tone: warningCount ? 'warning' : 'default' },
        ],
        actions: canManage ? (
          isGlobal ? (
            <View style={styles.heroActions}>
              <AppButton title="+ خزنة نقدي" size="sm" onPress={() => openCreate('cash')} />
              <AppButton title="+ وسيلة دفع" size="sm" variant="secondary" onPress={() => openCreate('payment')} />
            </View>
          ) : canSwitchToGlobal ? (
            <View style={styles.heroActions}>
              <AppButton
                title="العرض العام لإنشاء حساب"
                size="sm"
                variant="primary"
                onPress={() => openCreate('payment')}
              />
            </View>
          ) : undefined
        ) : undefined,
        compact: true,
      }}
    >
      <MasterDetailLayout
        emptyTitle="اختر حسابًا"
        emptyMessage="اختر حسابًا من القائمة لمراجعة الرصيد والحركة دون مغادرة الشاشة."
        masterWidth={420}
        master={
          <ResourceList
            data={items}
            loading={loading}
            refreshing={refreshing}
            error={error}
            onRefresh={refresh}
            onEndReached={loadMore}
            emptyTitle={
              activeTab !== 'all' || statusFilter !== 'all' || query
                ? 'لا توجد حسابات مطابقة للفلاتر'
                : 'لا توجد حسابات مالية متاحة ضمن صلاحياتك'
            }
            keyExtractor={(account) => String(account.id)}
            renderItem={({ item }) => (
              <FinancialAccountRow
                account={item}
                selected={tablet && selectedId === String(item.id)}
                onPress={() => openAccount(item)}
              />
            )}
          />
        }
        detail={
          selectedId ? (
            <FinancialAccountDetailScreen
              key={selectedId}
              route={{
                key: `embedded-${selectedId}`,
                name: 'FinancialAccountDetail',
                params: { id: selectedId, name: selectedName, embedded: true, onMutated: refresh },
              } as any}
              navigation={
                {
                  goBack: () => setSelectedId(null),
                  navigate: navigation.navigate as any,
                  setOptions: () => undefined,
                } as any
              }
            />
          ) : null
        }
      />

      <AppBottomSheet
        visible={Boolean(createMode)}
        onClose={() => { if (!createSaving) setCreateMode(null); }}
        title={createMode === 'cash' ? 'إنشاء خزنة / حساب نقدي' : 'إنشاء وسيلة دفع'}
        size="form"
        footer={
          <View style={{ ...flexRow, gap: spacing.sm }}>
            <AppButton
              title="إلغاء"
              variant="secondary"
              style={{ flex: 1 }}
              disabled={createSaving}
              onPress={() => setCreateMode(null)}
            />
            <AppButton
              title="إنشاء الحساب"
              style={{ flex: 1 }}
              loading={createSaving}
              onPress={() => void submitCreate()}
            />
          </View>
        }
      >
        <View style={{ gap: spacing.md, paddingBottom: spacing.lg }}>
          <AppInput
            label="اسم الحساب *"
            value={createName}
            onChangeText={setCreateName}
            placeholder={createMode === 'cash' ? 'الخزنة الرئيسية' : 'ماكينة فيزا / إنستا باي'}
          />
          {createMode === 'cash' ? (
            <>
              <AppSelect
                label="الفرع المرتبط"
                value={cashBranchId}
                options={[
                  { label: 'بدون فرع محدد (خزنة عامة)', value: '' },
                  ...branches.map((b) => ({ label: b.name, value: String(b.id) })),
                ]}
                onChange={setCashBranchId}
              />
              <View style={styles.switchRow}>
                <AppText style={styles.switchLabel}>استخدام كدرج نقطة بيع (POS)</AppText>
                <AppSwitch value={useAsDrawer} onValueChange={setUseAsDrawer} />
              </View>
            </>
          ) : (
            <>
              <AppSelect
                label="طريقة الدفع *"
                value={paymentMethod}
                options={PAYMENT_METHOD_OPTIONS}
                onChange={(v) => setPaymentMethod((v as SimplePaymentAccountPayload['simple_payment_method']) || 'card')}
              />
              <AppSelect
                label="نطاق الفروع"
                value={paymentScope}
                options={[
                  { label: 'متاح لكل الفروع', value: 'all' },
                  { label: 'فروع محددة', value: 'selected' },
                  { label: 'حساب رئيسي غير مرتبط بفرع', value: 'unlinked' },
                ]}
                onChange={(v) => setPaymentScope((v as 'all' | 'selected' | 'unlinked') || 'all')}
              />
              {paymentScope === 'selected' ? (
                <View style={styles.branchChipWrap}>
                  {branches.map((b) => {
                    const id = String(b.id);
                    const picked = paymentBranchIds.includes(id);
                    return (
                      <Pressable
                        key={id}
                        onPress={() => togglePaymentBranch(id)}
                        style={[styles.tabChip, picked && styles.tabChipActive]}
                      >
                        <AppText style={[styles.tabText, picked && styles.tabTextActive]}>{b.name}</AppText>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}
            </>
          )}
          <AppAmountInput label="الرصيد الافتتاحي" value={openingBalance} onChangeText={setOpeningBalance} />
          <View style={styles.switchRow}>
            <AppText style={styles.switchLabel}>حساب افتراضي</AppText>
            <AppSwitch value={createDefault} onValueChange={setCreateDefault} />
          </View>
          <View style={styles.switchRow}>
            <AppText style={styles.switchLabel}>حساب نشط</AppText>
            <AppSwitch value={createActive} onValueChange={setCreateActive} accessibilityLabel="حساب نشط" />
          </View>
          {createMode === 'payment' ? (
            <View style={{ gap: spacing.xs }}>
              <AppText style={[styles.switchLabel, { fontFamily: fonts.bold }]}>صلاحيات العمليات للحساب</AppText>
              <View style={styles.switchRow}>
                <AppText style={styles.switchLabel}>السماح بالمبيعات (POS)</AppText>
                <AppSwitch value={createAllowSales} onValueChange={setCreateAllowSales} accessibilityLabel="السماح بالمبيعات" />
              </View>
              <View style={styles.switchRow}>
                <AppText style={styles.switchLabel}>السماح بالمرتجعات</AppText>
                <AppSwitch value={createAllowRefunds} onValueChange={setCreateAllowRefunds} accessibilityLabel="السماح بالمرتجعات" />
              </View>
              <View style={styles.switchRow}>
                <AppText style={styles.switchLabel}>السماح بالمصروفات</AppText>
                <AppSwitch value={createAllowExpenses} onValueChange={setCreateAllowExpenses} accessibilityLabel="السماح بالمصروفات" />
              </View>
              <View style={styles.switchRow}>
                <AppText style={styles.switchLabel}>السماح بالرواتب</AppText>
                <AppSwitch value={createAllowPayroll} onValueChange={setCreateAllowPayroll} accessibilityLabel="السماح بالرواتب" />
              </View>
              <View style={styles.switchRow}>
                <AppText style={styles.switchLabel}>السماح بدفعات الموردين والمشتريات</AppText>
                <AppSwitch
                  value={createAllowSupplierPayments && createAllowPurchasePayments}
                  onValueChange={(v) => {
                    setCreateAllowSupplierPayments(v);
                    setCreateAllowPurchasePayments(v);
                  }}
                  accessibilityLabel="السماح بدفعات الموردين والمشتريات"
                />
              </View>
              <View style={styles.switchRow}>
                <AppText style={styles.switchLabel}>السماح بالإيداع والسحب والتحويل</AppText>
                <AppSwitch
                  value={createAllowDeposits && createAllowWithdrawals && createAllowTransfers}
                  onValueChange={(v) => {
                    setCreateAllowDeposits(v);
                    setCreateAllowWithdrawals(v);
                    setCreateAllowTransfers(v);
                  }}
                  accessibilityLabel="السماح بالإيداع والسحب والتحويل"
                />
              </View>
            </View>
          ) : null}
          <AppInput label="ملاحظات" value={createNotes} onChangeText={setCreateNotes} multiline />
        </View>
      </AppBottomSheet>
    </ListScreenLayout>
  );
}

function createStyles(c: ReturnType<typeof useColors>) {
  return StyleSheet.create({
    row: {
      ...flexRow,
      minHeight: 64,
      alignItems: 'center',
      gap: spacing.md,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: c.borderSubtle,
      backgroundColor: c.surface,
    },
    rowSelected: {
      backgroundColor: c.selectedSurface,
      borderStartWidth: 3,
      borderStartColor: c.accent,
    },
    rowPressed: { backgroundColor: c.surfaceMuted },
    accountMark: {
      width: 38,
      height: 38,
      borderRadius: radius.control,
      backgroundColor: c.surfaceMuted,
      borderWidth: 1,
      borderColor: c.borderSubtle,
      alignItems: 'center',
      justifyContent: 'center',
    },
    accountMarkActive: {
      backgroundColor: c.selectedSurface,
      borderColor: c.softPrimaryBorder,
    },
    body: { flex: 1, minWidth: 0, gap: 2 },
    titleRow: { ...flexRow, alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
    title: { ...textStart, flexShrink: 1, color: c.text, fontFamily: fonts.medium, fontWeight: '600', fontSize: typography.rowPrimary },
    identity: { ...textStart, color: c.textMuted, fontFamily: fonts.regular, fontSize: typography.rowSecondary },
    scope: { ...textStart, color: c.textCaption, fontFamily: fonts.regular, fontSize: typography.metadata },
    warningRow: { ...flexRow, alignItems: 'center', gap: spacing.xs },
    warning: { ...textStart, color: c.warning, fontFamily: fonts.medium, fontSize: typography.micro },
    valueColumn: { alignItems: 'flex-end', gap: 2, flexShrink: 0, maxWidth: '36%' },
    balanceLabel: { ...textStart, color: c.textCaption, fontFamily: fonts.regular, fontSize: typography.micro },
    tabStrip: { ...flexRow, gap: spacing.xs, paddingBottom: spacing.xs },
    tabWrap: { ...flexRow, flexWrap: 'wrap', gap: spacing.xs, paddingBottom: spacing.xs },
    tabChip: {
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs + 2,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: c.borderSubtle,
      backgroundColor: c.surface,
    },
    tabChipActive: {
      backgroundColor: c.primary,
      borderColor: c.primary,
    },
    tabText: { color: c.textMuted, fontFamily: fonts.medium, fontSize: typography.caption },
    tabTextActive: { color: c.primaryForeground, fontFamily: fonts.bold, fontWeight: '700' },
    filterRow: { ...flexRow, alignItems: 'flex-end', gap: spacing.sm },
    heroActions: { ...flexRow, flexWrap: 'wrap', gap: spacing.xs },
    branchChipWrap: { ...flexRow, flexWrap: 'wrap', gap: spacing.xs },
    switchRow: { ...flexRow, justifyContent: 'space-between', alignItems: 'center' },
    switchLabel: { ...textStart, color: c.text, fontFamily: fonts.medium, fontSize: typography.small },
  });
}
