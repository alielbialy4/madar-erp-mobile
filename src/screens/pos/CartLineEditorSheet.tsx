import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppBottomSheet } from '@/components/layout';
import { AppButton, AppIcon, AppInput, AppText as Text } from '@/components/ui';
import { FinancialValue } from '@/components/madar';
import { PosSheetHeader, usePosSheetStyles } from '@/components/pos/posSheetUi';
import type { CartLine } from '@/store/posStore';
import type { Product } from '@/types/api';
import { flexRow, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { useColors } from '@/hooks/useColors';
import { money, numberText } from '@/utils/format';
import { buildCatalogLinePricing, lineUnitPriceWithOptions } from '@/utils/cartPricing';
import type { CartLineSelectedOption } from '@/types/api';

type Props = {
  visible: boolean;
  line: CartLine | null;
  lineKey: string | null;
  product: Product | null;
  allowManualDiscount: boolean;
  salesChannelId?: string | null;
  maxLineManualDiscount?: number | null;
  onClose: () => void;
  onSave: (
    lineKey: string,
    updates: {
      quantity?: number;
      unitId?: number | null;
      unitName?: string | null;
      unitPrice?: number;
      selectedOptions?: CartLineSelectedOption[];
      discount?: number;
      notes?: string;
    },
  ) => void;
};

export function CartLineEditorSheet({
  visible,
  line,
  lineKey,
  product,
  allowManualDiscount,
  salesChannelId,
  maxLineManualDiscount = null,
  onClose,
  onSave,
}: Props) {
  const c = useColors();
  const s = usePosSheetStyles();
  const [quantityInput, setQuantityInput] = useState('1');
  const [unitId, setUnitId] = useState<number | null>(null);
  const [notes, setNotes] = useState('');
  const [discountInput, setDiscountInput] = useState('');

  useEffect(() => {
    if (!visible || !line) return;
    setQuantityInput(String(line.quantity));
    setUnitId(line.unit_id ?? null);
    setNotes(line.notes ?? '');
    setDiscountInput(line.discount > 0 ? String(line.discount) : '');
  }, [visible, line]);

  const units = useMemo(() => product?.units ?? [], [product]);

  const selectedUnitMeta = useMemo(
    () => units.find((u) => Number(u.id) === Number(unitId)) ?? units.find((u) => u.is_base) ?? units[0] ?? null,
    [units, unitId],
  );

  const previewPricing = useMemo(() => {
    if (!line) return null;
    if (!product || unitId === line.unit_id) return null;
    return buildCatalogLinePricing(product, line.variant_id, unitId, line.selected_options, salesChannelId);
  }, [line, product, salesChannelId, unitId]);

  const effectiveUnitTotal = useMemo(() => {
    if (!line) return 0;
    if (previewPricing) return previewPricing.fullUnitPrice;
    return lineUnitPriceWithOptions(line);
  }, [line, previewPricing]);
  const parsedQuantity = useMemo(() => {
    const val = parseInt(quantityInput, 10);
    if (!Number.isFinite(val) || val < 1) return line?.quantity ?? 1;
    return val;
  }, [line?.quantity, quantityInput]);

  const grossBeforeDiscount = useMemo(
    () => (line ? Math.max(0, effectiveUnitTotal * parsedQuantity) : 0),
    [effectiveUnitTotal, line, parsedQuantity],
  );
  const maxAllowedDiscount = useMemo(
    () =>
      maxLineManualDiscount != null
        ? Math.min(grossBeforeDiscount, Math.max(0, maxLineManualDiscount))
        : grossBeforeDiscount,
    [grossBeforeDiscount, maxLineManualDiscount],
  );
  const parsedDiscount = useMemo(() => {
    const val = parseFloat(discountInput);
    if (!Number.isFinite(val) || val < 0) return 0;
    return Math.min(val, maxAllowedDiscount);
  }, [discountInput, maxAllowedDiscount]);

  const localStyles = useMemo(
    () =>
      StyleSheet.create({
        stepperRow: {
          ...flexRow,
          alignItems: 'center',
          gap: spacing.sm,
        },
        stepperBtn: {
          width: 44,
          height: 44,
          borderRadius: radius.control,
          borderWidth: 1,
          borderColor: c.border,
          backgroundColor: c.surfaceMuted,
          alignItems: 'center',
          justifyContent: 'center',
        },
        fieldBlock: {
          padding: spacing.md,
          borderRadius: radius.surface,
          borderWidth: 1,
          borderColor: c.borderSubtle,
          backgroundColor: c.surface,
          gap: spacing.xs + 2,
        },
        unitGrid: { ...flexRow, flexWrap: 'wrap', gap: spacing.xs },
        unitChip: {
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.sm,
          borderRadius: radius.control,
          borderWidth: 1,
          borderColor: c.border,
          backgroundColor: c.surface,
          minWidth: 104,
          gap: 2,
        },
        unitChipActive: {
          borderColor: c.primary,
          backgroundColor: c.softPrimary,
        },
        unitName: {
          ...textStart,
          fontSize: typography.small,
          fontFamily: fonts.bold,
          color: c.text,
        },
        unitNameActive: {
          color: c.primary,
        },
        unitPrice: {
          ...textStart,
          fontSize: typography.caption,
          fontFamily: fonts.medium,
          color: c.textMuted,
        },
        quickNoteRow: { ...flexRow, flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.xs },
        quickNoteChip: {
          paddingHorizontal: spacing.sm,
          paddingVertical: 6,
          borderRadius: radius.pill,
          borderWidth: 1,
          borderColor: c.borderSubtle,
          backgroundColor: c.surfaceMuted,
        },
        quickNoteText: {
          fontSize: typography.tiny,
          fontFamily: fonts.medium,
          color: c.textMuted,
        },
        totalBar: {
          ...flexRow,
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: spacing.md,
          borderRadius: radius.md,
          backgroundColor: c.surfaceMuted,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: c.borderSubtle,
        },
        totalLabel: { fontSize: typography.body, fontFamily: fonts.bold, color: c.text },
        totalValue: { fontSize: typography.sectionTitle, fontFamily: fonts.extraBold, color: c.primary },
        footerRow: { ...flexRow, gap: spacing.sm },
      }),
    [c],
  );

  if (!line || !lineKey) return null;

  const handleConfirm = () => {
    onSave(lineKey, {
      quantity: parsedQuantity,
      ...(units.length > 0
        ? {
            unitId: selectedUnitMeta?.id ?? unitId,
            unitName: selectedUnitMeta?.name ?? null,
          }
        : {}),
      ...(product && unitId !== line.unit_id
        ? (() => {
            const p = buildCatalogLinePricing(
              product,
              line.variant_id,
              selectedUnitMeta?.id ?? unitId,
              line.selected_options,
              salesChannelId,
            );
            return { unitPrice: p.lineUnitPrice, selectedOptions: p.selectedOptions };
          })()
        : {}),
      notes,
      ...(allowManualDiscount ? { discount: parsedDiscount } : {}),
    });
    onClose();
  };

  const stepQty = (delta: number) => {
    const next = Math.max(1, parsedQuantity + delta);
    setQuantityInput(String(next));
  };

  return (
    <AppBottomSheet
      visible={visible}
      onClose={onClose}
      size="form"
      footer={
        <View style={localStyles.footerRow}>
          <View style={{ flex: 1 }}>
            <AppButton title="إلغاء" variant="secondary" onPress={onClose} fullWidth />
          </View>
          <View style={{ flex: 2 }}>
            <AppButton title="حفظ التعديلات" onPress={handleConfirm} fullWidth />
          </View>
        </View>
      }
    >
      <View style={s.root}>
        <PosSheetHeader
          title={line.product_name}
          subtitle={`${numberText(parsedQuantity)} × ${money(effectiveUnitTotal)}${line.variant_name ? ` · ${line.variant_name}` : ''}`}
        />

        <View style={localStyles.fieldBlock}>
          <View style={localStyles.stepperRow}>
            <Pressable
              onPress={() => stepQty(-1)}
              style={localStyles.stepperBtn}
              accessibilityRole="button"
              accessibilityLabel="إنقاص الكمية"
            >
              <AppIcon name="remove" size={18} color={c.text} weight="bold" />
            </Pressable>
            <View style={{ flex: 1 }}>
              <AppInput
                label="الكمية"
                keyboardType="number-pad"
                value={quantityInput}
                onChangeText={(v) => setQuantityInput(v.replace(/\D/g, ''))}
                placeholder="1"
              />
            </View>
            <Pressable
              onPress={() => stepQty(1)}
              style={[localStyles.stepperBtn, { borderColor: c.softPrimaryBorder, backgroundColor: c.softPrimary }]}
              accessibilityRole="button"
              accessibilityLabel="زيادة الكمية"
            >
              <AppIcon name="add" size={18} color={c.accent} weight="bold" />
            </Pressable>
          </View>
        </View>

        {units.length > 1 ? (
          <View style={localStyles.fieldBlock}>
            <Text style={localStyles.unitName}>وحدة البيع</Text>
            <View style={localStyles.unitGrid}>
              {units.map((u) => {
                const active = Number(selectedUnitMeta?.id) === Number(u.id);
                const price = product
                  ? buildCatalogLinePricing(product, line.variant_id, u.id, line.selected_options, salesChannelId).fullUnitPrice
                  : 0;
                return (
                  <Pressable
                    key={String(u.id)}
                    onPress={() => setUnitId(u.id)}
                    style={[localStyles.unitChip, active && localStyles.unitChipActive]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                  >
                    <Text style={[localStyles.unitName, active && localStyles.unitNameActive]}>{u.name}</Text>
                    <Text style={localStyles.unitPrice}>{money(price)}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        <View style={localStyles.fieldBlock}>
          <AppInput
            label="ملاحظة الصنف للمطبخ"
            value={notes}
            onChangeText={setNotes}
            placeholder="مثال: بدون بصل / شطة زيادة / بدون ثلج"
            maxLength={255}
          />
          <View style={localStyles.quickNoteRow}>
            {['بدون بصل', 'بدون صوص', 'وسط', 'جيد النضج', 'تيك أواي منفصل'].map((preset) => (
              <Pressable
                key={preset}
                onPress={() =>
                  setNotes((prev) => (prev.trim() ? `${prev.trim()}، ${preset}` : preset))
                }
                style={localStyles.quickNoteChip}
              >
                <Text style={localStyles.quickNoteText}>{preset}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        {allowManualDiscount ? (
          <View style={localStyles.fieldBlock}>
            <AppInput
              label={`خصم على الصنف (الحد الأقصى ${money(maxAllowedDiscount)})`}
              keyboardType="decimal-pad"
              value={discountInput}
              onChangeText={setDiscountInput}
              placeholder="0.00"
            />
          </View>
        ) : null}

        <View style={localStyles.totalBar}>
          <Text style={localStyles.totalLabel}>صافي السطر</Text>
          <FinancialValue amount={Math.max(0, grossBeforeDiscount - parsedDiscount)} currency="ج.م" level="large" />
        </View>
      </View>
    </AppBottomSheet>
  );
}
