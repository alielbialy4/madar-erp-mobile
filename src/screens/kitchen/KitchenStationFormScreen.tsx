import React, { useEffect, useState } from 'react';
import { kitchenStationsAPI, type KitchenStationPayload } from '@/api/kitchenStations';
import { FormScreenLayout } from '@/components/layout';
import { FormSection, SwitchRow } from '@/components/forms';
import { AppLoadingState, ConfirmDialog, useToast } from '@/components/feedback';
import { AppInput } from '@/components/ui';
import { useBranchStore } from '@/store/branchStore';
import { extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { hapticError, hapticSuccess } from '@/utils/haptics';

export function KitchenStationFormScreen({ route, navigation }: { navigation: any; route: any }) {
  const id = route.params?.id as string | undefined;
  const branch = useBranchStore((s) => s.activeBranch);
  const toast = useToast();
  const [name, setName] = useState(route.params?.name ?? '');
  const [code, setCode] = useState('');
  const [printerName, setPrinterName] = useState('');
  const [autoPrintEnabled, setAutoPrintEnabled] = useState(false);
  const [copiesCount, setCopiesCount] = useState('1');
  const [slaMinutes, setSlaMinutes] = useState('');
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
    void kitchenStationsAPI
      .get(id)
      .then((res) => {
        if (!mounted) return;
        const row = extractData(res) as Record<string, unknown> | undefined;
        if (row) {
          setName(String(row.name ?? ''));
          setCode(row.code != null ? String(row.code) : '');
          setPrinterName(row.printer_name != null ? String(row.printer_name) : '');
          setAutoPrintEnabled(Boolean(row.auto_print_enabled));
          setCopiesCount(row.copies_count != null ? String(row.copies_count) : '1');
          setSlaMinutes(row.sla_minutes != null ? String(row.sla_minutes) : '');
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

  const save = async () => {
    if (!name.trim()) {
      setError('اسم المحطة مطلوب');
      return;
    }
    if (!id && !branch?.id) {
      setError('اختر فرعاً أولاً');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const parsedCopies = Math.min(5, Math.max(1, parseInt(copiesCount, 10) || 1));
      const parsedSort = Math.max(0, parseInt(sortOrder, 10) || 0);
      const parsedSla = parseInt(slaMinutes, 10);
      const payload: KitchenStationPayload = {
        name: name.trim(),
        code: code.trim() || null,
        printer_name: printerName.trim() || null,
        auto_print_enabled: autoPrintEnabled,
        copies_count: parsedCopies,
        sla_minutes: slaMinutes.trim() && Number.isFinite(parsedSla) ? parsedSla : null,
        sort_order: parsedSort,
        notes: notes.trim() || null,
        is_active: isActive,
        ...(id ? {} : { branch_id: branch?.id }),
      };
      if (id) await kitchenStationsAPI.update(id, payload);
      else await kitchenStationsAPI.create(payload);
      toast.success(id ? 'تم تحديث المحطة' : 'تم إنشاء المحطة');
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
      await kitchenStationsAPI.remove(id);
      toast.success('تم حذف المحطة');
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
      <FormScreenLayout title={id ? 'تعديل محطة' : 'محطة جديدة'} onBack={navigation.goBack}>
        <AppLoadingState message="جاري تحميل بيانات المحطة…" />
      </FormScreenLayout>
    );
  }

  return (
    <FormScreenLayout
      title={id ? 'تعديل محطة' : 'محطة جديدة'}
      onBack={navigation.goBack}
      onSave={() => void save()}
      saveLoading={busy}
      onDelete={id ? () => setDeleteConfirm(true) : undefined}
    >
      <FormSection title="بيانات المحطة" icon="kitchen">
        {error ? <AppInput label="خطأ" value={error} editable={false} /> : null}
        <AppInput label="اسم المحطة *" value={name} onChangeText={setName} />
        <AppInput label="الكود (اختياري)" value={code} onChangeText={setCode} />
        <AppInput label="اسم الطابعة (اختياري)" value={printerName} onChangeText={setPrinterName} />
        <AppInput label="مدة SLA (دقائق)" value={slaMinutes} onChangeText={setSlaMinutes} keyboardType="number-pad" placeholder="15" />
        <AppInput label="عدد النسخ (1-5)" value={copiesCount} onChangeText={setCopiesCount} keyboardType="number-pad" />
        <AppInput label="الترتيب" value={sortOrder} onChangeText={setSortOrder} keyboardType="number-pad" />
        <AppInput label="ملاحظات" value={notes} onChangeText={setNotes} multiline />
        <SwitchRow label="طباعة تلقائية لتذاكر المحطة" value={autoPrintEnabled} onValueChange={setAutoPrintEnabled} />
        <SwitchRow label="المحطة نشطة" value={isActive} onValueChange={setIsActive} />
      </FormSection>
      <ConfirmDialog
        visible={deleteConfirm}
        title="حذف المحطة"
        message="سيتم حذف محطة المطبخ. هل أنت متأكد؟"
        confirmLabel="حذف"
        onConfirm={() => void remove()}
        onCancel={() => setDeleteConfirm(false)}
        loading={busy}
      />
    </FormScreenLayout>
  );
}
