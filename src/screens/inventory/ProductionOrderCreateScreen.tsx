import React, { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { inventoryAPI } from '@/api/inventory';
import { productsAPI } from '@/api/products';
import { productionOrdersAPI, type ProductionOrder } from '@/api/productionOrders';
import { FormScreenLayout } from '@/components/layout';
import { FormError, FormSection } from '@/components/forms';
import { AppDatePicker, AppInput, AppSelect } from '@/components/ui';
import { AppErrorState, AppLoadingState, useToast } from '@/components/feedback';
import { useBranchStore } from '@/store/branchStore';
import { extractArray, extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { hapticError, hapticSuccess } from '@/utils/haptics';
import type { Product, Warehouse } from '@/types/api';
import type { MoreStackParamList } from '@/types/navigation';
import { spacing } from '@/constants/spacing';

type Nav = NativeStackNavigationProp<MoreStackParamList, 'ProductionOrderCreate'>;

export function ProductionOrderCreateScreen({ navigation }: { navigation: Nav }) {
  const toast = useToast();
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const viewMode = useBranchStore((s) => s.viewMode);
  const branches = useBranchStore((s) => s.branches);
  const isGlobalView = viewMode === 'global' || !activeBranch?.id;
  const [ctxBranchId, setCtxBranchId] = useState<string>(
    activeBranch?.id ? String(activeBranch.id) : branches[0]?.id ? String(branches[0].id) : '',
  );
  const effectiveBranchId = activeBranch?.id ? String(activeBranch.id) : ctxBranchId || null;

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [products, setProducts] = useState<Product[]>([]);

  const [warehouseId, setWarehouseId] = useState('');
  const [targetWarehouseId, setTargetWarehouseId] = useState('');
  const [productId, setProductId] = useState('');
  const [variantId, setVariantId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [batchNumber, setBatchNumber] = useState('');
  const [manufacturingDate, setManufacturingDate] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(null);
    Promise.all([
      inventoryAPI.warehouses(),
      productsAPI
        .getAll({ per_page: 500, include_raw_materials: 1, active: 1 })
        .catch(() => productsAPI.search('', { context: 'inventory', limit: 500 })),
    ])
      .then(([whRes, prodRes]) => {
        if (!active) return;
        const whList = extractArray<Warehouse>(whRes);
        setWarehouses(whList);
        if (whList[0]) {
          setWarehouseId((prev) => prev || String(whList[0].id));
          setTargetWarehouseId((prev) => prev || String(whList[0].id));
        }
        const prodList = extractArray<Product>(prodRes).filter(
          (p) => p.inventory_mode === 'stock_product',
        );
        setProducts(prodList);
      })
      .catch((err) => {
        if (active) setLoadError(normalizeApiError(err).message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const selectedProduct = useMemo(
    () => products.find((p) => String(p.id) === String(productId)),
    [products, productId],
  );

  const branchOptions = useMemo(
    () =>
      branches
        .filter((b) => (b as { is_active?: boolean }).is_active !== false)
        .map((b) => ({ value: String(b.id), label: String(b.name ?? b.id) })),
    [branches],
  );

  const filteredWarehouses = useMemo(() => {
    const activeWhs = warehouses.filter((w) => (w as { status?: string }).status !== 'inactive');
    if (!effectiveBranchId) return activeWhs;
    const branchWhs = activeWhs.filter((w) => {
      const wBranchId = w.branch?.id ?? (w as Warehouse & { branch_id?: string | null }).branch_id;
      return Boolean(wBranchId) && String(wBranchId) === effectiveBranchId;
    });
    return branchWhs.length > 0 ? branchWhs : activeWhs;
  }, [effectiveBranchId, warehouses]);

  useEffect(() => {
    if (filteredWarehouses.length === 0) return;
    if (!warehouseId || !filteredWarehouses.some((w) => String(w.id) === String(warehouseId))) {
      setWarehouseId(String(filteredWarehouses[0].id));
    }
    if (!targetWarehouseId || !filteredWarehouses.some((w) => String(w.id) === String(targetWarehouseId))) {
      setTargetWarehouseId(String(filteredWarehouses[0].id));
    }
  }, [filteredWarehouses, targetWarehouseId, warehouseId]);

  const warehouseOptions = useMemo(
    () => filteredWarehouses.map((w) => ({ value: String(w.id), label: w.name })),
    [filteredWarehouses],
  );

  const productOptions = useMemo(
    () =>
      products.map((p) => ({
        value: String(p.id),
        label: p.product_role === 'semi_finished' ? `${p.name} (نصف مصنع)` : p.name,
      })),
    [products],
  );

  const variantOptions = useMemo(() => {
    const vars = selectedProduct?.variants ?? [];
    return vars.map((v) => ({
      value: String(v.id),
      label: v.name ?? v.sku ?? `متغير #${v.id}`,
    }));
  }, [selectedProduct]);

  const handleSave = async () => {
    setFormError(null);
    const qty = Number(quantity);
    if (!warehouseId) {
      setFormError('اختر مخزن الخامات');
      void hapticError();
      return;
    }
    if (!productId) {
      setFormError('اختر المنتج المراد تصنيعه');
      void hapticError();
      return;
    }
    if (!Number.isFinite(qty) || qty <= 0) {
      setFormError('أدخل كمية صالحة أكبر من صفر');
      void hapticError();
      return;
    }

    setSaving(true);
    try {
      const sourceWh = warehouses.find((w) => String(w.id) === String(warehouseId));
      const sourceWhBranchId =
        sourceWh?.branch?.id ??
        (sourceWh as (Warehouse & { branch_id?: string | null }) | undefined)?.branch_id ??
        effectiveBranchId ??
        null;
      const res = await productionOrdersAPI.create({
        warehouse_id: warehouseId,
        target_warehouse_id: targetWarehouseId || warehouseId,
        product_id: Number(productId),
        variant_id: variantId || null,
        quantity: qty,
        batch_number: batchNumber.trim() || null,
        manufacturing_date: manufacturingDate.trim() || null,
        expiry_date: expiryDate.trim() || null,
        notes: notes.trim() || null,
        branch_id: sourceWhBranchId,
      });
      const created = extractData<ProductionOrder>(res);
      void hapticSuccess();
      toast.success('تم إنشاء أمر التصنيع (مسودة)');
      if (created?.id) {
        navigation.replace('ProductionOrderDetail', { id: created.id });
      } else {
        navigation.goBack();
      }
    } catch (err) {
      const msg = normalizeApiError(err).message;
      setFormError(msg);
      toast.error(msg);
      void hapticError();
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <FormScreenLayout title="أمر تصنيع جديد" onBack={navigation.goBack}>
        <AppLoadingState variant="skeleton" skeletonRows={6} />
      </FormScreenLayout>
    );
  }

  if (loadError) {
    return (
      <FormScreenLayout title="أمر تصنيع جديد" onBack={navigation.goBack}>
        <AppErrorState message={loadError} onRetry={() => navigation.goBack()} />
      </FormScreenLayout>
    );
  }

  return (
    <FormScreenLayout
      title="أمر تصنيع جديد"
      onBack={navigation.goBack}
      onSave={() => void handleSave()}
      saveLoading={saving}
      saveLabel="حفظ كمسودة"
    >
      <View style={{ gap: spacing.lg }}>
        <FormError message={formError} />

        <FormSection title="بيانات الإنتاج والمخازن" subtitle="يُشترط وجود وصفة تصنيع (BOM) نشطة للمنتج المختار." icon="precision-manufacturing">
          {isGlobalView && branchOptions.length > 0 ? (
            <AppSelect
              label="الفرع *"
              value={ctxBranchId || null}
              options={branchOptions}
              onChange={(val) => setCtxBranchId(val ? String(val) : '')}
            />
          ) : null}
          <AppSelect
            label="المنتج المصنّع"
            value={productId || null}
            options={productOptions}
            onChange={(val) => {
              setProductId(val ? String(val) : '');
              setVariantId('');
            }}
          />
          {variantOptions.length > 0 ? (
            <AppSelect
              label="المتغير"
              value={variantId || null}
              options={[{ value: '', label: 'بدون متغير محدد' }, ...variantOptions]}
              onChange={(val) => setVariantId(val ? String(val) : '')}
            />
          ) : null}
          <AppInput
            label="الكمية المطلوبة"
            value={quantity}
            onChangeText={setQuantity}
            keyboardType="decimal-pad"
            required
          />
          <AppSelect
            label="مخزن سحب الخامات"
            value={warehouseId || null}
            options={warehouseOptions}
            onChange={(val) => {
              const nextId = val ? String(val) : '';
              setWarehouseId(nextId);
              if (!targetWarehouseId) setTargetWarehouseId(nextId);
            }}
          />
          <AppSelect
            label="مخزن استلام المنتج النهائي"
            value={targetWarehouseId || warehouseId || null}
            options={warehouseOptions}
            onChange={(val) => setTargetWarehouseId(val ? String(val) : '')}
          />
        </FormSection>

        <FormSection title="تفاصيل الدفعة والصلاحية" icon="qr-code-2">
          <AppInput
            label="رقم التشغيلة / الدفعة"
            value={batchNumber}
            onChangeText={setBatchNumber}
            placeholder="اختياري — مثال: BATCH-001"
          />
          <AppDatePicker
            label="تاريخ التصنيع"
            value={manufacturingDate}
            onChange={setManufacturingDate}
          />
          <AppDatePicker
            label="تاريخ الانتهاء"
            value={expiryDate}
            onChange={setExpiryDate}
          />
          <AppInput
            label="ملاحظات"
            value={notes}
            onChangeText={setNotes}
            multiline
            placeholder="ملاحظات إضافية عن التشغيلية..."
          />
        </FormSection>
      </View>
    </FormScreenLayout>
  );
}
