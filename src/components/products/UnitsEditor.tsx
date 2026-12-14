import React, { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { AppText as Text } from '@/components/ui/AppText';
import { AppButton, AppDecimalValueInput, AppInput } from '@/components/ui';
import { FormSection, SwitchRow } from '@/components/forms/FormSection';
import type { ProductUnitInput } from '@/types/api';
import { useColors } from '@/hooks/useColors';
import { createEditorStyles } from '@/styles/createEditorStyles';

type Props = {
  value: ProductUnitInput[];
  onChange: (next: ProductUnitInput[]) => void;
  embedded?: boolean;
};

const defaultUnit = (): ProductUnitInput => ({
  name: 'قطعة',
  factor_to_base: 1,
  is_base: true,
});

export function UnitsEditor({ value, onChange, embedded }: Props) {
  const c = useColors();
  const { t } = useTranslation();
  const styles = useMemo(() => createEditorStyles(c), [c]);
  const rows = value.length > 0 ? value : [defaultUnit()];

  const update = (index: number, patch: Partial<ProductUnitInput>) => {
    if (patch.is_base === false && rows[index]?.is_base) {
      // Radio behavior: base unit cannot be toggled off without picking another base unit
      return;
    }
    const next = rows.map((u, i) => (i === index ? { ...u, ...patch } : u));
    if (patch.is_base) {
      next.forEach((u, i) => {
        next[i] = { ...u, is_base: i === index };
      });
      next[index] = { ...next[index], factor_to_base: 1, selling_price: null };
    }
    onChange(next);
  };

  const removeRow = (index: number) => {
    const remaining = rows.filter((_, i) => i !== index);
    if (remaining.length > 0 && !remaining.some((u) => u.is_base)) {
      remaining[0] = { ...remaining[0], is_base: true, factor_to_base: 1, selling_price: null };
    }
    onChange(remaining);
  };

  const body = (
    <View style={styles.section}>
      {rows.map((unit, index) => (
        <View
          key={index}
          style={[
            styles.row,
            unit.is_base ? { borderColor: c.accentBorder, backgroundColor: c.softPrimary } : undefined,
          ]}
        >
          {unit.is_base ? (
            <Text style={{ color: c.accent, fontWeight: '700' }}>الوحدة الأساسية</Text>
          ) : null}
          <AppInput label="اسم الوحدة" value={unit.name} onChangeText={(name) => update(index, { name })} />
          {unit.is_base ? (
            <AppInput label="معامل التحويل" value="1" editable={false} />
          ) : (
            <AppDecimalValueInput
              label="معامل التحويل"
              value={unit.factor_to_base}
              fallbackValue={0}
              onChangeValue={(factor_to_base) => update(index, { factor_to_base: factor_to_base ?? 0 })}
            />
          )}
          {!unit.is_base ? (
            <AppInput
              label={t('productForm.unitSellingPrice')}
              value={unit.selling_price == null ? '' : String(unit.selling_price)}
              onChangeText={(text) => update(index, { selling_price: text === '' ? null : text })}
              keyboardType="decimal-pad"
            />
          ) : (
            <Text style={{ color: c.textMuted, fontSize: 12 }}>
              {t('productForm.baseUnitUsesProductPrice')}
            </Text>
          )}
          <AppInput
            label="باركود الوحدة"
            value={unit.barcode ?? ''}
            onChangeText={(barcode) => update(index, { barcode })}
          />
          <SwitchRow
            label="وحدة أساسية"
            value={unit.is_base}
            onValueChange={(is_base) => update(index, { is_base })}
          />
          {rows.length > 1 ? (
            <AppButton title="حذف الوحدة" size="sm" variant="dangerGhost" onPress={() => removeRow(index)} />
          ) : null}
        </View>
      ))}
      <AppButton
        title="إضافة وحدة"
        size="sm"
        variant="secondary"
        onPress={() => onChange([...rows, { name: '', factor_to_base: 1, is_base: false }])}
      />
    </View>
  );

  if (embedded) return body;
  return (
    <FormSection title="الوحدات" icon="straighten">
      {body}
    </FormSection>
  );
}
