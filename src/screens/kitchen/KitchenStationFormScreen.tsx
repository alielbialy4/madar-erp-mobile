import React, { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { branchesManageAPI } from '@/api/branchesManage';
import { kitchenStationsAPI, type KitchenStationPayload } from '@/api/kitchenStations';
import { FormScreenLayout } from '@/components/layout';
import { FormSection, SwitchRow } from '@/components/forms';
import { AppInlineAlert, AppLoadingState, ConfirmDialog, useToast } from '@/components/feedback';
import { AppButton, AppIcon, AppInput, AppSelect, AppText as Text } from '@/components/ui';
import { KITCHEN_STATION_COLOR_PRESETS } from '@/constants/colors';
import { flexRow, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useBranchStore } from '@/store/branchStore';
import { useColors } from '@/hooks/useColors';
import { extractArray, extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { hapticError, hapticSuccess } from '@/utils/haptics';
import type { BranchManageRow } from '@/types/branches';

const SLA_MIN = 1;
const SLA_MAX = 240;

export function KitchenStationFormScreen({ route, navigation }: { navigation: any; route: any }) {
  const c = useColors();
  const id = route.params?.id as string | undefined;
  const viewMode = useBranchStore((s) => s.viewMode);
  const branch = useBranchStore((s) => s.activeBranch);
  const toast = useToast();

  const [branchId, setBranchId] = useState<string>(
    String(route.params?.branchId ?? branch?.id ?? ''),
  );
  const [branchOpts, setBranchOpts] = useState<{ label: string; value: string }[]>([]);
  const [name, setName] = useState(route.params?.name ?? '');
  const [code, setCode] = useState('');
  const [color, setColor] = useState('');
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
    if (id || viewMode !== 'global') return;
    branchesManageAPI
      .list({ per_page: 100 } as never)
      .then((res) => {
        const list = extractArray<BranchManageRow>(res);
        setBranchOpts(list.map((b) => ({ label: b.name, value: String(b.id) })));
        if (!branchId && list[0]?.id) {
          setBranchId(String(list[0].id));
        }
      })
      .catch(() => {});
  }, [branchId, id, viewMode]);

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
          setColor(row.color != null ? String(row.color) : '');
          setPrinterName(row.printer_name != null ? String(row.printer_name) : '');
          setAutoPrintEnabled(Boolean(row.auto_print_enabled));
          setCopiesCount(row.copies_count != null ? String(row.copies_count) : '1');
          setSlaMinutes(row.sla_minutes != null ? String(row.sla_minutes) : '');
          setSortOrder(row.sort_order != null ? String(row.sort_order) : '0');
          setNotes(row.notes != null ? String(row.notes) : '');
          setIsActive(row.is_active !== false);
          if (row.branch_id) setBranchId(String(row.branch_id));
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
    const targetBranchId = branchId || branch?.id || '';
    if (!id && !targetBranchId) {
      setError('اختر فرع المحطة أولاً');
      return;
    }
    let resolvedSla: number | null = null;
    if (slaMinutes.trim()) {
      const parsedSla = Number.parseInt(slaMinutes.trim(), 10);
      if (!Number.isFinite(parsedSla) || parsedSla < SLA_MIN || parsedSla > SLA_MAX) {
        setError(`مدة SLA يجب أن تكون بين ${SLA_MIN} و ${SLA_MAX} دقيقة (أو اتركها فارغة للقيمة الافتراضية 15).`);
        return;
      }
      resolvedSla = parsedSla;
    }
    setBusy(true);
    setError(null);
    try {
      const parsedCopies = Math.min(5, Math.max(1, parseInt(copiesCount, 10) || 1));
      const parsedSort = Math.max(0, parseInt(sortOrder, 10) || 0);
      const payload: KitchenStationPayload = {
        name: name.trim(),
        code: code.trim() || null,
        color: color.trim() || null,
        printer_name: printerName.trim() || null,
        auto_print_enabled: autoPrintEnabled,
        copies_count: parsedCopies,
        sla_minutes: resolvedSla,
        sort_order: parsedSort,
        notes: notes.trim() || null,
        is_active: isActive,
        ...(id ? {} : { branch_id: targetBranchId }),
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
      title={id ? 'تعديل محطة مطبخ' : 'محطة مطبخ جديدة'}
      heroTitle={id ? `تعديل «${name || 'محطة المطبخ'}»` : 'إضافة محطة تحضير جديدة'}
      heroSubtitle="اربط المحطة بشاشة KDS أو طابعة حرارية وحدد زمن التحضير المستهدف (SLA)."
      onBack={navigation.goBack}
      onCancel={navigation.goBack}
      saveLabel={id ? 'حفظ التغييرات' : 'إنشاء المحطة'}
      onSave={() => void save()}
      saveLoading={busy}
      onDelete={id ? () => setDeleteConfirm(true) : undefined}
    >
      {error ? <AppInlineAlert tone="danger" message={error} /> : null}

      <FormSection title="بيانات المحطة الأساسية" subtitle="الاسم والكود التعريفي ولون التمييز في شاشة KDS" icon="kitchen">
        {!id && viewMode === 'global' && branchOpts.length > 0 ? (
          <AppSelect
            label="الفرع *"
            value={branchId}
            onChange={setBranchId}
            options={branchOpts}
          />
        ) : null}
        <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.md }}>
          <View style={{ flex: 2, minWidth: 220 }}>
            <AppInput label="اسم المحطة" required value={name} onChangeText={setName} placeholder="مثال: المشويات، البيتزا، البار..." />
          </View>
          <View style={{ flex: 1, minWidth: 160 }}>
            <AppInput label="الكود (اختياري)" value={code} onChangeText={setCode} placeholder="GRILL-01" />
          </View>
        </View>

        <View style={{ gap: spacing.xs }}>
          <Text style={{ ...textStart, fontSize: typography.label, color: c.text }}>
            لون المحطة (اختياري)
          </Text>
          <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs, alignItems: 'center' }}>
            {KITCHEN_STATION_COLOR_PRESETS.map((preset) => {
              const selected = color.toLowerCase() === preset.hex.toLowerCase();
              return (
                <Pressable
                  key={preset.id}
                  accessibilityRole="button"
                  accessibilityLabel={preset.id}
                  onPress={() => setColor(selected ? '' : preset.hex)}
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: radius.pill,
                    backgroundColor: preset.hex,
                    borderWidth: selected ? 3 : 1,
                    borderColor: selected ? c.text : c.border,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {selected ? <AppIcon name="check" size={16} color={c.onPrimary} weight="bold" /> : null}
                </Pressable>
              );
            })}
            {color ? (
              <AppButton title="مسح اللون" size="sm" variant="ghost" onPress={() => setColor('')} />
            ) : null}
          </View>
        </View>
      </FormSection>

      <FormSection title="الطباعة وزمن التحضير (SLA)" subtitle="ربط الطابعة الحرارية وعدد النسخ وترتيب العرض" icon="print">
        <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.md }}>
          <View style={{ flex: 1.4, minWidth: 220 }}>
            <AppInput label="اسم الطابعة (اختياري)" value={printerName} onChangeText={setPrinterName} placeholder="اتركه فارغاً لمحطة شاشة KDS فقط" />
          </View>
          <View style={{ flex: 1, minWidth: 160 }}>
            <AppInput
              label="مدة SLA (1–240 دقيقة)"
              value={slaMinutes}
              onChangeText={setSlaMinutes}
              keyboardType="number-pad"
              placeholder="15 (افتراضي)"
            />
          </View>
        </View>

        <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.md }}>
          <View style={{ flex: 1, minWidth: 150 }}>
            <AppInput
              label="عدد النسخ (1-5)"
              value={copiesCount}
              onChangeText={setCopiesCount}
              keyboardType="number-pad"
            />
          </View>
          <View style={{ flex: 1, minWidth: 150 }}>
            <AppInput
              label="ترتيب العرض"
              value={sortOrder}
              onChangeText={setSortOrder}
              keyboardType="number-pad"
            />
          </View>
        </View>

        <AppInput label="ملاحظات المحطة (اختياري)" value={notes} onChangeText={setNotes} placeholder="وصف مختصر لوظيفة المحطة..." multiline />
        <SwitchRow
          label="طباعة تلقائية لتذاكر المحطة"
          value={autoPrintEnabled}
          onValueChange={setAutoPrintEnabled}
        />
        <SwitchRow label="المحطة نشطة في شاشة المطبخ والتوجيه" value={isActive} onValueChange={setIsActive} />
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
