import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { ListScreenLayout } from '@/components/layout';
import { AppBanner } from '@/components/feedback';
import { AppBadge, AppButton, AppText as Text } from '@/components/ui';
import { MadarSection, MadarSurface } from '@/components/madar';
import {
  intelligenceAPI,
  type IntelligenceOverviewData,
  type IntelligencePeriod,
} from '@/api/intelligence';
import { useBranchStore } from '@/store/branchStore';
import { useAuthStore } from '@/store/authStore';
import { usePermissions } from '@/hooks/usePermissions';
import { useColors } from '@/hooks/useColors';
import { normalizeApiError } from '@/utils/errors';
import { money } from '@/utils/format';
import { flexRow } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { fonts } from '@/constants/fonts';

const PERIODS: { id: IntelligencePeriod; label: string }[] = [
  { id: 'TODAY', label: 'اليوم' },
  { id: 'YESTERDAY', label: 'أمس' },
  { id: 'THIS_WEEK', label: 'هذا الأسبوع' },
  { id: 'THIS_MONTH', label: 'هذا الشهر' },
  { id: 'LAST_30_DAYS', label: 'آخر 30 يوم' },
];

const METRIC_LABELS: Record<string, string> = {
  NET_SALES: 'صافي المبيعات',
  GROSS_SALES: 'إجمالي المبيعات',
  ORDER_COUNT: 'عدد الطلبات',
  AVERAGE_TICKET: 'متوسط الفاتورة',
  REFUND_AMOUNT: 'المرتجعات',
  DISCOUNT_AMOUNT: 'الخصومات',
};

function formatMetric(key: string, value: number | null | undefined, format?: string) {
  if (value == null || !Number.isFinite(Number(value))) return '—';
  if (format === 'count' || key === 'ORDER_COUNT') {
    return Number(value).toLocaleString('ar-EG-u-nu-latn');
  }
  return money(value);
}

export function IntelligenceScreen({ navigation }: { navigation: any }) {
  const c = useColors();
  const { can, hasFeature } = usePermissions();
  const viewMode = useBranchStore((s) => s.viewMode);
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const user = useAuthStore((s) => s.user);
  const allowed = can('view_reports');

  const [period, setPeriod] = useState<IntelligencePeriod>('TODAY');
  const [data, setData] = useState<IntelligenceOverviewData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!allowed) return;
    setLoading(true);
    setError(null);
    try {
      const scope = viewMode === 'global' ? 'GLOBAL' : 'SINGLE';
      const overview = await intelligenceAPI.overview({
        scope,
        period,
        ...(scope === 'SINGLE' && activeBranch?.id ? { branch_id: activeBranch.id } : {}),
      });
      setData(overview);
    } catch (err) {
      setError(normalizeApiError(err).message);
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [allowed, period, viewMode, activeBranch?.id]);

  useEffect(() => {
    void load();
  }, [load]);

  const metrics = data?.sections?.financial_core?.payload?.metrics ?? {};
  const attentionItems =
    data?.sections?.attention?.payload?.items ??
    data?.insights ??
    [];
  const pace = data?.sections?.sales_pace?.payload?.metrics?.SALES_PACE;
  const canTargets = can('view_reports') && hasFeature('intelligence_targets');

  const styles = useMemo(
    () =>
      StyleSheet.create({
        chips: { ...flexRow, flexWrap: 'wrap', gap: spacing.sm },
        chip: {
          borderWidth: 1,
          borderColor: c.border,
          borderRadius: radius.lg,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.sm,
          backgroundColor: c.surface,
        },
        chipActive: { borderColor: c.accent, backgroundColor: c.accentSoft },
        metricGrid: { ...flexRow, flexWrap: 'wrap', gap: spacing.md },
        metricCard: {
          width: '47%',
          borderRadius: radius.xl,
          borderWidth: 1,
          borderColor: c.border,
          backgroundColor: c.surface,
          padding: spacing.md,
          gap: spacing.xs,
        },
        metricValue: { fontFamily: fonts.bold, fontSize: 18, color: c.text, textAlign: 'left' },
        metricLabel: { color: c.textMuted, fontSize: 13, textAlign: 'left' },
        item: {
          borderWidth: 1,
          borderColor: c.border,
          borderRadius: radius.lg,
          padding: spacing.md,
          gap: spacing.xs,
          backgroundColor: c.surface,
        },
      }),
    [c],
  );

  if (!allowed) {
    return (
      <ListScreenLayout title="الذكاء التشغيلي" subtitle="نظرة تنفيذية من الخادم">
        <AppBanner tone="warning" message="تتطلب هذه الشاشة صلاحية view_reports." />
      </ListScreenLayout>
    );
  }

  return (
    <ListScreenLayout
      title="الذكاء التشغيلي"
      subtitle={activeBranch?.name ? `فرع: ${activeBranch.name}` : viewMode === 'global' ? 'عرض عام' : 'اختر فرعاً'}
      onRefresh={() => void load()}
      refreshing={loading}
      hero={{
        eyebrow: 'Intelligence',
        title: 'الذكاء التشغيلي',
        subtitle: 'أرقام معتمدة من الخادم فقط — بدون معادلات مالية على الجهاز',
        stats: [
          { label: 'صافي المبيعات', value: formatMetric('NET_SALES', metrics.NET_SALES?.value, metrics.NET_SALES?.format) },
          { label: 'الطلبات', value: formatMetric('ORDER_COUNT', metrics.ORDER_COUNT?.value, 'count') },
          { label: 'تنبيهات', value: String(attentionItems.length) },
        ],
        actions: canTargets ? (
          <AppButton title="الأهداف" variant="secondary" onPress={() => navigation.navigate('IntelligenceTargets')} />
        ) : undefined,
        compact: true,
      }}
    >
      <ScrollView contentContainerStyle={{ gap: spacing.lg, paddingHorizontal: spacing.lg, paddingTop: spacing.xs, paddingBottom: spacing.xxl }}>
        <View style={styles.chips}>
          {PERIODS.map((item) => (
            <Pressable
              key={item.id}
              onPress={() => setPeriod(item.id)}
              style={[styles.chip, period === item.id && styles.chipActive]}
            >
              <Text style={{ color: period === item.id ? c.accent : c.text }}>{item.label}</Text>
            </Pressable>
          ))}
        </View>

        {error ? <AppBanner tone="danger" message={error} /> : null}

        <MadarSection title="المؤشرات المالية">
          <View style={styles.metricGrid}>
            {Object.keys(METRIC_LABELS).map((key) => {
              const metric = metrics[key];
              return (
                <View key={key} style={styles.metricCard}>
                  <Text style={styles.metricLabel}>{METRIC_LABELS[key]}</Text>
                  <Text style={styles.metricValue}>{formatMetric(key, metric?.value, metric?.format)}</Text>
                  {metric?.comparison?.percent_delta != null ? (
                    <Text style={{ color: c.textMuted, fontSize: 12 }}>
                      Δ {Number(metric.comparison.percent_delta).toFixed(1)}%
                    </Text>
                  ) : null}
                </View>
              );
            })}
          </View>
          {data?.sections?.financial_core?.state && data.sections.financial_core.state !== 'READY' ? (
            <Text style={{ color: c.textMuted, marginTop: spacing.sm }}>
              حالة القسم: {data.sections.financial_core.state}
              {data.sections.financial_core.error_code ? ` · ${data.sections.financial_core.error_code}` : ''}
            </Text>
          ) : null}
        </MadarSection>

        {pace ? (
          <MadarSection title="وتيرة المبيعات">
            <MadarSurface>
              <Text style={{ color: c.text }}>
                الفعلي: {pace.actual == null ? '—' : money(pace.actual)} · المتوقع:{' '}
                {pace.expected == null ? '—' : money(pace.expected)}
              </Text>
              <Text style={{ color: c.textMuted, marginTop: spacing.xs }}>
                التصنيف: {pace.classification ?? pace.state ?? '—'}
              </Text>
            </MadarSurface>
          </MadarSection>
        ) : null}

        <MadarSection title="يحتاج متابعة">
          {attentionItems.length === 0 ? (
            <MadarSurface>
              <Text style={{ color: c.textMuted }}>لا توجد تنبيهات حالياً.</Text>
            </MadarSurface>
          ) : (
            <View style={{ gap: spacing.sm }}>
              {attentionItems.slice(0, 12).map((item, index) => (
                <View key={`${item.key}-${index}`} style={styles.item}>
                  <View style={{ ...flexRow, justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={{ color: c.text, fontFamily: fonts.bold }}>{item.key}</Text>
                    <AppBadge
                      label={String(item.severity ?? item.classification ?? item.status ?? '—')}
                      tone={item.severity === 'critical' || item.severity === 'high' ? 'danger' : 'warning'}
                    />
                  </View>
                  {item.category ? <Text style={{ color: c.textMuted }}>{item.category}</Text> : null}
                </View>
              ))}
            </View>
          )}
        </MadarSection>

        <MadarSection title="توصيات">
          {((data?.sections?.recommendations?.payload?.items ?? []) as Array<Record<string, unknown>>).length === 0 ? (
            <MadarSurface>
              <Text style={{ color: c.textMuted }}>
                {data?.sections?.recommendations?.state
                  ? `حالة التوصيات: ${data.sections.recommendations.state}`
                  : 'لا توصيات جاهزة في هذه الفترة.'}
              </Text>
            </MadarSurface>
          ) : (
            <View style={{ gap: spacing.sm }}>
              {(data?.sections?.recommendations?.payload?.items ?? []).slice(0, 10).map((item, index) => (
                <View key={String(item.id ?? item.title ?? index)} style={styles.item}>
                  <Text style={{ color: c.text, fontFamily: fonts.bold }}>{String(item.title ?? item.id ?? 'توصية')}</Text>
                  {item.summary ? <Text style={{ color: c.textMuted }}>{String(item.summary)}</Text> : null}
                  <AppBadge label={String(item.priority ?? item.status ?? '—')} tone="info" />
                </View>
              ))}
            </View>
          )}
        </MadarSection>

        <Text style={{ color: c.textMuted, fontSize: 12 }}>
          المستخدم: {user?.name ?? '—'} · المصدر: /intelligence/overview
        </Text>
      </ScrollView>
    </ListScreenLayout>
  );
}
