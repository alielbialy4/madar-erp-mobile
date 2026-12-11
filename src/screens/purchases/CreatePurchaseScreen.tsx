import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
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
import { AppButton, AppInput, AppPicker, AppAmountInput, AppDatePicker, AppDecimalValueInput } from '@/components/ui';
import { FinancialRow } from '@/components/madar';
import { FormSection } from '@/components/forms/FormSection';
import { ConfirmDialog, useToast } from '@/components/feedback';
import { useColors } from '@/hooks/useColors';
import { useKeyboardHeight } from '@/hooks/useKeyboardHeight';
import { useTabBarBottomInset } from '@/hooks/useTabBarBottomInset';
import { createModuleStyles } from '@/styles/createModuleStyles';
import { spacing, radius } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { extractArray, extractData } from '@/utils/data';
import { money } from '@/utils/format';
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
  const moduleStyles = useMemo(() => createModuleStyles(c), [c]);
  const keyboardHeight = useKeyboardHeight();
  const tabBarInset = useTabBarBottomInset(spacing.md);
  const listPaddingBottom = tabBarInset + 96 + (keyboardHeight > 0 ? spacing.xl : spacing.xxl);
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
    listContent: { paddingBottom: spacing.xxl, gap: spacing.md },
    headerSection: { gap: spacing.md, paddingBottom: spacing.md },
    itemRow: { ...moduleStyles.listRow, alignItems: 'flex-start' },
    itemInfo: { flex: 1, gap: spacing.sm },
    itemName: { color: c.text, fontWeight: '900', ...textStart },
    itemFields: { ...flexRow, gap: spacing.sm },
    smallInput: { flex: 1 },
    itemTotal: { color: c.primary, fontWeight: '800', ...textStart },
    modeRow: { ...flexRow, gap: spacing.xs, flexWrap: 'wrap' },
    modePill: {
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: c.borderSubtle,
      backgroundColor: c.surface,
    },
    modePillActive: {
      borderColor: c.primary,
      backgroundColor: c.softPrimary,
    },
    modeText: { color: c.textMuted, fontSize: typography.small, fontWeight: '600' },
    modeTextActive: { color: c.primary, fontWeight: '700' },
    removeBtn: { minHeight: 36, flex: 0 },
    footer: { gap: spacing.md, paddingTop: spacing.lg },
    totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    totalLabel: { color: c.textMuted, fontSize: typography.body, ...textStart },
    totalValue: { color: c.text, fontSize: typography.h3, fontWeight: '900', ...textStart },
    errorText: { color: c.danger, ...textStart, fontWeight: '800' },
    sheetContent: { flex: 1, minHeight: 0, gap: spacing.md },
    sheetList: { flex: 1, minHeight: 0, maxHeight: 350 },
    hintText: { color: c.textMuted, fontSize: typography.small, ...textStart },
    stickyBar: {
      ...moduleStyles.stickyFooter,
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      paddingHorizontal: spacing.lg,
      paddingBottom: tabBarInset,
    },
  }), [c, moduleStyles, tabBarInset]);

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
      scroll={false}
      footer={
        <AppButton
          title={`تأكيد الشراء — ${money(total)}`}
          disabled={items.length === 0 || !selectedSupplier || !selectedWarehouse || submitting}
          loading={submitting}
          onPress={() => setConfirmVisible(true)}
          fullWidth
        />
      }
    >
      <FlatList
        style={{ flex: 1 }}
        data={items}
        keyExtractor={(_, i) => String(i)}
        contentContainerStyle={[styles.listContent, { paddingBottom: listPaddingBottom }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        ListHeaderComponent={
          <View style={styles.headerSection}>
            <FormSection title="بيانات الشراء" icon="shopping-cart">
              {isGlobalView && branchOptions.length > 0 ? (
                <AppPicker
                  label="الفرع *"
                  value={ctxBranchId}
                  options={branchOptions}
                  onChange={setCtxBranchId}
                  placeholder="اختر الفرع"
                />
              ) : null}
              <AppPicker
                label="المورد"
                value={selectedSupplierId}
                options={supplierOptions}
                onChange={setSelectedSupplierId}
                placeholder={supplierLoading ? 'جاري التحميل...' : 'اختر المورد'}
              />
              <AppDatePicker label="تاريخ الشراء" value={purchaseDate} onChange={setPurchaseDate} />
              <AppInput label="رقم الفاتورة" value={invoiceNumber} onChangeText={setInvoiceNumber} />
              {filteredWarehouses.length > 0 ? (
                <AppPicker
                  label="المخزن"
                  value={selectedWarehouse}
                  options={warehouseOptions}
                  onChange={setSelectedWarehouse}
                  disabled={!isGlobalView && filteredWarehouses.length <= 1}
                />
              ) : (
                <Text style={styles.errorText}>لا يوجد مخزن افتراضي نشط مرتبط بالفرع المحدد.</Text>
              )}
              <AppButton title="إضافة منتج أو خامة" variant="secondary" onPress={() => setProductSearchOpen(true)} />
            </FormSection>
          </View>
        }
        renderItem={({ item, index }) => (
          <View style={styles.itemRow}>
            <View style={styles.itemInfo}>
              <Text style={styles.itemName}>{item.product_name}</Text>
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
              <Text style={styles.itemTotal}>{money(item.quantity * item.cost_price)}</Text>
              {item.track_expiry ? (
                <>
                  <AppInput
                    label="رقم الدفعة"
                    value={item.batch_number ?? ''}
                    onChangeText={(v) => updateItem(index, 'batch_number', v)}
                  />
                  <AppDatePicker
                    label="تاريخ الإنتاج"
                    value={item.production_date ?? ''}
                    onChange={(v) => updateItem(index, 'production_date', v)}
                  />
                  <AppDatePicker
                    label="تاريخ الصلاحية"
                    value={item.expiry_date ?? ''}
                    onChange={(v) => updateItem(index, 'expiry_date', v)}
                  />
                </>
              ) : null}
            </View>
            <AppButton title="حذف" variant="ghost" onPress={() => removeItem(index)} style={styles.removeBtn} />
          </View>
        )}
        ListFooterComponent={
          <View style={styles.footer}>
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>المجموع الفرعي</Text>
              <Text style={styles.totalValue}>{money(subtotal)}</Text>
            </View>
            <View style={styles.itemFields}>
              <AppInput
                label="الضريبة"
                value={tax}
                onChangeText={setTax}
                keyboardType="decimal-pad"
                placeholder="0"
                style={styles.smallInput}
              />
              <AppInput
                label="الخصم"
                value={discount}
                onChangeText={setDiscount}
                keyboardType="decimal-pad"
                placeholder="0"
                style={styles.smallInput}
              />
            </View>
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>الإجمالي</Text>
              <Text style={styles.totalValue}>{money(total)}</Text>
            </View>
            <View style={styles.modeRow}>
              {(
                [
                  { id: 'unpaid', label: 'آجل (0)' },
                  { id: 'partial', label: 'دفع جزئي' },
                  { id: 'full', label: 'مدفوعة بالكامل' },
                ] as const
              ).map((m) => {
                const active = settlementMode === m.id;
                return (
                  <Pressable
                    key={m.id}
                    onPress={() => applySettlementMode(m.id)}
                    style={[styles.modePill, active && styles.modePillActive]}
                  >
                    <Text style={[styles.modeText, active && styles.modeTextActive]}>{m.label}</Text>
                  </Pressable>
                );
              })}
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
            <AppInput label="ملاحظات" value={notes} onChangeText={setNotes} multiline />
            {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}
          </View>
        }
      />

      <AppBottomSheet
        visible={productSearchOpen}
        onClose={() => { setProductSearchOpen(false); setProductQuery(''); setProductResults([]); }}
        title="بحث منتج أو خامة"
        size="form"
        scrollable={false}
      >
        <View style={styles.sheetContent}>
          <AppInput value={productQuery} onChangeText={setProductQuery} placeholder="اسم أو باركود..." />
          {productSearching ? <Text style={styles.hintText}>جاري البحث...</Text> : null}
          <FlatList
            data={productResults.slice(0, 30)}
            keyExtractor={(item) => String(item.id)}
            style={styles.sheetList}
            renderItem={({ item }) => (
              <FinancialRow
                primary={String(item.name ?? '')}
                secondary={[itemRoleLabel(item.product_role), item.barcode ? String(item.barcode) : '']
                  .filter(Boolean)
                  .join(' - ') || undefined}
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
