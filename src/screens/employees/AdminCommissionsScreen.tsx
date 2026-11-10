import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { ListScreenLayout } from '@/components/layout';
import { AppBanner } from '@/components/feedback';
import { AppInput, AppText as Text } from '@/components/ui';
import { DenseRow, MadarSection, MadarSurface } from '@/components/madar';
import { ResourceList } from '@/components/lists';
import { commissionsAPI } from '@/api/commissions';
import { usePermissions } from '@/hooks/usePermissions';
import { extractArray, extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { asText, money } from '@/utils/format';
import { spacing } from '@/constants/spacing';

function currentMonth(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function AdminCommissionsScreen({ navigation }: { navigation: any }) {
  const { can } = usePermissions();
  const allowed = can('view_reports');
  const [month, setMonth] = useState(currentMonth());
  const [monthRows, setMonthRows] = useState<Record<string, unknown>[]>([]);
  const [todayRows, setTodayRows] = useState<Record<string, unknown>[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!allowed) return;
    setLoading(true);
    setError(null);
    try {
      const [monthRes, todayRes] = await Promise.all([
        commissionsAPI.getMonthly(month),
        commissionsAPI.getCurrentDay(),
      ]);
      const monthData = extractData<Record<string, unknown>>(monthRes as never) ?? (monthRes as { data?: unknown });
      const todayData = extractData<Record<string, unknown>>(todayRes as never) ?? (todayRes as { data?: unknown });
      setMonthRows(
        extractArray<Record<string, unknown>>({ data: (monthData as { data?: unknown })?.data ?? monthData }),
      );
      setTodayRows(
        extractArray<Record<string, unknown>>({ data: (todayData as { data?: unknown })?.data ?? todayData }),
      );
    } catch (err) {
      setError(normalizeApiError(err).message);
      setMonthRows([]);
      setTodayRows([]);
    } finally {
      setLoading(false);
    }
  }, [allowed, month]);

  useEffect(() => {
    void load();
  }, [load]);

  const monthTotal = useMemo(
    () => monthRows.reduce((sum, row) => sum + Number(row.commission_amount ?? 0), 0),
    [monthRows],
  );

  if (!allowed) {
    return (
      <ListScreenLayout title="عمولات الإدارة" onBack={navigation.goBack}>
        <AppBanner tone="warning" message="تتطلب هذه الشاشة صلاحية view_reports." />
      </ListScreenLayout>
    );
  }

  return (
    <ListScreenLayout
      title="عمولات الإدارة"
      subtitle="ملخص عمولات الموظفين"
      onBack={navigation.goBack}
      onRefresh={() => void load()}
      refreshing={loading}
      hero={{
        eyebrow: 'الموظفون',
        title: 'عمولات الإدارة',
        stats: [
          { label: 'الشهر', value: month },
          { label: 'إجمالي العمولات', value: money(monthTotal) },
          { label: 'اليوم', value: String(todayRows.length) },
        ],
        compact: true,
      }}
    >
      {error ? <AppBanner tone="danger" message={error} /> : null}
      <View style={{ marginBottom: spacing.md }}>
        <AppInput label="الشهر (YYYY-MM)" value={month} onChangeText={setMonth} autoCapitalize="none" />
      </View>

      <MadarSection title="عمولات اليوم">
        <ResourceList
          data={todayRows}
          loading={loading}
          refreshing={loading}
          error={null}
          onRefresh={() => void load()}
          emptyTitle="لا عمولات اليوم"
          keyExtractor={(item, i) => String(item.employee_id ?? item.employee_name ?? i)}
          renderItem={({ item }) => (
            <DenseRow
              primary={asText(item.employee_name, 'موظف')}
              secondary={`خدمات: ${item.today_services ?? item.service_count ?? '—'}`}
              meta={money(item.today_commission ?? item.commission_amount ?? 0)}
            />
          )}
        />
      </MadarSection>

      <MadarSection title={`عمولات الشهر ${month}`}>
        <MadarSurface>
          <ResourceList
            data={monthRows}
            loading={loading}
            refreshing={loading}
            error={null}
            onRefresh={() => void load()}
            emptyTitle="لا عمولات للشهر"
            keyExtractor={(item, i) => String(item.employee_id ?? item.employee_name ?? i)}
            renderItem={({ item }) => (
              <DenseRow
                primary={asText(item.employee_name, 'موظف')}
                secondary={`خدمات: ${item.total_services ?? item.service_count ?? '—'} · نسبة: ${item.commission_rate ?? '—'}`}
                meta={money(item.commission_amount ?? 0)}
              />
            )}
          />
        </MadarSurface>
      </MadarSection>
    </ListScreenLayout>
  );
}
