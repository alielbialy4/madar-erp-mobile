import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { AppBottomSheet } from '@/components/layout';
import { AppLoadingState, AppEmptyState } from '@/components/feedback';
import { AppButton, AppIcon } from '@/components/ui';
import { AppText } from '@/components/ui/AppText';
import { flexRow, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { useColors } from '@/hooks/useColors';
import { chevronForwardIcon } from '@/utils/rtl';
import {
  fetchBalancesForProductInWarehouse,
  formatLotLabel,
  type InventoryLotSelection,
} from '@/services/inventory/inventoryLots';
import { normalizeApiError } from '@/utils/errors';

type Props = {
  visible: boolean;
  warehouseId: string;
  productId: number;
  productName?: string;
  onClose: () => void;
  onSelect: (lot: InventoryLotSelection) => void;
};

export function BatchPickerSheet({
  visible,
  warehouseId,
  productId,
  productName,
  onClose,
  onSelect,
}: Props) {
  const c = useColors();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lots, setLots] = useState<InventoryLotSelection[]>([]);

  const load = useCallback(async () => {
    if (!warehouseId || !productId) return;
    setLoading(true);
    setError(null);
    try {
      const rows = await fetchBalancesForProductInWarehouse(warehouseId, productId);
      setLots(rows);
    } catch (err) {
      setError(normalizeApiError(err).message);
      setLots([]);
    } finally {
      setLoading(false);
    }
  }, [warehouseId, productId]);

  useEffect(() => {
    if (visible && warehouseId && productId) {
      void load();
    }
  }, [visible, warehouseId, productId, load]);

  return (
    <AppBottomSheet
      visible={visible}
      onClose={onClose}
      title="اختيار الدفعة / المتغير"
      subtitle={productName ? `أرصدة «${productName}» في المخزن المحدد` : undefined}
      size="form"
      footer={<AppButton title="إغلاق" variant="secondary" onPress={onClose} />}
    >
      <View style={{ gap: spacing.sm }}>
        {loading ? <AppLoadingState /> : null}
        {!loading && error ? (
          <AppEmptyState title="تعذّر التحميل" message={error} />
        ) : null}
        {!loading && !error && lots.length === 0 ? (
          <AppEmptyState title="لا توجد أرصدة" message="لا يوجد رصيد لهذا المنتج في المخزن المحدد." />
        ) : null}
        {!loading && !error
          ? lots.map((lot, index) => (
              <Pressable
                key={`${lot.variant_id ?? ''}-${lot.batch_id ?? ''}-${index}`}
                onPress={() => onSelect(lot)}
                style={({ pressed }) => ({
                  ...flexRow,
                  alignItems: 'center',
                  gap: spacing.md,
                  borderRadius: radius.xl,
                  borderWidth: 1,
                  borderColor: c.borderSubtle,
                  backgroundColor: pressed ? c.softPrimary : c.surface,
                  padding: spacing.md,
                })}
              >
                <View
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: radius.lg,
                    backgroundColor: c.softPrimary,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <AppIcon name="inventory-2" size={20} color={c.accent} weight="duotone" />
                </View>
                <AppText
                  style={{
                    ...textStart,
                    flex: 1,
                    fontSize: typography.body,
                    fontFamily: fonts.bold,
                    color: c.text,
                  }}
                >
                  {formatLotLabel(lot)}
                </AppText>
                <AppIcon name={chevronForwardIcon()} size={16} color={c.textCaption} />
              </Pressable>
            ))
          : null}
      </View>
    </AppBottomSheet>
  );
}
