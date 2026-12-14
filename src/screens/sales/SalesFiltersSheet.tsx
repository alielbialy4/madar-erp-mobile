import React, { useEffect, useState } from 'react';
import { Platform, View, useWindowDimensions } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { AppBottomSheet } from '@/components/layout';
import { AppButton, AppDatePicker, AppSelect } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { PosSheetHeader, usePosSheetStyles } from '@/components/pos/posSheetUi';
import { flexRow, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { fonts } from '@/constants/fonts';
import { typography } from '@/constants/typography';
import { useColors } from '@/hooks/useColors';
import {
  EMPTY_SALES_LIST_FILTERS,
  type SalesListFilterState,
} from '@/utils/salesListFilters';
import { parseIsoDateLocal } from '@/utils/dateLocal';

export const SALES_STATUS_OPTIONS = [
  { label: 'كل الحالات', value: '' },
  { label: 'مكتمل', value: 'completed' },
  { label: 'معلق', value: 'pending' },
  { label: 'ملغى', value: 'cancelled' },
  { label: 'مسترد', value: 'refunded' },
  { label: 'مسترد جزئياً', value: 'partially_refunded' },
];

export const SALES_PAYMENT_OPTIONS = [
  { label: 'كل طرق الدفع', value: '' },
  { label: 'نقدي', value: 'cash' },
  { label: 'بطاقة', value: 'card' },
  { label: 'آجل', value: 'credit' },
  { label: 'تقسيط', value: 'layaway' },
  { label: 'محفظة', value: 'wallet' },
  { label: 'مقسّم', value: 'split' },
  { label: 'تحويل بنكي', value: 'bank_transfer' },
  { label: 'إنستا باي', value: 'instapay' },
  { label: 'محفظة إلكترونية', value: 'electronic_wallet' },
];

export const SALES_ORDER_TYPE_OPTIONS = [
  { label: 'كل أنواع الطلب', value: '' },
  { label: 'تيك أواي', value: 'takeaway' },
  { label: 'صالة', value: 'dine_in' },
  { label: 'توصيل', value: 'delivery' },
];

type Props = {
  visible: boolean;
  filters: SalesListFilterState;
  onClose: () => void;
  onApply: (filters: SalesListFilterState) => void;
};

export function SalesFiltersSheet({ visible, filters, onClose, onApply }: Props) {
  const c = useColors();
  const s = usePosSheetStyles();
  const { width } = useWindowDimensions();
  const twoCol = width >= 480;
  const [draft, setDraft] = useState<SalesListFilterState>(filters);

  useEffect(() => {
    if (visible) setDraft(filters);
  }, [filters, visible]);

  const patch = <K extends keyof SalesListFilterState>(key: K, value: SalesListFilterState[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const fromParsed = parseIsoDateLocal(draft.from_date);
  const toParsed = parseIsoDateLocal(draft.to_date);

  return (
    <AppBottomSheet
      visible={visible}
      onClose={onClose}
      bottomPadding={Platform.OS === 'web' ? spacing.lg : undefined}
      headerContent={
        <View
          style={{
            ...flexRow,
            alignItems: 'center',
            gap: spacing.md,
            paddingBottom: spacing.md,
            marginBottom: spacing.xs,
            borderBottomWidth: 1,
            borderBottomColor: c.borderSubtle,
          }}
        >
          <View
            style={{
              width: 42,
              height: 42,
              borderRadius: radius.lg,
              backgroundColor: c.heroNavy,
              borderWidth: 1,
              borderColor: c.elevatedNavy,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <MaterialIcons name="tune" size={20} color={c.primaryForeground} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <PosSheetHeader
              title="تصفية المبيعات"
              subtitle="حدّد الحالة أو طريقة الدفع أو نوع الطلب أو الفترة الزمنية"
            />
          </View>
        </View>
      }
      footer={
        <View style={[s.footerBar, { ...flexRow, gap: spacing.sm }]}>
          <AppButton
            title="تطبيق الفلاتر"
            style={{ flex: 1 }}
            onPress={() => {
              onApply(draft);
              onClose();
            }}
          />
          <AppButton
            title="مسح الكل"
            variant="outline"
            style={{ minWidth: 112 }}
            onPress={() => {
              const clean = { ...EMPTY_SALES_LIST_FILTERS };
              setDraft(clean);
              onApply(clean);
              onClose();
            }}
          />
        </View>
      }
    >
      <View style={{ gap: spacing.md, paddingTop: spacing.xs, paddingBottom: spacing.sm }}>
        <View
          style={{
            backgroundColor: c.surfaceMuted,
            borderRadius: radius.surface,
            borderWidth: 1,
            borderColor: c.borderSubtle,
            padding: spacing.md,
            gap: spacing.md,
          }}
        >
          <AppSelect
            label="نوع الطلب"
            value={draft.order_type}
            onChange={(value) => patch('order_type', value ?? '')}
            options={SALES_ORDER_TYPE_OPTIONS}
          />
          <View style={twoCol ? { ...flexRow, gap: spacing.sm } : { gap: spacing.md }}>
            <View style={twoCol ? { flex: 1, minWidth: 0 } : undefined}>
              <AppSelect
                label="الحالة"
                value={draft.status}
                onChange={(value) => patch('status', value ?? '')}
                options={SALES_STATUS_OPTIONS}
              />
            </View>
            <View style={twoCol ? { flex: 1, minWidth: 0 } : undefined}>
              <AppSelect
                label="طريقة الدفع"
                value={draft.payment_type}
                onChange={(value) => patch('payment_type', value ?? '')}
                options={SALES_PAYMENT_OPTIONS}
              />
            </View>
          </View>
        </View>

        <View
          style={{
            backgroundColor: c.surfaceMuted,
            borderRadius: radius.surface,
            borderWidth: 1,
            borderColor: c.borderSubtle,
            padding: spacing.md,
            gap: spacing.sm,
          }}
        >
          <Text
            style={{
              ...textStart,
              fontFamily: fonts.bold,
              fontWeight: '700',
              fontSize: typography.label,
              color: c.text,
            }}
          >
            الفترة الزمنية
          </Text>
          <View style={twoCol ? { ...flexRow, gap: spacing.sm } : { gap: spacing.md }}>
            <View style={twoCol ? { flex: 1, minWidth: 0 } : undefined}>
              <AppDatePicker
                label="من تاريخ"
                value={draft.from_date}
                onChange={(value) => patch('from_date', value ?? '')}
                maximumDate={draft.to_date ? toParsed : undefined}
              />
            </View>
            <View style={twoCol ? { flex: 1, minWidth: 0 } : undefined}>
              <AppDatePicker
                label="إلى تاريخ"
                value={draft.to_date}
                onChange={(value) => patch('to_date', value ?? '')}
                minimumDate={draft.from_date ? fromParsed : undefined}
              />
            </View>
          </View>
        </View>
      </View>
    </AppBottomSheet>
  );
}
