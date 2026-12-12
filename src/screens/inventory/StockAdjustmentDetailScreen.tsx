import React, { useCallback, useState } from 'react';
import { View } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import { stockAdjustmentsAPI } from '@/api/stockAdjustments';
import { DetailScreen } from '@/screens/shared/DetailScreen';
import { docRowTitle } from '@/components/inventory/ResourceListScreen';
import { AppBadge } from '@/components/ui';
import { FinancialRow, MadarSection, MadarSurface, QuickActionBar } from '@/components/madar';
import { ConfirmDialog, useToast } from '@/components/feedback';
import { dateText, numberText, asText } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import { flexRow } from '@/constants/layout';
import { spacing } from '@/constants/spacing';
import type { MoreStackParamList } from '@/types/navigation';

type Nav = NativeStackNavigationProp<MoreStackParamList, 'StockAdjustmentDetail'>;
type Route = RouteProp<MoreStackParamList, 'StockAdjustmentDetail'>;

export function StockAdjustmentDetailScreen({ navigation, route }: { navigation: Nav; route: Route }) {
  const id = route.params.id;
  const toast = useToast();
  const [confirmAction, setConfirmAction] = useState<'post' | 'delete' | null>(null);
  const [acting, setActing] = useState(false);
  const loader = useCallback(() => stockAdjustmentsAPI.get(id), [id]);

  return (
    <DetailScreen
      title="تفاصيل التسوية المخزنية"
      onBack={navigation.goBack}
      loader={loader}
      heroTitle={(i) => docRowTitle(i, 'تسوية مخزون')}
      heroSubtitle={(i) =>
        [
          asText(i.warehouse_name ?? (i.warehouse as Record<string, unknown> | undefined)?.name, ''),
          asText(i.type_label_ar ?? i.type, ''),
          asText(i.reason_label_ar ?? i.reason, ''),
        ]
          .filter(Boolean)
          .join(' • ')
      }
      heroAmount={(i) => {
        const count = Array.isArray(i.items) ? i.items.length : Number(i.items_count ?? 0);
        return count > 0 ? `${numberText(count)} صنف` : undefined;
      }}
      badge={(item) => ({
        label: asText(item.status_label_ar ?? item.status, '—'),
        tone: item.status === 'posted' ? 'success' : 'warning',
      })}
      actions={(doc) =>
        doc.status !== 'posted' ? (
          <QuickActionBar
            actions={[
              { id: 'post', label: 'ترحيل التسوية', icon: 'check-circle', onPress: () => setConfirmAction('post'), tone: 'accent' },
              { id: 'delete', label: 'حذف المسودة', icon: 'trash', onPress: () => setConfirmAction('delete'), tone: 'danger' },
            ]}
          />
        ) : null
      }
      fields={[
        { label: 'المخزن / المستودع', value: (i) => asText(i.warehouse_name ?? (i.warehouse as Record<string, unknown> | undefined)?.name) },
        { label: 'نوع التسوية', value: (i) => asText(i.type_label_ar ?? i.type) },
        { label: 'سبب التسوية', value: (i) => asText(i.reason_label_ar ?? i.reason) },
        { label: 'تاريخ الإنشاء', value: (i) => dateText(String(i.created_at ?? '')) },
      ]}
    >
      {(doc, { refresh }) => {
        const items = Array.isArray(doc.items) ? (doc.items as Record<string, unknown>[]) : [];
        return (
          <>
            <MadarSection title={`الأصناف المشمولة (${items.length})`}>
              <MadarSurface padded={false}>
                {items.map((item, index) => {
                  const batchNum = (item.batch as Record<string, unknown> | undefined)?.batch_number ?? item.batch_number;
                  return (
                    <FinancialRow
                      key={String(item.id ?? index)}
                      primary={asText((item.product as Record<string, unknown>)?.name ?? item.product_name, 'صنف')}
                      secondary={
                        [
                          `الكمية: \u2066${numberText(item.quantity)}\u2069`,
                          batchNum ? `دفعة: \u2066${String(batchNum)}\u2069` : null,
                        ]
                          .filter(Boolean)
                          .join(' • ')
                      }
                      amount={Number(item.unit_cost ?? 0)}
                      currency="ج.م"
                      leading={
                        <View style={{ ...flexRow, alignItems: 'center', paddingEnd: spacing.xs }}>
                          <AppBadge label={`×\u2066${numberText(item.quantity)}\u2069`} tone="info" />
                        </View>
                      }
                      showDivider={index < items.length - 1}
                    />
                  );
                })}
              </MadarSurface>
            </MadarSection>

            <ConfirmDialog
              visible={Boolean(confirmAction)}
              title={confirmAction === 'delete' ? 'حذف التسوية' : 'ترحيل التسوية'}
              message={
                confirmAction === 'delete'
                  ? 'هل تريد حذف مسودة التسوية؟ لا يمكن التراجع بعد الحذف.'
                  : 'سيتم تطبيق التسوية على أرصدة المخزون نهائياً. هل تريد المتابعة؟'
              }
              confirmLabel={confirmAction === 'delete' ? 'حذف' : 'ترحيل'}
              tone={confirmAction === 'delete' ? 'danger' : 'primary'}
              loading={acting}
              onCancel={() => setConfirmAction(null)}
              onConfirm={() => {
                const action = confirmAction;
                setConfirmAction(null);
                if (!action) return;
                setActing(true);
                if (action === 'delete') {
                  void stockAdjustmentsAPI
                    .destroy(id)
                    .then(() => {
                      toast.success('تم حذف التسوية');
                      navigation.goBack();
                    })
                    .catch((err) => {
                      setActing(false);
                      toast.error(normalizeApiError(err).message);
                    });
                  return;
                }
                void stockAdjustmentsAPI
                  .post(id)
                  .then(() => {
                    toast.success('تم ترحيل التسوية');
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
