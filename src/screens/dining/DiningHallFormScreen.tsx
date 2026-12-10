import React, { useEffect, useState } from 'react';
import { diningAPI } from '@/api/dining';
import { FormScreenLayout } from '@/components/layout';
import { FormSection, SwitchRow } from '@/components/forms';
import { AppInlineAlert, AppLoadingState, ConfirmDialog, useToast } from '@/components/feedback';
import { AppInput } from '@/components/ui';
import { useBranchStore } from '@/store/branchStore';
import { extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { hapticError, hapticSuccess } from '@/utils/haptics';

export function DiningHallFormScreen({ route, navigation }: { route: any; navigation: any }) {
  const id = route.params?.id as string | undefined;
  const branch = useBranchStore((s) => s.activeBranch);
  const effectiveBranchId = (route.params?.branchId as string | undefined) ?? branch?.id;
  const toast = useToast();
  const [name, setName] = useState(route.params?.name ?? '');
  const [description, setDescription] = useState('');
  const [sortOrder, setSortOrder] = useState('0');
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
    void diningAPI
      .getHall(id)
      .then((res) => {
        if (!mounted) return;
        const row = extractData(res) as Record<string, unknown> | undefined;
        if (row) {
          setName(String(row.name ?? ''));
          setDescription(row.description != null ? String(row.description) : '');
          setSortOrder(row.sort_order != null ? String(row.sort_order) : '0');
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

  const save = async () => {
    if ((!id && !effectiveBranchId) || !name.trim()) {
      setError('اسم القاعة والفرع مطلوبان');
      return;
    }
    setBusy(true);
    setError(null);
    const parsedSort = parseInt(sortOrder, 10);
    const payload = {
      name: name.trim(),
      description: description.trim() || null,
      sort_order: Number.isFinite(parsedSort) ? parsedSort : 0,
      is_active: isActive,
    };
    try {
      if (id) {
        await diningAPI.updateHall(id, payload);
      } else {
        await diningAPI.createHall(effectiveBranchId!, payload);
      }
      toast.success(id ? 'تم تحديث القاعة' : 'تم إنشاء القاعة');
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
      await diningAPI.deleteHall(id);
      toast.success('تم حذف القاعة');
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
      <FormScreenLayout title={id ? 'تعديل قاعة' : 'قاعة جديدة'} onBack={navigation.goBack}>
        <AppLoadingState message="جاري تحميل بيانات القاعة…" />
      </FormScreenLayout>
    );
  }

  return (
    <FormScreenLayout
      title={id ? 'تعديل قاعة' : 'قاعة جديدة'}
      onBack={navigation.goBack}
      onSave={() => void save()}
      saveLoading={busy}
      onDelete={id ? () => setDeleteConfirm(true) : undefined}
    >
      {error ? <AppInlineAlert tone="danger" message={error} /> : null}
      <FormSection title="بيانات القاعة" icon="restaurant">
        <AppInput label="اسم القاعة" required value={name} onChangeText={setName} />
        <AppInput label="وصف (اختياري)" value={description} onChangeText={setDescription} multiline />
        <AppInput label="ترتيب العرض" value={sortOrder} onChangeText={setSortOrder} keyboardType="number-pad" />
        <SwitchRow label="القاعة نشطة" value={isActive} onValueChange={setIsActive} />
      </FormSection>
      <ConfirmDialog
        visible={deleteConfirm}
        title="حذف القاعة"
        message="سيتم حذف القاعة. تأكد أنه لا توجد طاولات نشطة مرتبطة."
        confirmLabel="حذف"
        onConfirm={() => void remove()}
        onCancel={() => setDeleteConfirm(false)}
        loading={busy}
      />
    </FormScreenLayout>
  );
}
