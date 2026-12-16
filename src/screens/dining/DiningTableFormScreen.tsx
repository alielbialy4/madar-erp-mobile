import React, { useState } from 'react';
import { diningAPI } from '@/api/dining';
import { FormScreenLayout } from '@/components/layout';
import { FormSection } from '@/components/forms';
import { ConfirmDialog, useToast } from '@/components/feedback';
import { AppInput, AppSelect } from '@/components/ui';
import { emitDomainInvalidation } from '@/services/cache/domainInvalidation';
import { normalizeApiError } from '@/utils/errors';
import { hapticError, hapticSuccess } from '@/utils/haptics';

const SHAPE_OPTIONS = [
  { label: 'مربع', value: 'square' },
  { label: 'دائري', value: 'round' },
  { label: 'مستطيل', value: 'rectangle' },
];

const STATUS_OPTIONS = [
  { label: 'متاحة', value: 'available' },
  { label: 'مشغولة', value: 'occupied' },
  { label: 'محجوزة', value: 'reserved' },
  { label: 'مغلقة', value: 'closed' },
];

/**
 * Web DiningHalls table modal parity: create/update/delete table under a hall.
 */
export function DiningTableFormScreen({ route, navigation }: { route: any; navigation: any }) {
  const hallId = String(route.params?.hallId ?? '');
  const tableId = route.params?.tableId as string | undefined;
  const toast = useToast();
  const [name, setName] = useState(String(route.params?.name ?? ''));
  const [number, setNumber] = useState(String(route.params?.number ?? ''));
  const [capacity, setCapacity] = useState(String(route.params?.capacity ?? 4));
  const [shape, setShape] = useState(String(route.params?.shape ?? 'square'));
  const [status, setStatus] = useState(String(route.params?.status ?? 'available'));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState(false);

  const save = async () => {
    if (!name.trim()) {
      setError('اسم الطاولة مطلوب');
      return;
    }
    if (!tableId && !hallId) {
      setError('معرّف القاعة مطلوب لإنشاء طاولة');
      return;
    }
    const capacityNum = Number(capacity);
    if (!Number.isFinite(capacityNum) || capacityNum < 1) {
      setError('السعة يجب أن تكون رقماً موجباً');
      return;
    }
    setBusy(true);
    setError(null);
    const payload = {
      name: name.trim(),
      number: number.trim() || null,
      capacity: capacityNum,
      shape,
    };
    try {
      if (tableId) {
        await diningAPI.updateTable(tableId, payload);
        if (status && status !== route.params?.status) {
          await diningAPI.updateTableStatus(tableId, status);
        }
        toast.success('تم تحديث الطاولة');
      } else {
        await diningAPI.createTable(hallId, payload);
        toast.success('تم إنشاء الطاولة');
      }
      emitDomainInvalidation('dining');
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
    if (!tableId) return;
    setBusy(true);
    try {
      await diningAPI.deleteTable(tableId);
      emitDomainInvalidation('dining');
      toast.success('تم حذف الطاولة');
      emitDomainInvalidation('dining');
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

  return (
    <FormScreenLayout
      title={tableId ? 'تعديل طاولة' : 'طاولة جديدة'}
      onBack={navigation.goBack}
      onSave={() => void save()}
      saveLoading={busy}
      onDelete={tableId ? () => setDeleteConfirm(true) : undefined}
    >
      <FormSection title="بيانات الطاولة" icon="table-restaurant">
        {error ? <AppInput label="خطأ" value={error} editable={false} /> : null}
        <AppInput label="اسم الطاولة" value={name} onChangeText={setName} />
        <AppInput label="الرقم (اختياري)" value={number} onChangeText={setNumber} />
        <AppInput label="السعة" value={capacity} onChangeText={setCapacity} keyboardType="number-pad" />
        <AppSelect label="الشكل" value={shape} options={SHAPE_OPTIONS} onChange={(value) => setShape(value || 'square')} />
        {tableId ? (
          <AppSelect label="الحالة" value={status} options={STATUS_OPTIONS} onChange={(value) => setStatus(value || 'available')} />
        ) : null}
      </FormSection>
      <ConfirmDialog
        visible={deleteConfirm}
        title="حذف الطاولة"
        message="سيتم حذف الطاولة. لا تحذف طاولة عليها طلب نشط."
        confirmLabel="حذف"
        onConfirm={() => void remove()}
        onCancel={() => setDeleteConfirm(false)}
        loading={busy}
      />
    </FormScreenLayout>
  );
}
