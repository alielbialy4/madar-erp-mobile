import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { flexRow, textStart } from '@/constants/layout';
import { AppText as Text } from '@/components/ui/AppText';
import { purchasesAPI, purchaseReturnsAPI } from '@/api/purchases';
import { AppScreen, FormScreenLayout } from '@/components/layout';
import { FormSection } from '@/components/forms/FormSection';
import { AppBadge, AppButton, AppDecimalValueInput, AppInput } from '@/components/ui';
import { FinancialValue } from '@/components/madar';
import { AppBanner, ConfirmDialog, AppErrorState, AppLoadingState } from '@/components/feedback';
import { useColors } from '@/hooks/useColors';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { extractArray } from '@/utils/data';
import { money, numberText } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import { createUuid } from '@/utils/uuid';

type ReturnItem = {
  purchase_item_id: number;
  product_name: string;
  maxQuantity: number;
  quantity: number;
  costPrice: number;
  selected: boolean;
};

export function CreatePurchaseReturnScreen({ route, navigation }: { route: any; navigation: any }) {
  const rawPurchaseId = route.params?.purchaseId ?? route.params?.id;
  if (!rawPurchaseId) {
    return <PurchaseReturnPurchasePicker navigation={navigation} />;
  }
  return <CreatePurchaseReturn purchaseId={Number(rawPurchaseId)} navigation={navigation} />;
}

/** Web return form starts by picking a purchase when opened from /purchases/returns/create. */
function PurchaseReturnPurchasePicker({ navigation }: { navigation: any }) {
  const [query, setQuery] = useState('');
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await purchasesAPI.getAll({
        per_page: 30,
        ...(query.trim() ? { search: query.trim() } : {}),
      });
      setRows(Array.isArray(response.data) ? response.data : []);
    } catch (err) {
      setError(normalizeApiError(err).message);
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <AppScreen title="مرتجع شراء" subtitle="اختر فاتورة شراء أولاً" onBack={navigation.goBack} onRefresh={() => void load()} refreshing={loading}>
      <View style={{ gap: spacing.md, padding: spacing.md }}>
        <AppInput label="بحث عن فاتورة شراء" value={query} onChangeText={setQuery} placeholder="رقم الفاتورة أو المورد" />
        <AppButton title="بحث" onPress={() => void load()} />
        {error ? <AppErrorState message={error} onRetry={() => void load()} /> : null}
        {loading ? <AppLoadingState /> : null}
        {!loading && rows.length === 0 ? <Text style={{ ...textStart }}>لا توجد فواتير مطابقة</Text> : null}
        {rows.map((row) => (
          <AppButton
            key={String(row.id)}
            title={`شراء #${row.id} · ${String((row.supplier as { name?: string } | undefined)?.name ?? row.supplier_name ?? 'مورد')} · ${money(row.total ?? 0)}`}
            variant="outline"
            onPress={() => navigation.replace('CreatePurchaseReturn', { purchaseId: Number(row.id) })}
          />
        ))}
      </View>
    </AppScreen>
  );
}

function CreatePurchaseReturn({ purchaseId, navigation }: { purchaseId: number; navigation: any }) {
  const c = useColors();
  const [returnItems, setReturnItems] = useState<ReturnItem[]>([]);
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const submitLockRef = useRef(false);
  const clientUuidRef = useRef<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmVisible, setConfirmVisible] = useState(false);

  const styles = useMemo(() => StyleSheet.create({
    loadingText: { color: c.textMuted, ...textStart },
    itemCard: {
      gap: spacing.sm,
      padding: spacing.md,
      borderRadius: radius.xl,
      borderWidth: 1,
      borderColor: c.borderSubtle,
      backgroundColor: c.surface,
    },
    itemSelected: { borderColor: c.accentBorder, backgroundColor: c.softPrimary },
    itemHeader: { ...flexRow, justifyContent: 'space-between', alignItems: 'center', gap: spacing.md },
    itemName: { color: c.text, fontFamily: fonts.bold, fontWeight: '700', fontSize: typography.body, ...textStart },
    selectBtn: { flexShrink: 0, minWidth: 96 },
    itemDetails: { ...flexRow, alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
    itemMeta: { color: c.textMuted, fontFamily: fonts.medium, fontSize: typography.small, ...textStart },
    selectedCount: { color: c.accent, fontFamily: fonts.bold, fontWeight: '700', ...textStart },
  }), [c]);

  const loadPurchase = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [res, returnsRes] = await Promise.all([
        purchasesAPI.getById(purchaseId),
        purchaseReturnsAPI.getByPurchase(purchaseId).catch(() => null),
      ]);
      const data = (res as any).data ?? res;
      const rawItems: any[] = Array.isArray(data?.items) ? data.items : [];
      const priorReturns = returnsRes ? extractArray<Record<string, unknown>>(returnsRes) : [];
      const returnedByItemId = new Map<number, number>();
      for (const ret of priorReturns) {
        if (String(ret.status ?? 'completed') === 'cancelled') continue;
        const retLines = Array.isArray(ret.items) ? ret.items : [];
        for (const line of retLines as Record<string, unknown>[]) {
          const itemId = Number(line.purchase_item_id ?? 0);
          if (itemId > 0) {
            returnedByItemId.set(itemId, (returnedByItemId.get(itemId) ?? 0) + Number(line.quantity ?? 0));
          }
        }
      }
      setReturnItems(rawItems.map((item) => {
        const itemId = Number(item.id);
        const priorReturned = returnedByItemId.has(itemId)
          ? (returnedByItemId.get(itemId) ?? 0)
          : Number(item.returned_quantity ?? 0);
        const maxQty = Math.max(0, Number((Number(item.quantity) - priorReturned).toFixed(4)));
        return {
          purchase_item_id: itemId,
          product_name: String(item.product?.name ?? item.product_name ?? 'صنف'),
          maxQuantity: maxQty,
          quantity: 0,
          costPrice: Number(item.cost_price ?? item.unit_price ?? 0),
          selected: false,
        };
      }));
    } catch (err) {
      setErrorMsg(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [purchaseId]);

  useEffect(() => { void loadPurchase(); }, [loadPurchase]);

  const toggleItem = (index: number) => {
    setReturnItems((current) => current.map((item, i) => {
      if (i !== index) return item;
      const selected = !item.selected;
      return { ...item, selected, quantity: selected && item.maxQuantity > 0 ? Math.min(1, item.maxQuantity) : 0 };
    }));
  };

  const updateQuantity = (index: number, qty: number) => {
    setReturnItems((current) => current.map((item, i) => {
      if (i !== index) return item;
      return { ...item, quantity: Math.min(Math.max(0, qty), item.maxQuantity) };
    }));
  };

  const selectedItems = returnItems.filter((i) => i.selected && i.quantity > 0);
  const estimatedTotal = selectedItems.reduce((sum, item) => sum + item.quantity * item.costPrice, 0);

  const handleSubmit = async () => {
    if (submitLockRef.current || submitting) return;
    if (selectedItems.length === 0) { setErrorMsg('اختر صنفاً واحداً على الأقل'); return; }
    submitLockRef.current = true;
    if (!clientUuidRef.current) {
      clientUuidRef.current = createUuid();
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const response = await purchaseReturnsAPI.create({
        client_uuid: clientUuidRef.current,
        purchase_id: purchaseId,
        items: selectedItems.map((item) => ({
          purchase_item_id: item.purchase_item_id,
          quantity: item.quantity,
        })),
        ...(reason ? { reason } : {}),
        ...(notes ? { notes } : {}),
      });
      const data = (response as { data?: Record<string, unknown> }).data ?? response;
      const returnId = Number((data as Record<string, unknown>)?.id ?? 0);
      if (returnId) {
        navigation.replace('PurchaseReturnDetail', { id: returnId });
      } else {
        navigation.goBack();
      }
    } catch (err) {
      setErrorMsg(normalizeApiError(err).message);
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  if (loading) {
    return <AppScreen title="مرتجع شراء" onBack={navigation.goBack}><AppLoadingState /></AppScreen>;
  }

  if (errorMsg && returnItems.length === 0) {
    return <AppScreen title="مرتجع شراء" onBack={navigation.goBack}><AppErrorState message={errorMsg} onRetry={loadPurchase} /></AppScreen>;
  }

  return (
    <FormScreenLayout
      title="مرتجع شراء"
      onBack={navigation.goBack}
      heroBadge={
        <View style={{ alignSelf: 'flex-start' }}>
          <AppBadge label="مرتجع مورد" tone="warning" />
        </View>
      }
      heroTitle={`فاتورة شراء \u2066#${purchaseId}\u2069`}
      heroSubtitle="حدد الأصناف والكميات المراد إرجاعها إلى المورد"
      heroAmount={money(estimatedTotal)}
      saveLabel={selectedItems.length > 0 ? `مراجعة ${numberText(selectedItems.length)} صنف` : 'اختر أصنافًا'}
      onSave={() => setConfirmVisible(true)}
      saveLoading={submitting}
      saveDisabled={selectedItems.length === 0 || submitting}
      onCancel={navigation.goBack}
    >
      <AppBanner
        tone="warning"
        icon="inventory-2"
        message="ترحيل المرتجع يخفض مخزون الأصناف ويعدّل رصيد المورد. القيمة المعروضة تقديرية حتى يعتمدها الخادم."
      />

      <FormSection
        title="الأصناف القابلة للإرجاع"
        subtitle="الكمية المتاحة تستبعد ما تم إرجاعه سابقًا"
        icon="assignment-return"
      >
        {returnItems.length === 0 ? <Text style={styles.loadingText}>لا توجد كميات متاحة للإرجاع.</Text> : null}
        {returnItems.map((item, index) => (
          <View key={String(item.purchase_item_id)} style={[styles.itemCard, item.selected && styles.itemSelected]}>
            <View style={styles.itemHeader}>
              <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
                <Text style={styles.itemName}>{item.product_name}</Text>
                <View style={styles.itemDetails}>
                  <AppBadge
                    label={`متاح: ${numberText(item.maxQuantity)}`}
                    tone={item.maxQuantity > 0 ? 'info' : 'default'}
                  />
                  <View style={{ ...flexRow, alignItems: 'center', gap: 4 }}>
                    <Text style={styles.itemMeta}>تكلفة الوحدة:</Text>
                    <FinancialValue amount={item.costPrice} currency="ج.م" level="mini" />
                  </View>
                </View>
              </View>
              <View style={{ flexShrink: 0 }}>
                <AppButton
                  title={item.selected ? 'محدد ✓' : 'اختيار'}
                  size="sm"
                  variant={item.selected ? 'primary' : 'secondary'}
                  onPress={() => toggleItem(index)}
                  style={styles.selectBtn}
                  disabled={item.maxQuantity <= 0}
                />
              </View>
            </View>
            {item.selected ? (
              <View style={{ gap: spacing.xs, paddingTop: spacing.xs }}>
                <AppDecimalValueInput
                  label="كمية الإرجاع"
                  value={item.quantity}
                  onChangeValue={(v) => updateQuantity(index, v ?? 0)}
                />
                <View style={{ ...flexRow, alignItems: 'center', justifyContent: 'space-between' }}>
                  <Text style={styles.itemMeta}>قيمة المرتجع التقديرية للصنف</Text>
                  <FinancialValue amount={item.quantity * item.costPrice} currency="ج.م" level="inline" />
                </View>
              </View>
            ) : null}
          </View>
        ))}
      </FormSection>

      <FormSection
        title="سبب المرتجع"
        subtitle="أضف سياقًا واضحًا للمراجعة والمحاسبة"
        icon="notes"
      >
        <View style={{ alignSelf: 'flex-start' }}>
          <AppBadge
            label={`المحدد: ${numberText(selectedItems.length)} صنف`}
            tone={selectedItems.length > 0 ? 'info' : 'default'}
          />
        </View>
        <AppInput label="السبب" value={reason} onChangeText={setReason} placeholder="مثال: تلف أو اختلاف توريد" />
        <AppInput label="ملاحظات" value={notes} onChangeText={setNotes} multiline />
        {errorMsg ? <AppBanner message={errorMsg} tone="danger" onDismiss={() => setErrorMsg(null)} /> : null}
      </FormSection>

      <ConfirmDialog
        visible={confirmVisible}
        title="تأكيد مرتجع الشراء"
        message={`سيتم ترحيل ${numberText(selectedItems.length)} صنف بقيمة تقديرية ${money(estimatedTotal)} وخفض كمياتها من المخزون.`}
        confirmLabel="ترحيل المرتجع"
        loading={submitting}
        onConfirm={() => { setConfirmVisible(false); void handleSubmit(); }}
        onCancel={() => setConfirmVisible(false)}
      />
    </FormScreenLayout>
  );
}
