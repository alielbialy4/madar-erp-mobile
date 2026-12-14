import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { AppButton, AppDecimalValueInput, AppPicker } from '@/components/ui';
import { FormSection, SwitchRow } from '@/components/forms/FormSection';
import { OPENING_STOCK_HELPER_AR } from './productFormLabels';
import { AppText as Text } from '@/components/ui/AppText';
import type { OpeningStockInput, ProductUnitInput } from '@/types/api';
import { createEditorStyles } from '@/styles/createEditorStyles';
import { useColors } from '@/hooks/useColors';
import { typography } from '@/constants/typography';
import { appTextAlignStart } from '@/constants/layout';

type WarehouseOption = { id: string; name: string };

type Props = {
  value: OpeningStockInput[];
  onChange: (next: OpeningStockInput[]) => void;
  warehouses: WarehouseOption[];
  units: ProductUnitInput[];
  embedded?: boolean;
};

export function OpeningStockEditor({ value, onChange, warehouses, units, embedded }: Props) {
  const c = useColors();
  const styles = useMemo(() => createEditorStyles(c), [c]);
  const [enabled, setEnabled] = useState(() => value.length > 0);
  const baseUnitIndex = Math.max(
    0,
    units.findIndex((u) => u.is_base),
  );

  const warehouseOptions = warehouses.map((w) => ({ label: w.name, value: w.id }));
  const unitOptions = units.map((u, i) => ({
    label: u.name.trim() || `وحدة ${i + 1}`,
    value: String(i),
  }));

  const handleToggle = (nextEnabled: boolean) => {
    setEnabled(nextEnabled);
    if (!nextEnabled) {
      onChange([]);
      return;
    }
    if (value.length === 0 && warehouses.length > 0) {
      onChange([{ warehouse_id: warehouses[0].id, quantity: 0, unit_index: baseUnitIndex }]);
    }
  };

  const body = (
    <View style={styles.section}>
      <SwitchRow
        label="إضافة رصيد افتتاحي"
        hint={OPENING_STOCK_HELPER_AR}
        value={enabled}
        onValueChange={handleToggle}
      />
      {enabled ? (
        warehouses.length === 0 ? (
          <Text style={{ color: c.textMuted, fontSize: typography.tiny, textAlign: appTextAlignStart }}>
            لا توجد مخازن نشطة متاحة لتسجيل رصيد افتتاحي.
          </Text>
        ) : (
          <>
            {value.map((row, index) => (
              <View key={index} style={styles.row}>
                <AppPicker
                  label="المخزن"
                  value={row.warehouse_id || null}
                  options={warehouseOptions}
                  onChange={(warehouse_id) => {
                    const next = [...value];
                    next[index] = { ...next[index], warehouse_id: warehouse_id ?? '' };
                    onChange(next);
                  }}
                />
                <AppDecimalValueInput
                  label="الكمية"
                  value={row.quantity}
                  emptyWhenZero
                  fallbackValue={0}
                  onChangeValue={(quantity) => {
                    const next = [...value];
                    next[index] = { ...next[index], quantity: quantity ?? 0 };
                    onChange(next);
                  }}
                />
                <AppPicker
                  label="الوحدة"
                  value={String(row.unit_index ?? baseUnitIndex)}
                  options={unitOptions}
                  onChange={(v) => {
                    const next = [...value];
                    next[index] = { ...next[index], unit_index: Number(v ?? baseUnitIndex) };
                    onChange(next);
                  }}
                />
                <AppButton
                  title="حذف الصف"
                  size="sm"
                  variant="dangerGhost"
                  onPress={() => {
                    const next = value.filter((_, i) => i !== index);
                    onChange(next);
                    if (next.length === 0) setEnabled(false);
                  }}
                />
              </View>
            ))}
            <AppButton
              title="إضافة صف مخزون"
              size="sm"
              variant="secondary"
              onPress={() =>
                onChange([
                  ...value,
                  { warehouse_id: warehouses[0]?.id ?? '', quantity: 0, unit_index: baseUnitIndex },
                ])
              }
            />
          </>
        )
      ) : null}
    </View>
  );

  if (embedded) return body;
  return (
    <FormSection title="مخزون افتتاحي" subtitle="يُطبّق عند إنشاء المنتج فقط" icon="inventory-2">
      {body}
    </FormSection>
  );
}
