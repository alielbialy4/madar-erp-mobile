import React, { useCallback, useEffect, useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { AppScreen } from '@/components/layout';
import { AppBanner, AppLoadingState } from '@/components/feedback';
import { AppBadge, AppButton, AppText as Text } from '@/components/ui';
import { MadarSection, MadarSurface } from '@/components/madar';
import { clientDiagnosticsAPI, type ClientDiagnosticRow } from '@/api/clientDiagnostics';
import { usePermissions } from '@/hooks/usePermissions';
import { normalizeApiError } from '@/utils/errors';
import { asText, dateText } from '@/utils/format';
import { spacing } from '@/constants/spacing';

export function ClientDiagnosticDetailScreen({
  navigation,
  route,
}: {
  navigation: any;
  route: { params?: { id: string } };
}) {
  const { can } = usePermissions();
  const id = route.params?.id;
  const [row, setRow] = useState<ClientDiagnosticRow | null>(null);
  const [timeline, setTimeline] = useState<ClientDiagnosticRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id || !can('view_activity_logs')) return;
    setLoading(true);
    setError(null);
    try {
      const res = await clientDiagnosticsAPI.show(id);
      setRow(res.data);
      setTimeline(res.timeline ?? []);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [can, id]);

  useEffect(() => {
    void load();
  }, [load]);

  const destroy = () => {
    if (!id) return;
    Alert.alert('حذف التشخيص', 'هل تريد حذف هذا السجل؟', [
      { text: 'إلغاء', style: 'cancel' },
      {
        text: 'حذف',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            try {
              await clientDiagnosticsAPI.destroy(id);
              navigation.goBack();
            } catch (err) {
              setError(normalizeApiError(err).message);
            }
          })();
        },
      },
    ]);
  };

  return (
    <AppScreen title="تفاصيل التشخيص" onBack={navigation.goBack}>
      {loading ? <AppLoadingState /> : null}
      {error ? <AppBanner tone="danger" message={error} /> : null}
      {row ? (
        <ScrollView contentContainerStyle={{ gap: spacing.lg, paddingBottom: spacing.xxl }}>
          <MadarSurface>
            <View style={{ gap: spacing.sm }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text>{asText(row.code, '—')}</Text>
                <AppBadge label={String(row.severity ?? '—')} tone={row.severity === 'critical' ? 'danger' : 'warning'} />
              </View>
              <Text>{asText(row.message, '—')}</Text>
              <Text>الجهاز: {asText(row.device_name ?? row.device_id, '—')}</Text>
              <Text>المنصة: {asText(row.platform, '—')} · الإصدار: {asText(row.app_version, '—')}</Text>
              <Text>الفرع: {asText(row.branch?.name, '—')}</Text>
              <Text>التاريخ: {dateText(asText(row.created_at, ''))}</Text>
            </View>
          </MadarSurface>

          {row.context ? (
            <MadarSection title="السياق">
              <MadarSurface>
                <Text>{JSON.stringify(row.context, null, 2)}</Text>
              </MadarSurface>
            </MadarSection>
          ) : null}

          {timeline.length ? (
            <MadarSection title="الخط الزمني">
              <View style={{ gap: spacing.sm }}>
                {timeline.map((item) => (
                  <MadarSurface key={String(item.id)}>
                    <Text>{asText(item.code ?? item.message)}</Text>
                    <Text>{dateText(asText(item.created_at, ''))}</Text>
                  </MadarSurface>
                ))}
              </View>
            </MadarSection>
          ) : null}

          <AppButton title="حذف السجل" variant="secondary" onPress={destroy} />
        </ScrollView>
      ) : null}
    </AppScreen>
  );
}
