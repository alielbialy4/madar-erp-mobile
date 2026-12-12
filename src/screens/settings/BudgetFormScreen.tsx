import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { budgetsAPI, type Budget, type BudgetScope, type BudgetSection, type BudgetStatus } from '@/api/budgets';
import { FormSection } from '@/components/forms';
import { AppBanner, AppLoadingState, ConfirmDialog, useToast } from '@/components/feedback';
import { FormScreenLayout } from '@/components/layout';
import { AppAmountInput, AppBadge, AppButton, AppInput, AppSelect } from '@/components/ui';
import { AppText } from '@/components/ui/AppText';
import { MetricBlock } from '@/components/madar';
import type { SelectOption } from '@/components/ui/AppSelect';
import { flexRow, textStart } from '@/constants/layout';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { useColors } from '@/hooks/useColors';
import { extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { money } from '@/utils/format';
import { hasPermission } from '@/utils/permissions';
import { BUDGET_MONTHS, budgetGridToLines, budgetGridTotal, linesToBudgetGrid, type BudgetGridRow } from '@/utils/budgets';

const monthLabels = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const monthOptions: SelectOption[] = BUDGET_MONTHS.map((month) => ({ label: monthLabels[month - 1], value: String(month) }));
const scopeOptions: SelectOption[] = [{ label: 'الشركة', value: 'company' }, { label: 'فرع', value: 'branch' }];
const sectionOptions: SelectOption[] = [{ label: 'العمالة', value: 'labor' }, { label: 'المصروفات التشغيلية', value: 'opex' }];
const sectionLabel: Record<BudgetSection, string> = { revenue: 'الإيرادات', cogs: 'تكلفة المبيعات', labor: 'العمالة', opex: 'المصروفات التشغيلية' };

type FormState = { name: string; year: string; scope: BudgetScope; branchId: string; notes: string };
const emptyForm = (): FormState => ({ name: '', year: String(new Date().getFullYear()), scope: 'company', branchId: '', notes: '' });

const budgetStatusMeta = (status?: BudgetStatus): { label: string; tone: 'default' | 'success' | 'warning' } => {
  if (!status) return { label: 'موازنة جديدة', tone: 'warning' };
  if (status === 'active') return { label: 'نشط', tone: 'success' };
  if (status === 'closed') return { label: 'مغلق', tone: 'default' };
  return { label: 'مسودة', tone: 'warning' };
};

export function BudgetFormScreen({ navigation, route }: { navigation: any; route: any }) {
  const id = route.params?.id as string | undefined;
  const c = useColors();
  const { width } = useWindowDimensions();
  const wideRow = width >= 640;
  const toast = useToast();
  const user = useAuthStore((state) => state.user);
  const branches = useBranchStore((state) => state.branches);
  const canView = hasPermission(user, ['view_budgets', 'manage_budgets']);
  const canManage = hasPermission(user, 'manage_budgets');
  const [budget, setBudget] = useState<Budget | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [grid, setGrid] = useState<BudgetGridRow[]>([]);
  const [month, setMonth] = useState(1);
  const [loading, setLoading] = useState(Boolean(id));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteVisible, setDeleteVisible] = useState(false);
  const [lifecycleConfirm, setLifecycleConfirm] = useState<'activate' | 'close' | null>(null);

  const branchOptions = useMemo<SelectOption[]>(() => branches.map((branch) => ({ label: branch.name, value: String(branch.id) })), [branches]);
  const editable = canManage && budget?.status !== 'closed';

  const hydrate = useCallback((row: Budget) => {
    setBudget(row);
    setForm({ name: row.name, year: String(row.year), scope: row.scope, branchId: row.branch_id || '', notes: row.notes || '' });
    setGrid(linesToBudgetGrid(row.lines || []));
  }, []);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    budgetsAPI.get(id)
      .then((response) => {
        const row = extractData<Budget>(response);
        if (row) hydrate(row);
      })
      .catch((err) => setError(normalizeApiError(err).message))
      .finally(() => setLoading(false));
  }, [hydrate, id]);

  const patch = (value: Partial<FormState>) => setForm((current) => ({ ...current, ...value }));
  const patchLine = (key: string, value: Partial<BudgetGridRow>) => setGrid((rows) => rows.map((row) => row.key === key ? { ...row, ...value } : row));
  const patchAmount = (key: string, value: string) => setGrid((rows) => rows.map((row) => row.key === key ? {
    ...row,
    amounts: { ...row.amounts, [month]: Number.isFinite(Number(value)) ? Number(value) : 0 },
  } : row));

  const save = async () => {
    if (!canManage) {
      setError('ليس لديك صلاحية إدارة الموازنات.');
      return;
    }
    const parsedYear = Number(form.year);
    if (!form.name.trim() || !Number.isInteger(parsedYear) || parsedYear < 2000 || parsedYear > 2200) {
      setError('أدخل اسم الموازنة وسنة صحيحة.');
      return;
    }
    if (form.scope === 'branch' && !form.branchId) {
      setError('اختر الفرع للموازنة الفرعية.');
      return;
    }
    if (budget?.status === 'closed') {
      setError('الموازنة المغلقة للعرض فقط.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (budget) {
        const updated = await budgetsAPI.update(budget.id, { name: form.name.trim(), notes: form.notes.trim() || null });
        const lines = await budgetsAPI.updateLines(budget.id, budgetGridToLines(grid));
        hydrate(extractData<Budget>(lines) ?? extractData<Budget>(updated) ?? budget);
        toast.success('تم حفظ الموازنة وخطوطها');
      } else {
        const created = await budgetsAPI.create({
          name: form.name.trim(),
          year: parsedYear,
          scope: form.scope,
          branch_id: form.scope === 'branch' ? form.branchId : null,
          notes: form.notes.trim() || null,
        });
        const row = extractData<Budget>(created);
        if (!row) throw new Error('لم يعِد الخادم الموازنة المنشأة.');
        if (grid.length) {
          const withLines = await budgetsAPI.updateLines(row.id, budgetGridToLines(grid));
          hydrate(extractData<Budget>(withLines) ?? row);
        } else {
          hydrate(row);
        }
        toast.success('تم إنشاء الموازنة');
        navigation.replace('BudgetForm', { id: row.id });
      }
    } catch (err) {
      const message = normalizeApiError(err).message;
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };

  const runAction = async (action: 'seed' | 'sync' | 'clone') => {
    if (!budget || !canManage) return;
    setBusy(true);
    try {
      const response = action === 'seed'
        ? await budgetsAPI.seedFromActuals(budget.id, budget.year - 1)
        : action === 'sync'
          ? await budgetsAPI.syncCategories(budget.id)
          : await budgetsAPI.clone(budget.id, budget.year + 1);
      const row = extractData<Budget>(response);
      if (!row) throw new Error('لم يعِد الخادم بيانات الموازنة.');
      if (action === 'clone') {
        toast.success('تم نسخ الموازنة للسنة التالية');
        navigation.push('BudgetForm', { id: row.id });
      } else {
        hydrate(row);
        toast.success(action === 'seed' ? 'تمت تعبئة الخطوط من بيانات السنة السابقة' : 'تمت مزامنة تصنيفات المصروفات');
      }
    } catch (err) {
      const message = normalizeApiError(err).message;
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };

  const runLifecycle = async () => {
    if (!budget || !canManage || !lifecycleConfirm) return;
    setBusy(true);
    try {
      const response =
        lifecycleConfirm === 'activate'
          ? await budgetsAPI.activate(budget.id)
          : await budgetsAPI.close(budget.id);
      const row = extractData<Budget>(response);
      if (row) hydrate(row);
      toast.success(lifecycleConfirm === 'activate' ? 'تم تفعيل الموازنة' : 'تم إغلاق الموازنة');
      setLifecycleConfirm(null);
    } catch (err) {
      const message = normalizeApiError(err).message;
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!budget || !canManage) return;
    setBusy(true);
    try {
      await budgetsAPI.remove(budget.id);
      toast.success('تم حذف الموازنة');
      navigation.navigate('Budgets');
    } catch (err) {
      const message = normalizeApiError(err).message;
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
      setDeleteVisible(false);
    }
  };

  if (!canView) {
    return <FormScreenLayout title="الموازنة" onBack={navigation.goBack}><AppText>ليس لديك صلاحية عرض الموازنات.</AppText></FormScreenLayout>;
  }
  if (loading) {
    return <FormScreenLayout title="الموازنة" onBack={navigation.goBack}><AppLoadingState variant="skeleton" skeletonRows={6} /></FormScreenLayout>;
  }

  const revenue = budgetGridTotal(grid, 'revenue');
  const expenses = budgetGridTotal(grid) - revenue;
  const netPlan = revenue - expenses;
  return (
    <FormScreenLayout
      title={budget ? 'تعديل موازنة' : 'موازنة جديدة'}
      subtitle={budget?.status === 'closed' ? 'الموازنة مغلقة للعرض فقط' : undefined}
      onBack={navigation.goBack}
      onCancel={navigation.goBack}
      cancelLabel="إلغاء"
      onSave={editable || !budget ? () => void save() : undefined}
      saveLabel={budget ? 'حفظ التعديلات' : 'إنشاء الموازنة'}
      saveLoading={busy}
      onDelete={canManage && budget && budget.status !== 'active' ? () => setDeleteVisible(true) : undefined}
      deleteLabel="حذف"
      heroTitle={budget?.name || form.name || 'موازنة جديدة'}
      heroSubtitle={budget ? `${budget.year}\u200F · \u200F${budget.scope === 'company' ? 'الشركة' : budget.branch?.name || 'فرع'}` : 'إعداد موازنة سنوية'}
      heroBadge={(() => {
        const meta = budgetStatusMeta(budget?.status);
        return <AppBadge label={meta.label} tone={meta.tone} />;
      })()}
      heroAmount={budget ? money(Number(budget.annual_total ?? revenue + expenses)) : undefined}
      actions={budget && canManage ? (
        <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.sm }}>
          {budget.status !== 'active' && budget.status !== 'closed' ? (
            <AppButton
              title="تفعيل الموازنة"
              leftIcon="check-circle"
              size="sm"
              loading={busy}
              onPress={() => setLifecycleConfirm('activate')}
            />
          ) : null}
          {budget.status === 'active' ? (
            <AppButton
              title="إغلاق الموازنة"
              variant="secondary"
              leftIcon="lock"
              size="sm"
              loading={busy}
              onPress={() => setLifecycleConfirm('close')}
            />
          ) : null}
          {budget.status !== 'closed' ? (
            <AppButton title="تعبئة من الفعلي" variant="secondary" leftIcon="auto-fix-high" size="sm" loading={busy} onPress={() => void runAction('seed')} />
          ) : null}
          {budget.status !== 'closed' ? (
            <AppButton title="مزامنة التصنيفات" variant="secondary" leftIcon="sync" size="sm" loading={busy} onPress={() => void runAction('sync')} />
          ) : null}
          <AppButton title="نسخ للسنة التالية" variant="secondary" leftIcon="content-copy" size="sm" loading={busy} onPress={() => void runAction('clone')} />
        </View>
      ) : undefined}
    >
      {error ? <AppBanner tone="danger" message={error} onDismiss={() => setError(null)} /> : null}
      <FormSection title="بيانات الموازنة" subtitle="تحديد النطاق المالي والسنة المستهدفة" icon="account-balance-wallet">
        <View style={wideRow ? styles.twoColRow : styles.oneColRow}>
          <View style={wideRow ? styles.col : undefined}>
            <AppInput label="اسم الموازنة" value={form.name} onChangeText={(value) => patch({ name: value })} required editable={!budget || editable} />
          </View>
          <View style={wideRow ? styles.col : undefined}>
            <AppInput label="السنة" value={form.year} onChangeText={(value) => patch({ year: value })} keyboardType="numeric" required editable={!budget} />
          </View>
        </View>
        <View style={wideRow ? styles.twoColRow : styles.oneColRow}>
          <View style={wideRow ? styles.col : undefined}>
            <AppSelect label="النطاق" value={form.scope} options={scopeOptions} disabled={Boolean(budget)} onChange={(value) => patch({ scope: value as BudgetScope })} />
          </View>
          {form.scope === 'branch' ? (
            <View style={wideRow ? styles.col : undefined}>
              <AppSelect label="الفرع" value={form.branchId} options={branchOptions} disabled={Boolean(budget)} onChange={(value) => patch({ branchId: value })} required />
            </View>
          ) : null}
        </View>
        <AppInput label="ملاحظات" value={form.notes} onChangeText={(value) => patch({ notes: value })} multiline numberOfLines={3} editable={!budget || editable} />
      </FormSection>
      {budget ? (
        <>
          <FormSection title="ملخص سنوي" subtitle="مقارنة الإيرادات والمصروفات المخططة لكامل السنة" icon="insights">
            <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.sm }}>
              <MetricBlock label="الإيرادات المخططة" value={revenue} currency="ج.م" level="B" tone="positive" style={{ flex: 1, minWidth: 160 }} />
              <MetricBlock label="المصروفات المخططة" value={expenses} currency="ج.م" level="B" tone="negative" style={{ flex: 1, minWidth: 160 }} />
              <MetricBlock
                label="صافي الموازنة"
                value={netPlan}
                currency="ج.م"
                level="B"
                tone={netPlan >= 0 ? 'positive' : 'negative'}
                style={{ flex: 1, minWidth: 160 }}
              />
            </View>
          </FormSection>
          <FormSection title="خطوط الموازنة الشهرية" subtitle="اختر الشهر لتعديل التقديرات المالية لكل بند" icon="calendar-month">
            <AppSelect label="الشهر" value={String(month)} options={monthOptions} onChange={(value) => setMonth(Number(value))} />
            {grid.length === 0 ? (
              <AppBanner tone="info" message="لا توجد بنود بعد. استخدم «مزامنة التصنيفات» أو «تعبئة من الفعلي» لإنشاء البنود تلقائياً." />
            ) : null}
            {grid.map((row) => (
              <View key={row.key} style={[styles.lineCard, { borderColor: c.borderSubtle, backgroundColor: c.surfaceMuted }]}>
                <View style={styles.lineHeading}>
                  <AppText style={[styles.lineLabel, { color: c.text }]}>{row.label}</AppText>
                  <AppBadge label={sectionLabel[row.section]} tone={row.section === 'revenue' ? 'success' : row.section === 'labor' ? 'info' : 'warning'} />
                </View>
                <View style={wideRow ? styles.twoColRow : styles.oneColRow}>
                  {row.section === 'labor' || row.section === 'opex' ? (
                    <View style={wideRow ? styles.col : undefined}>
                      <AppSelect label="القسم" value={row.section} options={sectionOptions} onChange={(value) => patchLine(row.key, { section: value as BudgetSection })} disabled={!editable} />
                    </View>
                  ) : null}
                  <View style={wideRow ? styles.col : undefined}>
                    <AppAmountInput
                      label={`قيمة ${monthLabels[month - 1]}`}
                      value={String(row.amounts[month] ?? 0)}
                      onChangeText={(value) => patchAmount(row.key, value)}
                      editable={editable}
                    />
                  </View>
                </View>
              </View>
            ))}
          </FormSection>
        </>
      ) : null}
      <ConfirmDialog
        visible={Boolean(lifecycleConfirm)}
        title={lifecycleConfirm === 'activate' ? 'تفعيل الموازنة' : 'إغلاق الموازنة'}
        message={
          lifecycleConfirm === 'activate'
            ? 'سيتم اعتماد هذه الموازنة للاستخدام التشغيلي.'
            : 'سيتم إغلاق الموازنة ومنع تعديل بنودها بعد الإغلاق.'
        }
        confirmLabel="تأكيد"
        loading={busy}
        onCancel={() => setLifecycleConfirm(null)}
        onConfirm={() => void runLifecycle()}
      />
      <ConfirmDialog visible={deleteVisible} title="حذف الموازنة" message="لا يمكن التراجع عن الحذف." confirmLabel="حذف" loading={busy} onCancel={() => setDeleteVisible(false)} onConfirm={() => void remove()} />
    </FormScreenLayout>
  );
}

const styles = StyleSheet.create({
  twoColRow: { ...flexRow, gap: spacing.md },
  oneColRow: { gap: spacing.md },
  col: { flex: 1 },
  lineCard: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  lineHeading: {
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  lineLabel: {
    ...textStart,
    flex: 1,
    fontFamily: fonts.bold,
    fontWeight: '700',
    fontSize: typography.body,
  },
});
