import React, { useCallback, useState } from 'react';
import { View } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import { purchaseReturnsAPI } from '@/api/purchases';
import { DetailScreen } from '@/screens/shared/DetailScreen';
import { docRowTitle } from '@/components/inventory/ResourceListScreen';
import { AppBadge } from '@/components/ui';
import { FinancialRow, MadarSection, MadarSurface, QuickActionBar } from '@/components/madar';
import { ConfirmDialog, useToast } from '@/components/feedback';
import { calendarDateText, dateText, money, numberText, asText } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import { flexRow } from '@/constants/layout';
import { spacing } from '@/constants/spacing';
import type { MoreStackParamList } from '@/types/navigation';

type Nav = NativeStackNavigationProp<MoreStackParamList, 'PurchaseReturnDetail'>;
type Route = RouteProp<MoreStackParamList, 'PurchaseReturnDetail'>;

function returnStatusBadge(status: unknown): { label: string; tone: 'success' | 'warning' | 'danger' | 'info' } {
  const s = String(status ?? '');
  if (s === 'completed') return { label: 'مكتمل', tone: 'success' };
  if (s === 'cancelled' || s === 'rejected') return { label: 'ملغى', tone: 'danger' };
  if (s === 'pending') return { label: 'قيد الانتظار', tone: 'warning' };
  return { label: asText(status, '—'), tone: 'info' };
}

export function PurchaseReturnDetailScreen({ navigation, route }: { navigation: Nav; route: Route }) {
  const id = route.params.id;
  const toast = useToast();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const loader = useCallback(() => purchaseReturnsAPI.getById(id), [id]);

  return (
    <DetailScreen
      title="تفاصيل مرتجع الشراء"
      onBack={navigation.goBack}
      loader={loader}
      heroTitle={(i) => docRowTitle(i, 'مرتجع شراء')}
      heroSubtitle={(i) => {
        const sup = asText((i.supplier as Record<string, unknown>)?.name ?? i.supplier_name, '');
        const inv = asText((i.purchase as Record<string, unknown>)?.invoice_number ?? i.purchase_id, '');
        return [sup || null, inv ? `فاتورة \u2066${inv}\u2069` : null].filter(Boolean).join(' • ');
      }}
      heroAmount={(i) => money(Number(i.total ?? 0))}
      badge={(item) => returnStatusBadge(item.status)}
      actions={(doc) => {
        const purchaseId = Number((doc.purchase as Record<string, unknown>)?.id ?? doc.purchase_id ?? 0);
        const canDelete = String(doc.status ?? '') === 'pending';
        if (purchaseId <= 0 && !canDelete) return null;
        return (
          <QuickActionBar
            actions={[
              ...(purchaseId > 0
                ? [
                    {
                      id: 'purchase',
                      label: 'عرض الفاتورة الأصلية',
                      icon: 'receipt' as const,
                      tone: 'accent' as const,
                      onPress: () => navigation.navigate('PurchaseDetail', { id: purchaseId }),
                    },
                  ]
                : []),
              ...(canDelete
                ? [
                    {
                      id: 'delete',
                      label: 'حذف المرتجع',
                      icon: 'trash' as const,
                      tone: 'danger' as const,
                      onPress: () => setConfirmDelete(true),
                    },
                  ]
                : []),
            ]}
          />
        );
      }}
      fields={[
        { label: 'المورد', value: (i) => asText((i.supplier as Record<string, unknown>)?.name ?? i.supplier_name, '—') },
        {
          label: 'رقم فاتورة الشراء',
          value: (i) => asText((i.purchase as Record<string, unknown>)?.invoice_number ?? `#${i.purchase_id}`, '—'),
          ltr: true,
        },
        {
          label: 'تاريخ المرتجع',
          value: (i) => (i.return_date ? calendarDateText(String(i.return_date)) : dateText(String(i.created_at ?? ''))),
        },
        { label: 'سبب الإرجاع', value: (i) => asText(i.reason, '—') },
        { label: 'ملاحظات', value: (i) => asText(i.notes, '—') },
      ]}
    >
      {(doc) => {
        const items = Array.isArray(doc.items) ? (doc.items as Record<string, unknown>[]) : [];

        return (
          <>
            <MadarSection title={`الأصناف المرتجعة (${items.length})`}>
              <MadarSurface padded={false}>
                {items.map((it, index) => {
                  const qty = Number(it.quantity ?? 0);
                  const purchaseItem = it.purchase_item as Record<string, unknown> | undefined;
                  const cost = Number(
                    it.unit_price ?? it.cost_price ?? it.unit_cost ?? purchaseItem?.cost_price ?? purchaseItem?.unit_price ?? 0,
                  );
                  const lineTotal = Number(it.subtotal ?? it.total ?? qty * cost);
                  return (
                    <FinancialRow
                      key={String(it.id ?? index)}
                      primary={asText(
                        (it.product as Record<string, unknown>)?.name ??
                          ((it.purchase_item as Record<string, unknown>)?.product as Record<string, unknown>)?.name ??
                          it.product_name,
                        'صنف',
                      )}
                      secondary={`تكلفة الوحدة: ${money(cost)}`}
                      amount={lineTotal}
                      currency="ج.م"
                      leading={
                        <View style={{ ...flexRow, alignItems: 'center', paddingEnd: spacing.xs }}>
                          <AppBadge label={`\u2066×${numberText(qty)}\u2069`} tone="info" />
                        </View>
                      }
                      showDivider={index < items.length - 1}
                    />
                  );
                })}
              </MadarSurface>
            </MadarSection>

            <ConfirmDialog
              visible={confirmDelete}
              title="حذف مرتجع الشراء"
              message="هل تريد حذف مسودة المرتجع؟ لا يمكن التراجع بعد الحذف."
              confirmLabel="حذف"
              tone="danger"
              loading={deleting}
              onCancel={() => setConfirmDelete(false)}
              onConfirm={() => {
                setConfirmDelete(false);
                setDeleting(true);
                void purchaseReturnsAPI
                  .delete(id)
                  .then(() => {
                    toast.success('تم حذف مرتجع الشراء');
                    navigation.goBack();
                  })
                  .catch((err) => {
                    setDeleting(false);
                    toast.error(normalizeApiError(err).message);
                  });
              }}
            />
          </>
        );
      }}
    </DetailScreen>
  );
}
