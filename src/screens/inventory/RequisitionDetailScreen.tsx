import React, { useCallback, useState } from 'react';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import { requisitionsAPI, type RequisitionStatus } from '@/api/requisitions';
import { DetailScreen } from '@/screens/shared/DetailScreen';
import { docRowTitle } from '@/components/inventory/ResourceListScreen';
import { AppBadge } from '@/components/ui';
import { DenseRow, MadarSection, MadarSurface, QuickActionBar } from '@/components/madar';
import { ConfirmDialog, useToast } from '@/components/feedback';
import { useBranchStore } from '@/store/branchStore';
import { dateText, numberText, asText } from '@/utils/format';
import { inventoryStatusLabel } from '@/utils/inventoryLabels';
import { normalizeApiError } from '@/utils/errors';
import type { MoreStackParamList } from '@/types/navigation';

type Nav = NativeStackNavigationProp<MoreStackParamList, 'RequisitionDetail'>;
type Route = RouteProp<MoreStackParamList, 'RequisitionDetail'>;

const NEXT_STATUS: Partial<Record<RequisitionStatus, { label: string; next: RequisitionStatus }>> = {
  draft: { label: 'إرسال للموافقة', next: 'submitted' },
  submitted: { label: 'اعتماد الطلب', next: 'approved' },
  approved: { label: 'تنفيذ / توريد', next: 'fulfilled' },
};

function statusTone(status: string): 'default' | 'success' | 'warning' | 'danger' | 'info' {
  if (status === 'fulfilled') return 'success';
  if (status === 'approved') return 'info';
  if (status === 'rejected') return 'danger';
  return 'warning';
}

export function RequisitionDetailScreen({ navigation, route }: { navigation: Nav; route: Route }) {
  const id = route.params.id;
  const toast = useToast();
  const branches = useBranchStore((s) => s.branches);
  const [pendingStatus, setPendingStatus] = useState<RequisitionStatus | null>(null);
  const [updating, setUpdating] = useState(false);
  const loader = useCallback(() => requisitionsAPI.get(id), [id]);

  const resolveBranchName = (d: Record<string, unknown>) => {
    const embeddedName = (d.branch as Record<string, unknown> | undefined)?.name ?? d.branch_name;
    if (embeddedName) return asText(embeddedName);
    const match = branches.find((b) => String(b.id) === String(d.branch_id ?? ''));
    return match?.name ?? asText(d.branch_id, '—');
  };

  const applyStatus = async (status: RequisitionStatus, refresh: () => void) => {
    setPendingStatus(null);
    setUpdating(true);
    try {
      await requisitionsAPI.updateStatus(id, status);
      toast.success('تم تحديث حالة الطلب');
      refresh();
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setUpdating(false);
    }
  };

  return (
    <DetailScreen
      title="تفاصيل طلب التوريد"
      onBack={navigation.goBack}
      loader={loader}
      heroTitle={(d) => docRowTitle(d, 'طلب توريد')}
      heroSubtitle={(d) =>
        [resolveBranchName(d), d.created_at ? dateText(String(d.created_at)) : '']
          .filter((v) => v && v !== '—')
          .join(' • ')
      }
      heroAmount={(d) => {
        const count = Array.isArray(d.items) ? d.items.length : Number(d.items_count ?? 0);
        return count > 0 ? `${numberText(count)} صنف` : undefined;
      }}
      badge={(doc) => ({ label: inventoryStatusLabel(doc.status), tone: statusTone(String(doc.status ?? '')) })}
      actions={(doc) => {
        const status = doc.status as RequisitionStatus;
        const action = NEXT_STATUS[status];
        if (!action && status !== 'draft') return null;
        return (
          <QuickActionBar
            actions={[
              ...(action
                ? [{
                    id: 'next',
                    label: updating ? '...' : action.label,
                    icon: 'check-circle' as const,
                    onPress: () => setPendingStatus(action.next),
                    tone: 'accent' as const,
                  }]
                : []),
              ...(status === 'draft'
                ? [{
                    id: 'edit',
                    label: 'تعديل المسودة',
                    icon: 'pencil' as const,
                    onPress: () => navigation.navigate('RequisitionCreate', { id }),
                  }]
                : []),
              ...(status === 'submitted'
                ? [{
                    id: 'reject',
                    label: 'رفض الطلب',
                    icon: 'x-circle' as const,
                    onPress: () => setPendingStatus('rejected'),
                    tone: 'danger' as const,
                  }]
                : []),
            ]}
          />
        );
      }}
      fields={[
        { label: 'رقم المرجع', value: (d) => asText(d.reference_no, '—'), ltr: true },
        { label: 'الفرع الطالب', value: (d) => resolveBranchName(d) },
        { label: 'تاريخ الطلب', value: (d) => dateText(String(d.created_at ?? '')) },
        { label: 'ملاحظات', value: (d) => asText(d.notes, '—') },
      ]}
    >
      {(doc, { refresh }) => {
        const items = Array.isArray(doc.items) ? (doc.items as Record<string, unknown>[]) : [];
        return (
          <>
            <MadarSection title={`الأصناف المطلوبة (${items.length})`}>
              <MadarSurface padded={false}>
                {items.map((it, index) => (
                  <DenseRow
                    key={String(it.id ?? index)}
                    primary={asText((it.product as Record<string, unknown>)?.name ?? it.product_name, 'منتج')}
                    secondary={it.notes ? String(it.notes) : undefined}
                    trailing={<AppBadge label={`× \u2066${numberText(it.quantity)}\u2069`} tone="info" />}
                    showDivider={index < items.length - 1}
                  />
                ))}
              </MadarSurface>
            </MadarSection>
            <ConfirmDialog
              visible={!!pendingStatus}
              title="تحديث حالة الطلب"
              message={`سيتم تغيير حالة طلب التوريد إلى «${inventoryStatusLabel(pendingStatus)}». هل تريد المتابعة؟`}
              confirmLabel="تأكيد"
              tone={pendingStatus === 'rejected' ? 'danger' : 'primary'}
              loading={updating}
              onCancel={() => setPendingStatus(null)}
              onConfirm={() => pendingStatus && void applyStatus(pendingStatus, refresh)}
            />
          </>
        );
      }}
    </DetailScreen>
  );
}
