import React, { useEffect, useMemo, useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { deliveryZonesAPI } from '@/api/deliveryZones';
import { FormScreenLayout } from '@/components/layout';
import { FormSection, SwitchRow } from '@/components/forms';
import { AppBanner, AppLoadingState, ConfirmDialog, useToast } from '@/components/feedback';
import { AppBadge, AppInput, AppSelect } from '@/components/ui';
import { usePermissions } from '@/hooks/usePermissions';
import { useBranchStore } from '@/store/branchStore';
import { extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { hapticError, hapticSuccess } from '@/utils/haptics';
import { spacing } from '@/constants/spacing';

export function DeliveryZoneFormScreen({ route, navigation }: { route: any; navigation: any }) {
  const id = route.params?.id as string | undefined;
  const { width } = useWindowDimensions();
  const twoCol = width >= 720;
  const branches = useBranchStore((s) => s.branches);
  const branch = useBranchStore((s) => s.activeBranch);
  const viewMode = useBranchStore((s) => s.viewMode);
  const { can } = usePermissions();
  const canManage = can(['manage_deliveries', 'access_admin_routes']);
  const toast = useToast();
  const [branchId, setBranchId] = useState(branch?.id ?? '');
  const [name, setName] = useState('');
  const [fee, setFee] = useState('');
  const [sortOrder, setSortOrder] = useState('0');
  const [notes, setNotes] = useState('');
  const [isActive, setIsActive] = useState(true);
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
    void deliveryZonesAPI
      .getById(id)
      .then((res) => {
        if (!mounted) return;
        const row = extractData(res) as Record<string, unknown> | undefined;
        if (row) {
          if (row.branch_id) setBranchId(String(row.branch_id));
          setName(String(row.name ?? ''));
          setFee(row.delivery_fee != null ? String(row.delivery_fee) : '');
          setSortOrder(row.sort_order != null ? String(row.sort_order) : '0');
          setNotes(row.notes != null ? String(row.notes) : '');
          setIsActive(row.is_active !== false);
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

  const save = async () => {
    if (!canManage) {
      setError('ليست لديك صلاحية إدارة مناطق التوصيل');
      return;
    }
    const targetBranch = branchId || branch?.id;
    if (!targetBranch || !name.trim()) {
      setError('الفرع واسم المنطقة مطلوبان');
      return;
    }
    const parsedFee = fee.trim() === '' ? 0 : Number(fee);
    if (!Number.isFinite(parsedFee) || parsedFee < 0) {
      setError('أدخل رسوم توصيل رقمية صحيحة (0 أو أكبر)');
      return;
    }
    setBusy(true);
    setError(null);
    const parsedSort = Math.max(0, parseInt(sortOrder, 10) || 0);
    try {
      const payload = {
        branch_id: targetBranch,
        name: name.trim(),
        delivery_fee: parsedFee,
        is_active: isActive,
        sort_order: parsedSort,
        notes: notes.trim() || null,
      };
      if (id) await deliveryZonesAPI.update(id, payload);
      else await deliveryZonesAPI.create(payload);
      toast.success(id ? 'تم تحديث المنطقة' : 'تم إنشاء المنطقة');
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

  const remove = async () => {
    if (!id) return;
    setBusy(true);
    try {
      await deliveryZonesAPI.delete(id);
      toast.success('تم حذف المنطقة');
      void hapticSuccess();
      navigation.goBack();
    } catch (err) {
      const msg = normalizeApiError(err).message;
      setError(msg);
      toast.error(msg);
      void hapticError();
    } finally {
      setBusy(false);
      setDeleteConfirm(false);
    }
  };

  if (loading) {
    return (
      <FormScreenLayout title={id ? 'تعديل منطقة' : 'منطقة جديدة'} onBack={navigation.goBack}>
        <AppLoadingState message="جاري تحميل بيانات المنطقة…" />
      </FormScreenLayout>
    );
  }

  const showBranchSelect = viewMode === 'global' || branchOptions.length > 1;

  return (
    <FormScreenLayout
      title={id ? 'تعديل منطقة' : 'منطقة جديدة'}
      onBack={navigation.goBack}
      onCancel={navigation.goBack}
      saveLabel={id ? 'حفظ التغييرات' : 'حفظ المنطقة'}
      onSave={canManage ? () => void save() : undefined}
      saveLoading={busy}
      onDelete={canManage && id ? () => setDeleteConfirm(true) : undefined}
      heroTitle={id ? (name.trim() || 'تعديل منطقة التوصيل') : 'إضافة منطقة توصيل جديدة'}
      heroSubtitle="تحديد النطاق الجغرافي ورسوم التوصيل الافتراضية المرتبطة بالفرع"
      heroBadge={
        <AppBadge
          label={isActive ? 'منطقة نشطة' : 'منطقة معطلة'}
          tone={isActive ? 'success' : 'warning'}
          dot
        />
      }
    >
      <FormSection title="بيانات المنطقة والتسعير" subtitle="تُطبق رسوم المنطقة تلقائياً عند اختيارها في طلبات التوصيل" icon="map">
        {error ? <AppBanner tone="danger" message={error} onDismiss={() => setError(null)} /> : null}
        <View style={{ flexDirection: twoCol && showBranchSelect ? 'row' : 'column', gap: spacing.sm }}>
          {showBranchSelect ? (
            <View style={{ flex: 1 }}>
              <AppSelect
                label="الفرع *"
                value={branchId || null}
                onChange={(v) => setBranchId(v ?? '')}
                options={branchOptions}
                disabled={Boolean(id)}
              />
            </View>
          ) : null}
          <View style={{ flex: 1 }}>
            <AppInput label="اسم المنطقة *" value={name} onChangeText={setName} placeholder="مثال: وسط البلد / المعادي" />
          </View>
        </View>

        <View style={{ flexDirection: twoCol ? 'row' : 'column', gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <AppInput label="رسوم التوصيل (ج.م)" value={fee} onChangeText={setFee} keyboardType="decimal-pad" placeholder="0.00" />
          </View>
          <View style={{ flex: 1 }}>
            <AppInput label="ترتيب العرض" value={sortOrder} onChangeText={setSortOrder} keyboardType="number-pad" placeholder="0" />
          </View>
        </View>

        <AppInput label="ملاحظات" value={notes} onChangeText={setNotes} multiline placeholder="حدود التغطية أو تعليمات التوصيل..." />
        <SwitchRow label="المنطقة نشطة ومتاحة للاختيار في الطلبات" value={isActive} onValueChange={setIsActive} />
      </FormSection>
      <ConfirmDialog visible={deleteConfirm} title="حذف المنطقة" message="هل تريد حذف منطقة التوصيل؟" confirmLabel="حذف" onConfirm={() => void remove()} onCancel={() => setDeleteConfirm(false)} loading={busy} />
    </FormScreenLayout>
  );
}
