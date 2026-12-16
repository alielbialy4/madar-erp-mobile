import React, { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { deliveryFinanceAPI } from '@/api/deliveryFinance';
import { AppScreen } from '@/components/layout';
import { AppListItem } from '@/components/ui';
import { MadarSection, MadarSurface } from '@/components/madar';
import { AppEmptyState, AppErrorState, AppLoadingState } from '@/components/feedback';
import { subscribeDomainInvalidation } from '@/services/cache/domainInvalidation';
import { extractData } from '@/utils/data';
import { asText, money } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';

export function DeliveryFinanceLiabilitiesScreen({ navigation }: { navigation: any }) {
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await deliveryFinanceAPI.liabilities();
      const data = extractData(res) as { rows?: Record<string, unknown>[] } | undefined;
      setRows(Array.isArray(data?.rows) ? data.rows : []);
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
    <AppScreen title="التزامات التوصيل" onBack={navigation.goBack} onRefresh={() => void load()} refreshing={loading}>
      {loading ? <AppLoadingState /> : null}
      {error ? <AppErrorState message={error} onRetry={load} /> : null}
      <MadarSection title="سائقون">
        <MadarSurface padded={false}>
          {!loading && rows.length === 0 ? (
            <AppEmptyState title="لا توجد التزامات قائمة" />
          ) : (
            rows.map((row, i) => (
              <AppListItem
                key={String(row.driver_id ?? i)}
                title={asText(row.driver_name, 'سائق')}
                subtitle={`${row.deliveries_count ?? 0} طلب`}
                meta={money(row.net_due_from_driver ?? row.remaining_to_collect ?? 0)}
                onPress={() =>
                  row.driver_id
                    ? navigation.navigate('DeliveryFinanceDriverDetail', {
                        driverId: String(row.driver_id),
                        name: asText(row.driver_name, 'سائق'),
                      })
                    : undefined
                }
              />
            ))
          )}
        </MadarSurface>
      </MadarSection>
    </AppScreen>
  );
}
