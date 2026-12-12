import React, { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import { activityLogsAPI } from '@/api/activityLogs';
import { AppScreen, ModuleHeader } from '@/components/layout';
import { AppBadge, AppIcon } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { MadarSection, MadarSurface } from '@/components/madar';
import { AppErrorState, AppLoadingState } from '@/components/feedback';
import { extractData } from '@/utils/data';
import { dateText } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { flexRow, textLtr, textStart } from '@/constants/layout';
import { useColors } from '@/hooks/useColors';
import { activityActionLabel, activityLogDescription, activityModelLabel } from './ActivityLogsScreen';

function PayloadRows({ data, isWide }: { data: unknown; isWide: boolean }) {
  const c = useColors();
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return (
      <MadarSurface>
        <Text translate={false} style={[styles.codeText, { color: c.textMuted }]}>
          {JSON.stringify(data, null, 2)}
        </Text>
      </MadarSurface>
    );
  }
  const entries = Object.entries(data as Record<string, unknown>);
  if (entries.length === 0) return null;

  return (
    <MadarSurface>
      <View style={styles.tileGrid}>
        {entries.map(([key, val]) => {
          const isComplex = val !== null && typeof val === 'object';
          const formatted =
            val === null || val === undefined
              ? '—'
              : typeof val === 'boolean'
                ? val
                  ? 'نعم'
                  : 'لا'
                : isComplex
                  ? JSON.stringify(val)
                  : String(val);
          return (
            <View
              key={key}
              style={[
                styles.metaTile,
                isComplex || !isWide ? styles.tileFull : styles.tileHalf,
                { backgroundColor: c.surfaceMuted, borderColor: c.borderSubtle },
              ]}
            >
              <Text translate={false} style={[styles.tileLabel, { color: c.textMuted }]} numberOfLines={1}>
                {`\u2066${key}\u2069`}
              </Text>
              <Text
                translate={false}
                style={[
                  styles.tileValue,
                  isComplex ? styles.codeText : null,
                  { color: c.text },
                ]}
              >
                {formatted}
              </Text>
            </View>
          );
        })}
      </View>
    </MadarSurface>
  );
}

export function ActivityLogDetailScreen({ route, navigation }: { route: any; navigation: any }) {
  const id = Number(route.params?.id);
  const c = useColors();
  const { width } = useWindowDimensions();
  const isWide = width >= 680;
  const { t, i18n } = useTranslation();
  const [log, setLog] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void activityLogsAPI
      .getById(id)
      .then((res) => {
        setLog(extractData(res) as Record<string, unknown> | null);
        setError(null);
      })
      .catch((err) => setError(normalizeApiError(err).message))
      .finally(() => setLoading(false));
  }, [id]);

  const act = log ? activityActionLabel(String(log.action ?? ''), t, i18n) : '—';
  const mod = log ? activityModelLabel(String(log.model_type ?? ''), t, i18n) : '—';
  const desc = log ? activityLogDescription(log, t, i18n) : '—';
  const userName = log ? String((log.user as Record<string, unknown>)?.name ?? log.user_name ?? 'النظام') : '—';
  const timestamp = log ? dateText(String(log.created_at ?? '')) : '—';
  const targetLabel =
    log && mod ? `${mod}${log.model_id != null ? ` \u2066#${String(log.model_id)}\u2069` : ''}` : '—';

  return (
    <AppScreen title={`تفاصيل النشاط \u2066#${id}\u2069`} noHeader>
      <ModuleHeader
        eyebrow="سجل النشاط والرقابة"
        title={`تفاصيل النشاط \u2066#${id}\u2069`}
        subtitle={`${timestamp} · \u2068${userName}\u2069`}
        onBack={navigation.canGoBack?.() !== false ? navigation.goBack : undefined}
        compact
      />

      {loading ? <AppLoadingState /> : null}
      {error ? <AppErrorState message={error} onRetry={navigation.goBack} /> : null}

      {log ? (
        <ScrollView contentContainerStyle={{ gap: spacing.lg, paddingBottom: spacing.xxl }} showsVerticalScrollIndicator={false}>
          <MadarSurface style={styles.heroCard}>
            <View style={styles.heroRow}>
              <View style={[styles.heroIconWell, { backgroundColor: c.softPrimary, borderColor: c.softPrimaryBorder }]}>
                <AppIcon name="verified-user" size={20} color={c.accent} weight="duotone" />
              </View>
              <View style={styles.heroCopy}>
                <Text style={[styles.heroTitle, { color: c.text }]}>{desc}</Text>
                <Text style={[styles.heroSub, { color: c.textMuted }]}>
                  {`المستخدم: \u2068${userName}\u2069 · ${timestamp}`}
                </Text>
              </View>
              <AppBadge label={act || 'حدث'} tone="info" dot />
            </View>
          </MadarSurface>

          <MadarSection title="بيانات السجل">
            <MadarSurface>
              <View style={styles.tileGrid}>
                <View style={[styles.metaTile, isWide ? styles.tileThird : styles.tileFull, { backgroundColor: c.surfaceMuted, borderColor: c.borderSubtle }]}>
                  <Text style={[styles.tileLabel, { color: c.textMuted }]}>الإجراء</Text>
                  <Text style={[styles.tileValue, { color: c.text }]}>{act || '—'}</Text>
                </View>
                <View style={[styles.metaTile, isWide ? styles.tileThird : styles.tileFull, { backgroundColor: c.surfaceMuted, borderColor: c.borderSubtle }]}>
                  <Text style={[styles.tileLabel, { color: c.textMuted }]}>النموذج المستهدف</Text>
                  <Text style={[styles.tileValue, { color: c.text }]}>{targetLabel}</Text>
                </View>
                <View style={[styles.metaTile, isWide ? styles.tileThird : styles.tileFull, { backgroundColor: c.surfaceMuted, borderColor: c.borderSubtle }]}>
                  <Text style={[styles.tileLabel, { color: c.textMuted }]}>المستخدم</Text>
                  <Text style={[styles.tileValue, { color: c.text }]}>{`\u2068${userName}\u2069`}</Text>
                </View>
                <View style={[styles.metaTile, isWide ? styles.tileHalf : styles.tileFull, { backgroundColor: c.surfaceMuted, borderColor: c.borderSubtle }]}>
                  <Text style={[styles.tileLabel, { color: c.textMuted }]}>التاريخ والوقت</Text>
                  <Text style={[styles.tileValue, { color: c.text }]}>{timestamp}</Text>
                </View>
                {log.ip_address ? (
                  <View style={[styles.metaTile, isWide ? styles.tileHalf : styles.tileFull, { backgroundColor: c.surfaceMuted, borderColor: c.borderSubtle }]}>
                    <Text style={[styles.tileLabel, { color: c.textMuted }]}>عنوان الشبكة (IP)</Text>
                    <Text translate={false} style={[styles.tileValue, { color: c.text }]}>
                      {`\u2066${String(log.ip_address)}\u2069`}
                    </Text>
                  </View>
                ) : null}
                <View style={[styles.metaTile, styles.tileFull, { backgroundColor: c.surfaceMuted, borderColor: c.borderSubtle }]}>
                  <Text style={[styles.tileLabel, { color: c.textMuted }]}>الوصف</Text>
                  <Text style={[styles.tileValue, { color: c.text }]}>{desc}</Text>
                </View>
                {log.user_agent ? (
                  <View style={[styles.metaTile, styles.tileFull, { backgroundColor: c.surfaceMuted, borderColor: c.borderSubtle }]}>
                    <Text style={[styles.tileLabel, { color: c.textMuted }]}>المتصفح / الجهاز</Text>
                    <Text translate={false} style={[styles.codeText, { color: c.textSecondary }]}>
                      {`\u2066${String(log.user_agent)}\u2069`}
                    </Text>
                  </View>
                ) : null}
              </View>
            </MadarSurface>
          </MadarSection>

          {log.old_values ? (
            <MadarSection title="القيم السابقة">
              <PayloadRows data={log.old_values} isWide={isWide} />
            </MadarSection>
          ) : null}

          {log.new_values || log.properties ? (
            <MadarSection title="القيم الجديدة / البيانات الموثقة">
              <PayloadRows data={log.new_values ?? log.properties} isWide={isWide} />
            </MadarSection>
          ) : null}
        </ScrollView>
      ) : null}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  heroCard: {
    padding: spacing.lg,
  },
  heroRow: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.md,
  },
  heroIconWell: {
    width: 42,
    height: 42,
    borderRadius: radius.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  heroCopy: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  heroTitle: {
    ...textStart,
    fontSize: typography.cardTitle,
    fontFamily: fonts.bold,
  },
  heroSub: {
    ...textStart,
    fontSize: typography.caption,
    fontFamily: fonts.medium,
  },
  tileGrid: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.sm + 2,
  },
  metaTile: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.control,
    borderWidth: 1,
    gap: 4,
  },
  tileThird: {
    width: '32%',
    minWidth: 180,
    flexGrow: 1,
  },
  tileHalf: {
    width: '48.5%',
    minWidth: 220,
    flexGrow: 1,
  },
  tileFull: {
    width: '100%',
  },
  tileLabel: {
    ...textStart,
    fontSize: typography.caption,
    fontFamily: fonts.medium,
  },
  tileValue: {
    ...textStart,
    fontSize: typography.small,
    fontFamily: fonts.bold,
  },
  codeText: {
    ...textLtr,
    fontFamily: fonts.medium,
    fontSize: typography.caption,
    borderRadius: radius.control,
  },
});
