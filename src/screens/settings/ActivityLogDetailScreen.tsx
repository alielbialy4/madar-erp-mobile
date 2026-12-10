import React, { useEffect, useState } from 'react';
import { ScrollView } from 'react-native';
import { useTranslation } from 'react-i18next';
import { activityLogsAPI } from '@/api/activityLogs';
import { AppScreen } from '@/components/layout';
import { AppText as Text } from '@/components/ui/AppText';
import { DenseRow, MadarSection, MadarSurface } from '@/components/madar';
import { AppErrorState, AppLoadingState } from '@/components/feedback';
import { extractData } from '@/utils/data';
import { dateText } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import { spacing } from '@/constants/spacing';
import { textLtr } from '@/constants/layout';
import { useColors } from '@/hooks/useColors';
import { activityActionLabel, activityLogDescription, activityModelLabel } from './ActivityLogsScreen';

export function ActivityLogDetailScreen({ route, navigation }: { route: any; navigation: any }) {
  const id = Number(route.params?.id);
  const c = useColors();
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

  return (
    <AppScreen title={`تفاصيل النشاط #${id}`} onBack={navigation.goBack}>
      {loading ? <AppLoadingState /> : null}
      {error ? <AppErrorState message={error} onRetry={navigation.goBack} /> : null}
      {log ? (
        <ScrollView contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.xxl }}>
          <MadarSection title="تفاصيل الحدث">
            <MadarSurface padded={false}>
              <DenseRow primary="الإجراء" secondary={act || '—'} showDivider />
              <DenseRow
                primary="النموذج"
                secondary={
                  mod ? `${mod}${log.model_id != null ? ` #${String(log.model_id)}` : ''}` : '—'
                }
                showDivider
              />
              <DenseRow
                primary="المستخدم"
                secondary={String((log.user as Record<string, unknown>)?.name ?? log.user_name ?? '—')}
                showDivider
              />
              <DenseRow primary="التاريخ" secondary={dateText(String(log.created_at ?? ''))} showDivider />
              <DenseRow primary="الوصف" secondary={desc} showDivider={Boolean(log.ip_address || log.user_agent)} />
              {log.ip_address ? (
                <DenseRow primary="عنوان IP" secondary={String(log.ip_address)} showDivider={Boolean(log.user_agent)} />
              ) : null}
              {log.user_agent ? (
                <DenseRow primary="المتصفح / الجهاز" secondary={String(log.user_agent)} showDivider={false} />
              ) : null}
            </MadarSurface>
          </MadarSection>

          {log.old_values ? (
            <MadarSection title="القيم السابقة">
              <MadarSurface>
                <Text style={{ ...textLtr, color: c.textMuted, fontFamily: 'monospace', fontSize: 12 }}>
                  {JSON.stringify(log.old_values, null, 2)}
                </Text>
              </MadarSurface>
            </MadarSection>
          ) : null}

          {log.new_values || log.properties ? (
            <MadarSection title="القيم الجديدة / البيانات">
              <MadarSurface>
                <Text style={{ ...textLtr, color: c.textMuted, fontFamily: 'monospace', fontSize: 12 }}>
                  {JSON.stringify(log.new_values ?? log.properties, null, 2)}
                </Text>
              </MadarSurface>
            </MadarSection>
          ) : null}
        </ScrollView>
      ) : null}
    </AppScreen>
  );
}
