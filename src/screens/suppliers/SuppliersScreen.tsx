import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { suppliersAPI } from '@/api/suppliers';
import { AppBottomSheet, ListScreenLayout, MasterDetailLayout } from '@/components/layout';
import { HeroActionChip } from '@/components/layout/HeroActionChip';
import { AppButton, AppInput, AppSectionHeader, AppSwipeRow, AppText } from '@/components/ui';
import { FinancialRow, MadarSection, MadarSurface, MetricBlock, QuickActionBar } from '@/components/madar';
import { FormError, SwitchRow } from '@/components/forms';
import { ConfirmDialog, useToast } from '@/components/feedback';
import { ResourceList } from '@/components/lists';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useListResource } from '@/hooks/useListResource';
import { useAuthStore } from '@/store/authStore';
import { hasPermission } from '@/utils/permissions';
import { isTablet } from '@/constants/responsive';
import { money } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import { getCurrentBalanceInterpretation } from '@/utils/supplierBalanceLabels';
import { spacing } from '@/constants/spacing';
import { useColors } from '@/hooks/useColors';
import { textStart } from '@/constants/layout';

const createSchema = z.object({
  name: z.string().min(1, 'الاسم مطلوب'),
  phone: z.string().min(1, 'رقم الهاتف مطلوب'),
  notes: z.string().optional(),
  opening_balance: z.string().optional(),
  email: z.string().optional(),
  contact_person: z.string().optional(),
  address: z.string().optional(),
  tax_number: z.string().optional(),
  credit_limit: z.string().optional(),
  active: z.boolean().optional(),
});

const updateSchema = z.object({
  name: z.string().min(1, 'الاسم مطلوب'),
  phone: z.string().min(1, 'رقم الهاتف مطلوب'),
  notes: z.string().optional(),
  email: z.string().optional(),
  contact_person: z.string().optional(),
  address: z.string().optional(),
  tax_number: z.string().optional(),
  credit_limit: z.string().optional(),
  active: z.boolean().optional(),
});

type BalanceFilter = '' | 'owe' | 'owed' | 'zero';

const BALANCE_FILTER_PILLS: { key: BalanceFilter; label: string }[] = [
  { key: '', label: 'الكل' },
  { key: 'owe', label: 'مستحق للمورد' },
  { key: 'owed', label: 'دائن لدينا' },
  { key: 'zero', label: 'متوازن' },
];

type CreateForm = z.infer<typeof createSchema>;
type UpdateForm = z.infer<typeof updateSchema>;

function truncateNotes(notes: unknown, max = 50): string {
  const text = String(notes ?? '').trim();
  if (!text) return '—';
  return text.length > max ? `${text.slice(0, max)}...` : text;
}

export function SuppliersScreen({ navigation }: { navigation: any }) {
  const { width } = useWindowDimensions();
  const tablet = isTablet(width);
  const toast = useToast();
  const c = useColors();
  const user = useAuthStore((s) => s.user);
  const canManage = hasPermission(user, 'manage_suppliers');

  const [query, setQuery] = useState('');
  const [balanceStatus, setBalanceStatus] = useState<BalanceFilter>('');
  const [showCreateExtras, setShowCreateExtras] = useState(false);
  const [showEditExtras, setShowEditExtras] = useState(false);
  const [previewId, setPreviewId] = useState<string | number | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [selected, setSelected] = useState<Record<string, unknown> | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Record<string, unknown> | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [sortOption, setSortOption] = useState('created_at:desc');

  const debounced = useDebouncedValue(query);
  const [sortBy, sortDir] = sortOption.split(':') as [string, 'asc' | 'desc'];
  const isClientSort = sortBy === 'balance' || sortBy === 'purchases_count';
  const params = useMemo(
    () => ({
      balance_detail: 1,
      sort_by: isClientSort ? 'created_at' : (sortBy || 'created_at'),
      sort_dir: isClientSort ? 'desc' : (sortDir || 'desc'),
      ...(isClientSort ? { per_page: 200 } : {}),
      ...(debounced ? { search: debounced } : {}),
      ...(balanceStatus ? { balance_status: balanceStatus } : {}),
    }),
    [debounced, balanceStatus, isClientSort, sortBy, sortDir],
  );
  const { items: rawItems, loading, refreshing, error, refresh, loadMore } = useListResource<Record<string, unknown>>(
    suppliersAPI.getAll,
    params,
  );
  const items = useMemo(() => {
    if (!isClientSort) return rawItems;
    const copy = [...rawItems];
    copy.sort((a, b) => {
      const av = sortBy === 'balance'
        ? Number(a.current_balance ?? a.balance ?? a.opening_balance ?? 0)
        : Number(a.purchases_count ?? 0);
      const bv = sortBy === 'balance'
        ? Number(b.current_balance ?? b.balance ?? b.opening_balance ?? 0)
        : Number(b.purchases_count ?? 0);
      return sortDir === 'asc' ? av - bv : bv - av;
    });
    return copy;
  }, [isClientSort, rawItems, sortBy, sortDir]);

  useEffect(() => {
    if (!tablet || items.length === 0) return;
    if (previewId == null || !items.some((it) => String(it.id) === String(previewId))) {
      setPreviewId(items[0].id as string | number);
    }
  }, [tablet, items, previewId]);

  const createForm = useForm<CreateForm>({
    resolver: zodResolver(createSchema),
    defaultValues: {
      name: '',
      phone: '',
      notes: '',
      opening_balance: '',
      email: '',
      contact_person: '',
      address: '',
      tax_number: '',
      credit_limit: '',
      active: true,
    },
  });

  const updateForm = useForm<UpdateForm>({
    resolver: zodResolver(updateSchema),
    defaultValues: {
      name: '',
      phone: '',
      notes: '',
      email: '',
      contact_person: '',
      address: '',
      tax_number: '',
      credit_limit: '',
      active: true,
    },
  });

  const openEdit = (item: Record<string, unknown>) => {
    setSelected(item);
    const applyToForm = (src: Record<string, unknown>) => {
      const isActive = src.active !== false && src.is_active !== false;
      const hasExtras = Boolean(
        src.email || src.contact_person || src.address || src.tax_number || src.credit_limit != null || !isActive,
      );
      setShowEditExtras(hasExtras);
      updateForm.reset({
        name: String(src.name ?? ''),
        phone: String(src.phone ?? ''),
        notes: String(src.notes ?? ''),
        email: String(src.email ?? ''),
        contact_person: String(src.contact_person ?? ''),
        address: String(src.address ?? ''),
        tax_number: String(src.tax_number ?? ''),
        credit_limit: src.credit_limit != null ? String(src.credit_limit) : '',
        active: isActive,
      });
    };
    applyToForm(item);
    setFormError(null);
    setEditOpen(true);
    if (item.id != null) {
      void suppliersAPI
        .getById(Number(item.id))
        .then((res) => {
          const full = ((res as { data?: Record<string, unknown> })?.data ?? res) as Record<string, unknown>;
          if (full && typeof full === 'object') {
            setSelected(full);
            applyToForm(full);
          }
        })
        .catch(() => {});
    }
  };

  const submitCreate = createForm.handleSubmit(async (values) => {
    setFormError(null);
    try {
      const payload: Record<string, unknown> = {
        name: values.name,
        phone: values.phone,
        notes: values.notes?.trim() || undefined,
        email: values.email?.trim() || undefined,
        contact_person: values.contact_person?.trim() || undefined,
        address: values.address?.trim() || undefined,
        tax_number: values.tax_number?.trim() || undefined,
        active: values.active !== false,
      };
      if (values.opening_balance?.trim()) {
        payload.opening_balance = Number(values.opening_balance);
      }
      if (values.credit_limit?.trim()) {
        payload.credit_limit = Number(values.credit_limit);
      }
      await suppliersAPI.create(payload);
      setCreateOpen(false);
      setShowCreateExtras(false);
      createForm.reset();
      await refresh();
      toast.success('تم إضافة المورد بنجاح');
    } catch (err) {
      setFormError(normalizeApiError(err).message);
    }
  });

  const submitUpdate = updateForm.handleSubmit(async (values) => {
    if (!selected?.id) return;
    setFormError(null);
    try {
      const payload: Record<string, unknown> = {
        name: values.name,
        phone: values.phone,
        notes: values.notes?.trim() || null,
        email: values.email?.trim() || null,
        contact_person: values.contact_person?.trim() || null,
        address: values.address?.trim() || null,
        tax_number: values.tax_number?.trim() || null,
        credit_limit: values.credit_limit?.trim() ? Number(values.credit_limit) : null,
        active: values.active !== false,
      };
      await suppliersAPI.update(Number(selected.id), payload);
      setEditOpen(false);
      setSelected(null);
      await refresh();
      toast.success('تم تحديث المورد بنجاح');
    } catch (err) {
      setFormError(normalizeApiError(err).message);
    }
  });

  const performDelete = async () => {
    if (!deleteTarget?.id) return;
    setDeleting(true);
    try {
      const deletedId = String(deleteTarget.id);
      await suppliersAPI.delete(Number(deleteTarget.id));
      setDeleteTarget(null);
      if (String(previewId) === deletedId) setPreviewId(null);
      await refresh();
      toast.success('تم حذف المورد بنجاح');
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setDeleting(false);
    }
  };

  const balanceMeta = (item: Record<string, unknown>) => {
    const signed = Number(item.current_balance ?? item.balance ?? item.opening_balance ?? 0);
    const info = getCurrentBalanceInterpretation(signed, item.current_balance_interpretation as never);
    return { signed, info };
  };

  const openSupplier = (item: Record<string, unknown>) => {
    if (tablet) {
      setPreviewId(item.id as string | number);
      return;
    }
    if (canManage) {
      openEdit(item);
      return;
    }
    navigation.navigate('SupplierReport', { id: item.id, name: item.name });
  };

  const previewSupplier = items.find((item) => String(item.id) === String(previewId)) ?? null;

  return (
    <ListScreenLayout
      title="الموردين"
      subtitle="متابعة الموردين والأرصدة وروابط التقارير"
      searchValue={query}
      onSearchChange={setQuery}
      searchPlaceholder="بحث عن الموردين..."
      filters={
        <View style={{ gap: spacing.xs }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.xs, paddingVertical: 2 }}>
            {BALANCE_FILTER_PILLS.map((pill) => {
              const active = balanceStatus === pill.key;
              return (
                <Pressable
                  key={pill.key || 'all'}
                  onPress={() => setBalanceStatus(pill.key)}
                  style={{
                    paddingHorizontal: spacing.md,
                    paddingVertical: spacing.xs,
                    borderRadius: 999,
                    borderWidth: 1,
                    borderColor: active ? c.primary : c.borderSubtle,
                    backgroundColor: active ? c.softPrimary : c.surface,
                  }}
                >
                  <AppText style={{ fontSize: 13, color: active ? c.primary : c.textMuted, fontWeight: active ? '700' : '500' }}>
                    {pill.label}
                  </AppText>
                </Pressable>
              );
            })}
            {[
              { key: 'created_at:desc', label: 'الأحدث' },
              { key: 'name:asc', label: 'الاسم' },
              { key: 'balance:desc', label: 'الأعلى رصيداً' },
              { key: 'purchases_count:desc', label: 'الأكثر فواتير' },
            ].map((s) => {
              const active = sortOption === s.key;
              return (
                <Pressable
                  key={s.key}
                  onPress={() => setSortOption(s.key)}
                  style={{
                    paddingHorizontal: spacing.md,
                    paddingVertical: spacing.xs,
                    borderRadius: 999,
                    borderWidth: 1,
                    borderColor: active ? c.accent : c.borderSubtle,
                    backgroundColor: active ? c.softPrimary : c.surface,
                  }}
                >
                  <AppText style={{ fontSize: 13, color: active ? c.accent : c.textMuted, fontWeight: active ? '700' : '500' }}>
                    {s.label}
                  </AppText>
                </Pressable>
              );
            })}
            {(query || balanceStatus || sortOption !== 'created_at:desc') ? (
              <Pressable
                onPress={() => {
                  setQuery('');
                  setBalanceStatus('');
                  setSortOption('created_at:desc');
                }}
                style={{
                  paddingHorizontal: spacing.md,
                  paddingVertical: spacing.xs,
                  borderRadius: 999,
                  borderWidth: 1,
                  borderColor: c.borderSubtle,
                  backgroundColor: c.surface,
                }}
              >
                <AppText style={{ fontSize: 13, color: c.danger, fontWeight: '600' }}>مسح الفلاتر</AppText>
              </Pressable>
            ) : null}
          </ScrollView>
        </View>
      }
      onRefresh={refresh}
      refreshing={refreshing}
      contentStyle={tablet ? { flex: 1 } : undefined}
      fab={canManage ? { onPress: () => { setFormError(null); setCreateOpen(true); }, label: 'إضافة مورد' } : undefined}
      hero={{
        eyebrow: 'المشتريات',
        title: 'الموردين',
        subtitle: 'متابعة الموردين والأرصدة وروابط التقارير',
        stats: [{ label: 'الموردين', value: items.length }],
        compact: true,
        actions: (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
            <HeroActionChip
              label="دفعات الموردين"
              icon="payments"
              onPress={() => navigation.navigate('SupplierPayments')}
            />
            {canManage ? (
              <HeroActionChip
                label="إضافة مورد"
                icon="add"
                variant="primary"
                onPress={() => { setFormError(null); setCreateOpen(true); }}
              />
            ) : null}
          </View>
        ),
      }}
    >
      <MasterDetailLayout
        emptyTitle="اختر موردًا"
        emptyMessage="اختر موردًا من القائمة لمراجعة الرصيد والتقارير دون مغادرة الشاشة."
        master={
          <ResourceList
            data={items}
            loading={loading}
            refreshing={refreshing}
            error={error}
            onRefresh={refresh}
            onEndReached={loadMore}
            emptyTitle="لا توجد موردين"
            emptyCtaLabel={canManage ? 'إضافة مورد' : undefined}
            onEmptyCta={canManage ? () => { setFormError(null); setCreateOpen(true); } : undefined}
            keyExtractor={(item, index) => String(item.id ?? index)}
            renderItem={({ item }) => {
              const { signed, info } = balanceMeta(item);
              const card = (
                <FinancialRow
                  primary={String(item.name ?? 'مورد')}
                  secondary={String(item.phone ?? '—')}
                  meta={`${truncateNotes(item.notes)} · ${info.label_ar} · ${item.purchases_count ?? 0} فاتورة`}
                  amount={signed}
                  currency="ج.م"
                  amountTone={signed > 0 ? 'negative' : signed < 0 ? 'positive' : 'default'}
                  selected={tablet && String(previewId) === String(item.id)}
                  onPress={() => openSupplier(item)}
                />
              );
              const swipeActions = [
                { label: 'تقرير', icon: 'assessment' as const, onPress: () => navigation.navigate('SupplierReport', { id: item.id, name: item.name }) },
                { label: 'كشف', icon: 'receipt-long' as const, onPress: () => navigation.navigate('SupplierStatement', { id: item.id, name: item.name }) },
                ...(canManage ? [
                  { label: 'تعديل', icon: 'edit' as const, onPress: () => openEdit(item) },
                  { label: 'حذف', icon: 'delete' as const, tone: 'danger' as const, onPress: () => setDeleteTarget(item) },
                ] : []),
              ];
              return swipeActions.length > 0 ? <AppSwipeRow rightActions={swipeActions}>{card}</AppSwipeRow> : card;
            }}
          />
        }
        detail={
          previewSupplier ? (
            <View style={{ flex: 1, padding: spacing.lg, gap: spacing.lg }}>
              <MadarSection title={String(previewSupplier.name ?? 'مورد')}>
                <AppText style={{ ...textStart, color: c.textMuted }}>
                  {[previewSupplier.phone, truncateNotes(previewSupplier.notes, 120)].filter(Boolean).join(' · ')}
                </AppText>
                {(() => {
                  const { signed, info } = balanceMeta(previewSupplier);
                  return (
                    <MetricBlock
                      label={info.label_ar}
                      value={money(signed)}
                      hint={`${previewSupplier.purchases_count ?? 0} فاتورة شراء`}
                      level="A"
                      tone={signed > 0 ? 'negative' : signed < 0 ? 'positive' : 'neutral'}
                    />
                  );
                })()}
              </MadarSection>
              <QuickActionBar
                actions={[
                  {
                    id: 'report',
                    label: 'تقرير',
                    icon: 'chart-bar',
                    onPress: () => navigation.navigate('SupplierReport', { id: previewSupplier.id, name: previewSupplier.name }),
                    tone: 'accent',
                  },
                  {
                    id: 'statement',
                    label: 'كشف حساب',
                    icon: 'receipt',
                    onPress: () => navigation.navigate('SupplierStatement', { id: previewSupplier.id, name: previewSupplier.name }),
                  },
                  ...(canManage
                    ? [
                        { id: 'edit', label: 'تعديل', icon: 'pencil' as const, onPress: () => openEdit(previewSupplier) },
                        { id: 'delete', label: 'حذف', icon: 'trash' as const, tone: 'danger' as const, onPress: () => setDeleteTarget(previewSupplier) },
                      ]
                    : []),
                ]}
              />
              <MadarSurface>
                <AppText style={{ ...textStart, color: c.textMuted, fontSize: 13 }}>
                  استخدم التقرير أو كشف الحساب للتفاصيل المحاسبية الكاملة.
                </AppText>
              </MadarSurface>
            </View>
          ) : null
        }
      />

      <AppBottomSheet visible={createOpen} onClose={() => setCreateOpen(false)} title="إضافة مورد جديد" size="form">
        <View style={{ gap: spacing.md }}>
          <Controller control={createForm.control} name="name" render={({ field }) => (
            <AppInput label="الاسم" required value={field.value} onChangeText={field.onChange} error={createForm.formState.errors.name?.message} />
          )} />
          <Controller control={createForm.control} name="phone" render={({ field }) => (
            <AppInput label="رقم الهاتف" required value={field.value} onChangeText={field.onChange} keyboardType="phone-pad" error={createForm.formState.errors.phone?.message} />
          )} />
          <Controller control={createForm.control} name="opening_balance" render={({ field }) => (
            <AppInput label="الرصيد الابتدائي" value={field.value} onChangeText={field.onChange} keyboardType="decimal-pad" placeholder="موجب أو سالب" />
          )} />
          <Controller control={createForm.control} name="notes" render={({ field }) => (
            <AppInput label="الملاحظات" value={field.value} onChangeText={field.onChange} multiline numberOfLines={4} />
          )} />
          <AppButton
            title={showCreateExtras ? 'إخفاء البيانات الإضافية' : 'بيانات إضافية (البريد / العنوان / الرقم الضريبي / حد الائتمان)'}
            variant="ghost"
            size="sm"
            onPress={() => setShowCreateExtras((v) => !v)}
          />
          {showCreateExtras ? (
            <View style={{ gap: spacing.sm }}>
              <Controller control={createForm.control} name="contact_person" render={({ field }) => (
                <AppInput label="جهة الاتصال" value={field.value} onChangeText={field.onChange} />
              )} />
              <Controller control={createForm.control} name="email" render={({ field }) => (
                <AppInput label="البريد الإلكتروني" value={field.value} onChangeText={field.onChange} keyboardType="email-address" autoCapitalize="none" />
              )} />
              <Controller control={createForm.control} name="address" render={({ field }) => (
                <AppInput label="العنوان" value={field.value} onChangeText={field.onChange} />
              )} />
              <Controller control={createForm.control} name="tax_number" render={({ field }) => (
                <AppInput label="الرقم الضريبي" value={field.value} onChangeText={field.onChange} />
              )} />
              <Controller control={createForm.control} name="credit_limit" render={({ field }) => (
                <AppInput label="الحد الائتماني" value={field.value} onChangeText={field.onChange} keyboardType="decimal-pad" />
              )} />
              <Controller control={createForm.control} name="active" render={({ field }) => (
                <SwitchRow label="نشط" value={field.value !== false} onValueChange={field.onChange} />
              )} />
            </View>
          ) : null}
          <FormError message={formError} />
          <AppButton title="حفظ" onPress={submitCreate} loading={createForm.formState.isSubmitting} />
        </View>
      </AppBottomSheet>

      <AppBottomSheet visible={editOpen} onClose={() => { setEditOpen(false); setSelected(null); }} title="تحديث المورد" size="form">
        <View style={{ gap: spacing.md }}>
          {selected ? (
            <View style={{ gap: spacing.xs, padding: spacing.md, borderRadius: 8, borderWidth: 1, borderColor: c.borderSubtle, backgroundColor: c.surface }}>
              <AppInput label="الرصيد الابتدائي (قراءة فقط)" value={money(selected.opening_balance ?? 0)} editable={false} />
              <AppInput
                label="الرصيد الحالي (قراءة فقط)"
                value={money(selected.current_balance ?? selected.balance ?? 0)}
                editable={false}
              />
            </View>
          ) : null}
          <Controller control={updateForm.control} name="name" render={({ field }) => (
            <AppInput label="الاسم" required value={field.value} onChangeText={field.onChange} error={updateForm.formState.errors.name?.message} />
          )} />
          <Controller control={updateForm.control} name="phone" render={({ field }) => (
            <AppInput label="رقم الهاتف" required value={field.value} onChangeText={field.onChange} keyboardType="phone-pad" error={updateForm.formState.errors.phone?.message} />
          )} />
          <Controller control={updateForm.control} name="notes" render={({ field }) => (
            <AppInput label="الملاحظات" value={field.value} onChangeText={field.onChange} multiline numberOfLines={4} />
          )} />
          <AppButton
            title={showEditExtras ? 'إخفاء البيانات الإضافية' : 'بيانات إضافية (البريد / العنوان / الرقم الضريبي / حد الائتمان)'}
            variant="ghost"
            size="sm"
            onPress={() => setShowEditExtras((v) => !v)}
          />
          {showEditExtras ? (
            <View style={{ gap: spacing.sm }}>
              <Controller control={updateForm.control} name="contact_person" render={({ field }) => (
                <AppInput label="جهة الاتصال" value={field.value} onChangeText={field.onChange} />
              )} />
              <Controller control={updateForm.control} name="email" render={({ field }) => (
                <AppInput label="البريد الإلكتروني" value={field.value} onChangeText={field.onChange} keyboardType="email-address" autoCapitalize="none" />
              )} />
              <Controller control={updateForm.control} name="address" render={({ field }) => (
                <AppInput label="العنوان" value={field.value} onChangeText={field.onChange} />
              )} />
              <Controller control={updateForm.control} name="tax_number" render={({ field }) => (
                <AppInput label="الرقم الضريبي" value={field.value} onChangeText={field.onChange} />
              )} />
              <Controller control={updateForm.control} name="credit_limit" render={({ field }) => (
                <AppInput label="الحد الائتماني" value={field.value} onChangeText={field.onChange} keyboardType="decimal-pad" />
              )} />
              <Controller control={updateForm.control} name="active" render={({ field }) => (
                <SwitchRow label="نشط" value={field.value !== false} onValueChange={field.onChange} />
              )} />
            </View>
          ) : null}
          <FormError message={formError} />
          <AppButton title="تحديث" onPress={submitUpdate} loading={updateForm.formState.isSubmitting} />
          <AppButton
            title="فتح تقرير المورد"
            variant="secondary"
            onPress={() => {
              if (!selected?.id) return;
              setEditOpen(false);
              navigation.navigate('SupplierReport', { id: selected.id, name: selected.name });
            }}
          />
          {canManage && selected ? (
            <AppButton
              title="حذف المورد"
              variant="danger"
              onPress={() => {
                const target = selected;
                setEditOpen(false);
                setSelected(null);
                setDeleteTarget(target);
              }}
            />
          ) : null}
        </View>
      </AppBottomSheet>

      <ConfirmDialog
        visible={!!deleteTarget}
        title="حذف المورد"
        message={`حذف «${deleteTarget?.name ?? ''}»؟`}
        confirmLabel="حذف"
        onConfirm={() => void performDelete()}
        onCancel={() => setDeleteTarget(null)}
        loading={deleting}
      />
    </ListScreenLayout>
  );
}
