import React, { useCallback, useState } from 'react';
import { View } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import { stockTransfersAPI } from '@/api/stockTransfers';
import { DetailScreen } from '@/screens/shared/DetailScreen';
import { docRowTitle } from '@/components/inventory/ResourceListScreen';
import { AppBadge, AppIcon } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { DenseRow, MadarSection, MadarSurface, QuickActionBar } from '@/components/madar';
import { ConfirmDialog, useToast } from '@/components/feedback';
import { dateText, money, numberText, asText } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import { chevronForwardIcon } from '@/utils/rtl';
import { flexRow, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { useColors } from '@/hooks/useColors';
import type { MoreStackParamList } from '@/types/navigation';

type Nav = NativeStackNavigationProp<MoreStackParamList, 'StockTransferDetail'>;
type Route = RouteProp<MoreStackParamList, 'StockTransferDetail'>;

type ConfirmAction = 'complete' | 'reject' | 'in_transit' | 'delete' | null;

export function StockTransferDetailScreen({ navigation, route }: { navigation: Nav; route: Route }) {
  const c = useColors();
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
      title="تفاصيل التحويل المخزني"
      onBack={navigation.goBack}
      loader={loader}
      heroTitle={(i) => docRowTitle(i, 'تحويل مخزني')}
      heroSubtitle={(i) => {
        const fromW = asText(i.from_warehouse_name ?? (i.from_warehouse as Record<string, unknown> | undefined)?.name, 'المصدر');
        const toW = asText(i.to_warehouse_name ?? (i.to_warehouse as Record<string, unknown> | undefined)?.name, 'الوجهة');
        return `${fromW} → ${toW}`;
      }}
      heroAmount={(i) => {
        const count = Array.isArray(i.items) ? i.items.length : Number(i.items_count ?? 0);
        return count > 0 ? `${numberText(count)} صنف` : undefined;
      }}
      badge={(item) => ({
        label: asText(item.status_label_ar ?? item.status, '—'),
        tone: item.status === 'completed' ? 'success' : item.status === 'rejected' ? 'danger' : 'info',
      })}
      actions={(doc) => {
        const status = String(doc.status ?? '');
        const canComplete = status !== 'completed' && status !== 'cancelled' && status !== 'rejected';
        const canReject = canComplete && status !== 'in_transit';
        const canInTransit = canComplete && status === 'pending';
        const canDelete = status === 'draft' || status === 'pending';
        const list = [
          ...(canComplete
            ? [{ id: 'complete', label: 'إكمال التحويل', icon: 'check-circle' as const, onPress: () => setConfirmAction('complete'), tone: 'accent' as const }]
            : []),
          ...(canInTransit
            ? [{ id: 'transit', label: 'قيد النقل', icon: 'truck' as const, onPress: () => setConfirmAction('in_transit') }]
            : []),
          ...(canReject
            ? [{ id: 'reject', label: 'رفض', icon: 'x-circle' as const, onPress: () => setConfirmAction('reject'), tone: 'danger' as const }]
            : []),
          ...(canDelete
            ? [{ id: 'delete', label: 'حذف', icon: 'trash' as const, onPress: () => setConfirmAction('delete'), tone: 'danger' as const }]
            : []),
        ];
        return list.length > 0 ? <QuickActionBar actions={list} /> : null;
      }}
      fields={[
        { label: 'من مخزن (المصدر)', value: (i) => asText(i.from_warehouse_name ?? (i.from_warehouse as Record<string, unknown> | undefined)?.name) },
        { label: 'فرع المصدر', value: (i) => asText(i.from_branch_name ?? (i.from_branch as Record<string, unknown> | undefined)?.name, '—') },
        { label: 'إلى مخزن (الوجهة)', value: (i) => asText(i.to_warehouse_name ?? (i.to_warehouse as Record<string, unknown> | undefined)?.name) },
        { label: 'فرع الوجهة', value: (i) => asText(i.to_branch_name ?? (i.to_branch as Record<string, unknown> | undefined)?.name, '—') },
        { label: 'تكلفة الشحن', value: (i) => money(Number(i.shipping_cost ?? 0)) },
        { label: 'رقم المرجع', value: (i) => asText(i.reference_no, '—'), ltr: true },
        { label: 'أنشئ بواسطة', value: (i) => asText(i.created_by_name ?? (i.creator as Record<string, unknown> | undefined)?.name, '—') },
        { label: 'تاريخ الإنشاء', value: (i) => dateText(String(i.created_at ?? '')) },
        { label: 'تاريخ الإكمال', value: (i) => (i.completed_at ? dateText(String(i.completed_at)) : '—') },
      ]}
    >
      {(doc, { refresh }) => {
        const items = Array.isArray(doc.items) ? (doc.items as Record<string, unknown>[]) : [];
        const fromW = asText(doc.from_warehouse_name ?? (doc.from_warehouse as Record<string, unknown> | undefined)?.name, 'المخزن المصدر');
        const toW = asText(doc.to_warehouse_name ?? (doc.to_warehouse as Record<string, unknown> | undefined)?.name, 'المخزن الوجهة');

        return (
          <>
            <MadarSurface style={{ ...flexRow, alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, flexWrap: 'wrap', backgroundColor: c.softPrimary }}>
              <View style={{ ...flexRow, alignItems: 'center', gap: spacing.sm, flex: 1, minWidth: 160 }}>
                <View style={{ width: 36, height: 36, borderRadius: radius.lg, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }}>
                  <AppIcon name="warehouse" size={18} color={c.accent} weight="duotone" />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ ...textStart, fontFamily: fonts.medium, fontSize: typography.tiny, color: c.textMuted }}>المخزن المرسل</Text>
                  <Text style={{ ...textStart, fontFamily: fonts.bold, fontSize: typography.body, color: c.text }} numberOfLines={1}>{fromW}</Text>
                </View>
              </View>

              <AppIcon name={chevronForwardIcon()} size={20} color={c.accent} weight="bold" />

              <View style={{ ...flexRow, alignItems: 'center', gap: spacing.sm, flex: 1, minWidth: 160 }}>
                <View style={{ width: 36, height: 36, borderRadius: radius.lg, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }}>
                  <AppIcon name="warehouse" size={18} color={c.success} weight="duotone" />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ ...textStart, fontFamily: fonts.medium, fontSize: typography.tiny, color: c.textMuted }}>المخزن المستلم</Text>
                  <Text style={{ ...textStart, fontFamily: fonts.bold, fontSize: typography.body, color: c.text }} numberOfLines={1}>{toW}</Text>
                </View>
              </View>
            </MadarSurface>

            <MadarSection title={`الأصناف المحوّلة (${items.length})`}>
              <MadarSurface padded={false}>
                {items.map((item, index) => (
                  <DenseRow
                    key={String(item.id ?? index)}
                    primary={asText((item.product as Record<string, unknown>)?.name ?? item.product_name, 'صنف')}
                    secondary={
                      (item.batch as Record<string, unknown> | undefined)?.batch_number
                        ? `دفعة: \u2066${String((item.batch as Record<string, unknown>).batch_number)}\u2069`
                        : undefined
                    }
                    trailing={<AppBadge label={`× \u2066${numberText(item.quantity)}\u2069`} tone="info" />}
                    showDivider={index < items.length - 1}
                  />
                ))}
              </MadarSurface>
            </MadarSection>

            {confirmAction ? (
              <ConfirmDialog
                visible
                title={confirmCopy[confirmAction].title}
                message={confirmCopy[confirmAction].message}
                confirmLabel={confirmCopy[confirmAction].label}
                tone={confirmAction === 'delete' || confirmAction === 'reject' ? 'danger' : 'primary'}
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
