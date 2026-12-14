import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { flexRow, textStart } from '@/constants/layout';
import { AppText as Text } from '@/components/ui/AppText';
import { billSplitAPI } from '@/api/billSplit';
import { AppBottomSheet } from '@/components/layout';
import { FinancialValue, MadarSurface } from '@/components/madar';
import { AppBadge, AppButton, AppChip, AppDecimalValueInput, AppInput, AppSectionHeader, AppSelect } from '@/components/ui';
import { useColors } from '@/hooks/useColors';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { money, numberText } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import type { Sale } from '@/types/api';

type Props = {
  visible: boolean;
  saleId: number;
  sale?: (Sale & Record<string, unknown>) | null;
  onClose: () => void;
  onSuccess: (message: string) => void;
};

type SplitMode = 'equal' | 'amount' | 'items';

export function BillSplitSheet({ visible, saleId, sale, onClose, onSuccess }: Props) {
  const c = useColors();
  const [mode, setMode] = useState<SplitMode>('equal');
  const [ways, setWays] = useState('2');
  const [amounts, setAmounts] = useState<number[]>([0, 0]);
  const [amountPaymentTypes, setAmountPaymentTypes] = useState<string[]>(['cash', 'cash']);
  const [groupCount, setGroupCount] = useState(2);
  const [itemAssignment, setItemAssignment] = useState<Record<number, number>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const saleTotal = Number(sale?.total ?? 0);
  const saleItems = useMemo(() => (Array.isArray(sale?.items) ? sale.items : []), [sale?.items]);

  useEffect(() => {
    if (!visible) return;
    setError(null);
    setMode('equal');
    setWays('2');
    if (saleTotal > 0) {
      const half = Number((saleTotal / 2).toFixed(2));
      setAmounts([half, Number((saleTotal - half).toFixed(2))]);
      setAmountPaymentTypes(['cash', 'cash']);
    } else {
      setAmounts([0, 0]);
      setAmountPaymentTypes(['cash', 'cash']);
    }
    setGroupCount(2);
    const nextMap: Record<number, number> = {};
    saleItems.forEach((item, idx) => {
      const id = Number(item.id ?? 0);
      if (id > 0) nextMap[id] = (idx % 2) + 1;
    });
    setItemAssignment(nextMap);
  }, [saleItems, saleTotal, visible]);

  const styles = useMemo(
    () =>
      StyleSheet.create({
        content: { gap: spacing.md },
        chips: { ...flexRow, flexWrap: 'wrap', gap: spacing.xs },
        row: { ...flexRow, alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
        hint: { color: c.textMuted, fontSize: typography.small, ...textStart },
        error: { color: c.danger, fontSize: typography.small, fontWeight: '700', ...textStart },
      }),
    [c],
  );

  const amountSum = useMemo(() => amounts.reduce((acc, v) => acc + (Number(v) || 0), 0), [amounts]);

  const submit = async () => {
    setError(null);
    const targetTotalMinor = Math.round(saleTotal * 100);

    if (mode === 'equal') {
      const n = parseInt(ways, 10);
      if (!Number.isFinite(n) || n < 2) {
        setError('أدخل عدداً من الفواتير (2 أو أكثر)');
        return;
      }
      if (saleTotal > 0 && targetTotalMinor < n) {
        setError('عدد الأجزاء يتجاوز أصغر وحدة نقدية مسموحة لإجمالي الفاتورة');
        return;
      }
      setLoading(true);
      try {
        const response = await billSplitAPI.split(saleId, { type: 'equal', ways: n });
        if (response.status === 'success') {
          onSuccess(response.message || 'تم تقسيم الفاتورة بنجاح');
          onClose();
          return;
        }
        setError(response.message || 'تعذر تقسيم الفاتورة');
      } catch (err) {
        setError(normalizeApiError(err).message);
      } finally {
        setLoading(false);
      }
      return;
    }

    if (mode === 'amount') {
      const validRows = amounts
        .map((amount, idx) => ({
          amount,
          payment_type: amountPaymentTypes[idx] || 'cash',
        }))
        .filter((r) => Number.isFinite(r.amount) && r.amount > 0);
      if (validRows.length < 2) {
        setError('أدخل مبلغين موجبين على الأقل لتقسيم الفاتورة');
        return;
      }
      if (saleTotal > 0 && Math.abs(amountSum - saleTotal) > 0.01) {
        setError(`مجموع المبالغ (${money(amountSum)}) يجب أن يساوي إجمالي الفاتورة (${money(saleTotal)})`);
        return;
      }
      setLoading(true);
      try {
        const response = await billSplitAPI.split(saleId, {
          type: 'amount',
          amounts: validRows.map((row) => ({
            amount: Number(row.amount.toFixed(2)),
            payment_type: row.payment_type,
          })),
        });
        if (response.status === 'success') {
          onSuccess(response.message || 'تم تقسيم الفاتورة بالمبالغ بنجاح');
          onClose();
          return;
        }
        setError(response.message || 'تعذر تقسيم الفاتورة');
      } catch (err) {
        setError(normalizeApiError(err).message);
      } finally {
        setLoading(false);
      }
      return;
    }

    const groups = new Map<number, number[]>();
    for (const item of saleItems) {
      const itemId = Number(item.id ?? 0);
      if (!itemId) continue;
      const g = itemAssignment[itemId] ?? 1;
      groups.set(g, [...(groups.get(g) ?? []), itemId]);
    }
    const nonEmptySplits = Array.from(groups.values()).filter((ids) => ids.length > 0);
    if (nonEmptySplits.length < 2) {
      setError('وزّع الأصناف على فاتورتين فرعيتين على الأقل');
      return;
    }
    setLoading(true);
    try {
      const response = await billSplitAPI.split(saleId, {
        type: 'items',
        splits: nonEmptySplits.map((items) => ({ items })),
      });
      if (response.status === 'success') {
        onSuccess(response.message || 'تم تقسيم الفاتورة حسب الأصناف بنجاح');
        onClose();
        return;
      }
      setError(response.message || 'تعذر تقسيم الفاتورة');
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  };

  const equalCount = Math.max(2, parseInt(ways, 10) || 2);
  const equalPerPart = saleTotal > 0 ? Number((saleTotal / equalCount).toFixed(2)) : 0;
  const remainingDiff = Number((saleTotal - amountSum).toFixed(2));

  return (
    <AppBottomSheet
      visible={visible}
      onClose={onClose}
      title="تقسيم الفاتورة"
      size="form"
      footer={
        <View style={{ ...flexRow, gap: spacing.sm }}>
          <AppButton title="إلغاء" variant="secondary" onPress={onClose} disabled={loading} style={{ flex: 1 }} />
          <AppButton title="تنفيذ التقسيم" onPress={() => void submit()} loading={loading} style={{ flex: 2 }} />
        </View>
      }
    >
      <View style={styles.content}>
        <MadarSurface style={{ backgroundColor: c.surfaceMuted, gap: spacing.xs }}>
          <View style={styles.row}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.hint}>إجمالي الفاتورة</Text>
              <FinancialValue amount={saleTotal} currency="ج.م" level="inline" />
            </View>
            {mode === 'equal' ? (
              <View style={{ flex: 1, alignItems: 'flex-end', gap: 2 }}>
                <Text style={styles.hint}>{`قيمة الجزء (${numberText(equalCount)} أجزاء)`}</Text>
                <FinancialValue amount={equalPerPart} currency="ج.م" level="inline" tone="positive" />
              </View>
            ) : mode === 'amount' ? (
              <>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.hint}>الموزع حالياً</Text>
                  <FinancialValue amount={amountSum} currency="ج.م" level="inline" />
                </View>
                <View style={{ flex: 1, alignItems: 'flex-end', gap: 2 }}>
                  <Text style={styles.hint}>الفرق المتبقي</Text>
                  <FinancialValue
                    amount={Math.abs(remainingDiff)}
                    currency="ج.م"
                    level="inline"
                    tone={Math.abs(remainingDiff) <= 0.01 ? 'positive' : 'negative'}
                  />
                </View>
              </>
            ) : (
              <View style={{ flex: 1, alignItems: 'flex-end', gap: 2 }}>
                <Text style={styles.hint}>الفواتير الفرعية</Text>
                <AppBadge label={`${numberText(groupCount)} فواتير`} tone="info" />
              </View>
            )}
          </View>
        </MadarSurface>

        <AppSectionHeader title="اختر طريقة التقسيم" />
        <View style={styles.chips}>
          <AppChip label="بالتساوي" active={mode === 'equal'} onPress={() => setMode('equal')} />
          {saleTotal > 0 ? (
            <AppChip label="حسب المبالغ" active={mode === 'amount'} onPress={() => setMode('amount')} />
          ) : null}
          {saleItems.length >= 2 ? (
            <AppChip label="حسب الأصناف" active={mode === 'items'} onPress={() => setMode('items')} />
          ) : null}
        </View>

        {mode === 'equal' ? (
          <>
            <Text style={styles.hint}>
              يُنشئ عدة فواتير فرعية متساوية بحالة «معلّقة» يمكن تحصيل كل منها على حدة.
            </Text>
            <AppInput label="عدد الأجزاء" value={ways} onChangeText={setWays} keyboardType="number-pad" />
          </>
        ) : null}

        {mode === 'amount' ? (
          <View style={{ gap: spacing.sm }}>
            {amounts.map((val, idx) => (
              <View key={`split-amt-${idx}`} style={{ gap: spacing.xs }}>
                <View style={[styles.row, { alignItems: 'flex-end' }]}>
                  <View style={{ flex: 1 }}>
                    <AppDecimalValueInput
                      label={`الجزء \u2066#${numberText(idx + 1)}\u2069`}
                      value={val}
                      onChangeValue={(next) =>
                        setAmounts((prev) => prev.map((v, i) => (i === idx ? (next ?? 0) : v)))
                      }
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <AppSelect
                      label="طريقة الدفع المتوقعة"
                      value={amountPaymentTypes[idx] ?? 'cash'}
                      onChange={(method) =>
                        setAmountPaymentTypes((prev) => prev.map((m, i) => (i === idx ? method : m)))
                      }
                      options={[
                        { label: 'نقدي', value: 'cash' },
                        { label: 'بطاقة', value: 'card' },
                        { label: 'InstaPay', value: 'instapay' },
                        { label: 'محفظة إلكترونية', value: 'electronic_wallet' },
                        { label: 'تحويل بنكي', value: 'bank_transfer' },
                      ]}
                    />
                  </View>
                  {amounts.length > 2 ? (
                    <AppButton
                      title="حذف"
                      size="sm"
                      variant="dangerGhost"
                      onPress={() => {
                        setAmounts((prev) => prev.filter((_, i) => i !== idx));
                        setAmountPaymentTypes((prev) => prev.filter((_, i) => i !== idx));
                      }}
                    />
                  ) : null}
                </View>
              </View>
            ))}
            <AppButton
              title="+ إضافة جزء"
              size="sm"
              variant="secondary"
              onPress={() => {
                const diff = Math.max(0, Number((saleTotal - amountSum).toFixed(2)));
                setAmounts((prev) => [...prev, diff]);
                setAmountPaymentTypes((prev) => [...prev, 'cash']);
              }}
            />
          </View>
        ) : null}

        {mode === 'items' ? (
          <View style={{ gap: spacing.sm }}>
            <View style={styles.row}>
              <Text style={styles.hint}>عدد الفواتير الفرعية: {numberText(groupCount)}</Text>
              <View style={styles.chips}>
                {groupCount > 2 ? (
                  <AppButton
                    title="−"
                    size="sm"
                    variant="secondary"
                    onPress={() => setGroupCount((g) => Math.max(2, g - 1))}
                  />
                ) : null}
                <AppButton
                  title="+ فاتورة فرعية"
                  size="sm"
                  variant="secondary"
                  onPress={() => setGroupCount((g) => Math.min(saleItems.length, g + 1))}
                />
              </View>
            </View>
            {saleItems.map((item, idx) => {
              const itemId = Number(item.id ?? idx);
              const assigned = Math.min(groupCount, itemAssignment[itemId] ?? 1);
              return (
                <View
                  key={`split-item-${itemId}`}
                  style={{
                    gap: spacing.xs,
                    padding: spacing.sm,
                    borderRadius: radius.md,
                    borderWidth: 1,
                    borderColor: c.borderSubtle,
                    backgroundColor: c.surface,
                  }}
                >
                  <View style={styles.row}>
                    <Text style={{ ...textStart, color: c.text, fontFamily: fonts.bold, flex: 1 }}>
                      {String((item.product as { name?: string } | undefined)?.name ?? (item as { product_name?: string }).product_name ?? 'صنف')}
                    </Text>
                    <AppBadge label={`× ${numberText(item.quantity)}`} tone="neutral" />
                  </View>
                  <View style={styles.chips}>
                    {Array.from({ length: groupCount }, (_, gIdx) => gIdx + 1).map((g) => (
                      <AppChip
                        key={`g-${itemId}-${g}`}
                        label={`فاتورة ${numberText(g)}`}
                        active={assigned === g}
                        onPress={() => setItemAssignment((prev) => ({ ...prev, [itemId]: g }))}
                      />
                    ))}
                  </View>
                </View>
              );
            })}
          </View>
        ) : null}

        {error ? <Text style={styles.error}>{error}</Text> : null}
      </View>
    </AppBottomSheet>
  );
}
