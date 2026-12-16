import React, { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { deliveryFinanceAPI } from '@/api/deliveryFinance';
import { AppScreen } from '@/components/layout';
import { AppBadge, AppListItem } from '@/components/ui';
import { MadarSection, MadarSurface } from '@/components/madar';
import { AppEmptyState, AppErrorState, AppLoadingState } from '@/components/feedback';
import { subscribeDomainInvalidation } from '@/services/cache/domainInvalidation';
import { extractData } from '@/utils/data';
import { asText } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';

function alertSeverityLabel(severity: unknown): string {
  switch (String(severity ?? '').toLowerCase()) {
    case 'high':
      return 'عالي';
    case 'medium':
      return 'متوسط';
    case 'low':
      return 'منخفض';
    default:
      return asText(severity, 'متوسط');
  }
}

export function DeliveryFinanceAlertsScreen({ navigation }: { navigation: any }) {
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await deliveryFinanceAPI.alerts();
      const data = extractData(res) as { alerts?: Record<string, unknown>[] } | undefined;
      setRows(Array.isArray(data?.alerts) ? data.alerts : []);
      setError(null);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    return subscribeDomainInvalidation(['delivery'], () => {
      void load();
    });
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  return (
    <AppScreen title="تنبيهات مالية التوصيل" onBack={navigation.goBack} onRefresh={() => void load()} refreshing={loading}>
      {loading ? <AppLoadingState /> : null}
      {error ? <AppErrorState message={error} onRetry={load} /> : null}
      <MadarSection title="تنبيهات">
        <MadarSurface padded={false}>
          {!loading && rows.length === 0 ? (
            <AppEmptyState title="لا توجد تنبيهات حالية" />
          ) : (
            rows.map((row, i) => (
              <AppListItem
                key={String(row.id ?? i)}
                title={asText(row.title, 'تنبيه')}
                subtitle={asText(row.message, '')}
                badge={<AppBadge label={alertSeverityLabel(row.severity)} tone={row.severity === 'high' ? 'danger' : 'warning'} />}
              />
            ))
          )}
        </MadarSurface>
      </MadarSection>
    </AppScreen>
  );
}
