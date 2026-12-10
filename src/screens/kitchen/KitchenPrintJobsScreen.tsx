import React, { useCallback, useMemo, useState } from 'react';
import { View } from 'react-native';
import { kitchenPrintJobsAPI } from '@/api/kitchenPrintJobs';
import { ListScreenLayout } from '@/components/layout';
import { ConfirmDialog, useToast } from '@/components/feedback';
import { AppBadge, AppButton, AppSelect } from '@/components/ui';
import { DenseRow } from '@/components/madar';
import { ResourceList } from '@/components/lists';
import { useListResource } from '@/hooks/useListResource';
import { asText, dateText } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import { flexRow } from '@/constants/layout';
import { spacing } from '@/constants/spacing';
import type { ApiEnvelope, ListParams } from '@/types/api';

function printJobStatusLabel(status?: string | null): string {
  switch (status) {
    case 'printed':
      return 'مطبوع';
    case 'failed':
      return 'فشل';
    case 'pending':
      return 'معلق';
    default:
      return status || 'معلق';
  }
}

export function KitchenPrintJobsScreen({ navigation }: { navigation: any }) {
  const toast = useToast();
  const [status, setStatus] = useState('');
  const [retryId, setRetryId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);

  const params = useMemo(() => ({ per_page: 50, ...(status ? { status } : {}) }), [status]);

  const loader = useCallback(
    (p: ListParams) =>
      kitchenPrintJobsAPI.list(p as Parameters<typeof kitchenPrintJobsAPI.list>[0]) as Promise<
        ApiEnvelope<Record<string, unknown>[]>
      >,
    [],
  );

  const { items, loading, refreshing, error, refresh, loadMore } = useListResource(loader, params);

  const retryJob = async () => {
    if (!retryId) return;
    setBusy(true);
    try {
      await kitchenPrintJobsAPI.retry(retryId);
      toast.success('تمت إعادة إرسال مهمة الطباعة');
      await refresh();
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setBusy(false);
      setRetryId(null);
    }
  };

  const handleBulkRetry = async () => {
    setBulkBusy(true);
    try {
      await kitchenPrintJobsAPI.retryFailedBulk();
      toast.success('تمت إعادة محاولة المهام الفاشلة');
      await refresh();
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setBulkBusy(false);
    }
  };

  return (
    <ListScreenLayout
      title="طابور طباعة المطبخ"
      subtitle="متابعة تذاكر المطبخ وإعادة إرسال المهام المتعثرة"
      noHeader
      onBack={navigation.goBack}
      onRefresh={refresh}
      refreshing={refreshing}
      filters={
        <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.sm, alignItems: 'flex-end' }}>
          <View style={{ minWidth: 160 }}>
            <AppSelect
              label="الحالة"
              value={status || null}
              onChange={(v) => setStatus(v ?? '')}
              options={[
                { label: 'كل الحالات', value: '' },
                { label: 'معلق', value: 'pending' },
                { label: 'فشل', value: 'failed' },
                { label: 'مطبوع', value: 'printed' },
              ]}
            />
          </View>
          <AppButton
            title="إعادة محاولة المهام الفاشلة"
            variant="secondary"
            size="sm"
            loading={bulkBusy}
            onPress={() => void handleBulkRetry()}
          />
        </View>
      }
      hero={{
        eyebrow: 'المطبخ',
        title: 'طابور طباعة المطبخ',
        subtitle: 'معاينة التذاكر المرتبطة بالطلبات وإعادة محاولة الطباعة عند التعثر',
        compact: true,
        stats: [{ label: 'المهام', value: items.length }],
      }}
    >
      <ResourceList
        data={items}
        loading={loading}
        refreshing={refreshing}
        error={error}
        onRefresh={refresh}
        onEndReached={loadMore}
        emptyTitle="لا توجد مهام طباعة"
        keyExtractor={(row, i) => String(row.id ?? i)}
        renderItem={({ item, index }) => {
          const st = String(item.status ?? 'pending');
          const saleId = item.sale_id ? Number(item.sale_id) : null;
          return (
            <DenseRow
              primary={asText(item.printer_name, 'طابعة المطبخ')}
              secondary={[
                asText((item.kitchen_station as Record<string, unknown>)?.name, 'المحطة العامة'),
                dateText(asText(item.created_at, '')),
                saleId ? `فاتورة #${saleId}` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
              meta={asText(item.last_error, '') || undefined}
              status={
                <AppBadge
                  label={printJobStatusLabel(st)}
                  tone={st === 'failed' ? 'danger' : st === 'printed' ? 'success' : 'warning'}
                />
              }
              trailing={
                st === 'failed' ? (
                  <AppButton
                    title="إعادة"
                    size="sm"
                    variant="outline"
                    onPress={() => setRetryId(String(item.id))}
                  />
                ) : undefined
              }
              onPress={
                saleId ? () => navigation.navigate('KitchenTicketPreview', { id: saleId }) : undefined
              }
              showDivider={index < items.length - 1}
            />
          );
        }}
      />
      <ConfirmDialog
        visible={retryId !== null}
        title="إعادة محاولة الطباعة"
        message="إعادة إرسال مهمة الطباعة الفاشلة؟"
        confirmLabel="إعادة"
        onConfirm={() => void retryJob()}
        onCancel={() => setRetryId(null)}
        loading={busy}
      />
    </ListScreenLayout>
  );
}
