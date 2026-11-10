import React, { useMemo, useState } from 'react';
import { Alert, View } from 'react-native';
import { ListScreenLayout } from '@/components/layout';
import { AppBanner } from '@/components/feedback';
import { AppBadge, AppButton, AppInput, AppSelect } from '@/components/ui';
import { DenseRow } from '@/components/madar';
import { ResourceList } from '@/components/lists';
import { clientDiagnosticsAPI, type ClientDiagnosticRow } from '@/api/clientDiagnostics';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useListResource } from '@/hooks/useListResource';
import { usePermissions } from '@/hooks/usePermissions';
import { asText, dateText } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import { spacing } from '@/constants/spacing';

export function ClientDiagnosticsScreen({ navigation }: { navigation: any }) {
  const { can } = usePermissions();
  const allowed = can('view_activity_logs');
  const [search, setSearch] = useState('');
  const [severity, setSeverity] = useState('');
  const [code, setCode] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const debounced = useDebouncedValue(search);

  const params = useMemo(
    () => ({
      per_page: 40,
      ...(debounced ? { search: debounced } : {}),
      ...(severity ? { severity } : {}),
      ...(code ? { code } : {}),
    }),
    [code, debounced, severity],
  );

  const [summary, setSummary] = useState<{ total?: number; critical?: number; affected_devices?: number } | null>(null);

  const { items, loading, refreshing, error, refresh, loadMore } = useListResource<ClientDiagnosticRow>(
    async (p) => {
      const res = await clientDiagnosticsAPI.list(p);
      setSummary(res.summary ?? null);
      return {
        status: res.status,
        data: res.data,
        meta: {
          current_page: res.pagination?.current_page,
          last_page: res.pagination?.last_page,
          total: res.pagination?.total,
        },
      } as never;
    },
    params,
  );

  const purgeUnimportant = () => {
    Alert.alert('حذف غير المهم', 'سيتم حذف التشخيصات غير الحرجة حسب فلتر الخادم. هل تريد المتابعة؟', [
      { text: 'إلغاء', style: 'cancel' },
      {
        text: 'حذف',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            try {
              await clientDiagnosticsAPI.purge({ mode: 'unimportant', confirm: true });
              await refresh();
            } catch (err) {
              setActionError(normalizeApiError(err).message);
            }
          })();
        },
      },
    ]);
  };

  if (!allowed) {
    return (
      <ListScreenLayout title="تشخيصات العملاء" onBack={navigation.goBack}>
        <AppBanner tone="warning" message="تتطلب هذه الشاشة صلاحية view_activity_logs." />
      </ListScreenLayout>
    );
  }

  return (
    <ListScreenLayout
      title="تشخيصات العملاء"
      subtitle="أخطاء وأجهزة نقطة البيع"
      onBack={navigation.goBack}
      searchValue={search}
      onSearchChange={setSearch}
      onRefresh={refresh}
      refreshing={refreshing}
      filters={
        <View style={{ gap: spacing.sm }}>
          <AppSelect
            label="الخطورة"
            value={severity || null}
            onChange={(v) => setSeverity(v ?? '')}
            options={[
              { label: 'الكل', value: '' },
              { label: 'حرج', value: 'critical' },
              { label: 'خطأ', value: 'error' },
              { label: 'تحذير', value: 'warning' },
              { label: 'معلومة', value: 'info' },
            ]}
          />
          <AppInput label="الكود" value={code} onChangeText={setCode} autoCapitalize="none" />
          <AppButton title="حذف غير المهم" variant="secondary" onPress={purgeUnimportant} />
        </View>
      }
      hero={{
        eyebrow: 'النظام',
        title: 'تشخيصات العملاء',
        stats: [
          { label: 'الإجمالي', value: String(summary?.total ?? items.length) },
          { label: 'حرج', value: String(summary?.critical ?? '—') },
          { label: 'أجهزة', value: String(summary?.affected_devices ?? '—') },
        ],
        compact: true,
      }}
    >
      {actionError ? <AppBanner tone="danger" message={actionError} /> : null}
      <ResourceList
        data={items}
        loading={loading}
        refreshing={refreshing}
        error={error}
        onRefresh={refresh}
        onEndReached={loadMore}
        emptyTitle="لا تشخيصات"
        keyExtractor={(item, i) => String(item.id ?? i)}
        renderItem={({ item }) => (
          <DenseRow
            primary={asText(item.code ?? item.message, 'تشخيص')}
            secondary={`${asText(item.device_name ?? item.device_id, 'جهاز')} · ${dateText(asText(item.created_at, ''))}`}
            status={
              <AppBadge
                label={String(item.severity ?? '—')}
                tone={item.severity === 'critical' ? 'danger' : item.severity === 'error' ? 'warning' : 'info'}
              />
            }
            onPress={() => navigation.navigate('ClientDiagnosticDetail', { id: String(item.id) })}
          />
        )}
      />
    </ListScreenLayout>
  );
}
