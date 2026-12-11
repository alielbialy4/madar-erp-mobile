import React, { useCallback, useState } from 'react';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import { stockAdjustmentsAPI } from '@/api/stockAdjustments';
import { DetailScreen } from '@/screens/shared/DetailScreen';
import { FinancialRow, MadarSection, MadarSurface, QuickActionBar } from '@/components/madar';
import { ConfirmDialog, useToast } from '@/components/feedback';
import { dateText, money, numberText, asText } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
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
    <>
      <DetailScreen
        title="تفاصيل التسوية"
        onBack={navigation.goBack}
        loader={loader}
        badge={(item) => ({
          label: asText(item.status_label_ar ?? item.status, '—'),
          tone: item.status === 'posted' ? 'success' : 'warning',
        })}
        fields={[
          { label: 'المستودع', value: (i) => asText(i.warehouse_name) },
          { label: 'النوع', value: (i) => asText(i.type_label_ar ?? i.type) },
          { label: 'السبب', value: (i) => asText(i.reason_label_ar ?? i.reason) },
          { label: 'التاريخ', value: (i) => dateText(String(i.created_at ?? '')) },
        ]}
      >
        {(doc, { refresh }) => {
          const items = Array.isArray(doc.items) ? (doc.items as Record<string, unknown>[]) : [];
          const canPost = doc.status !== 'posted';
          return (
            <>
              <MadarSection title="الأصناف">
                <MadarSurface padded={false}>
                  {items.map((item, index) => (
                    <FinancialRow
                      key={String(item.id ?? index)}
                      primary={asText((item.product as Record<string, unknown>)?.name ?? item.product_name, 'صنف')}
                      secondary={`كمية: ${numberText(item.quantity)}`}
                      amount={Number(item.unit_cost ?? 0)}
                      currency="ج.م"
                      showDivider={index < items.length - 1}
                    />
                  ))}
                </MadarSurface>
              </MadarSection>
              {canPost ? (
                <QuickActionBar
                  actions={[
                    { id: 'post', label: 'ترحيل التسوية', icon: 'check-circle', onPress: () => setConfirmAction('post'), tone: 'accent' },
                    { id: 'delete', label: 'حذف التسوية', icon: 'trash', onPress: () => setConfirmAction('delete'), tone: 'danger' },
                  ]}
                />
              ) : null}
              <ConfirmDialog
                visible={Boolean(confirmAction)}
                title={confirmAction === 'delete' ? 'حذف التسوية' : 'ترحيل التسوية'}
                message={
                  confirmAction === 'delete'
                    ? 'هل تريد حذف مسودة التسوية؟ لا يمكن التراجع بعد الحذف.'
                    : 'سيتم تطبيق التسوية على المخزون. هل تريد المتابعة؟'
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
    </>
  );
}
