import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, StyleSheet, View, useWindowDimensions } from 'react-native';
import { flexRow, textStart } from '@/constants/layout';
import { AppText as Text } from '@/components/ui/AppText';
import { purchasesAPI } from '@/api/purchases';
import type { PurchasePayload } from '@/api/purchases';
import { financialAccountsAPI, type PaymentSource } from '@/api/financialAccounts';
import { suppliersAPI } from '@/api/suppliers';
import { productsAPI } from '@/api/products';
import { inventoryAPI } from '@/api/inventory';
import { useBranchStore } from '@/store/branchStore';
import { FormScreenLayout, AppBottomSheet } from '@/components/layout';
import { AppBadge, AppButton, AppChip, AppInput, AppPicker, AppAmountInput, AppDatePicker, AppDecimalValueInput, AppIcon } from '@/components/ui';
import { FinancialRow, FinancialValue, MadarSurface } from '@/components/madar';
import { FormSection } from '@/components/forms/FormSection';
import { AppBanner, ConfirmDialog, useToast } from '@/components/feedback';
import { useColors } from '@/hooks/useColors';
import { getProductLayoutTier, isProductTablet } from '@/constants/productLayout';
import { spacing, radius } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { extractArray, extractData } from '@/utils/data';
import { money, numberText } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import { hapticError, hapticSuccess } from '@/utils/haptics';
import { createUuid } from '@/utils/uuid';
import { todayLocalDateString } from '@/utils/dateLocal';
import type { Product, ProductUnit } from '@/types/api';
import { i18n } from '@/i18n';
import { RegisterDrawerSessionPicker } from '@/components/pos/RegisterDrawerSessionPicker';
import type { EligibleRegisterMoneySession } from '@/api/posRegisters';
import { isCashDrawerPaymentSource, registerMoneyContextFromSession } from '@/services/storage/registerSessionContext';

type PurchaseItem = {
  product_id: number;
  product_name: string;
  quantity: number;
  cost_price: number;
  unit_id?: number;
  production_date?: string;
  expiry_date?: string;
  batch_number?: string;
  variant_id?: string;
  track_expiry?: boolean;
  units?: ProductUnit[];
};

function purchaseUnitLabel(unit: ProductUnit, units: ProductUnit[]): string {
  const name = String(unit.name ?? '').trim() || i18n.t('purchases.units.unit');
  const factor = Number(unit.factor_to_base ?? 1);
  if (unit.is_base || Math.abs(factor - 1) < 0.000001) {
    return `${name} ${i18n.t('purchases.units.baseSuffix')}`;
  }
  const base = units.find((candidate) => candidate.is_base) ?? units[0];
  return i18n.t('purchases.units.conversion', {
    name,
    factor: Number.isFinite(factor) && factor > 0 ? factor : 1,
    base: base?.name ?? i18n.t('purchases.units.baseUnit'),
  });
}

function formatBaseQuantity(quantity: number, unit: ProductUnit | undefined, units: ProductUnit[]): string | null {
  const factor = Number(unit?.factor_to_base ?? 1);
  const baseQuantity = quantity * (Number.isFinite(factor) && factor > 0 ? factor : 1);
  if (!Number.isFinite(baseQuantity) || baseQuantity <= 0) return null;
  const formatted = String(Number(baseQuantity.toFixed(4)));
  const base = units.find((candidate) => candidate.is_base) ?? units[0];
  return `${formatted} ${base?.name ?? i18n.t('purchases.units.baseUnit')}`;
}

const itemRoleLabel = (role: unknown): string => {
  switch (String(role ?? '')) {
    case 'raw_material':
      return 'خامة';
    case 'packaging_material':
      return 'خامة تعبئة';
    case 'semi_finished':
      return 'نصف مصنع';
    case 'service':
      return 'خدمة';
    case 'sellable_product':
      return 'منتج';
    default:
      return '';
  }
};

export function CreatePurchaseScreen({ navigation }: { route: any; navigation: any }) {
  const c = useColors();
  const toast = useToast();
  const { width } = useWindowDimensions();
  const tablet = isProductTablet(getProductLayoutTier(width));
  const activeBranch = useBranchStore((state) => state.activeBranch);
  const viewMode = useBranchStore((state) => state.viewMode);
  const branches = useBranchStore((state) => state.branches);
  const isGlobalView = viewMode === 'global' || !activeBranch?.id;
  const [ctxBranchId, setCtxBranchId] = useState<string | null>(activeBranch?.id ?? null);
  const effectiveBranchId = activeBranch?.id ?? ctxBranchId ?? undefined;

  const [suppliers, setSuppliers] = useState<Record<string, unknown>[]>([]);
  const [selectedSupplierId, setSelectedSupplierId] = useState<string | null>(null);
  const [supplierLoading, setSupplierLoading] = useState(false);

  const [warehouses, setWarehouses] = useState<Record<string, unknown>[]>([]);
  const [selectedWarehouse, setSelectedWarehouse] = useState<string | null>(null);

  const [purchaseDate, setPurchaseDate] = useState(todayLocalDateString);
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [tax, setTax] = useState('');
  const [discount, setDiscount] = useState('');
  const [settlementMode, setSettlementMode] = useState<'unpaid' | 'partial' | 'full'>('unpaid');
  const [paid, setPaid] = useState('0');
  const [paymentSources, setPaymentSources] = useState<PaymentSource[]>([]);
  const [paymentAccountId, setPaymentAccountId] = useState('');
  const [drawerSessionId, setDrawerSessionId] = useState('');
  const [drawerSession, setDrawerSession] = useState<EligibleRegisterMoneySession | null>(null);
  const [drawerBlocked, setDrawerBlocked] = useState(false);

  const [productQuery, setProductQuery] = useState('');
  const [productResults, setProductResults] = useState<Record<string, unknown>[]>([]);
  const [productSearchOpen, setProductSearchOpen] = useState(false);
  const [productSearching, setProductSearching] = useState(false);

  const [items, setItems] = useState<PurchaseItem[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const submitLockRef = useRef(false);
  const clientUuidRef = useRef<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmVisible, setConfirmVisible] = useState(false);

  const styles = useMemo(() => StyleSheet.create({
    twoColRow: {
      ...flexRow,
      flexWrap: 'wrap',
      gap: spacing.md,
    },
    twoColField: {
      flex: 1,
      minWidth: tablet ? 240 : '100%',
    },
    itemCard: {
      padding: spacing.md,
      borderRadius: radius.xl,
      borderWidth: 1,
      borderColor: c.borderSubtle,
      backgroundColor: c.surface,
      gap: spacing.sm,
    },
    itemCardTop: {
      ...flexRow,
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.md,
    },
    itemName: {
      ...textStart,
      flex: 1,
      minWidth: 0,
      color: c.text,
      fontFamily: fonts.bold,
      fontWeight: '700',
      fontSize: typography.body,
    },
    itemTopTrailing: {
      ...flexRow,
      alignItems: 'center',
      gap: spacing.sm,
      flexShrink: 0,
    },
    itemFields: {
      ...flexRow,
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    smallInput: {
      flex: 1,
      minWidth: tablet ? 180 : 140,
    },
    emptyItemsBox: {
      paddingVertical: spacing.xl,
      paddingHorizontal: spacing.lg,
      borderRadius: radius.xl,
      borderWidth: 1,
      borderStyle: 'dashed',
      borderColor: c.borderStrong,
      backgroundColor: c.surfaceMuted,
      alignItems: 'center',
      gap: spacing.sm,
    },
    emptyItemsTitle: {
      color: c.text,
      fontFamily: fonts.bold,
      fontSize: typography.body,
    },
    emptyItemsSub: {
      color: c.textMuted,
      fontFamily: fonts.medium,
      fontSize: typography.small,
      textAlign: 'center',
    },
    modeRow: {
      ...flexRow,
      gap: spacing.xs,
      flexWrap: 'wrap',
    },
    summaryStrip: {
      ...flexRow,
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
      borderRadius: radius.lg,
      borderWidth: 1,
      borderColor: c.borderSubtle,
      backgroundColor: c.surfaceMuted,
    },
    totalLabel: {
      ...textStart,
      color: c.textMuted,
      fontFamily: fonts.bold,
      fontSize: typography.body,
    },
    errorText: {
      ...textStart,
      color: c.danger,
      fontFamily: fonts.bold,
    },
    sheetContent: { flex: 1, minHeight: 0, gap: spacing.md },
    sheetList: { flex: 1, minHeight: 0, maxHeight: 380 },
    hintText: { ...textStart, color: c.textMuted, fontFamily: fonts.medium, fontSize: typography.small },
  }), [c, tablet]);

  useEffect(() => {
    setSupplierLoading(true);
    suppliersAPI.getAll({})
      .then((res) => setSuppliers(extractArray(res)))
      .catch(() => {})
      .finally(() => setSupplierLoading(false));
  }, []);

  useEffect(() => {
    if (activeBranch?.id) {
      setCtxBranchId(activeBranch.id);
    } else if (!ctxBranchId && branches[0]?.id) {
      setCtxBranchId(String(branches[0].id));
    }
  }, [activeBranch?.id, branches, ctxBranchId]);

  useEffect(() => {
    if (!effectiveBranchId) {
      setPaymentSources([]);
      setPaymentAccountId('');
      return;
    }
    setPaymentAccountId('');
    financialAccountsAPI.paymentSources({ operation: 'purchase_payment', branch_id: effectiveBranchId, include_unavailable: true })
      .then((response) => {
        const rows = extractArray<PaymentSource>(response).filter((source) => source.is_available !== false);
        setPaymentSources(rows);
        if (rows[0]?.id) setPaymentAccountId(String(rows.find((source) => source.is_default)?.id ?? rows[0].id));
      })
      .catch(() => {
        setPaymentSources([]);
        setPaymentAccountId('');
      });
  }, [effectiveBranchId]);

  const branchOptions = useMemo(
    () =>
      branches
        .filter((b) => (b as { is_active?: boolean }).is_active !== false)
        .map((b) => ({ label: String(b.name ?? b.id), value: String(b.id) })),
    [branches],
  );
  const supplierOptions = useMemo(
    () => suppliers.map((s) => ({ label: String(s.name ?? ''), value: String(s.id) })),
    [suppliers],
  );
  const filteredWarehouses = useMemo(
    () =>
      warehouses.filter((w) => {
        if (w.is_active === false || w.status === 'inactive') return false;
        if (!effectiveBranchId) return true;
        const wBranchId = w.branch_id ?? (w.branch as { id?: string } | undefined)?.id;
        return Boolean(wBranchId) && String(wBranchId) === String(effectiveBranchId);
      }),
    [effectiveBranchId, warehouses],
  );
  const warehouseOptions = useMemo(
    () => filteredWarehouses.map((w) => ({ label: String(w.name ?? ''), value: String(w.id) })),
    [filteredWarehouses],
  );
  useEffect(() => {
    if (filteredWarehouses.length === 0) {
      if (selectedWarehouse !== null) setSelectedWarehouse(null);
      return;
    }
    if (!selectedWarehouse || !filteredWarehouses.some((w) => String(w.id) === String(selectedWarehouse))) {
      setSelectedWarehouse(String(filteredWarehouses[0].id));
    }
  }, [filteredWarehouses, selectedWarehouse]);
  const selectedSupplier = useMemo(
    () => suppliers.find((s) => String(s.id) === selectedSupplierId) ?? null,
    [suppliers, selectedSupplierId],
  );

  useEffect(() => {
    inventoryAPI.warehouses()
      .then((res) => setWarehouses(extractArray(res)))
      .catch(() => {});
  }, []);

  const searchProducts = useCallback(async () => {
    if (!productSearchOpen) return;
    setProductSearching(true);
    try {
      const res = await productsAPI.search(productQuery.trim(), { context: 'purchase', limit: 100 });
      setProductResults(extractArray(res));
    } catch {
      setProductResults([]);
    } finally {
      setProductSearching(false);
    }
  }, [productQuery, productSearchOpen]);

  useEffect(() => {
    if (!productSearchOpen) return;
    const delay = productQuery.trim() ? 350 : 0;
    const timer = setTimeout(() => { void searchProducts(); }, delay);
    return () => clearTimeout(timer);
  }, [productQuery, productSearchOpen, searchProducts]);

  const addItem = async (product: Record<string, unknown>) => {
    const productId = Number(product.id);
    if (!Number.isInteger(productId) || productId <= 0) return;
    let details = product as Product;
    try {
      const response = await productsAPI.getById(productId);
      details = extractData<Product>(response) ?? details;
    } catch {
      // Keep the purchase-search row available when detail lookup is temporarily unavailable.
    }
    const units = Array.isArray(details.units) ? details.units : [];
    const baseUnit = units.find((unit) => unit.is_base) ?? units[0];
    setItems((current) => {
      const exists = current.find((item) => item.product_id === productId);
      if (exists) {
        return current.map((item) => item.product_id === productId ? { ...item, quantity: item.quantity + 1 } : item);
      }
      return [...current, {
        product_id: productId,
        product_name: String(details.name ?? product.name ?? ''),
        quantity: 1,
        cost_price: Number(details.cost_price ?? product.cost_price ?? 0),
        track_expiry: details.track_expiry === true || product.track_expiry === true,
        units,
        ...(baseUnit?.id ? { unit_id: Number(baseUnit.id) } : {}),
      }];
    });
    setProductQuery('');
    setProductResults([]);
    setProductSearchOpen(false);
  };

  const updateItem = (index: number, field: keyof PurchaseItem, value: any) => {
    setItems((current) =>
      current.map((item, i) => {
        if (i !== index) return item;
        if (field === 'unit_id') {
          const nextUnitId = value ? Number(value) : undefined;
          const units = item.units ?? [];
          const prevUnit =
            units.find((u) => Number(u.id) === Number(item.unit_id)) ??
            units.find((u) => u.is_base) ??
            units[0];
          const nextUnit =
            units.find((u) => Number(u.id) === Number(nextUnitId)) ??
            units.find((u) => u.is_base) ??
            units[0];
          const prevFactor = Number(prevUnit?.factor_to_base ?? 1) || 1;
          const nextFactor = Number(nextUnit?.factor_to_base ?? 1) || 1;
          let nextCost = item.cost_price;
          if (item.cost_price > 0 && Math.abs(nextFactor - prevFactor) > 1e-6) {
            nextCost = Number(((item.cost_price / prevFactor) * nextFactor).toFixed(4));
          }
          return { ...item, unit_id: nextUnitId, cost_price: nextCost };
        }
        return { ...item, [field]: value };
      }),
    );
  };

  const removeItem = (index: number) => {
    setItems(items.filter((_, i) => i !== index));
  };

  const subtotal = useMemo(() => items.reduce((sum, item) => sum + item.quantity * item.cost_price, 0), [items]);
  const taxAmount = Math.max(0, Number(tax) || 0);
  const discountAmount = Math.max(0, Number(discount) || 0);
  const total = Math.max(0, subtotal + taxAmount - discountAmount);

  useEffect(() => {
    if (settlementMode === 'full') {
      setPaid(total > 0 ? String(Number(total.toFixed(2))) : '0');
    } else if (settlementMode === 'unpaid') {
      setPaid('0');
    }
  }, [settlementMode, total]);

  const paidAmount = Number(paid) || 0;

  const applySettlementMode = (mode: 'unpaid' | 'partial' | 'full') => {
    setSettlementMode(mode);
    if (mode === 'unpaid') setPaid('0');
    else if (mode === 'full') setPaid(total > 0 ? String(Number(total.toFixed(2))) : '0');
  };

  const handleSubmit = async () => {
    if (submitLockRef.current || submitting) return;
    if (isGlobalView && !effectiveBranchId) { setErrorMsg('اختر الفرع'); void hapticError(); return; }
    if (!selectedSupplier) { setErrorMsg('اختر المورد'); void hapticError(); return; }
    if (!selectedWarehouse) { setErrorMsg('اختر المخزن'); void hapticError(); return; }
    if (items.length === 0) { setErrorMsg('أضف صنفاً واحداً على الأقل'); void hapticError(); return; }
    if (items.some((item) => !Number.isFinite(item.quantity) || item.quantity <= 0)) { setErrorMsg('يجب أن تكون الكمية أكبر من صفر'); void hapticError(); return; }
    if (items.some((item) => !Number.isFinite(item.cost_price) || item.cost_price <= 0)) { setErrorMsg('يجب أن يكون سعر التكلفة أكبر من صفر'); void hapticError(); return; }
    if (items.some((item) => item.track_expiry && !String(item.expiry_date ?? '').trim())) { setErrorMsg('أدخل تاريخ الصلاحية للأصناف التي تتبع الصلاحية'); void hapticError(); return; }
    if (paidAmount > total + 0.0001) { setErrorMsg('لا يمكن أن يتجاوز المدفوع إجمالي الشراء'); void hapticError(); return; }
    if (paidAmount > 0 && !paymentAccountId) { setErrorMsg('اختر حساب الدفع للدفعة المقدمة'); void hapticError(); return; }
    const selectedPaymentSource = paymentSources.find((source) => String(source.id) === paymentAccountId);
    const usesDrawer = paidAmount > 0 && isCashDrawerPaymentSource(selectedPaymentSource);
    if (usesDrawer && drawerBlocked) { setErrorMsg('اختر جلسة درج مفتوحة للصرف من درج النقدية'); void hapticError(); return; }
    submitLockRef.current = true;
    if (!clientUuidRef.current) {
      clientUuidRef.current = createUuid();
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const sessionFields = usesDrawer ? await registerMoneyContextFromSession(drawerSession) : {};
      const payload: PurchasePayload = {
        client_uuid: clientUuidRef.current,
        supplier_id: Number(selectedSupplier.id),
        purchase_date: purchaseDate,
        items: items.map((item) => ({
          product_id: item.product_id,
          quantity: item.quantity,
          cost_price: item.cost_price,
          ...(item.unit_id ? { unit_id: item.unit_id } : {}),
          ...(item.production_date ? { production_date: item.production_date } : {}),
          ...(item.expiry_date ? { expiry_date: item.expiry_date } : {}),
          ...(item.batch_number ? { batch_number: item.batch_number } : {}),
          ...(item.variant_id ? { variant_id: item.variant_id } : {}),
        })),
        subtotal,
        tax: taxAmount,
        discount: discountAmount,
        total,
        paid: paidAmount,
        ...(paidAmount > 0 && paymentAccountId ? {
          financial_account_id: paymentAccountId,
          ...(selectedPaymentSource?.branch_id
            ? { payment_branch_id: selectedPaymentSource.branch_id }
            : effectiveBranchId ? { payment_branch_id: effectiveBranchId } : {}),
          ...sessionFields,
        } : {}),
        ...(notes ? { notes } : {}),
        ...(selectedWarehouse ? { warehouse_id: selectedWarehouse } : {}),
        ...(effectiveBranchId ? { branch_id: effectiveBranchId } : {}),
        ...(invoiceNumber ? { invoice_number: invoiceNumber } : {}),
      };
      await purchasesAPI.create(payload);
      void hapticSuccess();
      toast.success('تم إنشاء الشراء بنجاح');
      clientUuidRef.current = null;
      navigation.goBack();
    } catch (err) {
      setErrorMsg(normalizeApiError(err).message);
      void hapticError();
      toast.error(normalizeApiError(err).message);
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <FormScreenLayout
      title="إنشاء شراء"
      onBack={navigation.goBack}
      heroBadge={
        <View style={{ alignSelf: 'flex-start' }}>
          <AppBadge label="فاتورة توريد جديدة" tone="info" />
        </View>
      }
      heroTitle="إنشاء فاتورة شراء"
      heroSubtitle="اختر المورد والمستودع وأضف الأصناف المشتراة وتفاصيل السداد"
      heroAmount={money(total)}
      onCancel={navigation.goBack}
      onSave={() => setConfirmVisible(true)}
      saveLabel={items.length > 0 ? `تأكيد الشراء (${numberText(items.length)} صنف)` : 'تأكيد الشراء'}
      saveDisabled={items.length === 0 || !selectedSupplier || !selectedWarehouse || submitting}
      saveLoading={submitting}
    >
      <FormSection title="بيانات الشراء" subtitle="تحديد المورد والمستودع ومرجع الفاتورة" icon="shopping-cart">
        {isGlobalView && branchOptions.length > 0 ? (
          <AppPicker
            label="الفرع *"
            value={ctxBranchId}
            options={branchOptions}
            onChange={setCtxBranchId}
            placeholder="اختر الفرع"
          />
        ) : null}
        <View style={styles.twoColRow}>
          <View style={styles.twoColField}>
            <AppPicker
              label="المورد *"
              value={selectedSupplierId}
              options={supplierOptions}
              onChange={setSelectedSupplierId}
              placeholder={supplierLoading ? 'جاري التحميل...' : 'اختر المورد'}
            />
          </View>
          <View style={styles.twoColField}>
            {filteredWarehouses.length > 0 ? (
              <AppPicker
                label="المخزن *"
                value={selectedWarehouse}
                options={warehouseOptions}
                onChange={setSelectedWarehouse}
                disabled={!isGlobalView && filteredWarehouses.length <= 1}
              />
            ) : (
              <Text style={styles.errorText}>لا يوجد مخزن افتراضي نشط مرتبط بالفرع المحدد.</Text>
            )}
          </View>
        </View>
        <View style={styles.twoColRow}>
          <View style={styles.twoColField}>
            <AppDatePicker label="تاريخ الشراء" value={purchaseDate} onChange={setPurchaseDate} />
          </View>
          <View style={styles.twoColField}>
            <AppInput
              label="رقم فاتورة المورد"
              value={invoiceNumber}
              onChangeText={setInvoiceNumber}
              placeholder="اختياري — رقم الفاتورة الورقية أو الضريبية"
            />
          </View>
        </View>
      </FormSection>

      <FormSection
        title={`الأصناف المشتراة (${numberText(items.length)})`}
        subtitle="المنتجات والخامات المراد إضافتها للمخزون"
        icon="inventory-2"
      >
        <View style={{ ...flexRow, justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm }}>
          <Text style={styles.hintText}>
            {items.length > 0
              ? `إجمالي تكلفة الأصناف قبل الضريبة والخصم: ${money(subtotal)}`
              : 'لم تتم إضافة أصناف بعد'}
          </Text>
          <AppButton
            title="إضافة منتج أو خامة"
            size="sm"
            leftIcon="add"
            onPress={() => setProductSearchOpen(true)}
          />
        </View>

        {items.length === 0 ? (
          <View style={styles.emptyItemsBox}>
            <AppIcon name="inventory-2" size={28} color={c.accent} weight="duotone" />
            <Text style={styles.emptyItemsTitle}>أضف أصناف فاتورة الشراء</Text>
            <Text style={styles.emptyItemsSub}>
              ابحث عن المنتجات أو المواد الخام وحدد الكمية وسعر التكلفة ووحدة الشراء.
            </Text>
            <AppButton
              title="بحث وإضافة صنف"
              variant="secondary"
              size="sm"
              leftIcon="search"
              onPress={() => setProductSearchOpen(true)}
            />
          </View>
        ) : (
          items.map((item, index) => (
            <View key={`${item.product_id}-${index}`} style={styles.itemCard}>
              <View style={styles.itemCardTop}>
                <Text style={styles.itemName}>{item.product_name}</Text>
                <View style={styles.itemTopTrailing}>
                  <FinancialValue amount={item.quantity * item.cost_price} currency="ج.م" level="inline" />
                  <AppButton
                    title="حذف"
                    size="sm"
                    variant="dangerGhost"
                    onPress={() => removeItem(index)}
                  />
                </View>
              </View>
              <View style={styles.itemFields}>
                <AppDecimalValueInput
                  label="الكمية"
                  value={item.quantity}
                  onChangeValue={(v) => updateItem(index, 'quantity', v ?? 0)}
                  style={styles.smallInput}
                />
                <AppDecimalValueInput
                  label="سعر التكلفة"
                  value={item.cost_price}
                  onChangeValue={(v) => updateItem(index, 'cost_price', v ?? 0)}
                  style={styles.smallInput}
                />
              </View>
              {item.units && item.units.length > 1 ? (
                <AppPicker
                  label="وحدة الشراء"
                  value={item.unit_id != null ? String(item.unit_id) : null}
                  options={item.units.map((unit) => ({ label: purchaseUnitLabel(unit, item.units ?? []), value: String(unit.id) }))}
                  onChange={(value) => updateItem(index, 'unit_id', value ? Number(value) : undefined)}
                />
              ) : item.units?.[0] ? (
                <Text style={styles.hintText}>{purchaseUnitLabel(item.units[0], item.units)}</Text>
              ) : null}
              {item.units?.length ? (
                <Text style={styles.hintText}>
                  يعادل {formatBaseQuantity(item.quantity, item.units.find((unit) => String(unit.id) === String(item.unit_id)) ?? item.units.find((unit) => unit.is_base) ?? item.units[0], item.units)}
                </Text>
              ) : null}
              {item.track_expiry ? (
                <View style={styles.twoColRow}>
                  <View style={styles.twoColField}>
                    <AppInput
                      label="رقم التشغيلة / الدفعة"
                      value={item.batch_number ?? ''}
                      onChangeText={(v) => updateItem(index, 'batch_number', v)}
                    />
                  </View>
                  <View style={styles.twoColField}>
                    <AppDatePicker
                      label="تاريخ الإنتاج"
                      value={item.production_date ?? ''}
                      onChange={(v) => updateItem(index, 'production_date', v)}
                    />
                  </View>
                  <View style={styles.twoColField}>
                    <AppDatePicker
                      label="تاريخ الصلاحية *"
                      value={item.expiry_date ?? ''}
                      onChange={(v) => updateItem(index, 'expiry_date', v)}
                    />
                  </View>
                </View>
              ) : null}
            </View>
          ))
        )}
      </FormSection>

      <FormSection title="الملخص المالي والسداد" subtitle="الضريبة والخصم وطريقة تسوية الفاتورة" icon="payments">
        <MadarSurface padded={false}>
          <FinancialRow primary="المجموع الفرعي" amount={subtotal} currency="ج.م" showDivider={false} />
        </MadarSurface>

        <View style={styles.twoColRow}>
          <View style={styles.twoColField}>
            <AppInput
              label="الضريبة"
              value={tax}
              onChangeText={setTax}
              keyboardType="decimal-pad"
              placeholder="0"
            />
          </View>
          <View style={styles.twoColField}>
            <AppInput
              label="الخصم"
              value={discount}
              onChangeText={setDiscount}
              keyboardType="decimal-pad"
              placeholder="0"
            />
          </View>
        </View>

        <View style={styles.summaryStrip}>
          <Text style={styles.totalLabel}>صافي إجمالي الفاتورة</Text>
          <FinancialValue amount={total} currency="ج.م" level="large" />
        </View>

        <View style={{ gap: spacing.xs }}>
          <Text style={styles.hintText}>حالة السداد عند الإنشاء</Text>
          <View style={styles.modeRow}>
            {(
              [
                { id: 'unpaid', label: 'آجل (0)' },
                { id: 'partial', label: 'دفع جزئي' },
                { id: 'full', label: 'مدفوعة بالكامل' },
              ] as const
            ).map((m) => (
              <AppChip
                key={m.id}
                label={m.label}
                active={settlementMode === m.id}
                onPress={() => applySettlementMode(m.id)}
              />
            ))}
          </View>
        </View>

        <AppAmountInput
          label="المدفوع"
          value={paid}
          onChangeText={(v) => {
            setSettlementMode('partial');
            setPaid(v);
          }}
        />
        {paidAmount > 0 ? (
          <>
            <AppPicker
              label="حساب دفع الدفعة المقدمة"
              value={paymentAccountId}
              options={paymentSources.map((source) => ({
                label: [source.name, source.provider_name, source.masked_identifier].filter(Boolean).join(' · '),
                value: String(source.id),
              }))}
              onChange={(value) => setPaymentAccountId(value ?? '')}
              placeholder="اختر حساب الدفع"
            />
            {isCashDrawerPaymentSource(paymentSources.find((source) => String(source.id) === paymentAccountId)) ? (
              <RegisterDrawerSessionPicker
                visible={paidAmount > 0}
                required
                branchId={effectiveBranchId ?? null}
                value={drawerSessionId}
                onChange={(sid, session) => {
                  setDrawerSessionId(sid);
                  setDrawerSession(session);
                }}
                onAvailabilityChange={({ requiredBlocked }) => setDrawerBlocked(requiredBlocked)}
              />
            ) : null}
          </>
        ) : null}
        <AppInput label="ملاحظات" value={notes} onChangeText={setNotes} multiline placeholder="ملاحظات إضافية على التوريد..." />
        {errorMsg ? <AppBanner tone="danger" message={errorMsg} onDismiss={() => setErrorMsg(null)} /> : null}
      </FormSection>

      <AppBottomSheet
        visible={productSearchOpen}
        onClose={() => { setProductSearchOpen(false); setProductQuery(''); setProductResults([]); }}
        title="بحث منتج أو خامة"
        size="form"
        scrollable={false}
      >
        <View style={styles.sheetContent}>
          <AppInput value={productQuery} onChangeText={setProductQuery} placeholder="اسم المنتج أو الخامة أو الباركود..." />
          {productSearching ? <Text style={styles.hintText}>جاري البحث...</Text> : null}
          <FlatList
            data={productResults.slice(0, 30)}
            keyExtractor={(item) => String(item.id)}
            style={styles.sheetList}
            renderItem={({ item }) => (
              <FinancialRow
                primary={String(item.name ?? '')}
                secondary={[itemRoleLabel(item.product_role), item.barcode ? `\u2066${String(item.barcode)}\u2069` : '']
                  .filter(Boolean)
                  .join(' · ') || undefined}
                amount={Number(item.cost_price ?? 0)}
                currency="ج.م"
                onPress={() => void addItem(item)}
              />
            )}
          />
        </View>
      </AppBottomSheet>

      <ConfirmDialog
        visible={confirmVisible}
        title="تأكيد إنشاء الشراء"
        message={`الإجمالي: ${money(total)} | المدفوع: ${money(paidAmount)}`}
        confirmLabel="تأكيد"
        onConfirm={() => { setConfirmVisible(false); void handleSubmit(); }}
        onCancel={() => setConfirmVisible(false)}
      />
    </FormScreenLayout>
  );
}
