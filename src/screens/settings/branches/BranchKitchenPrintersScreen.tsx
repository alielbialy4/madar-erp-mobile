import React, { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import {
  kitchenPrintersAPI,
  type KitchenPrinter,
  type KitchenPrinterPayload,
} from '@/api/kitchenPrinters';
import { ListScreenLayout } from '@/components/layout';
import { FormSection, SwitchRow } from '@/components/forms/FormSection';
import {
  AppBadge,
  AppButton,
  AppIcon,
  AppInput,
  AppSelect,
} from '@/components/ui';
import { DenseRow, MadarSurface } from '@/components/madar';
import { AppEmptyState, AppErrorState, AppInlineAlert, AppLoadingState, ConfirmDialog, useToast } from '@/components/feedback';
import {
  getServerPrinterMap,
  mapServerPrinterToLocal,
} from '@/services/printing/branchPrintBinding';
import { getPrinterProfilesStrict } from '@/services/printing/printerProfiles';
import { useAuthStore } from '@/store/authStore';
import { hasPermission } from '@/utils/permissions';
import { normalizeApiError } from '@/utils/errors';
import { radius, spacing } from '@/constants/spacing';
import { flexRow } from '@/constants/layout';
import { useColors } from '@/hooks/useColors';
import type { PrinterProfile } from '@/types/printing';
import type { SelectOption } from '@/components/ui/AppSelect';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { MoreStackParamList } from '@/types/navigation';

type Props = NativeStackScreenProps<MoreStackParamList, 'BranchKitchenPrinters'>;

const emptyDraft = (): KitchenPrinterPayload => ({
  name: '',
  printer_name: '',
  is_active: true,
  auto_print_enabled: true,
  copies_count: 1,
  sort_order: 0,
  notes: null,
});

export function BranchKitchenPrintersScreen({ navigation, route }: Props) {
  const branchId = String(route.params?.branchId ?? '');
  const c = useColors();
  const toast = useToast();
  const { width } = useWindowDimensions();
  const isWide = width >= 700;
  const user = useAuthStore((s) => s.user);
  const canManage =
    Boolean(user?.is_super_admin) ||
    hasPermission(user, 'manage_kitchen');

  const [printers, setPrinters] = useState<KitchenPrinter[]>([]);
  const [localProfiles, setLocalProfiles] = useState<PrinterProfile[]>([]);
  const [serverMap, setServerMap] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<KitchenPrinterPayload | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<KitchenPrinter | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!branchId) return;
    try {
      const [list, profiles, map] = await Promise.all([
        kitchenPrintersAPI.list(branchId),
        getPrinterProfilesStrict(branchId),
        getServerPrinterMap(branchId),
      ]);
      setPrinters(list);
      setLocalProfiles(profiles.filter((p) => p.role === 'kitchen' || p.role === 'bar'));
      setServerMap(map);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [branchId]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const localOptions = useMemo<SelectOption[]>(
    () => [
      { label: '— اختر طابعة محلية على هذا الجهاز —', value: '' },
      ...localProfiles.map((p) => ({
        label: `${p.name}${p.ip ? ` · \u2066${p.ip}\u2069` : ''}`,
        value: p.id,
      })),
    ],
    [localProfiles],
  );

  const startCreate = () => {
    setEditingId(null);
    setDraft(emptyDraft());
  };

  const startEdit = (printer: KitchenPrinter) => {
    setEditingId(printer.id);
    setDraft({
      name: printer.name,
      printer_name: printer.printer_name,
      is_active: printer.is_active,
      auto_print_enabled: printer.auto_print_enabled,
      copies_count: printer.copies_count,
      sort_order: printer.sort_order,
      notes: printer.notes ?? null,
    });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setDraft(null);
  };

  const onPickLocalForDraft = (localId: string) => {
    const profile = localProfiles.find((p) => p.id === localId);
    setDraft((d) =>
      d
        ? {
            ...d,
            printer_name: profile?.name ?? d.printer_name,
          }
        : d,
    );
  };

  const save = async () => {
    if (!canManage || !draft || !branchId) return;
    if (!draft.name.trim()) {
      toast.error('اسم الطابعة مطلوب');
      return;
    }
    if (!draft.printer_name.trim()) {
      toast.error('اربط طابعة محلية أو أدخل اسم الطابعة');
      return;
    }
    setSaving(true);
    try {
      const payload: KitchenPrinterPayload = {
        ...draft,
        name: draft.name.trim(),
        printer_name: draft.printer_name.trim(),
        copies_count: Math.max(1, Math.min(5, Number(draft.copies_count) || 1)),
        sort_order: Math.max(0, Number(draft.sort_order) || 0),
        notes: (draft.notes || '').trim() || null,
      };
      if (editingId) {
        await kitchenPrintersAPI.update(editingId, payload);
        toast.success('تم تحديث طابعة المطبخ');
      } else {
        payload.branch_id = branchId;
        await kitchenPrintersAPI.create(payload);
        toast.success('تم إضافة طابعة المطبخ');
      }
      cancelEdit();
      setLoading(true);
      setError(null);
      await load();
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (printer: KitchenPrinter) => {
    if (!canManage) return;
    setSaving(true);
    try {
      await kitchenPrintersAPI.remove(printer.id);
      toast.success('تم حذف الطابعة');
      setDeleteTarget(null);
      if (editingId === printer.id) cancelEdit();
      setLoading(true);
      setError(null);
      await load();
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (printer: KitchenPrinter) => {
    if (!canManage) return;
    setSaving(true);
    try {
      await kitchenPrintersAPI.update(printer.id, {
        name: printer.name,
        printer_name: printer.printer_name,
        is_active: !printer.is_active,
        auto_print_enabled: printer.auto_print_enabled,
        copies_count: printer.copies_count,
        sort_order: printer.sort_order,
        notes: printer.notes ?? null,
      });
      toast.success(printer.is_active ? 'تم تعطيل الطابعة' : 'تم تفعيل الطابعة');
      await load();
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setSaving(false);
    }
  };

  const onMapLocal = async (serverPrinterId: string, localId: string) => {
    await mapServerPrinterToLocal(branchId, serverPrinterId, localId || null);
    setServerMap(await getServerPrinterMap(branchId));
    toast.success('تم ربط الطابعة بهذا الجهاز');
  };

  if (!branchId) {
    return (
      <ListScreenLayout title="طابعات المطبخ" onBack={navigation.goBack}>
        <AppErrorState message="معرّف الفرع مطلوب" />
      </ListScreenLayout>
    );
  }

  if (loading && printers.length === 0 && !draft) {
    return (
      <ListScreenLayout title="طابعات المطبخ" onBack={navigation.goBack}>
        <AppLoadingState message="جاري التحميل…" />
      </ListScreenLayout>
    );
  }

  return (
    <ListScreenLayout
      title="طابعات المطبخ"
      subtitle="إدارة طابعات التحضير وربطها بالطابعات المحلية"
      onBack={navigation.goBack}
      onRefresh={() => {
        setLoading(true);
        setError(null);
        void load();
      }}
      refreshing={loading}
      hero={{
        eyebrow: 'الطباعة والتحضير',
        title: 'طابعات المطبخ',
        subtitle: 'تعريف طابعات المطبخ والبار وربطها بملفات الشبكة أو البلوتوث على هذا الجهاز',
        stats: [{ label: 'طابعات المطبخ', value: printers.length }],
        actions: canManage ? (
          <AppButton
            title={draft && !editingId ? 'إلغاء الإضافة' : 'طابعة مطبخ جديدة'}
            variant={draft && !editingId ? 'secondary' : 'primary'}
            size="sm"
            leftIcon={draft && !editingId ? 'close' : 'add'}
            onPress={() => (draft && !editingId ? cancelEdit() : startCreate())}
          />
        ) : undefined,
        compact: true,
      }}
    >
      <ScrollView contentContainerStyle={{ gap: spacing.lg, paddingBottom: spacing.xxl }} showsVerticalScrollIndicator={false}>
        {error ? (
          <AppErrorState
            message={error}
            onRetry={() => {
              setLoading(true);
              setError(null);
              void load();
            }}
          />
        ) : null}

        <AppInlineAlert
          tone="info"
          message="اربط كل طابعة مطبخ مسجّلة للفرع بملف طابعة محلي (IP أو بلوتوث) على هذا الجهاز لتوجيه تذاكر التحضير إليها مباشرة."
        />
        {printers.some((p) => p.is_active && !serverMap[p.id]) ? (
          <AppInlineAlert
            tone="warning"
            message="توجد طابعة مطبخ نشطة غير مربوطة بملف طابعة محلي على هذا الجهاز — اختر الطابعة المحلية المقابلة لكل سجل أدناه."
          />
        ) : null}

        {draft ? (
          <FormSection title={editingId ? 'تعديل طابعة المطبخ' : 'إضافة طابعة مطبخ جديدة'} icon="print">
            <View style={isWide ? styles.twoCol : styles.stackCol}>
              <View style={isWide ? styles.col : undefined}>
                <AppInput
                  label="اسم الطابعة (مثال: مطبخ المشويات)"
                  required
                  value={draft.name}
                  onChangeText={(t) => setDraft((d) => (d ? { ...d, name: t } : d))}
                />
              </View>
              <View style={isWide ? styles.col : undefined}>
                <AppSelect
                  label="طابعة محلية على هذا الجهاز"
                  value={localProfiles.find((p) => p.name === draft.printer_name)?.id ?? ''}
                  options={localOptions}
                  onChange={(v) => onPickLocalForDraft(v)}
                />
              </View>
            </View>

            <AppInput
              label="معرّف الطابعة على النظام"
              required
              value={draft.printer_name}
              onChangeText={(t) => setDraft((d) => (d ? { ...d, printer_name: t } : d))}
              placeholder="يُملأ تلقائياً عند اختيار طابعة محلية"
            />

            <View style={isWide ? styles.twoCol : styles.stackCol}>
              <View style={isWide ? styles.col : undefined}>
                <AppInput
                  label="عدد النسخ (1–5)"
                  value={String(draft.copies_count ?? 1)}
                  onChangeText={(t) =>
                    setDraft((d) => (d ? { ...d, copies_count: parseInt(t.replace(/\D/g, ''), 10) || 1 } : d))
                  }
                  keyboardType="number-pad"
                />
              </View>
              <View style={isWide ? styles.col : undefined}>
                <AppInput
                  label="ترتيب العرض"
                  value={String(draft.sort_order ?? 0)}
                  onChangeText={(t) =>
                    setDraft((d) => (d ? { ...d, sort_order: parseInt(t.replace(/\D/g, ''), 10) || 0 } : d))
                  }
                  keyboardType="number-pad"
                />
              </View>
            </View>

            <SwitchRow
              label="طابعة نشطة"
              value={draft.is_active ?? true}
              onValueChange={(v) => setDraft((d) => (d ? { ...d, is_active: v } : d))}
            />
            <SwitchRow
              label="طباعة تلقائية عند إرسال الطلب"
              value={draft.auto_print_enabled ?? true}
              onValueChange={(v) => setDraft((d) => (d ? { ...d, auto_print_enabled: v } : d))}
            />

            <AppInput
              label="ملاحظات"
              value={draft.notes ?? ''}
              onChangeText={(t) => setDraft((d) => (d ? { ...d, notes: t } : d))}
              multiline
            />

            <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.sm }}>
              <AppButton title="حفظ الطابعة" onPress={() => void save()} loading={saving} disabled={!canManage} />
              <AppButton title="إلغاء" variant="secondary" onPress={cancelEdit} />
              <AppButton
                title="تعريف ملف طابعة محلي جديد"
                variant="ghost"
                leftIcon="add"
                onPress={() =>
                  navigation.navigate('PrinterProfileForm', { branchId, presetRole: 'kitchen' })
                }
              />
            </View>
          </FormSection>
        ) : null}

        {printers.length === 0 ? (
          <MadarSurface>
            <AppEmptyState
              title="لا توجد طابعات مطبخ مضافة لهذا الفرع"
              ctaLabel={canManage && !draft ? 'طابعة مطبخ جديدة' : undefined}
              onCtaPress={canManage && !draft ? startCreate : undefined}
            />
          </MadarSurface>
        ) : (
          printers.map((printer) => {
            const mappedLocalId = serverMap[printer.id] ?? '';
            return (
              <MadarSurface key={printer.id} style={{ gap: spacing.md }}>
                <DenseRow
                  leading={
                    <View
                      style={[
                        styles.iconWell,
                        {
                          backgroundColor: printer.is_active ? c.softPrimary : c.surfaceMuted,
                          borderColor: printer.is_active ? c.softPrimaryBorder : c.borderSubtle,
                        },
                      ]}
                    >
                      <AppIcon
                        name="kitchen"
                        size={18}
                        color={printer.is_active ? c.accent : c.textMuted}
                        weight="duotone"
                      />
                    </View>
                  }
                  primary={`\u2068${printer.name}\u2069`}
                  secondary={[
                    `\u2068${printer.printer_name}\u2069`,
                    printer.auto_print_enabled ? 'طباعة تلقائية' : 'طباعة يدوية',
                    `النسخ: \u2066${printer.copies_count ?? 1}\u2069`,
                    `الترتيب: \u2066${printer.sort_order ?? 0}\u2069`,
                    printer.notes ? `ملاحظة: ${printer.notes}` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  status={
                    <View style={{ ...flexRow, alignItems: 'center', gap: spacing.xs }}>
                      <AppBadge
                        label={mappedLocalId ? 'مربوطة بالجهاز' : 'غير مربوطة'}
                        tone={mappedLocalId ? 'info' : 'warning'}
                      />
                      <AppBadge
                        label={printer.is_active ? 'نشطة' : 'معطّلة'}
                        tone={printer.is_active ? 'success' : 'neutral'}
                        dot
                      />
                    </View>
                  }
                  showDivider={false}
                  style={{ paddingHorizontal: 0 }}
                  onPress={canManage ? () => startEdit(printer) : undefined}
                />

                <View style={isWide ? { maxWidth: 440 } : undefined}>
                  <AppSelect
                    label="الطابعة المحلية المربوطة على هذا الجهاز"
                    value={mappedLocalId}
                    options={localOptions}
                    onChange={(v) => void onMapLocal(printer.id, v)}
                  />
                </View>

                {canManage ? (
                  <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs + 2 }}>
                    <AppButton
                      title="تعديل"
                      size="sm"
                      variant="secondary"
                      leftIcon="edit"
                      onPress={() => startEdit(printer)}
                    />
                    <AppButton
                      title={printer.is_active ? 'تعطيل' : 'تفعيل'}
                      size="sm"
                      variant="secondary"
                      onPress={() => void toggleActive(printer)}
                      loading={saving}
                    />
                    <AppButton
                      title="حذف"
                      size="sm"
                      variant="dangerGhost"
                      onPress={() => setDeleteTarget(printer)}
                      disabled={saving}
                    />
                  </View>
                ) : null}
              </MadarSurface>
            );
          })
        )}
      </ScrollView>

      <ConfirmDialog
        visible={Boolean(deleteTarget)}
        title="حذف طابعة المطبخ"
        message={deleteTarget ? `هل أنت متأكد من حذف طابعة «${deleteTarget.name}»؟` : ''}
        confirmLabel="حذف"
        loading={saving}
        onConfirm={() => {
          if (deleteTarget) void remove(deleteTarget);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </ListScreenLayout>
  );
}

const styles = StyleSheet.create({
  iconWell: {
    width: 40,
    height: 40,
    borderRadius: radius.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  twoCol: {
    ...flexRow,
    gap: spacing.md,
  },
  stackCol: {
    gap: spacing.md,
  },
  col: {
    flex: 1,
    minWidth: 0,
  },
});
