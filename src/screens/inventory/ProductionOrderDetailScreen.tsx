import React, { useCallback, useState } from 'react';
import { View } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import { productionOrdersAPI, type ProductionOrder } from '@/api/productionOrders';
import { DetailScreen } from '@/screens/shared/DetailScreen';
import { AppBadge } from '@/components/ui';
import { DenseRow, FinancialRow, MadarSection, MadarSurface, QuickActionBar } from '@/components/madar';
import { ConfirmDialog, useToast } from '@/components/feedback';
import { hasPermission } from '@/utils/permissions';
import { useAuthStore } from '@/store/authStore';
import { asText, dateText, money, numberText } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import { flexRow } from '@/constants/layout';
import { spacing } from '@/constants/spacing';
import type { MoreStackParamList } from '@/types/navigation';

type Nav = NativeStackNavigationProp<MoreStackParamList, 'ProductionOrderDetail'>;
type Route = RouteProp<MoreStackParamList, 'ProductionOrderDetail'>;

export function ProductionOrderDetailScreen({ navigation, route }: { navigation: Nav; route: Route }) {
  const id = route.params.id;
  const toast = useToast();
  const user = useAuthStore((s) => s.user);
  const canAct = hasPermission(user, 'manage_inventory') || hasPermission(user, 'manage_products');
  const [confirmType, setConfirmType] = useState<'post' | 'cancel' | null>(null);
  const [acting, setActing] = useState(false);
  const loader = useCallback(
    () => productionOrdersAPI.get(id) as Promise<{ data: Record<string, unknown> }>,
    [id],
  );

  return (
    <DetailScreen
      title="تفاصيل أمر التصنيع"
      onBack={navigation.goBack}
      loader={loader}
      heroTitle={(i) => asText(i.reference_no, 'أمر تصنيع')}
      heroSubtitle={(i) => {
        const p = i.product as ProductionOrder['product'];
        const unit = p?.unit;
        return [
          asText(p?.name, ''),
          `${numberText(i.quantity)}${unit ? ` ${unit}` : ''}`,
          asText((i.warehouse as ProductionOrder['warehouse'])?.name, ''),
        ]
          .filter(Boolean)
          .join(' • ');
      }}
      heroAmount={(i) => money(Number(i.total_cost ?? 0))}
      badge={(item) => {
        const status = item.status;
        if (status === 'posted') return { label: 'مرحّل', tone: 'success' };
        if (status === 'cancelled') return { label: 'ملغى', tone: 'danger' };
        return { label: 'مسودة', tone: 'warning' };
      }}
      actions={(doc) => {
        const order = doc as unknown as ProductionOrder;
        const isDraft = order.status === 'draft';
        const canCancelOrder = order.status !== 'cancelled';
        if (!canCancelOrder || !canAct) return null;
        return (
          <QuickActionBar
            actions={[
              ...(isDraft
                ? [
                    {
                      id: 'post',
                      label: 'ترحيل وتنفيذ التصنيع',
                      icon: 'check-circle' as const,
                      onPress: () => setConfirmType('post'),
                      tone: 'accent' as const,
                    },
                  ]
                : []),
              {
                id: 'cancel',
                label: isDraft ? 'إلغاء المسودة' : 'إلغاء وعكس الحركة',
                icon: 'close',
                onPress: () => setConfirmType('cancel'),
                tone: 'danger',
              },
            ]}
          />
        );
      }}
      fields={[
        { label: 'رقم المرجع', value: (i) => asText(i.reference_no), ltr: true },
        { label: 'المنتج المصنّع', value: (i) => asText((i.product as ProductionOrder['product'])?.name) },
        {
          label: 'الكمية المنتجة',
          value: (i) => {
            const unit = (i.product as ProductionOrder['product'])?.unit;
            return `${numberText(i.quantity)}${unit ? ` ${unit}` : ''}`;
          },
        },
        { label: 'مخزن سحب الخامات', value: (i) => asText((i.warehouse as ProductionOrder['warehouse'])?.name) },
        {
          label: 'مخزن استلام المنتج',
          value: (i) =>
            asText(
              (i.target_warehouse as ProductionOrder['target_warehouse'])?.name ??
                (i.warehouse as ProductionOrder['warehouse'])?.name,
            ),
        },
        { label: 'تكلفة الوحدة', value: (i) => money(i.unit_cost ?? 0) },
        { label: 'التكلفة الإجمالية', value: (i) => money(i.total_cost ?? 0) },
        { label: 'رقم التشغيلة', value: (i) => asText(i.batch_number, '—') },
        { label: 'تاريخ التصنيع', value: (i) => (i.manufacturing_date ? asText(i.manufacturing_date) : '—') },
        { label: 'تاريخ الانتهاء', value: (i) => (i.expiry_date ? asText(i.expiry_date) : '—') },
        { label: 'أنشئ بواسطة', value: (i) => asText((i.creator as ProductionOrder['creator'])?.name, '—') },
        { label: 'تاريخ الإنشاء', value: (i) => (i.created_at ? dateText(String(i.created_at)) : '—') },
        { label: 'تاريخ الترحيل', value: (i) => (i.posted_at ? dateText(String(i.posted_at)) : '—') },
        { label: 'ملاحظات', value: (i) => asText(i.notes, '—') },
      ]}
    >
      {(doc, { refresh }) => {
        const order = doc as unknown as ProductionOrder;
        const items = Array.isArray(order.items) ? order.items : [];

        return (
          <>
            <MadarSection title={`مكونات الوصفة المستهلكة (${items.length})`}>
              <MadarSurface padded={false}>
                {items.length === 0 ? (
                  <DenseRow primary="لا توجد مكونات مسجلة" showDivider={false} />
                ) : (
                  items.map((row, idx) => (
                    <FinancialRow
                      key={String(row.id ?? idx)}
                      primary={asText(row.ingredient?.name, `مادة خام #${row.ingredient_product_id}`)}
                      secondary={`الكمية المستهلكة: \u2066${numberText(row.required_base_quantity)}\u2069 ${row.ingredient?.unit ?? row.unit?.name ?? ''}`.trim()}
                      meta={`${money(row.unit_cost)} / وحدة`}
                      amount={Number(row.total_cost ?? 0)}
                      currency="ج.م"
                      leading={
                        <View style={{ ...flexRow, alignItems: 'center', paddingEnd: spacing.xs }}>
                          <AppBadge label={`×\u2066${numberText(row.required_base_quantity)}\u2069`} tone="info" />
                        </View>
                      }
                      showDivider={idx < items.length - 1}
                    />
                  ))
                )}
              </MadarSurface>
            </MadarSection>

            <ConfirmDialog
              visible={Boolean(confirmType)}
              title={confirmType === 'post' ? 'ترحيل أمر التصنيع' : 'إلغاء أمر التصنيع'}
              message={
                confirmType === 'post'
                  ? `سيتم خصم الخامات وإضافة ${numberText(order.quantity)} إلى مخزن الاستلام. هل تريد المتابعة؟`
                  : order.status === 'posted'
                    ? 'سيتم إلغاء أمر التصنيع المرحّل وعكس حركات المخزون المرتبطة به.'
                    : 'سيتم إلغاء أمر التصنيع ولن يتأثر المخزون.'
              }
              confirmLabel={confirmType === 'post' ? 'ترحيل' : 'إلغاء الأمر'}
              tone={confirmType === 'cancel' ? 'danger' : 'primary'}
              loading={acting}
              onCancel={() => setConfirmType(null)}
              onConfirm={() => {
                const action = confirmType;
                setConfirmType(null);
                if (!action) return;
                setActing(true);
                const run = action === 'post' ? productionOrdersAPI.post(id) : productionOrdersAPI.cancel(id);
                void run
                  .then(() => {
                    toast.success(action === 'post' ? 'تم ترحيل أمر التصنيع بنجاح' : 'تم إلغاء أمر التصنيع');
                    refresh();
                  })
                  .catch((err) => toast.error(normalizeApiError(err).message))
                  .finally(() => setActing(false));
              }}
            />
          </>
        );
      }}
    </DetailScreen>
  );
}
