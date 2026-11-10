import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { kitchenAPI } from '@/api/kitchen';
import { kitchenStationsAPI } from '@/api/kitchenStations';
import { AppBottomSheet } from '@/components/layout';
import { AppBanner, ConfirmDialog } from '@/components/feedback';
import { AppButton, AppInput, AppSelect } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { extractArray } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { textStart } from '@/constants/layout';
import { spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useColors } from '@/hooks/useColors';
import { useBranchStore } from '@/store/branchStore';

type Props = {
  visible: boolean;
  orderId: number;
  item: {
    id: number;
    name?: string;
    kitchen_status?: string | null;
    kitchen_station_id?: string | null;
    kitchen_station?: { name?: string } | null;
  } | null;
  onClose: () => void;
  onRerouted: () => void;
};

/**
 * Web KitchenItemRerouteDialog parity — move a line to another kitchen station.
 */
export function KitchenItemRerouteSheet({ visible, orderId, item, onClose, onRerouted }: Props) {
  const c = useColors();
  const branchId = useBranchStore((s) => s.activeBranch?.id);
  const [stations, setStations] = useState<{ label: string; value: string }[]>([]);
  const [stationId, setStationId] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [allowReadyOverride, setAllowReadyOverride] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const isReady = item?.kitchen_status === 'ready';
  const currentStationLabel = item?.kitchen_station?.name
    ?? (item?.kitchen_station_id ? 'محطة غير معروفة' : 'محطة عامة');

  useEffect(() => {
    if (!visible) return;
    setStationId(item?.kitchen_station_id ?? null);
    setReason('');
    setAllowReadyOverride(false);
    setNotice(null);
    setConfirmOpen(false);
    void kitchenStationsAPI
      .active(branchId ? { branch_id: branchId } : undefined)
      .then((res) => {
        const rows = extractArray<Record<string, unknown>>(res);
        setStations([
          { label: 'محطة عامة (بدون تخصيص)', value: '' },
          ...rows.map((row) => ({ label: String(row.name ?? row.id), value: String(row.id) })),
        ]);
      })
      .catch(() => setStations([{ label: 'محطة عامة (بدون تخصيص)', value: '' }]));
  }, [visible, item, branchId]);

  const openConfirm = () => {
    setNotice(null);
    const next = stationId || null;
    const current = item?.kitchen_station_id ?? null;
    if ((next ?? null) === (current ?? null)) {
      setNotice('الصنف بالفعل على هذه المحطة.');
      return;
    }
    if (isReady && !allowReadyOverride) {
      setNotice('الصنف جاهز — فعّل تجاوز الجاهزية لإعادة التوجيه.');
      return;
    }
    setConfirmOpen(true);
  };

  const submit = async () => {
    if (!item || busy) return;
    setBusy(true);
    setNotice(null);
    try {
      await kitchenAPI.rerouteItem(orderId, item.id, {
        kitchen_station_id: stationId || null,
        reason: reason.trim() || null,
        allow_ready_override: isReady ? allowReadyOverride : undefined,
      });
      setConfirmOpen(false);
      onRerouted();
      onClose();
    } catch (err) {
      setNotice(normalizeApiError(err).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <AppBottomSheet
        visible={visible}
        onClose={onClose}
        title="إعادة توجيه صنف"
        subtitle={item?.name ? String(item.name) : `صنف #${item?.id ?? ''}`}
        size="form"
      >
        <View style={{ gap: spacing.md }}>
          {notice ? <AppBanner tone="danger" message={notice} onDismiss={() => setNotice(null)} /> : null}
          <Text style={{ ...textStart, fontSize: typography.small, color: c.textMuted }}>
            المحطة الحالية: {currentStationLabel}
          </Text>
          <AppSelect
            label="المحطة الهدف"
            value={stationId ?? ''}
            options={stations}
            onChange={(value) => setStationId(value || null)}
          />
          <AppInput
            label="سبب إعادة التوجيه (اختياري)"
            value={reason}
            onChangeText={setReason}
            multiline
            placeholder="سبب تشغيلي"
          />
          {isReady ? (
            <AppButton
              title={allowReadyOverride ? 'تجاوز الجاهزية مفعّل' : 'تفعيل تجاوز الجاهزية'}
              variant={allowReadyOverride ? 'secondary' : 'outline'}
              onPress={() => setAllowReadyOverride((v) => !v)}
            />
          ) : null}
          <AppButton title="متابعة" onPress={openConfirm} disabled={busy} />
          <AppButton title="إلغاء" variant="secondary" onPress={onClose} disabled={busy} />
        </View>
      </AppBottomSheet>
      <ConfirmDialog
        visible={confirmOpen}
        title="تأكيد إعادة التوجيه"
        message="سيتم نقل الصنف إلى المحطة المختارة."
        confirmLabel="إعادة توجيه"
        onConfirm={() => void submit()}
        onCancel={() => setConfirmOpen(false)}
        loading={busy}
      />
    </>
  );
}
