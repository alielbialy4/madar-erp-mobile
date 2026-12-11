import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { kitchenAPI } from '@/api/kitchen';
import { kitchenStationsAPI } from '@/api/kitchenStations';
import { AppBadge, AppButton, AppInput, AppSelect, AppText as Text } from '@/components/ui';
import { FormSection, SwitchRow } from '@/components/forms';
import { DenseRow, MadarSection, MadarSurface, QuickActionBar } from '@/components/madar';
import { AppBanner, ConfirmDialog, useToast } from '@/components/feedback';
import { AppBottomSheet, AppScreen } from '@/components/layout';
import { DetailScreen } from '@/screens/shared/DetailScreen';
import { usePermissions } from '@/hooks/usePermissions';
import type { KitchenOrder } from '@/types/api';
import { extractArray } from '@/utils/data';
import { dateText, numberText } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import { flexRow, textStart } from '@/constants/layout';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { fonts } from '@/constants/fonts';
import { useColors } from '@/hooks/useColors';
import { hapticError, hapticSuccess } from '@/utils/haptics';

const STATUS_LABELS: Record<string, string> = {
  pending: 'انتظار',
  preparing: 'قيد التحضير',
  ready: 'جاهز',
  served: 'تم التقديم',
  cancelled: 'ملغى',
};

const ORDER_TYPE_LABELS: Record<string, string> = {
  dine_in: 'صالة',
  takeaway: 'تيك أواي',
  delivery: 'توصيل',
  external: 'طلب خارجي',
  walk_in: 'مبيعات مباشرة',
};

function formatItemDetails(item: Record<string, unknown>): string {
  const parts: string[] = [`الكمية: ${numberText(item.quantity ?? 1)}`];
  const variant = (item.variant as Record<string, unknown> | undefined)?.name;
  const unit = (item.unit as Record<string, unknown> | undefined)?.name;
  const station = (item.kitchen_station as Record<string, unknown> | undefined)?.name;
  if (unit) parts.push(String(unit));
  if (variant) parts.push(String(variant));
  if (station) parts.push(`محطة: ${String(station)}`);
  const opts = Array.isArray(item.options) ? (item.options as Record<string, unknown>[]) : [];
  const optLabels = opts
    .map((o) => {
      if (Array.isArray(o.options)) {
        const names = (o.options as { name?: string }[]).map((x) => x.name).filter(Boolean).join('، ');
        return names ? `${o.group_title ?? ''}: ${names}` : '';
      }
      return String(o.product_option_name ?? '');
    })
    .filter(Boolean);
  if (optLabels.length > 0) parts.push(optLabels.join(' · '));
  if (item.notes) parts.push(`ملاحظة: ${String(item.notes)}`);
  return parts.join(' · ');
}

export function KitchenOrderScreen({ route, navigation }: { route: any; navigation: any }) {
  const rawId = route.params?.id;
  const initialOrder = (route.params?.initialOrder as (KitchenOrder & Record<string, unknown>) | undefined) ?? undefined;
  if (!rawId) {
    return (
      <AppScreen title="خطأ" onBack={navigation.goBack}>
        <Text>معرّف الطلب مفقود</Text>
      </AppScreen>
    );
  }
  return <KitchenOrderInner id={Number(rawId)} initialOrder={initialOrder} navigation={navigation} />;
}

function KitchenOrderInner({
  id,
  initialOrder,
  navigation,
}: {
  id: number;
  initialOrder?: (KitchenOrder & Record<string, unknown>);
  navigation: any;
}) {
  const c = useColors();
  const toast = useToast();
  const { can } = usePermissions();
  const canManageKitchen = can(['manage_kitchen', 'access_admin_routes']);
  const [message, setMessage] = useState<string | null>(null);
  const [pendingStatus, setPendingStatus] = useState<string | null>(null);
  const [selectedItem, setSelectedItem] = useState<Record<string, unknown> | null>(null);
  const [stations, setStations] = useState<{ label: string; value: string }[]>([
    { label: 'المحطة العامة', value: '' },
  ]);
  const [targetStationId, setTargetStationId] = useState('');
  const [rerouteReason, setRerouteReason] = useState('');
  const [allowReadyOverride, setAllowReadyOverride] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [cachedFinalOrder, setCachedFinalOrder] = useState<(KitchenOrder & Record<string, unknown>) | undefined>(
    initialOrder,
  );

  const loader = useCallback(async () => {
    const snapshot = cachedFinalOrder ?? initialOrder;
    const initialStatus = String(snapshot?.kitchen_status ?? snapshot?.status ?? '');
    if (snapshot && (initialStatus === 'served' || initialStatus === 'cancelled')) {
      return {
        status: 'success' as const,
        data: snapshot,
      };
    }
    try {
      return await kitchenAPI.getOrder(id);
    } catch (err) {
      const normalized = normalizeApiError(err);
      if (normalized.status === 422) {
        if (snapshot) {
          return {
            status: 'success' as const,
            data: snapshot,
          };
        }
        const servedList = await kitchenAPI.getOrders({ status: 'served', per_page: 100 });
        const matched = extractArray<KitchenOrder & Record<string, unknown>>(servedList).find(
          (row) => Number(row.id) === id,
        );
        if (matched) {
          return {
            status: 'success' as const,
            data: matched,
          };
        }
      }
      throw err;
    }
  }, [cachedFinalOrder, id, initialOrder]);

  useEffect(() => {
    void kitchenStationsAPI
      .active()
      .then((res) => {
        const rows = extractArray<Record<string, unknown>>(res);
        setStations([
          { label: 'المحطة العامة', value: '' },
          ...rows.map((s) => ({ label: String(s.name), value: String(s.id) })),
        ]);
      })
      .catch(() => {});
  }, []);

  const updateOrder = async (status: string) => {
    setBusy(true);
    try {
      const response = await kitchenAPI.updateStatus(id, status);
      if (status === 'served' || status === 'cancelled') {
        const updatedData = (response.data as (KitchenOrder & Record<string, unknown>) | undefined) ?? undefined;
        setCachedFinalOrder((prev) =>
          updatedData
            ? { ...(prev ?? initialOrder ?? {}), ...updatedData, kitchen_status: status }
            : prev
              ? { ...prev, kitchen_status: status }
              : ({ id, kitchen_status: status, status } as KitchenOrder & Record<string, unknown>),
        );
      }
      const msg = response.message || 'تم تحديث الحالة';
      setMessage(msg);
      toast.success(msg);
      void hapticSuccess();
      setRefreshKey((k) => k + 1);
    } catch (err) {
      const msg = normalizeApiError(err).message;
      setMessage(msg);
      toast.error(msg);
      void hapticError();
    } finally {
      setBusy(false);
      setPendingStatus(null);
    }
  };

  const openItemSheet = (item: Record<string, unknown>) => {
    setSelectedItem(item);
    setTargetStationId(String(item.kitchen_station_id ?? ''));
    setRerouteReason('');
    setAllowReadyOverride(false);
  };

  const updateItemStatus = async (status: string) => {
    if (!selectedItem?.id) return;
    setBusy(true);
    try {
      await kitchenAPI.updateItemStatus(id, Number(selectedItem.id), status);
      toast.success(`تم تحديث الصنف إلى ${STATUS_LABELS[status] ?? status}`);
      void hapticSuccess();
      setSelectedItem(null);
      setRefreshKey((k) => k + 1);
    } catch (err) {
      toast.error(normalizeApiError(err).message);
      void hapticError();
    } finally {
      setBusy(false);
    }
  };

  const handleReroute = async () => {
    if (!selectedItem?.id) return;
    const isReady = String(selectedItem.kitchen_status ?? '') === 'ready';
    if (isReady && !allowReadyOverride) {
      toast.show('الصنف جاهز بالفعل — فعّل تجاوز الحالة الجاهزة لإعادة التوجيه.', 'warning');
      return;
    }
    setBusy(true);
    try {
      await kitchenAPI.rerouteItem(id, Number(selectedItem.id), {
        kitchen_station_id: targetStationId || null,
        reason: rerouteReason.trim() || null,
        ...(isReady ? { allow_ready_override: allowReadyOverride } : {}),
      });
      toast.success('تم إعادة توجيه الصنف للمحطة');
      void hapticSuccess();
      setSelectedItem(null);
      setRefreshKey((k) => k + 1);
    } catch (err) {
      toast.error(normalizeApiError(err).message);
      void hapticError();
    } finally {
      setBusy(false);
    }
  };

  const handleReprint = async () => {
    setBusy(true);
    try {
      await kitchenAPI.reprintOrder(id);
      toast.success('تم إرسال إعادة طباعة للمطبخ');
      void hapticSuccess();
    } catch (err) {
      toast.error(normalizeApiError(err).message);
      void hapticError();
    } finally {
      setBusy(false);
    }
  };

  const styles = useMemo(
    () =>
      StyleSheet.create({
        row: { ...flexRow, gap: spacing.xs, flexWrap: 'wrap' },
        sheetTitle: { ...textStart, fontSize: typography.sectionTitle, fontFamily: fonts.extraBold, color: c.text },
        sheetSub: { ...textStart, fontSize: typography.small, color: c.textMuted },
      }),
    [c],
  );

  return (
    <>
      <DetailScreen<KitchenOrder & Record<string, unknown>>
        key={refreshKey}
        title={`طلب مطبخ #${id}`}
        onBack={navigation.goBack}
        loader={loader}
        fields={[
          { label: 'الفاتورة', value: (item) => item.invoice_number, ltr: true },
          { label: 'الحالة', value: (item) => STATUS_LABELS[String(item.kitchen_status ?? item.status ?? '')] ?? String(item.kitchen_status ?? item.status ?? '—') },
          { label: 'نوع الطلب', value: (item) => ORDER_TYPE_LABELS[String(item.order_type ?? '')] ?? (item.order_type || '—') },
          { label: 'وقت الإنشاء', value: (item) => dateText(item.created_at) },
          { label: 'ملاحظات المطبخ', value: (item) => String(item.kitchen_notes ?? item.notes ?? '') || undefined },
          {
            label: 'الطاولة',
            value: (item) => {
              const t = item.dining_table as Record<string, unknown> | undefined;
              return t?.name != null ? String(t.name) : t?.number != null ? String(t.number) : undefined;
            },
          },
        ]}
      >
        {(order) => {
          const orderKitchenStatus = String(order.kitchen_status ?? order.status ?? '');
          const isTerminalOrder = orderKitchenStatus === 'served' || orderKitchenStatus === 'cancelled';
          return (
          <>
            {!canManageKitchen ? (
              <AppBanner tone="info" message="وضع القراءة فقط — تعديل حالة الأصناف أو إعادة توجيه المحطة يتطلب صلاحية إدارة المطبخ." />
            ) : null}
            <MadarSection title={isTerminalOrder || !canManageKitchen ? 'الأصناف' : 'الأصناف (اضغط لتحديث الحالة أو إعادة التوجيه)'}>
              <MadarSurface padded={false}>
                {(order.items ?? []).map((item: Record<string, unknown>, index: number) => {
                  const st = String(item.kitchen_status ?? 'pending');
                  const tone = st === 'ready' || st === 'served' ? 'success' : st === 'preparing' ? 'info' : 'warning';
                  return (
                    <DenseRow
                      key={String(item.id ?? index)}
                      primary={String((item.product as Record<string, unknown>)?.name ?? 'صنف')}
                      secondary={formatItemDetails(item)}
                      status={<AppBadge label={STATUS_LABELS[st] ?? st} tone={tone} dot />}
                      showDivider={index < (order.items?.length ?? 0) - 1}
                      onPress={
                        !canManageKitchen
                          ? undefined
                          : isTerminalOrder
                            ? () => toast.show('تم تقديم الطلب بالفعل ولا يمكن تعديل حالة أصنافه.', 'info')
                            : () => openItemSheet(item)
                      }
                    />
                  );
                })}
              </MadarSurface>
            </MadarSection>
            <MadarSection title="حالة الطلب والتذكرة">
              <MadarSurface>
                {message ? <Text style={{ ...textStart, marginBottom: 8, color: c.info }}>{message}</Text> : null}
                {isTerminalOrder ? (
                  <Text style={{ ...textStart, color: c.textMuted }}>
                    اكتمل تقديم هذا الطلب للمطبخ (عرض للقراءة فقط).
                  </Text>
                ) : (
                  <QuickActionBar
                    actions={[
                      { id: 'ticket', label: 'معاينة تذكرة', icon: 'receipt', onPress: () => navigation.navigate('KitchenTicketPreview', { id }) },
                      ...(canManageKitchen
                        ? [
                            { id: 'reprint', label: 'إعادة طباعة', icon: 'print' as const, onPress: () => void handleReprint() },
                            { id: 'preparing', label: 'قيد التحضير', icon: 'timer' as const, onPress: () => setPendingStatus('preparing') },
                            { id: 'ready', label: 'جاهز', icon: 'check-circle' as const, onPress: () => setPendingStatus('ready'), tone: 'accent' as const },
                            { id: 'served', label: 'تم التقديم', icon: 'restaurant' as const, onPress: () => setPendingStatus('served') },
                          ]
                        : []),
                    ]}
                  />
                )}
              </MadarSurface>
            </MadarSection>
          </>
          );
        }}
      </DetailScreen>

      <AppBottomSheet visible={Boolean(selectedItem)} onClose={() => setSelectedItem(null)} size="form">
        {selectedItem ? (
          <View style={{ gap: spacing.md, paddingBottom: spacing.md }}>
            <Text style={styles.sheetTitle}>
              {String((selectedItem.product as Record<string, unknown>)?.name ?? 'صنف')}
            </Text>
            <Text style={styles.sheetSub}>{formatItemDetails(selectedItem)}</Text>

            <FormSection title="تحديث حالة الصنف" icon="restaurant-menu">
              <View style={styles.row}>
                {(['pending', 'preparing', 'ready', 'served'] as const).map((st) => (
                  <AppButton
                    key={st}
                    title={STATUS_LABELS[st]}
                    size="sm"
                    variant={selectedItem.kitchen_status === st ? 'primary' : 'secondary'}
                    loading={busy}
                    onPress={() => void updateItemStatus(st)}
                  />
                ))}
              </View>
            </FormSection>

            <FormSection title="إعادة توجيه لمحطة أخرى" icon="swap-horiz">
              <AppSelect
                label="المحطة المستهدفة"
                value={targetStationId}
                onChange={(v) => setTargetStationId(v ?? '')}
                options={stations}
              />
              <AppInput
                label="السبب (اختياري)"
                value={rerouteReason}
                onChangeText={setRerouteReason}
                placeholder="ضغط العمل / تعديل المحطة"
              />
              {selectedItem.kitchen_status === 'ready' ? (
                <SwitchRow
                  label="السماح بإعادة التوجيه لصنف جاهز"
                  value={allowReadyOverride}
                  onValueChange={setAllowReadyOverride}
                />
              ) : null}
              <AppButton
                title="نقل إلى المحطة المحددة"
                variant="secondary"
                loading={busy}
                onPress={() => void handleReroute()}
                fullWidth
              />
            </FormSection>
          </View>
        ) : null}
      </AppBottomSheet>

      <ConfirmDialog
        visible={pendingStatus !== null}
        title="تأكيد تحديث الحالة"
        message={`تغيير حالة الطلب إلى «${pendingStatus ? (STATUS_LABELS[pendingStatus] ?? pendingStatus) : ''}»؟`}
        confirmLabel="تأكيد"
        onConfirm={() => pendingStatus && void updateOrder(pendingStatus)}
        onCancel={() => setPendingStatus(null)}
        loading={busy}
      />
    </>
  );
}
