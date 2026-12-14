import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import {
  kitchenRoutingAPI,
  type KitchenRoutingCategoryRow,
  type KitchenRoutingProductRow,
  type KitchenRoutingSnapshot,
  type KitchenRoutingType,
  type UpdateRoutingPayload,
} from '@/api/kitchenRouting';
import { AppBottomSheet } from '@/components/layout/AppBottomSheet';
import { ListScreenLayout } from '@/components/layout';
import {
  AppBadge,
  AppButton,
  AppChip,
  AppIcon,
  AppSearchField,
  AppSelect,
} from '@/components/ui';
import { DenseRow, MadarSurface } from '@/components/madar';
import { AppText as Text } from '@/components/ui/AppText';
import { AppEmptyState, AppErrorState, AppInlineAlert, AppLoadingState, useToast } from '@/components/feedback';
import {
  getServerPrinterMap,
  mapServerPrinterToLocal,
} from '@/services/printing/branchPrintBinding';
import { getPrinterProfilesStrict } from '@/services/printing/printerProfiles';
import { invalidateKitchenRoutingCache } from '@/services/printing/kitchenRoutingResolver';
import { useBranchPrintSummary } from '@/hooks/useBranchPrintSummary';
import { useAuthStore } from '@/store/authStore';
import { hasPermission } from '@/utils/permissions';
import { normalizeApiError } from '@/utils/errors';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { flexRow, textStart } from '@/constants/layout';
import { useColors } from '@/hooks/useColors';
import type { PrinterProfile } from '@/types/printing';
import type { SelectOption } from '@/components/ui/AppSelect';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { MoreStackParamList } from '@/types/navigation';

type Props = NativeStackScreenProps<MoreStackParamList, 'BranchKitchenRouting'>;

type Tab = 'categories' | 'products' | 'devices';
type RowTarget =
  | { kind: 'category'; row: KitchenRoutingCategoryRow }
  | { kind: 'product'; row: KitchenRoutingProductRow };

const PAGE_SIZE = 25;

const ROUTING_OPTS: SelectOption[] = [
  { label: 'شاشة مطبخ', value: 'screen' },
  { label: 'طابعة مطبخ', value: 'printer' },
  { label: 'لا شيء (بدون توجيه)', value: 'none' },
];

const PRODUCT_ROUTING_OPTS: SelectOption[] = [
  { label: 'يرث من التصنيف', value: 'inherit' },
  ...ROUTING_OPTS,
];

const PRINTER_ROLE_LABELS_AR: Record<string, string> = {
  cashier: 'كاشير',
  kitchen: 'مطبخ',
  bar: 'بار',
  shift: 'وردية',
  report: 'تقارير',
};

function routingSummaryBadge(
  kind: 'category' | 'product',
  type: KitchenRoutingType | null | undefined,
  stationName?: string,
  printerName?: string,
): { label: string; tone: 'info' | 'success' | 'neutral' | 'warning' } {
  if (type === 'screen') {
    return {
      label: stationName ? `شاشة · ${stationName}` : 'شاشة المطبخ العامة',
      tone: 'info',
    };
  }
  if (type === 'printer') {
    return {
      label: printerName ? `طابعة · ${printerName}` : 'طابعة مطبخ',
      tone: 'success',
    };
  }
  if (type == null) {
    return kind === 'product'
      ? { label: 'يرث من التصنيف', tone: 'neutral' }
      : { label: 'غير معيّن', tone: 'warning' };
  }
  return { label: 'بدون توجيه', tone: 'neutral' };
}

function SelectionBox({ checked, onToggle }: { checked: boolean; onToggle: () => void }) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      hitSlop={8}
      onPress={(e) => {
        e.stopPropagation?.();
        onToggle();
      }}
      style={[
        styles.checkBox,
        {
          borderColor: checked ? c.accent : c.border,
          backgroundColor: checked ? c.accent : c.surface,
        },
      ]}
    >
      {checked ? <AppIcon name="check" size={13} color={c.onPrimary} weight="bold" /> : null}
    </Pressable>
  );
}

export function BranchKitchenRoutingScreen({ navigation, route }: Props) {
  const branchId = String(route.params?.branchId ?? '');
  const c = useColors();
  const toast = useToast();
  const user = useAuthStore((s) => s.user);
  const canManage =
    Boolean(user?.is_super_admin) ||
    hasPermission(user, 'manage_kitchen');
  const printSummary = useBranchPrintSummary(branchId);

  const [tab, setTab] = useState<Tab>('categories');
  const [snapshot, setSnapshot] = useState<KitchenRoutingSnapshot | null>(null);
  const [localProfiles, setLocalProfiles] = useState<PrinterProfile[]>([]);
  const [serverMap, setServerMap] = useState<Record<string, string>>({});
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<RowTarget | null>(null);
  const [editType, setEditType] = useState<string>('none');
  const [editStationId, setEditStationId] = useState<string>('');
  const [editPrinterId, setEditPrinterId] = useState<string>('');
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<number[]>([]);
  const [selectedProductIds, setSelectedProductIds] = useState<number[]>([]);
  const [bulkOpen, setBulkOpen] = useState<'category' | 'product' | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!branchId) return;
    setLoading(true);
    setError(null);
    try {
      const [snap, profiles, map] = await Promise.all([
        kitchenRoutingAPI.branchSnapshot(branchId, {
          q: search.trim() || undefined,
          page: tab === 'products' ? page : 1,
          per_page: PAGE_SIZE,
        }),
        getPrinterProfilesStrict(branchId),
        getServerPrinterMap(branchId),
      ]);
      setSnapshot(snap);
      setLocalProfiles(profiles.filter((p) => p.role === 'kitchen' || p.role === 'bar'));
      setServerMap(map);
      invalidateKitchenRoutingCache(branchId);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [branchId, page, search, tab]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setPage(1);
    setSelectedProductIds([]);
  }, [search]);

  const summary = snapshot?.routing_summary;
  const printers = snapshot?.printers ?? [];

  const stationById = useMemo(
    () => new Map((snapshot?.stations ?? []).map((s) => [String(s.id), s.name])),
    [snapshot?.stations],
  );

  const printerById = useMemo(
    () => new Map((snapshot?.printers ?? []).map((p) => [String(p.id), p.name])),
    [snapshot?.printers],
  );

  const stationOptions: SelectOption[] = useMemo(
    () => [
      { label: 'شاشة المطبخ العامة (بدون محطة مخصصة)', value: '' },
      ...(snapshot?.stations ?? []).filter((s) => s.is_active).map((s) => ({ label: s.name, value: s.id })),
    ],
    [snapshot?.stations],
  );

  const printerOptions: SelectOption[] = useMemo(
    () => [
      { label: '— اختر طابعة مطبخ —', value: '' },
      ...(snapshot?.printers ?? []).filter((p) => p.is_active).map((p) => ({ label: p.name, value: p.id })),
    ],
    [snapshot?.printers],
  );

  const localProfileOptions: SelectOption[] = useMemo(
    () => [
      { label: '— اختر طابعة محلية —', value: '' },
      ...localProfiles.map((p) => ({
        label: `${p.name} (${PRINTER_ROLE_LABELS_AR[p.role] ?? p.role})`,
        value: p.id,
      })),
    ],
    [localProfiles],
  );

  const openEdit = (target: RowTarget) => {
    if (!canManage) return;
    const row = target.row;
    const type =
      target.kind === 'product' && row.kitchen_routing_type == null
        ? 'inherit'
        : row.kitchen_routing_type ?? 'none';
    setEditing(target);
    setEditType(type);
    setEditStationId(row.kitchen_station_id ?? '');
    setEditPrinterId(row.kitchen_printer_id ?? '');
  };

  const closeEdit = () => {
    setEditing(null);
    setBulkOpen(null);
  };

  const buildPayload = (): UpdateRoutingPayload => ({
    routing_type: editType as KitchenRoutingType | 'inherit',
    kitchen_station_id: editType === 'screen' && editStationId ? editStationId : null,
    kitchen_printer_id: editType === 'printer' && editPrinterId ? editPrinterId : null,
  });

  const saveEdit = async () => {
    if (!editing || !branchId || !canManage) return;
    if (editType === 'printer' && !editPrinterId) {
      toast.error('اختر طابعة مطبخ أولاً');
      return;
    }
    setSaving(true);
    try {
      const payload = buildPayload();
      if (editing.kind === 'category') {
        await kitchenRoutingAPI.updateCategoryRouting(branchId, editing.row.id, payload);
      } else {
        await kitchenRoutingAPI.updateProductRouting(branchId, editing.row.id, payload);
      }
      toast.success('تم حفظ التوجيه');
      closeEdit();
      void load();
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setSaving(false);
    }
  };

  const saveBulk = async () => {
    if (!bulkOpen || !branchId || !canManage) return;
    const ids = bulkOpen === 'category' ? selectedCategoryIds : selectedProductIds;
    if (ids.length === 0) {
      toast.error('اختر عناصر أولاً');
      return;
    }
    if (editType === 'printer' && !editPrinterId) {
      toast.error('اختر طابعة مطبخ أولاً');
      return;
    }
    setSaving(true);
    try {
      const payload = buildPayload();
      if (bulkOpen === 'category') {
        await kitchenRoutingAPI.bulkUpdateCategoryRouting(branchId, ids, payload);
        setSelectedCategoryIds([]);
      } else {
        await kitchenRoutingAPI.bulkUpdateProductRouting(branchId, ids, payload);
        setSelectedProductIds([]);
      }
      toast.success(`تم تحديث ${ids.length} عنصر`);
      closeEdit();
      void load();
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setSaving(false);
    }
  };

  const toggleCategory = (id: number) => {
    setSelectedCategoryIds((ids) =>
      ids.includes(id) ? ids.filter((x) => x !== id) : ids.concat(id),
    );
  };

  const toggleProduct = (id: number) => {
    setSelectedProductIds((ids) =>
      ids.includes(id) ? ids.filter((x) => x !== id) : ids.concat(id),
    );
  };

  const onMapPrinter = async (serverPrinterId: string, localId: string) => {
    await mapServerPrinterToLocal(branchId, serverPrinterId, localId || null);
    setServerMap(await getServerPrinterMap(branchId));
    toast.success('تم ربط الطابعة');
  };

  const productPage = snapshot?.products;
  const showNoRouting = !loading && summary && !summary.has_any_routing;
  const showNoScreen = !loading && summary && summary.has_any_routing && !summary.has_screen_routing;
  const showPrinterGap =
    !loading &&
    summary &&
    printers.some((p) => p.is_active) &&
    !summary.has_printer_routing;

  if (!branchId) {
    return (
      <ListScreenLayout title="توجيه المطبخ" onBack={navigation.goBack}>
        <AppErrorState message="معرّف الفرع مطلوب" />
      </ListScreenLayout>
    );
  }

  return (
    <ListScreenLayout
      title="توجيه المطبخ"
      subtitle={snapshot?.branch.name ? `\u2068${snapshot.branch.name}\u2069` : branchId}
      onBack={navigation.goBack}
      onRefresh={() => void load()}
      refreshing={loading}
      hero={{
        eyebrow: 'التحضير والطباعة',
        title: 'توجيه المطبخ',
        subtitle: snapshot?.branch.name
          ? `توجيه التصنيفات والأصناف — \u2068${snapshot.branch.name}\u2069`
          : 'توجيه التصنيفات · المنتجات · ربط الأجهزة',
        stats: snapshot
          ? [
              { label: 'التصنيفات', value: snapshot.categories.length },
              { label: 'طابعات الفرع', value: printers.length },
            ]
          : undefined,
        compact: true,
      }}
    >
      {loading && !snapshot ? <AppLoadingState message="جاري التحميل…" /> : null}
      {error ? <AppErrorState message={error} onRetry={() => void load()} /> : null}

      {snapshot ? (
        <ScrollView contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.xxl }} showsVerticalScrollIndicator={false}>
          {printSummary.useServerKitchenQueue ? (
            <AppInlineAlert
              tone="warning"
              message="طابور طباعة الخادم مفعّل — يتخطى هذا الجهاز الطباعة المحلية للمطبخ. عطّله من إعدادات الإيصال لاستخدام طابعات الشبكة المحلية."
            />
          ) : null}
          {showNoRouting ? (
            <AppInlineAlert tone="warning" message="لا يوجد أي توجيه مطبخ مفعّل لهذا الفرع بعد." />
          ) : null}
          {showNoScreen ? (
            <AppInlineAlert tone="info" message="لا توجد أصناف موجّهة حالياً لشاشة المطبخ." />
          ) : null}
          {showPrinterGap ? (
            <AppInlineAlert tone="warning" message="توجد طابعات نشطة لكن لا توجد أصناف موجّهة للطباعة بعد." />
          ) : null}

          <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs + 2 }}>
            {(
              [
                { id: 'categories' as Tab, label: `التصنيفات (${snapshot.categories.length})` },
                { id: 'products' as Tab, label: 'المنتجات' },
                { id: 'devices' as Tab, label: `ربط الأجهزة (${printers.length})` },
              ] as const
            ).map((t) => (
              <AppChip
                key={t.id}
                label={t.label}
                active={tab === t.id}
                onPress={() => setTab(t.id)}
              />
            ))}
          </View>

          {tab === 'devices' ? (
            <MadarSurface style={{ gap: spacing.md }}>
              <Text style={{ ...textStart, color: c.textMuted, fontSize: typography.small }}>
                اربط طابعات التحضير المسجّلة للفرع بملفات الطابعات المحلية على هذا الجهاز:
              </Text>
              {(printers ?? []).length === 0 ? (
                <AppEmptyState title="لا توجد طابعات مطبخ مسجلة لهذا الفرع" />
              ) : (
                (printers ?? []).map((sp) => (
                  <AppSelect
                    key={sp.id}
                    label={`${sp.name} (طابعة الفرع)`}
                    value={serverMap[sp.id] ?? ''}
                    options={localProfileOptions}
                    onChange={(v) => {
                      if (canManage) void onMapPrinter(sp.id, v);
                    }}
                  />
                ))
              )}
              <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.sm }}>
                <AppButton
                  title="إدارة طابعات المطبخ"
                  variant="secondary"
                  size="sm"
                  leftIcon="print"
                  onPress={() => navigation.navigate('BranchKitchenPrinters', { branchId })}
                />
                <AppButton
                  title="إدارة محطات المطبخ"
                  variant="secondary"
                  size="sm"
                  leftIcon="kitchen"
                  onPress={() => navigation.navigate('KitchenStationsList')}
                />
              </View>
            </MadarSurface>
          ) : null}

          {tab === 'categories' ? (
            <>
              {canManage && snapshot.categories.length > 0 ? (
                <View style={{ ...flexRow, flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs + 2 }}>
                  <AppButton
                    title="تحديد الكل"
                    size="sm"
                    variant="secondary"
                    onPress={() => setSelectedCategoryIds(snapshot.categories.map((cat) => cat.id))}
                  />
                  {selectedCategoryIds.length > 0 ? (
                    <>
                      <AppButton
                        title="إلغاء التحديد"
                        size="sm"
                        variant="ghost"
                        onPress={() => setSelectedCategoryIds([])}
                      />
                      <AppButton
                        title={`تعديل جماعي (\u2066${selectedCategoryIds.length}\u2069)`}
                        size="sm"
                        leftIcon="edit"
                        onPress={() => {
                          setBulkOpen('category');
                          setEditType('none');
                          setEditStationId('');
                          setEditPrinterId('');
                        }}
                      />
                    </>
                  ) : null}
                </View>
              ) : null}

              <MadarSurface padded={false}>
                {snapshot.categories.map((cat, idx) => {
                  const selected = selectedCategoryIds.includes(cat.id);
                  const stName = cat.kitchen_station_id ? stationById.get(String(cat.kitchen_station_id)) : undefined;
                  const prName = cat.kitchen_printer_id ? printerById.get(String(cat.kitchen_printer_id)) : undefined;
                  const dest = routingSummaryBadge('category', cat.kitchen_routing_type, stName, prName);
                  return (
                    <DenseRow
                      key={cat.id}
                      selected={selected}
                      showDivider={idx < snapshot.categories.length - 1}
                      leading={
                        <View style={styles.leadingCluster}>
                          {canManage ? (
                            <SelectionBox checked={selected} onToggle={() => toggleCategory(cat.id)} />
                          ) : null}
                          <View
                            style={[
                              styles.rowIconWell,
                              { backgroundColor: c.surfaceMuted, borderColor: c.borderSubtle },
                            ]}
                          >
                            <AppIcon name="category" size={16} color={c.accent} weight="duotone" />
                          </View>
                        </View>
                      }
                      primary={`\u2068${cat.name_ar ?? cat.name}\u2069`}
                      status={<AppBadge label={dest.label} tone={dest.tone} dot />}
                      onPress={canManage ? () => openEdit({ kind: 'category', row: cat }) : undefined}
                    />
                  );
                })}
              </MadarSurface>
            </>
          ) : null}

          {tab === 'products' ? (
            <>
              <AppSearchField
                value={search}
                onChangeText={setSearch}
                placeholder="بحث باسم المنتج…"
              />
              {canManage && (productPage?.data ?? []).length > 0 ? (
                <View style={{ ...flexRow, flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs + 2 }}>
                  <AppButton
                    title="تحديد الصفحة"
                    size="sm"
                    variant="secondary"
                    onPress={() => setSelectedProductIds((productPage?.data ?? []).map((p) => p.id))}
                  />
                  {selectedProductIds.length > 0 ? (
                    <>
                      <AppButton
                        title="إلغاء التحديد"
                        size="sm"
                        variant="ghost"
                        onPress={() => setSelectedProductIds([])}
                      />
                      <AppButton
                        title={`تعديل جماعي (\u2066${selectedProductIds.length}\u2069)`}
                        size="sm"
                        leftIcon="edit"
                        onPress={() => {
                          setBulkOpen('product');
                          setEditType('inherit');
                          setEditStationId('');
                          setEditPrinterId('');
                        }}
                      />
                    </>
                  ) : null}
                </View>
              ) : null}

              {(productPage?.data ?? []).length === 0 ? (
                <MadarSurface>
                  <AppEmptyState title="لا توجد أصناف مطابقة للبحث" />
                </MadarSurface>
              ) : (
                <MadarSurface padded={false}>
                  {(productPage?.data ?? []).map((prod, idx, arr) => {
                    const selected = selectedProductIds.includes(prod.id);
                    const stName = prod.kitchen_station_id ? stationById.get(String(prod.kitchen_station_id)) : undefined;
                    const prName = prod.kitchen_printer_id ? printerById.get(String(prod.kitchen_printer_id)) : undefined;
                    const dest = routingSummaryBadge('product', prod.kitchen_routing_type, stName, prName);
                    return (
                      <DenseRow
                        key={prod.id}
                        selected={selected}
                        showDivider={idx < arr.length - 1}
                        leading={
                          <View style={styles.leadingCluster}>
                            {canManage ? (
                              <SelectionBox checked={selected} onToggle={() => toggleProduct(prod.id)} />
                            ) : null}
                            <View
                              style={[
                                styles.rowIconWell,
                                { backgroundColor: c.surfaceMuted, borderColor: c.borderSubtle },
                              ]}
                            >
                              <AppIcon name="fastfood" size={16} color={c.accent} weight="duotone" />
                            </View>
                          </View>
                        }
                        primary={`\u2068${prod.name}\u2069`}
                        status={<AppBadge label={dest.label} tone={dest.tone} dot />}
                        onPress={canManage ? () => openEdit({ kind: 'product', row: prod }) : undefined}
                      />
                    );
                  })}
                </MadarSurface>
              )}

              {productPage && productPage.last_page > 1 ? (
                <View style={{ ...flexRow, gap: spacing.sm, justifyContent: 'center', alignItems: 'center' }}>
                  <AppButton
                    title="السابق"
                    size="sm"
                    variant="secondary"
                    disabled={page <= 1}
                    onPress={() => setPage((p) => Math.max(1, p - 1))}
                  />
                  <Text numeric translate={false} style={{ color: c.textMuted, fontFamily: fonts.bold }}>
                    {`${page} / ${productPage.last_page}`}
                  </Text>
                  <AppButton
                    title="التالي"
                    size="sm"
                    variant="secondary"
                    disabled={page >= productPage.last_page}
                    onPress={() => setPage((p) => p + 1)}
                  />
                </View>
              ) : null}
            </>
          ) : null}
        </ScrollView>
      ) : null}

      <AppBottomSheet
        visible={Boolean(editing || bulkOpen)}
        onClose={closeEdit}
        title={
          bulkOpen
            ? 'تعديل جماعي لوجهة التحضير'
            : editing
              ? `توجيه: ${editing.kind === 'category' ? (editing.row.name_ar ?? editing.row.name) : editing.row.name}`
              : 'وجهة التوجيه'
        }
        size="form"
        footer={
          <View style={{ ...flexRow, gap: spacing.sm }}>
            <AppButton title="إلغاء" variant="secondary" style={{ flex: 1 }} onPress={closeEdit} />
            <AppButton
              title="حفظ التوجيه"
              loading={saving}
              style={{ flex: 1.4 }}
              onPress={() => void (bulkOpen ? saveBulk() : saveEdit())}
            />
          </View>
        }
      >
        <View style={{ gap: spacing.md }}>
          <AppSelect
            label="نوع التوجيه"
            value={editType}
            options={bulkOpen === 'product' || editing?.kind === 'product' ? PRODUCT_ROUTING_OPTS : ROUTING_OPTS}
            onChange={setEditType}
          />
          {editType === 'screen' ? (
            <AppSelect
              label="محطة المطبخ"
              value={editStationId}
              options={stationOptions}
              onChange={setEditStationId}
            />
          ) : null}
          {editType === 'printer' ? (
            <AppSelect
              label="طابعة المطبخ"
              value={editPrinterId}
              options={printerOptions}
              onChange={setEditPrinterId}
            />
          ) : null}
        </View>
      </AppBottomSheet>
    </ListScreenLayout>
  );
}

const styles = StyleSheet.create({
  leadingCluster: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.sm,
  },
  checkBox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowIconWell: {
    width: 34,
    height: 34,
    borderRadius: radius.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
