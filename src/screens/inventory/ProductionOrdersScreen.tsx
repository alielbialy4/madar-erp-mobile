import React, { useCallback, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  productionOrdersAPI,
  type BomProductSummary,
  type BomUnitOption,
  type ProductionOrderRecord,
} from '@/api/productionOrders';
import { productsAPI } from '@/api/products';
import { warehousesAPI } from '@/api/inventory';
import { docRowMeta, docRowSubtitle, docRowTitle, ResourceListScreen } from '@/components/inventory/ResourceListScreen';
import { AppBottomSheet } from '@/components/layout';
import { AppBadge, AppButton, AppInput, AppSelect } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { MadarSurface } from '@/components/madar';
import { useColors } from '@/hooks/useColors';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { spacing } from '@/constants/spacing';
import { flexRow, textStart } from '@/constants/layout';
import type { MoreStackParamList } from '@/types/navigation';
import type { Product } from '@/types/api';
import { extractArray, extractData } from '@/utils/data';
import { emitDomainInvalidation } from '@/services/cache/domainInvalidation';
import { normalizeApiError } from '@/utils/errors';
import { inventoryStatusLabel } from '@/utils/inventoryLabels';
import { hasPermission } from '@/utils/permissions';

type Nav = NativeStackNavigationProp<MoreStackParamList, 'ProductionOrders'>;

interface EditableMobileBomLine {
  key: string;
  id?: number | null;
  ingredient_product_id: string;
  unit_id: string;
  quantity: string;
  waste_percentage: string;
  is_active: boolean;
  units: BomUnitOption[];
}

export function ProductionOrdersScreen({ navigation }: { navigation: Nav }) {
  const c = useColors();
  const user = useAuthStore((s) => s.user);
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const branches = useBranchStore((s) => s.branches);
  const canManage = hasPermission(user, ['manage_inventory', 'manage_products']);

  const [selected, setSelected] = useState<ProductionOrderRecord | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [refreshNonce, setRefreshNonce] = useState(0);

  // Create Production Order state
  const [createVisible, setCreateVisible] = useState(false);
  const [createSaving, setCreateSaving] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [warehouses, setWarehouses] = useState<Array<{ value: string; label: string; branchId?: string | null }>>([]);
  const [bomCatalog, setBomCatalog] = useState<BomProductSummary[]>([]);
  const [orderBranchId, setOrderBranchId] = useState<string | null>(null);
  const [orderProductId, setOrderProductId] = useState<string | null>(null);
  const [orderWarehouseId, setOrderWarehouseId] = useState<string | null>(null);
  const [orderQuantity, setOrderQuantity] = useState('1');
  const [orderBatchNumber, setOrderBatchNumber] = useState('');
  const [orderNotes, setOrderNotes] = useState('');

  // Manage BOM state
  const [bomVisible, setBomVisible] = useState(false);
  const [bomSaving, setBomSaving] = useState(false);
  const [bomError, setBomError] = useState<string | null>(null);
  const [rawMaterials, setRawMaterials] = useState<Product[]>([]);
  const [bomProductId, setBomProductId] = useState<string | null>(null);
  const [bomYield, setBomYield] = useState('1');
  const [bomActive, setBomActive] = useState(true);
  const [bomLines, setBomLines] = useState<EditableMobileBomLine[]>([]);

  const openDetail = useCallback(async (row: Record<string, unknown>) => {
    setActionError(null);
    const id = String(row.id);
    setSelected(row as unknown as ProductionOrderRecord);
    try {
      const res = await productionOrdersAPI.getById(id);
      const data = extractData<ProductionOrderRecord>(res);
      if (data) setSelected(data);
    } catch {
      // Keep summary row if detail fetch fails
    }
  }, []);

  const hydrateBomProduct = useCallback((prod: BomProductSummary, rawList: Product[]) => {
    setBomProductId(String(prod.product_id));
    setBomYield(String(Number(prod.yield_quantity || 1)));
    setBomActive(prod.has_bom ? prod.is_bom_active : true);
    if (prod.items && prod.items.length > 0) {
      setBomLines(
        prod.items.map((item, idx) => {
          const rawMatch = rawList.find((r) => Number(r.id) === Number(item.ingredient_product_id));
          const units: BomUnitOption[] =
            item.ingredient_units && item.ingredient_units.length > 0
              ? item.ingredient_units
              : (rawMatch?.units ?? []).map((u) => ({
                  id: Number(u.id),
                  name: String(u.name),
                  factor_to_base: Number(u.factor_to_base ?? 1),
                  is_base: Boolean(u.is_base),
                }));
          return {
            key: `mbom-${item.id ?? idx}-${Date.now()}`,
            id: item.id ?? null,
            ingredient_product_id: String(item.ingredient_product_id),
            unit_id: String(item.unit_id),
            quantity: String(Number(item.quantity)),
            waste_percentage: String(Number(item.waste_percentage ?? 0)),
            is_active: item.is_active !== false,
            units,
          };
        }),
      );
    } else {
      setBomLines([
        {
          key: `mbom-new-${Date.now()}`,
          ingredient_product_id: '',
          unit_id: '',
          quantity: '1',
          waste_percentage: '0',
          is_active: true,
          units: [],
        },
      ]);
    }
  }, []);

  const openCreateSheet = useCallback(async () => {
    setCreateError(null);
    setCreateVisible(true);
    try {
      const [whRes, bomRes] = await Promise.all([
        warehousesAPI.list({ active_only: true }),
        productionOrdersAPI.listBoms(),
      ]);
      const whList = extractArray<{ id: string; name: string; branch_id?: string | null }>(whRes).map((w) => ({
        value: String(w.id),
        label: String(w.name),
        branchId: w.branch_id ? String(w.branch_id) : null,
      }));
      const boms = extractArray<BomProductSummary>(bomRes);
      setWarehouses(whList);
      setBomCatalog(boms);
      const nextWarehouse = whList.find((w) => w.value === orderWarehouseId) ?? whList[0];
      if (nextWarehouse && !orderWarehouseId) setOrderWarehouseId(nextWarehouse.value);
      if (!activeBranch?.id) {
        const inferredBranch = nextWarehouse?.branchId ?? (branches[0]?.id ? String(branches[0].id) : null);
        if (inferredBranch) setOrderBranchId((prev) => prev || inferredBranch);
      }
      const firstActive = boms.find((b) => b.is_bom_active) ?? boms[0];
      if (firstActive) setOrderProductId((prev) => prev || String(firstActive.product_id));
    } catch (err) {
      setCreateError(normalizeApiError(err).message);
    }
  }, [activeBranch?.id, branches, orderWarehouseId]);

  const openBomSheet = useCallback(
    async (preferredProductId?: string | null) => {
      setBomError(null);
      setBomVisible(true);
      try {
        const [bomRes, rawRes] = await Promise.all([
          productionOrdersAPI.listBoms(),
          productsAPI.getAll({ per_page: 200, include_raw_materials: 1, active_only: true } as any),
        ]);
        const boms = extractArray<BomProductSummary>(bomRes);
        const raws = extractArray<Product>(rawRes).filter(
          (p) => p.track_inventory !== false && p.inventory_mode !== 'recipe_product' && p.inventory_mode !== 'non_stock',
        );
        setBomCatalog(boms);
        setRawMaterials(raws);
        const target =
          boms.find((b) => String(b.product_id) === String(preferredProductId || bomProductId)) ?? boms[0];
        if (target) hydrateBomProduct(target, raws);
      } catch (err) {
        setBomError(normalizeApiError(err).message);
      }
    },
    [bomProductId, hydrateBomProduct],
  );

  const selectRawForLine = useCallback(
    async (lineKey: string, rawId: string) => {
      const match = rawMaterials.find((r) => String(r.id) === rawId);
      let units: BomUnitOption[] = (match?.units ?? []).map((u) => ({
        id: Number(u.id),
        name: String(u.name),
        factor_to_base: Number(u.factor_to_base ?? 1),
        is_base: Boolean(u.is_base),
      }));
      if (units.length === 0 && rawId) {
        try {
          const detail = extractData<Product>(await productsAPI.getById(Number(rawId)));
          units = (detail?.units ?? []).map((u) => ({
            id: Number(u.id),
            name: String(u.name),
            factor_to_base: Number(u.factor_to_base ?? 1),
            is_base: Boolean(u.is_base),
          }));
        } catch {
          // ignore
        }
      }
      const defUnit = units.find((u) => u.is_base) ?? units[0];
      setBomLines((prev) =>
        prev.map((line) =>
          line.key === lineKey
            ? {
                ...line,
                ingredient_product_id: rawId,
                units,
                unit_id: defUnit ? String(defUnit.id) : '',
              }
            : line,
        ),
      );
    },
    [rawMaterials],
  );

  const submitSaveBom = useCallback(async () => {
    const yieldNum = Number(bomYield);
    if (!bomProductId || !Number.isFinite(yieldNum) || yieldNum <= 0) {
      setBomError('اختر المنتج وأدخل كمية إنتاج ناتجة أكبر من صفر.');
      return;
    }
    const touched = bomLines.filter((l) => l.ingredient_product_id || l.unit_id);
    for (const line of touched) {
      if (!line.ingredient_product_id || !line.unit_id || Number(line.quantity) <= 0) {
        setBomError('أكمل بيانات الخامة والوحدة والكمية لجميع الصفوف.');
        return;
      }
    }
    setBomSaving(true);
    setBomError(null);
    try {
      await productionOrdersAPI.saveBom(Number(bomProductId), {
        yield_quantity: yieldNum,
        is_active: bomActive,
        items: touched.map((l) => ({
          ...(l.id ? { id: l.id } : {}),
          ingredient_product_id: Number(l.ingredient_product_id),
          unit_id: Number(l.unit_id),
          quantity: Number(l.quantity),
          waste_percentage: Number(l.waste_percentage || 0),
          is_active: bomActive ? l.is_active : false,
        })),
      });
      emitDomainInvalidation('inventory', 'products');
      setBomVisible(false);
    } catch (err) {
      setBomError(normalizeApiError(err).message);
    } finally {
      setBomSaving(false);
    }
  }, [bomProductId, bomYield, bomActive, bomLines]);

  const submitCreateOrder = useCallback(async () => {
    const qty = Number(orderQuantity);
    const resolvedBranchId = activeBranch?.id ? String(activeBranch.id) : orderBranchId;
    if (!resolvedBranchId) {
      setCreateError('اختر الفرع أولاً.');
      return;
    }
    if (!orderProductId || !orderWarehouseId || !Number.isFinite(qty) || qty <= 0) {
      setCreateError('اختر المنتج والمستودع وكمية تصنيع أكبر من صفر.');
      return;
    }
    setCreateSaving(true);
    setCreateError(null);
    try {
      await productionOrdersAPI.create({
        product_id: Number(orderProductId),
        warehouse_id: orderWarehouseId,
        target_warehouse_id: orderWarehouseId,
        quantity: qty,
        ...(orderBatchNumber.trim() ? { batch_number: orderBatchNumber.trim() } : {}),
        ...(orderNotes.trim() ? { notes: orderNotes.trim() } : {}),
        branch_id: resolvedBranchId,
      });
      emitDomainInvalidation('inventory', 'products');
      setCreateVisible(false);
      setOrderQuantity('1');
      setOrderBatchNumber('');
      setOrderNotes('');
      setRefreshNonce((n) => n + 1);
    } catch (err) {
      setCreateError(normalizeApiError(err).message);
    } finally {
      setCreateSaving(false);
    }
  }, [orderProductId, orderWarehouseId, orderBranchId, orderQuantity, orderBatchNumber, orderNotes, activeBranch?.id]);

  const handleAction = useCallback(
    async (kind: 'post' | 'cancel') => {
      if (!selected?.id) return;
      setBusy(true);
      setActionError(null);
      try {
        const res =
          kind === 'post'
            ? await productionOrdersAPI.postOrder(String(selected.id))
            : await productionOrdersAPI.cancelOrder(String(selected.id));
        const data = extractData<ProductionOrderRecord>(res);
        emitDomainInvalidation('inventory', 'products');
        if (data) setSelected(data);
        setRefreshNonce((n) => n + 1);
        setSelected(null);
      } catch (err) {
        setActionError(normalizeApiError(err).message);
      } finally {
        setBusy(false);
      }
    },
    [selected],
  );

  return (
    <View style={{ flex: 1 }}>
      {canManage ? (
        <View
          style={{
            ...flexRow,
            flexWrap: 'wrap',
            gap: spacing.sm,
            paddingHorizontal: spacing.lg,
            paddingTop: spacing.sm,
            backgroundColor: c.surface,
          }}
        >
          <AppButton title="+ أمر تصنيع جديد" size="sm" onPress={() => void openCreateSheet()} />
          <AppButton
            title="إدارة وصفات التصنيع (BOM)"
            size="sm"
            variant="secondary"
            onPress={() => void openBomSheet()}
          />
        </View>
      ) : null}

      <ResourceListScreen
        key={refreshNonce}
        title="أوامر الإنتاج"
        subtitle="تصنيع المنتجات التامة ونصف المصنعة من الخامات وتحديث المخزون والتكلفة."
        searchEnabled
        loader={(params) => productionOrdersAPI.list(params)}
        onBack={navigation.goBack}
        onItemPress={openDetail}
        mapRow={(row) => ({
          title: docRowTitle(row, 'أمر إنتاج'),
          subtitle: docRowSubtitle(row),
          meta: docRowMeta(row),
          badgeLabel: inventoryStatusLabel(row.status_label_ar ?? row.status),
          icon: 'precision-manufacturing',
        })}
        emptyTitle="لا توجد أوامر إنتاج"
      />

      {/* Create Production Order Bottom Sheet */}
      <AppBottomSheet
        visible={createVisible}
        onClose={() => setCreateVisible(false)}
        title="أمر تصنيع جديد"
        subtitle="تحويل الخامات إلى منتج مخزني حسب وصفة التصنيع النشطة (BOM)"
      >
        <View style={{ gap: spacing.md, paddingBottom: spacing.lg }}>
          {createError ? <Text style={{ ...textStart, color: c.danger, fontSize: 13 }}>{createError}</Text> : null}
          <AppSelect
            label="المنتج المصنّع"
            value={orderProductId}
            onChange={setOrderProductId}
            options={bomCatalog.map((b) => ({
              value: String(b.product_id),
              label: `${b.name} (${b.is_bom_active ? 'BOM نشط' : 'بدون BOM نشط'})`,
            }))}
          />
          {orderProductId && !bomCatalog.find((b) => String(b.product_id) === orderProductId)?.is_bom_active ? (
            <AppButton
              title="إعداد وتفعيل وصفة التصنيع (BOM) لهذا المنتج"
              variant="outline"
              size="sm"
              onPress={() => {
                setCreateVisible(false);
                void openBomSheet(orderProductId);
              }}
            />
          ) : null}
          <AppSelect
            label="المستودع"
            value={orderWarehouseId}
            onChange={(val) => {
              setOrderWarehouseId(val);
              if (!activeBranch?.id && val) {
                const match = warehouses.find((w) => w.value === val);
                if (match?.branchId) setOrderBranchId(match.branchId);
              }
            }}
            options={warehouses}
          />
          {!activeBranch?.id ? (
            <AppSelect
              label="الفرع"
              value={orderBranchId}
              onChange={setOrderBranchId}
              options={branches.map((b) => ({ value: String(b.id), label: b.name }))}
            />
          ) : null}
          <AppInput label="الكمية المطلوب تصنيعها" keyboardType="decimal-pad" value={orderQuantity} onChangeText={setOrderQuantity} />
          <AppInput label="رقم التشغيلة (اختياري)" value={orderBatchNumber} onChangeText={setOrderBatchNumber} />
          <AppInput label="ملاحظات" value={orderNotes} onChangeText={setOrderNotes} multiline />
          <View style={{ ...flexRow, gap: spacing.sm }}>
            <AppButton title="حفظ المسودة" loading={createSaving} onPress={() => void submitCreateOrder()} style={{ flex: 1 }} />
            <AppButton title="إلغاء" variant="outline" onPress={() => setCreateVisible(false)} disabled={createSaving} />
          </View>
        </View>
      </AppBottomSheet>

      {/* Manage Manufacturing BOM Bottom Sheet */}
      <AppBottomSheet
        visible={bomVisible}
        onClose={() => setBomVisible(false)}
        title="إدارة وصفات التصنيع (BOM)"
        subtitle="تحديد الخامات والوحدات والكميات وكمية الإنتاج الناتجة (Yield)"
        size="fullscreen"
      >
        <View style={{ gap: spacing.md, paddingBottom: spacing.xl }}>
          {bomError ? <Text style={{ ...textStart, color: c.danger, fontSize: 13 }}>{bomError}</Text> : null}
          <AppSelect
            label="المنتج المصنّع / نصف المصنّع"
            value={bomProductId}
            onChange={(val) => {
              const found = bomCatalog.find((b) => String(b.product_id) === val);
              if (found) hydrateBomProduct(found, rawMaterials);
              else setBomProductId(val);
            }}
            options={bomCatalog.map((b) => ({
              value: String(b.product_id),
              label: `${b.name} — ${b.is_bom_active ? 'نشطة' : b.has_bom ? 'متوقفة' : 'بدون وصفة'}`,
            }))}
          />
          <AppInput
            label="كمية الإنتاج الناتجة للوصفة (Yield)"
            keyboardType="decimal-pad"
            value={bomYield}
            onChangeText={setBomYield}
          />
          <View style={{ ...flexRow, alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={{ ...textStart, color: c.text, fontWeight: '700' }}>تفعيل وصفة التصنيع (BOM)</Text>
            <Switch value={bomActive} onValueChange={setBomActive} />
          </View>

          {bomLines.map((line, idx) => (
            <MadarSurface key={line.key} style={{ padding: spacing.md, gap: spacing.sm }}>
              <View style={{ ...flexRow, justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ color: c.text, fontWeight: '700' }}>{`خامة #${idx + 1}`}</Text>
                <AppButton
                  title="حذف"
                  size="sm"
                  variant="ghost"
                  onPress={() => setBomLines((prev) => prev.filter((l) => l.key !== line.key))}
                />
              </View>
              <AppSelect
                label="المادة الخام"
                value={line.ingredient_product_id || null}
                onChange={(val) => val && void selectRawForLine(line.key, val)}
                options={rawMaterials
                  .filter((r) => String(r.id) !== String(bomProductId))
                  .map((r) => ({ value: String(r.id), label: r.name }))}
              />
              <AppSelect
                label="الوحدة"
                value={line.unit_id || null}
                onChange={(val) =>
                  val &&
                  setBomLines((prev) => prev.map((l) => (l.key === line.key ? { ...l, unit_id: val } : l)))
                }
                options={line.units.map((u) => ({ value: String(u.id), label: `${u.name} (${u.factor_to_base})` }))}
              />
              <AppInput
                label="الكمية"
                keyboardType="decimal-pad"
                value={line.quantity}
                onChangeText={(v) =>
                  setBomLines((prev) => prev.map((l) => (l.key === line.key ? { ...l, quantity: v } : l)))
                }
              />
              <AppInput
                label="نسبة الهالك %"
                keyboardType="decimal-pad"
                value={line.waste_percentage}
                onChangeText={(v) =>
                  setBomLines((prev) => prev.map((l) => (l.key === line.key ? { ...l, waste_percentage: v } : l)))
                }
              />
            </MadarSurface>
          ))}

          <AppButton
            title="+ إضافة خامة"
            variant="outline"
            onPress={() =>
              setBomLines((prev) => [
                ...prev,
                {
                  key: `mbom-new-${Date.now()}-${prev.length}`,
                  ingredient_product_id: '',
                  unit_id: '',
                  quantity: '1',
                  waste_percentage: '0',
                  is_active: true,
                  units: [],
                },
              ])
            }
          />
          <View style={{ ...flexRow, gap: spacing.sm }}>
            <AppButton title="حفظ وصفة التصنيع" loading={bomSaving} onPress={() => void submitSaveBom()} style={{ flex: 1 }} />
            <AppButton title="إغلاق" variant="outline" onPress={() => setBomVisible(false)} disabled={bomSaving} />
          </View>
        </View>
      </AppBottomSheet>

      <Modal visible={Boolean(selected)} transparent animationType="fade" onRequestClose={() => setSelected(null)}>
        <Pressable style={styles.backdrop} onPress={() => !busy && setSelected(null)}>
          <Pressable style={[styles.sheet, { backgroundColor: c.surface, borderColor: c.border }]} onPress={() => {}}>
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: c.text }]}>
                {selected?.reference_no || selected?.reference_number || `أمر إنتاج #${selected?.id ?? ''}`}
              </Text>
              <AppBadge label={inventoryStatusLabel(selected?.status_label_ar ?? selected?.status)} />
            </View>

            <ScrollView style={{ maxHeight: 340 }} contentContainerStyle={{ gap: spacing.sm }}>
              <MadarSurface style={styles.metaCard}>
                <Text style={[styles.metaLine, { color: c.text }]}>
                  المنتج: {selected?.product?.name_ar || selected?.product?.name || '—'}
                </Text>
                <Text style={[styles.metaLine, { color: c.textMuted }]}>
                  المستودع: {selected?.warehouse?.name || '—'}
                </Text>
                <Text style={[styles.metaLine, { color: c.textMuted }]}>
                  الكمية: {Number(selected?.quantity ?? 0)} {selected?.product?.unit ?? ''}
                </Text>
                {selected?.total_cost != null ? (
                  <Text style={[styles.metaLine, { color: c.textMuted }]}>
                    التكلفة الإجمالية: {Number(selected.total_cost).toFixed(2)} (تكلفة الوحدة: {Number(selected.unit_cost ?? 0).toFixed(4)})
                  </Text>
                ) : null}
                {selected?.notes ? (
                  <Text style={[styles.metaLine, { color: c.textMuted }]}>ملاحظات: {selected.notes}</Text>
                ) : null}
              </MadarSurface>

              {selected?.items && selected.items.length > 0 ? (
                <MadarSurface style={styles.metaCard}>
                  <Text style={[styles.sectionTitle, { color: c.text }]}>المكونات الخام</Text>
                  {selected.items.map((item, idx) => (
                    <View key={item.id || idx} style={styles.itemRow}>
                      <Text style={{ color: c.text, flex: 1 }}>
                        {item.ingredient?.name ||
                          item.raw_material?.name_ar ||
                          item.raw_material?.name ||
                          `#${item.ingredient_product_id ?? item.raw_material_id ?? idx + 1}`}
                      </Text>
                      <Text style={{ color: c.textMuted }}>
                        {Number(item.required_base_quantity ?? item.quantity ?? 0)}{' '}
                        {item.ingredient?.unit ?? item.unit?.name ?? ''}
                      </Text>
                    </View>
                  ))}
                </MadarSurface>
              ) : null}

              {actionError ? <Text style={{ color: c.danger, fontSize: 13 }}>{actionError}</Text> : null}
            </ScrollView>

            <View style={styles.actions}>
              {canManage && selected?.status === 'draft' ? (
                <>
                  <AppButton
                    title="اعتماد وترحيل"
                    onPress={() => handleAction('post')}
                    loading={busy}
                    style={{ flex: 1 }}
                  />
                  <AppButton
                    title="إلغاء الأمر"
                    variant="danger"
                    onPress={() => handleAction('cancel')}
                    loading={busy}
                    style={{ flex: 1 }}
                  />
                </>
              ) : canManage && selected?.status === 'posted' ? (
                <AppButton
                  title="إلغاء الأمر وعكس المخزون"
                  variant="danger"
                  onPress={() => handleAction('cancel')}
                  loading={busy}
                  style={{ flex: 1 }}
                />
              ) : null}
              <AppButton title="إغلاق" variant="outline" onPress={() => setSelected(null)} disabled={busy} />
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(16, 22, 50, 0.52)',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  sheet: {
    borderRadius: 16,
    borderWidth: 1,
    padding: spacing.lg,
    gap: spacing.md,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  sheetTitle: { fontSize: 18, fontWeight: '700' },
  metaCard: { padding: spacing.md, gap: spacing.xs },
  metaLine: { fontSize: 14 },
  sectionTitle: { fontSize: 14, fontWeight: '700', marginBottom: spacing.xs },
  itemRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  actions: { flexDirection: 'row', gap: spacing.sm, justifyContent: 'flex-end' },
});
