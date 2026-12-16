import React, { useState } from 'react';
import { kitchenAPI } from '@/api/kitchen';
import { AppListItem } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { MadarSection, MadarSurface, QuickActionBar } from '@/components/madar';
import { ConfirmDialog } from '@/components/feedback';
import { AppScreen } from '@/components/layout';
import { DetailScreen } from '@/screens/shared/DetailScreen';
import { KitchenItemRerouteSheet } from '@/screens/kitchen/KitchenItemRerouteSheet';
import type { KitchenOrder } from '@/types/api';
import { dateText, numberText } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import { textStart } from '@/constants/layout';
import { usePermissions } from '@/hooks/usePermissions';
import { kitchenOrderTypeLabel, kitchenStatusLabel } from '@/utils/kitchenWorkflow';

type KitchenLine = Record<string, unknown> & {
  id?: number;
  quantity?: number;
  kitchen_status?: string | null;
  kitchen_station_id?: string | null;
  kitchen_station?: { name?: string } | null;
  product?: { name?: string } | null;
};

export function KitchenOrderScreen({ route, navigation }: { route: any; navigation: any }) {
  const rawId = route.params?.id;
  if (!rawId) {
    return (
      <AppScreen title="خطأ" onBack={navigation.goBack}>
        <Text>معرّف الطلب مفقود</Text>
      </AppScreen>
    );
  }
  return <KitchenOrderInner id={Number(rawId)} navigation={navigation} />;
}

function KitchenOrderInner({ id, navigation }: { id: number; navigation: any }) {
  const { can } = usePermissions();
  const canReroute = can(['manage_kitchen', 'access_admin_routes']);
  const [message, setMessage] = useState<string | null>(null);
  const [pendingStatus, setPendingStatus] = useState<string | null>(null);
  const [pendingItem, setPendingItem] = useState<{ itemId: number; status: string } | null>(null);
  const [rerouteItem, setRerouteItem] = useState<KitchenLine | null>(null);
  const [busy, setBusy] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const updateOrder = async (status: string) => {
    setBusy(true);
    try {
      const response = await kitchenAPI.updateStatus(id, status);
      setMessage(response.message || 'تم تحديث الحالة');
      setRefreshKey((k) => k + 1);
    } catch (err) {
      setMessage(normalizeApiError(err).message);
    } finally {
      setBusy(false);
      setPendingStatus(null);
    }
  };

  const updateItem = async (itemId: number, status: string) => {
    setBusy(true);
    try {
      await kitchenAPI.updateItemStatus(id, itemId, status);
      setMessage('تم تحديث صنف');
      setRefreshKey((k) => k + 1);
    } catch (err) {
      setMessage(normalizeApiError(err).message);
    } finally {
      setBusy(false);
      setPendingItem(null);
    }
  };

  return (
    <>
      <DetailScreen<KitchenOrder & Record<string, unknown>>
        key={refreshKey}
        title={`طلب مطبخ ${id}`}
        onBack={navigation.goBack}
        loader={() => kitchenAPI.getOrder(id)}
        fields={[
          { label: 'الفاتورة', value: (item) => item.invoice_number, ltr: true },
          { label: 'الحالة', value: (item) => kitchenStatusLabel(item.kitchen_status ?? item.status) },
          { label: 'نوع الطلب', value: (item) => kitchenOrderTypeLabel(item.order_type) },
          { label: 'وقت الإنشاء', value: (item) => dateText(item.created_at) },
          {
            label: 'الطاولة',
            value: (item) => {
              const t = item.dining_table as Record<string, unknown> | undefined;
              return t?.name != null ? String(t.name) : t?.number != null ? String(t.number) : undefined;
            },
          },
        ]}
      >
        {(order) => (
          <>
            <MadarSection title="الأصناف">
              <MadarSurface padded={false}>
                {(order.items ?? []).map((raw: Record<string, unknown>, index: number) => {
                  const item = raw as KitchenLine;
                  const stationName = item.kitchen_station?.name
                    ?? (item.kitchen_station_id ? 'محطة مخصصة' : 'محطة عامة');
                  return (
                    <AppListItem
                      key={String(item.id ?? index)}
                      title={String(item.product?.name ?? 'صنف')}
                      subtitle={`الكمية: ${numberText(item.quantity)} · ${stationName}`}
                      meta={kitchenStatusLabel(item.kitchen_status)}
                      onPress={() => setPendingItem({ itemId: Number(item.id), status: 'ready' })}
                      onLongPress={
                        canReroute && item.id
                          ? () => setRerouteItem(item)
                          : undefined
                      }
                    />
                  );
                })}
              </MadarSurface>
            </MadarSection>
            <MadarSection title="حالة الطلب">
              <MadarSurface>
                {message ? <Text style={{ ...textStart, marginBottom: 8 }}>{message}</Text> : null}
                {canReroute ? (
                  <Text style={{ ...textStart, marginBottom: 8, opacity: 0.7 }}>
                    اضغط مطولاً على صنف لإعادة توجيهه لمحطة أخرى.
                  </Text>
                ) : null}
                <QuickActionBar
                  actions={[
                    { id: 'ticket', label: 'تذكرة', icon: 'print', onPress: () => navigation.navigate('KitchenTicketPreview', { id }) },
                    { id: 'preparing', label: 'قيد التحضير', icon: 'timer', onPress: () => setPendingStatus('preparing') },
                    { id: 'ready', label: 'جاهز', icon: 'check-circle', onPress: () => setPendingStatus('ready'), tone: 'accent' },
                    { id: 'served', label: 'تم التقديم', icon: 'restaurant', onPress: () => setPendingStatus('served') },
                  ]}
                />
              </MadarSurface>
            </MadarSection>
          </>
        )}
      </DetailScreen>
      <ConfirmDialog
        visible={pendingStatus !== null}
        title="تأكيد تحديث الحالة"
        message={`تغيير حالة الطلب إلى «${kitchenStatusLabel(pendingStatus)}»؟`}
        confirmLabel="تأكيد"
        onConfirm={() => pendingStatus && void updateOrder(pendingStatus)}
        onCancel={() => setPendingStatus(null)}
        loading={busy}
      />
      <ConfirmDialog
        visible={pendingItem !== null}
        title="تحديث صنف"
        message="تعيين الصنف كـ «جاهز»؟"
        confirmLabel="جاهز"
        onConfirm={() => pendingItem && void updateItem(pendingItem.itemId, pendingItem.status)}
        onCancel={() => setPendingItem(null)}
        loading={busy}
      />
      <KitchenItemRerouteSheet
        visible={rerouteItem != null}
        orderId={id}
        item={
          rerouteItem
            ? {
                id: Number(rerouteItem.id),
                name: String(rerouteItem.product?.name ?? `صنف #${rerouteItem.id}`),
                kitchen_status: rerouteItem.kitchen_status,
                kitchen_station_id: rerouteItem.kitchen_station_id ?? null,
                kitchen_station: rerouteItem.kitchen_station ?? null,
              }
            : null
        }
        onClose={() => setRerouteItem(null)}
        onRerouted={() => {
          setMessage('تمت إعادة توجيه الصنف');
          setRefreshKey((k) => k + 1);
        }}
      />
    </>
  );
}
