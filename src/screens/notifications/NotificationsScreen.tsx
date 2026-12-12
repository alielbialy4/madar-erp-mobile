import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { notificationsAPI } from '@/api/notifications';
import { ListScreenLayout } from '@/components/layout';
import { AppBadge, AppButton, AppChip, AppIcon, AppText as Text } from '@/components/ui';
import { useToast } from '@/components/feedback';
import { ResourceList } from '@/components/lists';
import { useListResource } from '@/hooks/useListResource';
import { useColors } from '@/hooks/useColors';
import { elevation } from '@/constants/elevation';
import { fonts } from '@/constants/fonts';
import { flexRow, isRtl, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { dateText, numberText } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';
import { notificationActionToNav } from '@/navigation/notificationAction';

type FilterTab = 'all' | 'unread' | 'read';

function cleanFloatingNumbersInText(text: string): string {
  if (!text) return '';
  return text.replace(/\b(\d+)\.(\d{3,4})\b/g, (_full, intPart: string, fracPart: string) => {
    const num = Number(`${intPart}.${fracPart}`);
    if (!Number.isFinite(num)) return _full;
    return Number.isInteger(num) ? intPart : String(Number(num.toFixed(2)));
  });
}

function parseNotificationFields(item: Record<string, unknown>) {
  const payload =
    item.data && typeof item.data === 'object' && !Array.isArray(item.data)
      ? (item.data as Record<string, unknown>)
      : {};
  const rawTitle = String(
    item.title ?? payload.title ?? payload.subject ?? item.type ?? 'إشعار',
  ).trim();
  const rawBody = String(
    item.message ?? item.body ?? payload.message ?? payload.body ?? payload.description ?? '',
  ).trim();

  const title = cleanFloatingNumbersInText(rawTitle);
  const body = cleanFloatingNumbersInText(rawBody);
  const distinctBody = body && body !== title ? body : '';
  const combined = `${title} ${distinctBody}`.toLowerCase();

  let icon: 'warning' | 'receipt' | 'point-of-sale' | 'inventory-2' | 'notifications' = 'notifications';
  let tone: 'warning' | 'info' | 'success' | 'accent' = 'accent';

  if (
    combined.includes('مخزون') ||
    combined.includes('نفاد') ||
    combined.includes('stock') ||
    combined.includes('تنبيه')
  ) {
    icon = 'warning';
    tone = 'warning';
  } else if (
    combined.includes('بيع') ||
    combined.includes('فاتورة') ||
    combined.includes('sale') ||
    combined.includes('invoice')
  ) {
    icon = 'receipt';
    tone = 'info';
  } else if (
    combined.includes('وردية') ||
    combined.includes('صندوق') ||
    combined.includes('shift')
  ) {
    icon = 'point-of-sale';
    tone = 'success';
  }

  return { title, body: distinctBody, icon, tone };
}

export function NotificationsScreen({ navigation }: { navigation: any }) {
  const c = useColors();
  const toast = useToast();
  const { i18n } = useTranslation();
  const langPrefix = (i18n.resolvedLanguage ?? i18n.language ?? 'ar').slice(0, 2);
  const L = (ar: string, en: string, fr: string) =>
    langPrefix === 'fr' ? fr : langPrefix === 'en' ? en : ar;

  const [filter, setFilter] = useState<FilterTab>('all');
  const [markingAll, setMarkingAll] = useState(false);
  const params = useMemo(() => ({ per_page: 30 }), []);
  const { items, loading, refreshing, error, refresh, loadMore } =
    useListResource<Record<string, unknown>>(notificationsAPI.getAll, params);

  const unreadCount = useMemo(() => items.filter((item) => !item.read_at).length, [items]);
  const readCount = Math.max(items.length - unreadCount, 0);

  const filteredItems = useMemo(() => {
    if (filter === 'unread') return items.filter((i) => !i.read_at);
    if (filter === 'read') return items.filter((i) => Boolean(i.read_at));
    return items;
  }, [filter, items]);

  const markAll = async () => {
    if (unreadCount === 0 || markingAll) return;
    setMarkingAll(true);
    try {
      await notificationsAPI.markAllAsRead();
      await refresh();
      toast.success(
        L(
          'تم تعليم كل الإشعارات كمقروءة',
          'All notifications marked as read',
          'Toutes les notifications sont marquées comme lues',
        ),
      );
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setMarkingAll(false);
    }
  };

  const openAction = (actionUrl: unknown, branchId?: unknown) => {
    const action = notificationActionToNav(actionUrl, branchId);
    if (!action) return;

    if (action.kind === 'tab') {
      navigation.getParent()?.navigate(action.tab);
    } else if (action.kind === 'products') {
      navigation.getParent()?.navigate('ProductsTab', { screen: action.screen, params: action.params });
    } else {
      navigation.push(action.screen, action.params);
    }
  };

  const resolveToneColors = (tone: 'warning' | 'info' | 'success' | 'accent') => {
    if (tone === 'warning') return { bg: c.softWarning, border: c.softWarningBorder, fg: c.warning };
    if (tone === 'info') return { bg: c.softInfo, border: c.softInfoBorder, fg: c.info };
    if (tone === 'success') return { bg: c.softSuccess, border: c.softSuccessBorder, fg: c.success };
    return { bg: c.softPrimary, border: c.softPrimaryBorder, fg: c.accent };
  };

  return (
    <ListScreenLayout
      title={L('الإشعارات', 'Notifications', 'Notifications')}
      subtitle={L(
        'متابعة التنبيهات التشغيلية وحركات المبيعات والمخزون.',
        'Operational alerts, sales events, and stock warnings.',
        'Alertes opérationnelles, ventes et avertissements de stock.',
      )}
      onRefresh={refresh}
      refreshing={refreshing}
      hero={{
        eyebrow: L('مركز التنبيهات', 'Alert Center', 'Centre d’alertes'),
        title: L('الإشعارات', 'Notifications', 'Notifications'),
        subtitle: L(
          'متابعة التنبيهات التشغيلية وحركات المبيعات والمخزون.',
          'Operational alerts, sales events, and stock warnings.',
          'Alertes opérationnelles, ventes et avertissements de stock.',
        ),
        stats: [
          { label: L('الإجمالي', 'Total', 'Total'), value: numberText(items.length) },
          {
            label: L('غير مقروءة', 'Unread', 'Non lues'),
            value: numberText(unreadCount),
            tone: unreadCount > 0 ? 'warning' : 'success',
          },
          { label: L('مقروءة', 'Read', 'Lues'), value: numberText(readCount) },
        ],
        actions:
          unreadCount > 0 ? (
            <AppButton
              title={L('تعليم الكل كمقروء', 'Mark all read', 'Tout marquer comme lu')}
              variant="primary"
              size="sm"
              leftIcon="done-all"
              loading={markingAll}
              onPress={() => void markAll()}
            />
          ) : undefined,
        compact: true,
      }}
      filters={
        <View style={styles.filterRow}>
          <AppChip
            label={`${L('الكل', 'All', 'Toutes')} (${numberText(items.length)})`}
            active={filter === 'all'}
            onPress={() => setFilter('all')}
          />
          <AppChip
            label={`${L('غير مقروءة', 'Unread', 'Non lues')} (${numberText(unreadCount)})`}
            active={filter === 'unread'}
            onPress={() => setFilter('unread')}
          />
          <AppChip
            label={`${L('مقروءة', 'Read', 'Lues')} (${numberText(readCount)})`}
            active={filter === 'read'}
            onPress={() => setFilter('read')}
          />
        </View>
      }
    >
      <ResourceList
        data={filteredItems}
        loading={loading}
        refreshing={refreshing}
        error={error}
        onRefresh={refresh}
        onEndReached={loadMore}
        emptyTitle={
          filter === 'unread'
            ? L('لا توجد إشعارات غير مقروءة', 'No unread notifications', 'Aucune notification non lue')
            : L('لا توجد إشعارات', 'No notifications', 'Aucune notification')
        }
        keyExtractor={(item, index) => String(item.id ?? index)}
        renderItem={({ item }) => {
          const isUnread = !item.read_at;
          const parsed = parseNotificationFields(item);
          const tc = resolveToneColors(parsed.tone);
          const created = item.created_at ? dateText(String(item.created_at)) : '';

          return (
            <Pressable
              onPress={() => {
                if (item.id && isUnread) {
                  notificationsAPI
                    .markAsRead(Number(item.id))
                    .then(refresh)
                    .catch(() => undefined);
                }
                openAction(item.action_url, item.branch_id);
              }}
              accessibilityRole="button"
              accessibilityLabel={parsed.title}
              style={({ pressed }) => [
                styles.card,
                {
                  backgroundColor: pressed ? c.surfaceMuted : c.surface,
                  borderColor: isUnread ? c.softPrimaryBorder : c.borderSubtle,
                },
                elevation(c, 'sm'),
              ]}
            >
              {isUnread ? (
                <View
                  style={[
                    styles.unreadBar,
                    isRtl ? { right: 0 } : { left: 0 },
                    { backgroundColor: c.accent },
                  ]}
                />
              ) : null}

              <View
                style={[
                  styles.iconWell,
                  { backgroundColor: tc.bg, borderColor: tc.border },
                ]}
              >
                <AppIcon name={parsed.icon} size={19} color={tc.fg} weight="duotone" />
              </View>

              <View style={styles.bodyCol}>
                <View style={styles.topLine}>
                  <Text
                    style={[
                      styles.titleText,
                      {
                        color: c.text,
                        fontFamily: isUnread ? fonts.extraBold : fonts.bold,
                      },
                    ]}
                    numberOfLines={1}
                  >
                    {parsed.title}
                  </Text>
                  <AppBadge
                    label={
                      isUnread
                        ? L('جديد', 'New', 'Nouveau')
                        : L('مقروء', 'Read', 'Lu')
                    }
                    tone={isUnread ? 'info' : 'neutral'}
                    solid={isUnread}
                  />
                </View>

                {parsed.body ? (
                  <Text style={[styles.messageText, { color: c.textSecondary }]} numberOfLines={2}>
                    {parsed.body}
                  </Text>
                ) : null}

                {created ? (
                  <View style={styles.metaLine}>
                    <AppIcon name="schedule" size={12} color={c.textCaption} />
                    <Text style={[styles.timeText, { color: c.textCaption }]}>{created}</Text>
                  </View>
                ) : null}
              </View>
            </Pressable>
          );
        }}
      />
    </ListScreenLayout>
  );
}

const styles = StyleSheet.create({
  filterRow: {
    ...flexRow,
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.xs + 2,
  },
  card: {
    ...flexRow,
    alignItems: 'flex-start',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md + 2,
    borderRadius: radius.xl,
    borderWidth: 1,
    marginBottom: spacing.sm,
    position: 'relative',
    overflow: 'hidden',
  },
  unreadBar: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 3.5,
  },
  iconWell: {
    width: 40,
    height: 40,
    borderRadius: radius.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    marginTop: 1,
  },
  bodyCol: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  topLine: {
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  titleText: {
    ...textStart,
    flex: 1,
    minWidth: 0,
    fontSize: typography.body,
    lineHeight: 20,
  },
  messageText: {
    ...textStart,
    fontSize: typography.small,
    fontFamily: fonts.regular,
    lineHeight: 19,
  },
  metaLine: {
    ...flexRow,
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  timeText: {
    ...textStart,
    fontSize: typography.tiny,
    fontFamily: fonts.medium,
  },
});
