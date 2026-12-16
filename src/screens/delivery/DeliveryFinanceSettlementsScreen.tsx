import React, { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { deliveryFinanceAPI } from '@/api/deliveryFinance';
import { AppScreen } from '@/components/layout';
import { AppListItem } from '@/components/ui';
import { MadarSection, MadarSurface } from '@/components/madar';
import { AppEmptyState, AppErrorState, AppLoadingState } from '@/components/feedback';
import { subscribeDomainInvalidation } from '@/services/cache/domainInvalidation';
import { extractData } from '@/utils/data';
import { asText, dateText, money } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';

export function DeliveryFinanceSettlementsScreen({ navigation }: { navigation: any }) {
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await deliveryFinanceAPI.settlements();
      const data = extractData(res) as {
        items?: Record<string, unknown>[];
        rows?: Record<string, unknown>[];
      } | undefined;
      const list = Array.isArray(data?.items)
        ? data.items
        : Array.isArray(data?.rows)
          ? data.rows
          : [];
      setRows(list);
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
    <AppScreen title="تسويات مالية التوصيل" onBack={navigation.goBack} onRefresh={() => void load()} refreshing={loading}>
      {loading ? <AppLoadingState /> : null}
      {error ? <AppErrorState message={error} onRetry={load} /> : null}
      <MadarSection title="سجل التسويات">
        <MadarSurface padded={false}>
          {!loading && rows.length === 0 ? (
            <AppEmptyState title="لا توجد تسويات" />
          ) : (
            rows.map((row, i) => (
              <AppListItem
                key={String(row.id ?? i)}
                title={asText(row.driver_name, '—')}
                subtitle={[
                  asText(row.settlement_code, ''),
                  dateText(asText(row.settled_at ?? row.created_at, '')),
                  asText(row.deposit_destination_name, ''),
                ]
                  .filter(Boolean)
                  .join(' · ')}
                meta={money(row.amount_received ?? row.total_due_from_driver ?? row.total_collected ?? 0)}
              />
            ))
          )}
        </MadarSurface>
      </MadarSection>
    </AppScreen>
  );
}
