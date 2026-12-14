import React, { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { ListScreenLayout } from '@/components/layout';
import { AppBanner } from '@/components/feedback';
import { AppText as Text } from '@/components/ui';
import { DenseRow, MadarSection, MadarSurface } from '@/components/madar';
import { ResourceList } from '@/components/lists';
import { commissionsAPI } from '@/api/commissions';
import { extractArray, extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { asText, money } from '@/utils/format';
import { spacing } from '@/constants/spacing';

export function StaffCommissionsScreen({ navigation }: { navigation: any }) {
  const [summary, setSummary] = useState<Record<string, unknown> | null>(null);
  const [today, setToday] = useState<Record<string, unknown> | null>(null);
  const [history, setHistory] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [mine, day, hist] = await Promise.all([
        commissionsAPI.getMyCommission(),
        commissionsAPI.getMyCurrentDay(),
        commissionsAPI.getMyHistory(),
      ]);
      setSummary(extractData<Record<string, unknown>>(mine as never) ?? (mine.data as Record<string, unknown>) ?? null);
      setToday(extractData<Record<string, unknown>>(day as never) ?? (day.data as Record<string, unknown>) ?? null);
      const histData = extractData<Record<string, unknown>>(hist as never) ?? (hist.data as Record<string, unknown>) ?? {};
      setHistory(
        extractArray<Record<string, unknown>>({
          data: (histData as { daily_history?: unknown }).daily_history ?? histData,
        }),
      );
    } catch (err) {
      setError(normalizeApiError(err).message);
      setSummary(null);
      setToday(null);
      setHistory([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <ListScreenLayout
      title="عمولاتي"
      subtitle="ملخص عمولة الموظف"
      onBack={navigation.goBack}
      onRefresh={() => void load()}
      refreshing={loading}
      hero={{
        eyebrow: 'الموظفون',
        title: 'عمولاتي',
        stats: [
          { label: 'هذا الشهر', value: money(summary?.month_commission ?? summary?.commission_amount ?? 0) },
          { label: 'اليوم', value: money(today?.today_commission ?? today?.commission_amount ?? 0) },
          { label: 'خدمات اليوم', value: String(today?.today_services ?? today?.service_count ?? '—') },
        ],
        compact: true,
      }}
    >
      {error ? <AppBanner tone="danger" message={error} /> : null}

      <MadarSection title="ملخص">
        <MadarSurface>
          <View style={{ gap: spacing.sm }}>
            <Text>النسبة: {asText(summary?.commission_rate, '—')}</Text>
            <Text>إجمالي الخدمات: {asText(summary?.total_services ?? summary?.service_count, '—')}</Text>
            <Text>إجمالي العمولة: {money(summary?.commission_amount ?? summary?.month_commission ?? 0)}</Text>
          </View>
        </MadarSurface>
      </MadarSection>

      <MadarSection title="السجل اليومي">
        <ResourceList
          data={history}
          loading={loading}
          refreshing={loading}
          error={null}
          onRefresh={() => void load()}
          emptyTitle="لا سجل عمولات"
          keyExtractor={(item, i) => String(item.date ?? i)}
          renderItem={({ item }) => (
            <DenseRow
              primary={asText(item.date, '—')}
              secondary={`خدمات: ${item.daily_services ?? item.service_count ?? '—'}`}
              meta={money(item.daily_commission ?? 0)}
            />
          )}
        />
      </MadarSection>
    </ListScreenLayout>
  );
}
