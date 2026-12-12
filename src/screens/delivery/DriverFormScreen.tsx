import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { driversAPI, type DriverCompensationType, type DriverPayload } from '@/api/drivers';
import { FormScreenLayout } from '@/components/layout';
import { FormSection } from '@/components/forms';
import { AppBanner, AppLoadingState, ConfirmDialog, useToast } from '@/components/feedback';
import { AppBadge, AppButton, AppInput, AppSelect } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { FinancialValue } from '@/components/madar';
import { useColors } from '@/hooks/useColors';
import { usePermissions } from '@/hooks/usePermissions';
import { useBranchStore } from '@/store/branchStore';
import { extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { hapticError, hapticSuccess } from '@/utils/haptics';
import { fonts } from '@/constants/fonts';
import { flexRow, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';

const STATUS_OPTIONS = [
  { label: 'متاح', value: 'available' },
  { label: 'مشغول', value: 'busy' },
  { label: 'غير متصل', value: 'offline' },
];

const COMP_TYPE_OPTIONS: { label: string; value: DriverCompensationType }[] = [
  { label: 'رسوم التوصيل كاملة', value: 'delivery_fee_only' },
  { label: 'نسبة من رسوم التوصيل', value: 'delivery_fee_percentage' },
  { label: 'مبلغ ثابت لكل طلب', value: 'fixed_amount_per_order' },
  { label: 'راتب ثابت فقط', value: 'fixed_salary' },
  { label: 'راتب ثابت + رسوم التوصيل', value: 'fixed_salary_plus_delivery_fee' },
  { label: 'راتب ثابت + نسبة من التوصيل', value: 'fixed_salary_plus_delivery_percentage' },
  { label: 'راتب ثابت + مبلغ لكل طلب', value: 'fixed_salary_plus_fixed_per_order' },
  { label: 'تسوية يدوية', value: 'manual' },
];

const SALARY_PERIOD_OPTIONS = [
  { label: 'شهري', value: 'monthly' },
  { label: 'أسبوعي', value: 'weekly' },
  { label: 'يومي', value: 'daily' },
];

function usesSalary(t: DriverCompensationType): boolean {
  return (
    t === 'fixed_salary' ||
    t === 'fixed_salary_plus_delivery_fee' ||
    t === 'fixed_salary_plus_delivery_percentage' ||
    t === 'fixed_salary_plus_fixed_per_order'
  );
}

function usesDeliveryPercentage(t: DriverCompensationType): boolean {
  return t === 'delivery_fee_percentage' || t === 'fixed_salary_plus_delivery_percentage';
}

function usesFixedAmountPerOrder(t: DriverCompensationType): boolean {
  return t === 'fixed_amount_per_order' || t === 'fixed_salary_plus_fixed_per_order';
}

export function DriverFormScreen({ route, navigation }: { route: any; navigation: any }) {
  const id = route.params?.id as string | undefined;
  const c = useColors();
  const { width } = useWindowDimensions();
  const twoCol = width >= 720;
  const branches = useBranchStore((s) => s.branches);
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const viewMode = useBranchStore((s) => s.viewMode);
  const { can } = usePermissions();
  const canManage = can(['manage_drivers', 'access_admin_routes']);
  const toast = useToast();

  const [name, setName] = useState(route.params?.name ?? '');
  const [phone, setPhone] = useState('');
  const [branchId, setBranchId] = useState(activeBranch?.id ?? '');
  const [vehicleInfo, setVehicleInfo] = useState('');
  const [vehiclePlate, setVehiclePlate] = useState('');
  const [status, setStatus] = useState<'available' | 'busy' | 'offline'>('available');
  const [isActive, setIsActive] = useState(true);
  const [compType, setCompType] = useState<DriverCompensationType>('delivery_fee_only');
  const [salaryAmount, setSalaryAmount] = useState('');
  const [salaryPeriod, setSalaryPeriod] = useState<'daily' | 'weekly' | 'monthly'>('monthly');
  const [feePercentage, setFeePercentage] = useState('');
  const [perOrderAmount, setPerOrderAmount] = useState('');
  const [sampleFee, setSampleFee] = useState('30');
  const [compNotes, setCompNotes] = useState('');

  const [loading, setLoading] = useState(Boolean(id));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState(false);

  useEffect(() => {
    if (!id) {
      setLoading(false);
      return;
    }
    let mounted = true;
    setLoading(true);
    void driversAPI
      .getById(id)
      .then((res) => {
        if (!mounted) return;
        const row = extractData(res) as Record<string, unknown> | undefined;
        if (row) {
          setName(String(row.name ?? ''));
          setPhone(String(row.phone ?? ''));
          if (row.branch_id) setBranchId(String(row.branch_id));
          setVehicleInfo(row.vehicle_info != null ? String(row.vehicle_info) : '');
          setVehiclePlate(row.vehicle_plate != null ? String(row.vehicle_plate) : '');
          const rawStatus = String(row.status ?? 'available');
          setStatus(rawStatus === 'offline' ? 'offline' : rawStatus === 'busy' ? 'busy' : 'available');
          setIsActive(row.is_active !== false);
          const ct = String(row.compensation_type ?? 'delivery_fee_only') as DriverCompensationType;
          setCompType(ct);
          setSalaryAmount(row.fixed_salary_amount != null ? String(row.fixed_salary_amount) : '');
          const sp = String(row.fixed_salary_period ?? 'monthly');
          setSalaryPeriod(sp === 'daily' || sp === 'weekly' ? sp : 'monthly');
          setFeePercentage(row.delivery_fee_percentage != null ? String(row.delivery_fee_percentage) : '');
          setPerOrderAmount(row.fixed_amount_per_order != null ? String(row.fixed_amount_per_order) : '');
          setCompNotes(row.compensation_notes != null ? String(row.compensation_notes) : '');
        }
      })
      .catch((err) => {
        if (mounted) setError(normalizeApiError(err).message);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [id]);

  const branchOptions = useMemo(
    () => branches.map((b) => ({ label: b.name, value: b.id })),
    [branches],
  );

  const sampleOrderEarning = useMemo(() => {
    const fee = Math.max(0, Number(sampleFee) || 0);
    const pct = Math.max(0, Math.min(100, Number(feePercentage) || 0));
    const fixed = Math.max(0, Number(perOrderAmount) || 0);
    if (compType === 'delivery_fee_only' || compType === 'fixed_salary_plus_delivery_fee') return fee;
    if (compType === 'delivery_fee_percentage' || compType === 'fixed_salary_plus_delivery_percentage') {
      return Number(((fee * pct) / 100).toFixed(2));
    }
    if (compType === 'fixed_amount_per_order' || compType === 'fixed_salary_plus_fixed_per_order') return fixed;
    return 0;
  }, [compType, feePercentage, perOrderAmount, sampleFee]);

  const save = async () => {
    if (!canManage) {
      setError('ليست لديك صلاحية إدارة المندوبين');
      return;
    }
    const resolvedBranch = branchId || activeBranch?.id;
    if (!name.trim() || !phone.trim() || !resolvedBranch) {
      setError('الاسم والهاتف والفرع مطلوبة');
      return;
    }
    const parsedSalary = Number(salaryAmount);
    if (usesSalary(compType) && (!salaryAmount.trim() || !Number.isFinite(parsedSalary) || parsedSalary < 0)) {
      setError('أدخل مبلغ الراتب الثابت بشكل رقمي صحيح');
      return;
    }
    const parsedPct = Number(feePercentage);
    if (
      usesDeliveryPercentage(compType) &&
      (!feePercentage.trim() || !Number.isFinite(parsedPct) || parsedPct < 0 || parsedPct > 100)
    ) {
      setError('أدخل نسبة صحيحة من رسوم التوصيل (0-100)');
      return;
    }
    const parsedPerOrder = Number(perOrderAmount);
    if (
      usesFixedAmountPerOrder(compType) &&
      (!perOrderAmount.trim() || !Number.isFinite(parsedPerOrder) || parsedPerOrder < 0)
    ) {
      setError('أدخل المبلغ الثابت لكل طلب بشكل رقمي صحيح');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const payload: DriverPayload = {
        name: name.trim(),
        phone: phone.trim(),
        branch_id: resolvedBranch,
        vehicle_info: vehicleInfo.trim() || null,
        vehicle_plate: vehiclePlate.trim() || null,
        status,
        compensation_type: compType,
        fixed_salary_amount: usesSalary(compType) ? Number(salaryAmount || 0) : null,
        fixed_salary_period: usesSalary(compType) ? salaryPeriod : null,
        delivery_fee_percentage: usesDeliveryPercentage(compType) ? Number(feePercentage || 0) : null,
        fixed_amount_per_order: usesFixedAmountPerOrder(compType) ? Number(perOrderAmount || 0) : null,
        compensation_notes: compNotes.trim() || null,
      };
      if (id) await driversAPI.update(id, payload);
      else await driversAPI.create(payload);
      toast.success(id ? 'تم تحديث السائق' : 'تم إنشاء السائق');
      void hapticSuccess();
      navigation.goBack();
    } catch (err) {
      const msg = normalizeApiError(err).message;
      setError(msg);
      toast.error(msg);
      void hapticError();
    } finally {
      setBusy(false);
    }
  };

  const handleToggleActive = async () => {
    if (!id) return;
    setBusy(true);
    try {
      await driversAPI.toggleStatus(id);
      setIsActive((prev) => !prev);
      toast.success(isActive ? 'تم تعطيل السائق' : 'تم تفعيل السائق');
      void hapticSuccess();
    } catch (err) {
      const msg = normalizeApiError(err).message;
      setError(msg);
      toast.error(msg);
      void hapticError();
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!id) return;
    setBusy(true);
    try {
      await driversAPI.delete(id);
      toast.success('تم حذف السائق');
      void hapticSuccess();
      setDeleteConfirm(false);
      navigation.goBack();
    } catch (err) {
      const msg = normalizeApiError(err).message;
      setError(msg);
      toast.error(msg);
      void hapticError();
      setDeleteConfirm(false);
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <FormScreenLayout title={id ? 'تعديل سائق' : 'سائق جديد'} onBack={navigation.goBack}>
        <AppLoadingState message="جاري تحميل بيانات السائق…" />
      </FormScreenLayout>
    );
  }

  const showBranchSelect = viewMode === 'global' || branchOptions.length > 1;

  return (
    <FormScreenLayout
      title={id ? 'تعديل مندوب' : 'مندوب جديد'}
      onBack={navigation.goBack}
      onCancel={navigation.goBack}
      saveLabel={id ? 'حفظ التغييرات' : 'حفظ المندوب'}
      onSave={canManage ? () => void save() : undefined}
      saveLoading={busy}
      onDelete={canManage && id ? () => setDeleteConfirm(true) : undefined}
      heroTitle={id ? (name.trim() || 'ملف مندوب التوصيل') : 'إضافة مندوب توصيل جديد'}
      heroSubtitle="تحديد بيانات التواصل والمركبة وسياسة احتساب أجر التوصيل والتسوية"
      heroBadge={
        <AppBadge
          label={!isActive ? 'حساب معطل' : status === 'available' ? 'متاح ونشط' : status === 'busy' ? 'في مهمة' : 'غير متصل'}
          tone={!isActive ? 'danger' : status === 'available' ? 'success' : status === 'busy' ? 'warning' : 'neutral'}
          dot
        />
      }
      actions={
        id && canManage ? (
          <AppButton
            title={isActive ? 'تعطيل حساب المندوب' : 'تفعيل حساب المندوب'}
            variant={isActive ? 'dangerGhost' : 'secondary'}
            size="sm"
            onPress={() => void handleToggleActive()}
            loading={busy}
          />
        ) : undefined
      }
    >
      <FormSection title="بيانات المندوب والمركبة" subtitle="معلومات الهوية والتواصل والحالة التشغيلية" icon="delivery-dining">
        {error ? <AppBanner tone="danger" message={error} onDismiss={() => setError(null)} /> : null}
        <View style={{ flexDirection: twoCol ? 'row' : 'column', gap: spacing.sm }}>
          {showBranchSelect ? (
            <View style={{ flex: 1 }}>
              <AppSelect
                label="الفرع *"
                value={branchId || null}
                onChange={(v) => setBranchId(v ?? '')}
                options={branchOptions}
              />
            </View>
          ) : null}
          <View style={{ flex: 1 }}>
            <AppSelect
              label="الحالة التشغيلية"
              value={status}
              onChange={(v) => setStatus(v === 'offline' ? 'offline' : v === 'busy' ? 'busy' : 'available')}
              options={STATUS_OPTIONS}
            />
          </View>
        </View>

        <View style={{ flexDirection: twoCol ? 'row' : 'column', gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <AppInput label="الاسم *" value={name} onChangeText={setName} placeholder="مثال: أحمد محمد" />
          </View>
          <View style={{ flex: 1 }}>
            <AppInput label="الهاتف *" value={phone} onChangeText={setPhone} keyboardType="phone-pad" maxLength={30} placeholder="010..." />
          </View>
        </View>

        <View style={{ flexDirection: twoCol ? 'row' : 'column', gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <AppInput label="نوع المركبة" value={vehicleInfo} onChangeText={setVehicleInfo} placeholder="دراجة نارية / سيارة" />
          </View>
          <View style={{ flex: 1 }}>
            <AppInput label="رقم اللوحة" value={vehiclePlate} onChangeText={setVehiclePlate} placeholder="أ ب ج 123" />
          </View>
        </View>
      </FormSection>

      <FormSection title="نظام الأجر والتسوية" subtitle="يُطبق تلقائياً عند احتساب صافي عهدة المندوب" icon="payments">
        <View style={{ flexDirection: twoCol ? 'row' : 'column', gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <AppSelect
              label="نوع التعويض"
              value={compType}
              onChange={(v) => setCompType((v as DriverCompensationType) || 'delivery_fee_only')}
              options={COMP_TYPE_OPTIONS}
            />
          </View>
          <View style={{ flex: 1 }}>
            <AppInput
              label="معاينة على طلب رسوم توصيله (ج.م)"
              value={sampleFee}
              onChangeText={setSampleFee}
              keyboardType="decimal-pad"
            />
          </View>
        </View>

        {usesSalary(compType) ? (
          <View style={{ flexDirection: twoCol ? 'row' : 'column', gap: spacing.sm }}>
            <View style={{ flex: 1 }}>
              <AppInput
                label="الراتب الثابت *"
                value={salaryAmount}
                onChangeText={setSalaryAmount}
                keyboardType="decimal-pad"
                placeholder="0.00"
              />
            </View>
            <View style={{ flex: 1 }}>
              <AppSelect
                label="دورية الراتب *"
                value={salaryPeriod}
                onChange={(v) => setSalaryPeriod((v as 'daily' | 'weekly' | 'monthly') || 'monthly')}
                options={SALARY_PERIOD_OPTIONS}
              />
            </View>
          </View>
        ) : null}

        {usesDeliveryPercentage(compType) ? (
          <AppInput
            label="نسبة من رسوم التوصيل (%) *"
            value={feePercentage}
            onChangeText={setFeePercentage}
            keyboardType="decimal-pad"
            placeholder="50"
          />
        ) : null}
        {usesFixedAmountPerOrder(compType) ? (
          <AppInput
            label="مبلغ ثابت لكل طلب *"
            value={perOrderAmount}
            onChangeText={setPerOrderAmount}
            keyboardType="decimal-pad"
            placeholder="0.00"
          />
        ) : null}

        <View
          style={[
            styles.previewCard,
            { backgroundColor: c.softSuccess, borderColor: c.softSuccessBorder },
          ]}
        >
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[styles.previewTitle, { color: c.text }]}>أجر المندوب المتوقع للطلب في المعاينة</Text>
            <Text style={[styles.previewSub, { color: c.textMuted }]}>
              يُخصم هذا الأجر تلقائياً من عهدة التحصيل عند التسوية
            </Text>
          </View>
          <FinancialValue amount={sampleOrderEarning} currency="ج.م" level="value" tone="positive" />
        </View>

        <AppInput
          label="ملاحظات التعويض"
          value={compNotes}
          onChangeText={setCompNotes}
          multiline
          placeholder="أي اتفاقات أو شروط إضافية..."
        />
      </FormSection>

      <ConfirmDialog
        visible={deleteConfirm}
        title="حذف المندوب"
        message={`هل تريد حذف المندوب «${name}»؟ يشترط عدم وجود توصيلات نشطة أو عهد غير مسوّاة.`}
        confirmLabel="حذف"
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteConfirm(false)}
        loading={busy}
      />
    </FormScreenLayout>
  );
}

const styles = StyleSheet.create({
  previewCard: {
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  previewTitle: {
    ...textStart,
    fontFamily: fonts.bold,
    fontSize: typography.small,
  },
  previewSub: {
    ...textStart,
    fontFamily: fonts.medium,
    fontSize: typography.caption,
  },
});
