import React, { useCallback, useState } from 'react';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import { stockTransfersAPI } from '@/api/stockTransfers';
import { DetailScreen } from '@/screens/shared/DetailScreen';
import { AppBadge } from '@/components/ui';
import { DenseRow, MadarSection, MadarSurface, QuickActionBar } from '@/components/madar';
import { ConfirmDialog, useToast } from '@/components/feedback';
import { dateText, money, numberText, asText } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import type { MoreStackParamList } from '@/types/navigation';

type Nav = NativeStackNavigationProp<MoreStackParamList, 'StockTransferDetail'>;
type Route = RouteProp<MoreStackParamList, 'StockTransferDetail'>;

type ConfirmAction = 'complete' | 'reject' | 'in_transit' | 'delete' | null;

export function StockTransferDetailScreen({ navigation, route }: { navigation: Nav; route: Route }) {
  const id = route.params.id;
  const toast = useToast();
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null);
  const [acting, setActing] = useState(false);
  const loader = useCallback(() => stockTransfersAPI.get(id), [id]);

  const runAction = async (action: ConfirmAction, refresh: () => void) => {
    if (!action) return;
    setConfirmAction(null);
    setActing(true);
    try {
      if (action === 'complete') {
        await stockTransfersAPI.complete(id);
        toast.success('تم إكمال التحويل');
      } else if (action === 'reject') {
        await stockTransfersAPI.updateStatus(id, 'rejected');
        toast.success('تم رفض التحويل');
      } else if (action === 'in_transit') {
        await stockTransfersAPI.updateStatus(id, 'in_transit');
        toast.success('تم تحديث الحالة إلى قيد النقل');
      } else if (action === 'delete') {
        await stockTransfersAPI.destroy(id);
        toast.success('تم حذف التحويل');
        navigation.goBack();
        return;
      }
      refresh();
      setActing(false);
    } catch (err) {
      setActing(false);
      toast.error(normalizeApiError(err).message);
    }
  };

  const confirmCopy: Record<Exclude<ConfirmAction, null>, { title: string; message: string; label: string }> = {
    complete: {
      title: 'إكمال التحويل',
      message: 'سيتم خصم الكميات من المخزن المصدر وإضافتها للمخزن الوجهة.',
      label: 'إكمال',
    },
    reject: {
      title: 'رفض التحويل',
      message: 'سيتم رفض التحويل ولن تُنفَّذ حركات المخزون.',
      label: 'رفض',
    },
    in_transit: {
      title: 'قيد النقل',
      message: 'تأكيد أن البضاعة في الطريق بين المخازن.',
      label: 'تأكيد',
    },
    delete: {
      title: 'حذف التحويل',
      message: 'حذف مسودة التحويل نهائياً.',
      label: 'حذف',
    },
  };

  return (
    <DetailScreen
      title="تفاصيل التحويل"
      onBack={navigation.goBack}
      loader={loader}
      badge={(item) => ({
        label: asText(item.status_label_ar ?? item.status, '—'),
        tone: item.status === 'completed' ? 'success' : item.status === 'rejected' ? 'danger' : 'info',
      })}
      fields={[
        { label: 'من مخزن', value: (i) => asText(i.from_warehouse_name ?? (i.from_warehouse as Record<string, unknown> | undefined)?.name) },
        { label: 'فرع المصدر', value: (i) => asText(i.from_branch_name ?? (i.from_branch as Record<string, unknown> | undefined)?.name, '—') },
        { label: 'إلى مخزن', value: (i) => asText(i.to_warehouse_name ?? (i.to_warehouse as Record<string, unknown> | undefined)?.name) },
        { label: 'فرع الوجهة', value: (i) => asText(i.to_branch_name ?? (i.to_branch as Record<string, unknown> | undefined)?.name, '—') },
        { label: 'تكلفة الشحن', value: (i) => money(Number(i.shipping_cost ?? 0)) },
        { label: 'المرجع', value: (i) => asText(i.reference_no, '—'), ltr: true },
        { label: 'أنشئ بواسطة', value: (i) => asText(i.created_by_name ?? (i.creator as Record<string, unknown> | undefined)?.name, '—') },
        { label: 'التاريخ', value: (i) => dateText(String(i.created_at ?? '')) },
        { label: 'تاريخ الإكمال', value: (i) => (i.completed_at ? dateText(String(i.completed_at)) : '—') },
      ]}
    >
      {(doc, { refresh }) => {
        const items = Array.isArray(doc.items) ? (doc.items as Record<string, unknown>[]) : [];
        const status = String(doc.status ?? '');
        const canComplete = status !== 'completed' && status !== 'cancelled' && status !== 'rejected';
        const canReject = canComplete && status !== 'in_transit';
        const canInTransit = canComplete && status === 'pending';
        const canDelete = status === 'draft' || status === 'pending';

        return (
          <>
            <MadarSection title="الأصناف">
              <MadarSurface padded={false}>
                {items.map((item, index) => (
                  <DenseRow
                    key={String(item.id ?? index)}
                    primary={asText((item.product as Record<string, unknown>)?.name ?? item.product_name, 'صنف')}
                    secondary={
                      (item.batch as Record<string, unknown> | undefined)?.batch_number
                        ? `دفعة: ${String((item.batch as Record<string, unknown>).batch_number)}`
                        : undefined
                    }
                    trailing={<AppBadge label={`× ${numberText(item.quantity)}`} tone="info" />}
                    showDivider={index < items.length - 1}
                  />
                ))}
              </MadarSurface>
            </MadarSection>
            <QuickActionBar
              actions={[
                ...(canInTransit
                  ? [{ id: 'transit', label: 'قيد النقل', icon: 'truck' as const, onPress: () => setConfirmAction('in_transit') }]
                  : []),
                ...(canComplete
                  ? [{ id: 'complete', label: 'إكمال', icon: 'check-circle' as const, onPress: () => setConfirmAction('complete'), tone: 'accent' as const }]
                  : []),
                ...(canReject
                  ? [{ id: 'reject', label: 'رفض', icon: 'x-circle' as const, onPress: () => setConfirmAction('reject'), tone: 'danger' as const }]
                  : []),
                ...(canDelete
                  ? [{ id: 'delete', label: 'حذف', icon: 'trash' as const, onPress: () => setConfirmAction('delete'), tone: 'danger' as const }]
                  : []),
              ]}
            />
            {confirmAction ? (
              <ConfirmDialog
                visible
                title={confirmCopy[confirmAction].title}
                message={confirmCopy[confirmAction].message}
                confirmLabel={confirmCopy[confirmAction].label}
                loading={acting}
                onCancel={() => setConfirmAction(null)}
                onConfirm={() => void runAction(confirmAction, refresh)}
              />
            ) : null}
          </>
        );
      }}
    </DetailScreen>
  );
}
