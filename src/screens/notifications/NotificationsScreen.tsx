import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { notificationsAPI } from '@/api/notifications';
import { emitDomainInvalidation } from '@/services/cache/domainInvalidation';
import { ListScreenLayout } from '@/components/layout';
import { AppText as Text } from '@/components/ui/AppText';
import { ResourceList } from '@/components/lists';
import { useToast } from '@/components/feedback';
import { useListResource } from '@/hooks/useListResource';
import { useColors } from '@/hooks/useColors';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { flexRow, textStart } from '@/constants/layout';
import { dateText } from '@/utils/format';
import { normalizeApiError } from '@/utils/errors';

type FilterTab = 'all' | 'unread' | 'inventory' | 'other';

type NotificationVisual = {
  icon: keyof typeof MaterialIcons.glyphMap;
  categoryLabel: string;
  tint: string;
  bg: string;
  bucket: 'inventory' | 'other';
};

function classifyNotification(item: Record<string, unknown>, c: ReturnType<typeof useColors>): NotificationVisual {
  const raw = `${String(item.type ?? '')} ${String(item.title ?? '')} ${String(item.message ?? item.body ?? '')}`.toLowerCase();
  if (raw.includes('مخزون') || raw.includes('stock') || raw.includes('inventory') || raw.includes('expiry') || raw.includes('صلاحية')) {
    return {
      icon: 'inventory-2',
      categoryLabel: 'المخزون',
      tint: c.brandAccent,
      bg: c.accentSoft,
      bucket: 'inventory',
    };
  }
  if (raw.includes('عميل') || raw.includes('customer')) {
    return {
      icon: 'person-add-alt-1',
      categoryLabel: 'العملاء',
      tint: c.info,
      bg: c.softInfo,
      bucket: 'other',
    };
  }
  if (raw.includes('مبيعات') || raw.includes('فاتورة') || raw.includes('طلب') || raw.includes('sale') || raw.includes('order')) {
    return {
      icon: 'receipt-long',
      categoryLabel: 'المبيعات',
      tint: c.success,
      bg: c.softSuccess,
      bucket: 'other',
    };
  }
  if (raw.includes('خزنة') || raw.includes('وردية') || raw.includes('shift') || raw.includes('vault')) {
    return {
      icon: 'account-balance-wallet',
      categoryLabel: 'المالية',
      tint: c.primary,
      bg: c.softPrimary,
      bucket: 'other',
    };
  }
  return {
    icon: 'notifications-none',
    categoryLabel: 'تنبيه',
    tint: c.signatureNavy,
    bg: c.surfaceMuted,
    bucket: 'other',
  };
}

export function NotificationsScreen() {
  const c = useColors();
  const toast = useToast();
  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const params = useMemo(() => ({ per_page: 30 }), []);
  const { items, loading, refreshing, error, refresh, loadMore } = useListResource<Record<string, unknown>>(
    notificationsAPI.getAll,
    params,
  );

  const unreadCount = useMemo(() => items.filter((item) => !item.read_at).length, [items]);
  const inventoryCount = useMemo(
    () => items.filter((item) => classifyNotification(item, c).bucket === 'inventory').length,
    [items, c],
  );
  const otherCount = items.length - inventoryCount;

  const filteredItems = useMemo(() => {
    if (activeTab === 'unread') return items.filter((item) => !item.read_at);
    if (activeTab === 'inventory') return items.filter((item) => classifyNotification(item, c).bucket === 'inventory');
    if (activeTab === 'other') return items.filter((item) => classifyNotification(item, c).bucket === 'other');
    return items;
  }, [items, activeTab, c]);

  const markAll = useCallback(async () => {
    if (busyAction) return;
    setBusyAction('markAll');
    try {
      await notificationsAPI.markAllAsRead();
      emitDomainInvalidation('notifications');
      await refresh();
      toast.success('تم تعليم كل الإشعارات كمقروءة');
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setBusyAction(null);
    }
  }, [busyAction, refresh, toast]);

  const clearAll = useCallback(async () => {
    if (busyAction) return;
    setBusyAction('clearAll');
    try {
      await notificationsAPI.clearAll();
      emitDomainInvalidation('notifications');
      await refresh();
      toast.success('تم مسح كل الإشعارات');
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setBusyAction(null);
    }
  }, [busyAction, refresh, toast]);

  const handleMarkOne = useCallback(
    async (item: Record<string, unknown>) => {
      if (!item.id || item.read_at || busyAction) return;
      try {
        await notificationsAPI.markAsRead(Number(item.id));
        emitDomainInvalidation('notifications');
        await refresh();
      } catch (err) {
        toast.error(normalizeApiError(err).message);
      }
    },
    [busyAction, refresh, toast],
  );

  const handleDeleteOne = useCallback(
    async (item: Record<string, unknown>) => {
      if (!item.id || busyAction) return;
      setBusyAction(`del-${item.id}`);
      try {
        await notificationsAPI.delete(Number(item.id));
        emitDomainInvalidation('notifications');
        await refresh();
      } catch (err) {
        toast.error(normalizeApiError(err).message);
      } finally {
        setBusyAction(null);
      }
    },
    [busyAction, refresh, toast],
  );

  const tabs: { key: FilterTab; label: string; count: number }[] = [
    { key: 'all', label: 'الكل', count: items.length },
    { key: 'unread', label: 'غير مقروء', count: unreadCount },
    { key: 'inventory', label: 'المخزون', count: inventoryCount },
    { key: 'other', label: 'العملاء والنظام', count: otherCount },
  ];

  const topSummaryAndFilters = (
    <View style={styles.headerStack}>
      {/* Editorial Summary + Bulk Actions Bar */}
      <View
        style={[
          styles.summaryCard,
          {
            backgroundColor: c.signatureNavy,
            borderColor: c.elevatedNavy,
          },
        ]}
      >
        <View style={styles.summaryTopRow}>
          <View style={styles.summaryTitleCol}>
            <View style={styles.summaryBadgeRow}>
              <View style={[styles.unreadPill, { backgroundColor: unreadCount > 0 ? c.brandAccent : c.success }]}>
                <Text style={[styles.unreadPillText, { color: '#FFFFFF' }]}>
                  {unreadCount > 0 ? `${unreadCount} غير مقروء` : 'الكل مقروء'}
                </Text>
              </View>
              <Text style={[styles.totalMeta, { color: c.iceSilver }]}>
                {`إجمالي ${items.length} تنبيه`}
              </Text>
            </View>
            <Text style={[styles.summarySubtext, { color: c.iceSilver }]}>
              اضغط على أي تنبيه لتعليمه كمقروء فوراً
            </Text>
          </View>

          <View style={styles.bulkActionsRow}>
            <Pressable
              onPress={markAll}
              disabled={busyAction !== null || unreadCount === 0}
              style={({ pressed }) => [
                styles.bulkBtn,
                {
                  backgroundColor: c.elevatedNavy,
                  borderColor: 'rgba(255,255,255,0.16)',
                  opacity: busyAction !== null || unreadCount === 0 ? 0.5 : pressed ? 0.8 : 1,
                },
              ]}
            >
              <MaterialIcons name="done-all" size={15} color="#FFFFFF" />
              <Text style={styles.bulkBtnText}>قراءة الكل</Text>
            </Pressable>

            <Pressable
              onPress={clearAll}
              disabled={busyAction !== null || items.length === 0}
              style={({ pressed }) => [
                styles.bulkBtn,
                {
                  backgroundColor: 'rgba(239, 68, 68, 0.16)',
                  borderColor: 'rgba(239, 68, 68, 0.35)',
                  opacity: busyAction !== null || items.length === 0 ? 0.5 : pressed ? 0.8 : 1,
                },
              ]}
            >
              <MaterialIcons name="delete-sweep" size={15} color="#FCA5A5" />
              <Text style={[styles.bulkBtnText, { color: '#FECACA' }]}>مسح الكل</Text>
            </Pressable>
          </View>
        </View>
      </View>

      {/* Segmented Filter Tabs */}
      <View style={styles.tabsRow}>
        {tabs.map((tab) => {
          const active = activeTab === tab.key;
          return (
            <Pressable
              key={tab.key}
              onPress={() => setActiveTab(tab.key)}
              style={({ pressed }) => [
                styles.tabPill,
                {
                  backgroundColor: active ? c.brandAccent : c.surface,
                  borderColor: active ? c.brandAccent : c.border,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              <Text
                style={[
                  styles.tabLabel,
                  { color: active ? '#FFFFFF' : c.text },
                ]}
              >
                {tab.label}
              </Text>
              <View
                style={[
                  styles.tabCountBadge,
                  { backgroundColor: active ? 'rgba(255,255,255,0.22)' : c.surfaceMuted },
                ]}
              >
                <Text
                  style={[
                    styles.tabCountText,
                    { color: active ? '#FFFFFF' : c.textMuted },
                  ]}
                >
                  {tab.count}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );

  return (
    <ListScreenLayout
      title="الإشعارات"
      subtitle="مركز التنبيهات والتحديثات"
      onRefresh={refresh}
      refreshing={refreshing}
    >
      <View style={styles.topSection}>{topSummaryAndFilters}</View>
      <ResourceList
        data={filteredItems}
        loading={loading}
        refreshing={refreshing}
        error={error}
        onRefresh={refresh}
        onEndReached={loadMore}
        emptyTitle={activeTab === 'unread' ? 'لا توجد إشعارات غير مقروءة' : 'لا توجد إشعارات'}
        keyExtractor={(item, index) => String(item.id ?? index)}
        renderItem={({ item }) => {
          const isUnread = !item.read_at;
          const visual = classifyNotification(item, c);
          const title = String(item.title ?? item.message ?? 'إشعار');
          const body = String(item.message ?? item.body ?? '');
          const showBody = body !== '' && body !== title;

          return (
            <Pressable
              onPress={() => void handleMarkOne(item)}
              style={({ pressed }) => [
                styles.card,
                {
                  backgroundColor: isUnread ? c.surface : c.surfaceElement,
                  borderColor: isUnread ? c.borderStrong : c.border,
                  borderStartWidth: isUnread ? 3.5 : 1,
                  borderStartColor: isUnread ? c.brandAccent : c.border,
                  opacity: pressed ? 0.92 : isUnread ? 1 : 0.82,
                },
              ]}
            >
              <View style={styles.cardRow}>
                {/* Semantic Icon Avatar */}
                <View style={[styles.avatar, { backgroundColor: visual.bg }]}>
                  <MaterialIcons name={visual.icon} size={20} color={visual.tint} />
                </View>

                {/* Main Content */}
                <View style={styles.cardBody}>
                  <View style={styles.cardTopMeta}>
                    <View style={[styles.catChip, { backgroundColor: visual.bg }]}>
                      <Text style={[styles.catChipText, { color: visual.tint }]}>
                        {visual.categoryLabel}
                      </Text>
                    </View>
                    <Text style={[styles.timestamp, { color: c.textMuted }]} numberOfLines={1}>
                      {dateText(String(item.created_at ?? ''))}
                    </Text>
                  </View>

                  <Text
                    style={[
                      styles.cardTitle,
                      {
                        color: c.text,
                        fontFamily: isUnread ? fonts.bold : fonts.medium,
                      },
                    ]}
                    numberOfLines={1}
                  >
                    {title}
                  </Text>

                  {showBody ? (
                    <Text style={[styles.cardDesc, { color: c.textMuted }]} numberOfLines={2}>
                      {body}
                    </Text>
                  ) : null}
                </View>

                {/* Unread Indicator + Delete Action */}
                <View style={styles.cardEndActions}>
                  {isUnread ? (
                    <View style={[styles.unreadDot, { backgroundColor: c.brandAccent }]} />
                  ) : (
                    <MaterialIcons name="check-circle-outline" size={16} color={c.textMuted} />
                  )}
                  <Pressable
                    onPress={() => void handleDeleteOne(item)}
                    hitSlop={8}
                    accessibilityLabel="حذف الإشعار"
                    style={({ pressed }) => [
                      styles.deleteIconBtn,
                      {
                        backgroundColor: pressed ? c.softDanger : 'transparent',
                      },
                    ]}
                  >
                    <MaterialIcons name="delete-outline" size={18} color={c.textMuted} />
                  </Pressable>
                </View>
              </View>
            </Pressable>
          );
        }}
      />
    </ListScreenLayout>
  );
}

const styles = StyleSheet.create({
  topSection: {
    width: '100%',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
  headerStack: {
    width: '100%',
    gap: spacing.sm,
  },
  summaryCard: {
    width: '100%',
    borderRadius: radius.lg,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 4,
  },
  summaryTopRow: {
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  summaryTitleCol: {
    gap: 4,
    flexShrink: 1,
  },
  summaryBadgeRow: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.sm,
  },
  unreadPill: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: radius.pill,
  },
  unreadPillText: {
    fontFamily: fonts.bold,
    fontSize: 12,
    lineHeight: 16,
  },
  totalMeta: {
    fontFamily: fonts.medium,
    fontSize: 12,
  },
  summarySubtext: {
    fontFamily: fonts.regular,
    fontSize: 11.5,
    ...textStart,
  },
  bulkActionsRow: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.xs + 2,
  },
  bulkBtn: {
    ...flexRow,
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  bulkBtnText: {
    fontFamily: fonts.bold,
    fontSize: 12,
    color: '#FFFFFF',
  },
  tabsRow: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.xs + 2,
  },
  tabPill: {
    ...flexRow,
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  tabLabel: {
    fontFamily: fonts.bold,
    fontSize: 12.5,
  },
  tabCountBadge: {
    minWidth: 20,
    height: 18,
    paddingHorizontal: 5,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabCountText: {
    fontFamily: fonts.bold,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  card: {
    borderRadius: radius.lg,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 4,
    marginBottom: spacing.xs + 2,
  },
  cardRow: {
    ...flexRow,
    alignItems: 'flex-start',
    gap: spacing.sm + 2,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    marginTop: 2,
  },
  cardBody: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  cardTopMeta: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.xs + 2,
    marginBottom: 1,
  },
  catChip: {
    paddingHorizontal: 7,
    paddingVertical: 1.5,
    borderRadius: radius.sm,
  },
  catChipText: {
    fontFamily: fonts.bold,
    fontSize: 10.5,
  },
  timestamp: {
    fontFamily: fonts.regular,
    fontSize: 11,
    flexShrink: 1,
  },
  cardTitle: {
    fontSize: 14,
    lineHeight: 20,
    ...textStart,
  },
  cardDesc: {
    fontFamily: fonts.regular,
    fontSize: 12.5,
    lineHeight: 18,
    ...textStart,
  },
  cardEndActions: {
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingTop: 2,
  },
  unreadDot: {
    width: 9,
    height: 9,
    borderRadius: radius.pill,
  },
  deleteIconBtn: {
    width: 28,
    height: 28,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
