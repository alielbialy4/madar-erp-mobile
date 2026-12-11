import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { branchesManageAPI } from '@/api/branchesManage';
import { ListScreenLayout } from '@/components/layout';
import { AppBadge, AppButton, AppSectionHeader } from '@/components/ui';
import { AttentionBand, DenseRow, MadarSection, MadarSurface, MetricBlock } from '@/components/madar';
import { AppErrorState, AppLoadingState } from '@/components/feedback';
import { useBranchPrintSummary } from '@/hooks/useBranchPrintSummary';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { hasFeature } from '@/utils/permissions';
import { extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { money } from '@/utils/format';
import { spacing } from '@/constants/spacing';
import { flexRow } from '@/constants/layout';
import type { BranchManageRow, BranchSummary } from '@/types/branches';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { MoreStackParamList } from '@/types/navigation';

type Props = NativeStackScreenProps<MoreStackParamList, 'BranchDetail'>;

export function BranchDetailScreen({ route, navigation }: Props) {
  const id = String(route.params?.id ?? '');
  const user = useAuthStore((s) => s.user);
  const multiRegisterFeature = hasFeature(user, 'multi_register');
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const switchBranch = useBranchStore((s) => s.switchBranch);
  const printSummary = useBranchPrintSummary(id);

  const [branch, setBranch] = useState<BranchManageRow | null>(null);
  const [summary, setSummary] = useState<BranchSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showDetails, setShowDetails] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [bRes, sRes] = await Promise.all([
        branchesManageAPI.get(id),
        branchesManageAPI.summary(id).catch(() => null),
      ]);
      setBranch(extractData<BranchManageRow>(bRes) ?? null);
      setSummary(sRes ? extractData<BranchSummary>(sRes) ?? null : null);
      setError(null);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const isActivePos = activeBranch?.id === id;
  const statusLabel = branch?.status === 'inactive' ? 'غير نشط' : 'نشط';
  const isMultiRegister = branch?.register_mode === 'multi_register';

  const statusLine = printSummary.loading
    ? 'جاري تحميل حالة الطباعة…'
    : [
        printSummary.hasDefaultReceipt
          ? `إيصال: ${printSummary.defaultReceiptName}`
          : '⚠ لم تُحدَّد طابعة إيصال',
        printSummary.autoPrintReceipt ? 'طباعة تلقائية ✓' : 'طباعة يدوية',
        printSummary.enableKitchenPrint ? 'مطبخ ✓' : 'مطبخ ✗',
        `${printSummary.printerCount} طابعة`,
      ].join(' · ');

  if (loading && !branch) {
    return (
      <ListScreenLayout title="فرع" onBack={navigation.goBack}>
        <AppLoadingState message="جاري التحميل…" />
      </ListScreenLayout>
    );
  }

  if (error && !branch) {
    return (
      <ListScreenLayout title="فرع" onBack={navigation.goBack}>
        <AppErrorState message={error} onRetry={() => void load()} />
      </ListScreenLayout>
    );
  }

  return (
    <ListScreenLayout
      title={branch?.name ?? 'فرع'}
      subtitle={`${branch?.code ?? ''} · ${statusLabel}`}
      onBack={navigation.goBack}
      onRefresh={() => void load()}
      refreshing={loading}
      hero={{
        eyebrow: 'إدارة الفرع',
        title: branch?.name ?? 'فرع',
        subtitle: statusLine,
        compact: true,
      }}
    >
      <ScrollView contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.xl }}>
        <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs }}>
          <AppBadge label={statusLabel} tone={branch?.status === 'inactive' ? 'warning' : 'success'} />
          {branch?.is_main ? <AppBadge label="فرع رئيسي" tone="info" /> : null}
          <AppBadge
            label={isMultiRegister ? 'وضع الأدراج المتعددة' : 'وضع الدرج المشترك'}
            tone={isMultiRegister ? 'info' : 'neutral'}
          />
        </View>
        {!isActivePos ? (
          <AppButton
            title="تفعيل كفرع POS النشط"
            variant="secondary"
            onPress={() => void switchBranch(id)}
          />
        ) : (
          <AttentionBand
            title="حالة الفرع"
            items={[{ id: 'active-pos', title: 'الفرع النشط في POS', tone: 'info' }]}
          />
        )}

        {summary ? (
          <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.sm }}>
            <MetricBlock label="مبيعات اليوم" value={money(summary.today_sales ?? 0)} level="B" style={{ width: '48%' }} />
            <MetricBlock label="طلبات اليوم" value={String(summary.today_orders ?? 0)} level="B" style={{ width: '48%' }} />
            <MetricBlock label="مبيعات الشهر" value={money(summary.month_sales ?? 0)} level="B" style={{ width: '48%' }} />
            <MetricBlock label="قيمة المخزون" value={money(summary.inventory_value ?? 0)} level="B" style={{ width: '48%' }} />
          </View>
        ) : null}

        <AppSectionHeader title="الإعدادات" />
        <MadarSurface padded={false}>
          <DenseRow
            primary="بيانات الفرع"
            secondary="الاسم، الكود، المخزن، الخزينة"
            onPress={() => navigation.navigate('BranchForm', { id })}
            showDivider
          />
          <DenseRow
            primary="إعدادات POS"
            secondary="ضريبة، رسوم خدمة، خصومات"
            onPress={() => navigation.navigate('BranchPosSettings', { id })}
            showDivider
          />
          {(multiRegisterFeature || isMultiRegister) ? (
            <DenseRow
              primary="أجهزة الكاشير"
              secondary="إدارة نقاط البيع والربط بالأدراج"
              onPress={() => navigation.navigate('BranchRegisters', { id, name: branch?.name })}
              showDivider
            />
          ) : null}
          {multiRegisterFeature && !isMultiRegister ? (
            <DenseRow
              primary="ترقية تعدد الأجهزة"
              secondary="معالج تجهيز الأجهزة والأدراج للفرع"
              onPress={() => navigation.navigate('BranchMultiRegisterUpgrade', { id, name: branch?.name })}
              showDivider
            />
          ) : null}
          {(multiRegisterFeature || isMultiRegister) ? (
            <DenseRow
              primary="تبديل وضع أجهزة الكاشير"
              secondary="فحص الجاهزية وسجل التحولات"
              onPress={() => navigation.navigate('MultiRegisterCutover', { id, name: branch?.name })}
              showDivider
            />
          ) : null}
          <DenseRow
            primary="الطباعة والإيصالات"
            secondary={statusLine}
            onPress={() => navigation.navigate('BranchPrintHub', { id })}
            showDivider={false}
          />
        </MadarSurface>

        <AppButton
          title={showDetails ? 'إخفاء التفاصيل' : 'عرض تفاصيل الفرع'}
          variant="secondary"
          onPress={() => setShowDetails((v) => !v)}
        />

        {showDetails && branch ? (
          <MadarSection title="تفاصيل الفرع">
            <MadarSurface padded={false}>
              <DenseRow primary="الموقع" secondary={branch.location ?? '—'} />
              <DenseRow primary="العنوان" secondary={branch.address ?? '—'} />
              <DenseRow primary="هاتف" secondary={branch.contact_info?.phone ?? branch.phone ?? '—'} />
              <DenseRow primary="بريد" secondary={branch.contact_info?.email ?? branch.email ?? '—'} />
              <DenseRow primary="المخزن الافتراضي" secondary={branch.default_warehouse?.name ?? branch.warehouse?.name ?? '—'} />
              <DenseRow primary="الخزينة الافتراضية" secondary={branch.default_vault?.name ?? branch.vault?.name ?? '—'} />
              <DenseRow primary="عدد المخازن" secondary={String(branch.warehouses_count ?? branch.warehouses?.length ?? 0)} />
              <DenseRow primary="عدد الخزائن" secondary={String(branch.vaults_count ?? branch.vaults?.length ?? 0)} />
              <DenseRow primary="الصالات" secondary={String(branch.dining_halls_count ?? branch.dining_halls?.length ?? 0)} />
              <DenseRow primary="الطاولات" secondary={String(branch.dining_tables_count ?? 0)} />
              <DenseRow primary="الأقسام" secondary={String(branch.sections_count ?? branch.sections?.length ?? 0)} />
              <DenseRow primary="الموظفين" secondary={String(branch.users_count ?? 0)} />
              <DenseRow
                primary="فرع رئيسي"
                secondary={branch.is_main ? 'نعم' : 'لا'}
                showDivider={Boolean(
                  (branch.warehouses && branch.warehouses.length > 0) ||
                    (branch.vaults && branch.vaults.length > 0) ||
                    (branch.dining_halls && branch.dining_halls.length > 0) ||
                    (branch.sections && branch.sections.length > 0),
                )}
              />
              {branch.warehouses && branch.warehouses.length > 0 ? (
                <DenseRow
                  primary="المخازن المرتبطة"
                  secondary={branch.warehouses.map((w) => `${w.name} (${w.code})`).join(' · ')}
                  showDivider={Boolean(
                    (branch.vaults && branch.vaults.length > 0) ||
                      (branch.dining_halls && branch.dining_halls.length > 0) ||
                      (branch.sections && branch.sections.length > 0),
                  )}
                />
              ) : null}
              {branch.vaults && branch.vaults.length > 0 ? (
                <DenseRow
                  primary="الخزائن المرتبطة"
                  secondary={branch.vaults.map((v) => v.name).join(' · ')}
                  showDivider={Boolean(
                    (branch.dining_halls && branch.dining_halls.length > 0) ||
                      (branch.sections && branch.sections.length > 0),
                  )}
                />
              ) : null}
              {branch.dining_halls && branch.dining_halls.length > 0 ? (
                <DenseRow
                  primary="صالات الطعام"
                  secondary={branch.dining_halls.map((h) => `${h.name} (${h.tables?.length ?? 0})`).join(' · ')}
                  showDivider={Boolean(branch.sections && branch.sections.length > 0)}
                />
              ) : null}
              {branch.sections && branch.sections.length > 0 ? (
                <DenseRow
                  primary="أقسام الفرع"
                  secondary={branch.sections.map((s) => s.name).join(' · ')}
                  showDivider={false}
                />
              ) : null}
            </MadarSurface>
          </MadarSection>
        ) : null}
      </ScrollView>
    </ListScreenLayout>
  );
}
