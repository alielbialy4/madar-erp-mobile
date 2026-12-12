import React, { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { shiftsAPI } from '@/api/shifts';
import { vaultsAPI } from '@/api/vaults';
import { ListScreenLayout } from '@/components/layout';
import { AppBadge, AppButton, AppIcon } from '@/components/ui';
import { FinancialRow, MadarSurface, MetricBlock, OperationalRow } from '@/components/madar';
import { AppBanner, AppEmptyState, AppErrorState, AppLoadingState } from '@/components/feedback';
import { ResourceList } from '@/components/lists';
import { useBranchStore } from '@/store/branchStore';
import { useColors } from '@/hooks/useColors';
import { useFocusRefresh } from '@/hooks/useFocusRefresh';
import { extractArray, extractData } from '@/utils/data';
import { dateText } from '@/utils/format';
import { flexRow } from '@/constants/layout';
import { normalizeApiError } from '@/utils/errors';
import { radius, spacing } from '@/constants/spacing';

export function VaultsScreen({ navigation }: { navigation: any }) {
  const c = useColors();
  const activeBranch = useBranchStore((state) => state.activeBranch);
  const viewMode = useBranchStore((state) => state.viewMode);
  const [vaults, setVaults] = useState<Record<string, unknown>[]>([]);
  const [shift, setShift] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [vaultsRes, shiftRes] = await Promise.all([
        vaultsAPI.list(),
        viewMode === 'branch' && activeBranch?.id
          ? shiftsAPI.current(activeBranch.id)
          : Promise.resolve({ data: null }),
      ]);
      setVaults(extractArray(vaultsRes));
      setShift(extractData<Record<string, unknown> | null>(shiftRes as never) ?? null);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [activeBranch, viewMode]);

  useEffect(() => {
    void load();
  }, [load]);
  useFocusRefresh(load);

  const shiftCashRaw = Number(shift?.expected_cash ?? shift?.starting_cash ?? 0);
  const totalVaultBalance = vaults.reduce((acc, v) => acc + Number(v.balance ?? 0), 0);

  const openCashAccounts = () => {
    navigation.navigate('FinancialAccounts', { initialTab: 'cash' });
  };

  return (
    <ListScreenLayout
      title="سجل الخزن (عرض توافقي)"
      subtitle="عرض أرصدة الخزن والانتقال إلى مساحة عمل الحسابات المالية"
      noHeader
      onBack={navigation.goBack}
      onRefresh={load}
      refreshing={loading}
      hero={{
        eyebrow: 'المالية والخزينة',
        title: 'الخزن والورديات',
        subtitle: 'تُنفّذ عمليات الإيداع والسحب والتحويل من مساحة عمل الحسابات المالية',
        compact: true,
        stats: [{ label: 'الخزن النشطة', value: vaults.length }],
        actions: (
          <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs }}>
            <AppButton title="الحسابات النقدية" size="sm" leftIcon="account-balance-wallet" onPress={openCashAccounts} />
            <AppButton
              title="حركات الخزنة"
              size="sm"
              variant="secondary"
              leftIcon="receipt-long"
              onPress={() => navigation.navigate('VaultTransactions')}
            />
            <AppButton
              title="الورديات"
              size="sm"
              variant="secondary"
              leftIcon="schedule"
              onPress={() => navigation.navigate('ShiftManagement')}
            />
          </View>
        ),
      }}
    >
      <View style={{ paddingHorizontal: spacing.lg, gap: spacing.md, paddingBottom: spacing.sm }}>
        <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.md }}>
          <MetricBlock label="إجمالي أرصدة الخزن" value={totalVaultBalance} currency="ج.م" level="B" tone="info" style={{ flex: 1, minWidth: 190 }} />
          <MetricBlock label="نقدية الوردية الحالية" value={shiftCashRaw} currency="ج.م" level="B" tone="positive" style={{ flex: 1, minWidth: 190 }} />
        </View>
        <AppBanner
          tone="info"
          message="هذا العرض للقراءة والتوافق؛ لإجراء إيداع أو سحب أو تحويل افتح الحساب النقدي المرتبط في «الحسابات المالية»."
        />
        {shift ? (
          <MadarSurface padded={false}>
            <OperationalRow
              primary={`وردية \u2066#${shift.shift_no ?? shift.id}\u2069`}
              secondary={dateText(String(shift.opened_at ?? ''))}
              statusLabel="مفتوحة"
              statusTone="success"
              amount={shiftCashRaw}
              currency="ج.م"
              onPress={() => navigation.navigate('ShiftManagement')}
            />
          </MadarSurface>
        ) : viewMode === 'branch' ? (
          <AppEmptyState title="لا توجد وردية نشطة لهذا الفرع" />
        ) : null}
      </View>

      {loading && vaults.length === 0 ? <AppLoadingState /> : null}
      {error && vaults.length === 0 ? <AppErrorState message={error} onRetry={load} /> : null}
      {!error || vaults.length > 0 ? (
        <ResourceList
          data={vaults}
          loading={false}
          refreshing={loading}
          onRefresh={load}
          emptyTitle="لا توجد خزن مسجلة"
          keyExtractor={(item, idx) => String(item.id ?? idx)}
          renderItem={({ item, index }) => {
            const linkedAccountId = item.financial_account_id
              ? String(item.financial_account_id)
              : null;
            const branchName = String((item.branch as { name?: string } | undefined)?.name ?? '');
            const rawAcctType = item.account_type ? String(item.account_type) : '';
            const acctType =
              ({
                cash_vault: 'خزنة نقدية',
                cash_drawer: 'درج كاشير',
                bank: 'حساب بنكي',
                electronic_wallet: 'محفظة إلكترونية',
                instapay: 'إنستا باي',
                card: 'بطاقة',
                payment_gateway: 'بوابة دفع',
              } as Record<string, string>)[rawAcctType] ?? rawAcctType;
            const masked = item.masked_identifier ? `\u2066${String(item.masked_identifier)}\u2069` : '';
            return (
              <FinancialRow
                primary={String(item.name ?? 'خزنة')}
                secondary={[branchName, masked, acctType].filter(Boolean).join('\u200F · \u200F') || 'فتح في الحسابات المالية'}
                leading={
                  <View
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: radius.lg,
                      borderWidth: 1,
                      borderColor: c.accentBorder,
                      backgroundColor: c.softPrimary,
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginEnd: spacing.xs,
                    }}
                  >
                    <AppIcon name="account-balance-wallet" size={19} color={c.accent} weight="duotone" />
                  </View>
                }
                amount={item.balance != null ? Number(item.balance) : 0}
                currency="ج.م"
                status={
                  <AppBadge
                    label={item.is_active === false ? 'غير نشطة' : 'نشطة'}
                    tone={item.is_active === false ? 'warning' : 'success'}
                    dot
                  />
                }
                showDivider={index < vaults.length - 1}
                onPress={() => {
                  if (linkedAccountId) {
                    navigation.navigate('FinancialAccountDetail', {
                      id: linkedAccountId,
                      name: String(item.name ?? ''),
                    });
                  } else {
                    openCashAccounts();
                  }
                }}
              />
            );
          }}
        />
      ) : null}
    </ListScreenLayout>
  );
}
