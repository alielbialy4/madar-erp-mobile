import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { orderingAPI, type StaffOrderingRequest } from '@/api/ordering';
import { AppScreen } from '@/components/layout';
import { AppBadge, AppButton, AppRefreshControl } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { MadarSurface } from '@/components/madar';
import { AppEmptyState, AppErrorState, AppLoadingState, useOptionalToast } from '@/components/feedback';
import { useColors } from '@/hooks/useColors';
import { useAuthStore } from '@/store/authStore';
import { spacing } from '@/constants/spacing';
import type { MoreStackParamList } from '@/types/navigation';
import { normalizeApiError } from '@/utils/errors';
import { hasPermission } from '@/utils/permissions';

type Nav = NativeStackNavigationProp<MoreStackParamList, 'OrderingIncoming'>;

const STATUS_TABS = [
  { key: 'submitted', label: 'قيد الانتظار' },
  { key: 'seen', label: 'تمت المشاهدة' },
  { key: 'accepted', label: 'مقبولة' },
  { key: 'rejected', label: 'مرفوضة' },
  { key: 'all', label: 'الكل' },
] as const;

export function OrderingIncomingScreen({ navigation }: { navigation: Nav }) {
  const c = useColors();
  const toast = useOptionalToast();
  const user = useAuthStore((s) => s.user);
  const canAct = hasPermission(user, ['manage_ordering', 'process_sales', 'manage_dining']);

  const [statusFilter, setStatusFilter] = useState<string>('submitted');
  const [items, setItems] = useState<StaffOrderingRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const hasItemsRef = useRef(false);
  hasItemsRef.current = items.length > 0;

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const res = await orderingAPI.listRequests(
        statusFilter === 'all' ? undefined : { status: statusFilter },
      );
      setItems(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      const msg = normalizeApiError(err).message;
      if (hasItemsRef.current) {
        toast?.error(msg);
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [statusFilter, toast]);

  useEffect(() => {
    load(false);
  }, [load]);

  const handleAccept = useCallback(async (req: StaffOrderingRequest) => {
    setBusyId(req.id);
    setError(null);
    try {
      await orderingAPI.accept(req.id, Number(req.quoted_total ?? 0));
      await load(true);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setBusyId(null);
    }
  }, [load]);

  const handleReject = useCallback(async (req: StaffOrderingRequest) => {
    setBusyId(req.id);
    setError(null);
    try {
      await orderingAPI.reject(req.id, 'رفض من نقطة البيع');
      await load(true);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setBusyId(null);
    }
  }, [load]);

  return (
    <AppScreen
      title="طلبات القائمة الرقمية (QR)"
      subtitle="استقبال وقبول طلبات الطاولات والطلبات الخارجية."
      scroll={false}
      onBack={navigation.goBack}
    >
      <View style={styles.tabs}>
        {STATUS_TABS.map((tab) => {
          const active = tab.key === statusFilter;
          return (
            <Pressable
              key={tab.key}
              onPress={() => setStatusFilter(tab.key)}
              style={[
                styles.tab,
                {
                  backgroundColor: active ? c.primary : c.surface,
                  borderColor: active ? c.primary : c.border,
                },
              ]}
            >
              <Text style={{ color: active ? '#FFFFFF' : c.text, fontWeight: '600', fontSize: 13 }}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {loading && items.length === 0 ? (
        <AppLoadingState message="جاري تحميل الطلبات الواردة..." />
      ) : error && items.length === 0 ? (
        <AppErrorState message={error} onRetry={() => load(false)} />
      ) : items.length === 0 ? (
        <AppEmptyState
          title="لا توجد طلبات واردة"
          message="ستظهر طلبات العملاء عبر رمز QR هنا فور إرسالها."
        />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => String(item.id)}
          refreshControl={<AppRefreshControl refreshing={refreshing} onRefresh={() => load(true)} />}
          contentContainerStyle={{ gap: spacing.sm, paddingBottom: spacing.xl }}
          renderItem={({ item }) => (
            <MadarSurface style={styles.card}>
              <View style={styles.cardHeader}>
                <Text style={[styles.title, { color: c.text }]}>
                  {item.request_number || `#${item.id}`}
                  {item.dining_table?.name || item.dining_table?.table_number
                    ? ` · طاولة ${item.dining_table?.name || item.dining_table?.table_number}`
                    : ''}
                </Text>
                <AppBadge label={item.status} />
              </View>
              <Text style={{ color: c.textMuted, fontSize: 13 }}>
                {item.customer_name || 'عميل طاولة'} · الإجمالي: {Number(item.quoted_total ?? 0).toFixed(2)}
              </Text>
              {canAct && (item.status === 'submitted' || item.status === 'seen') ? (
                <View style={styles.actions}>
                  <AppButton
                    title="قبول وتحويل للفاتورة"
                    onPress={() => handleAccept(item)}
                    loading={busyId === item.id}
                    style={{ flex: 1 }}
                  />
                  <AppButton
                    title="رفض"
                    variant="danger"
                    onPress={() => handleReject(item)}
                    loading={busyId === item.id}
                  />
                </View>
              ) : null}
            </MadarSurface>
          )}
        />
      )}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', gap: spacing.xs, marginBottom: spacing.md, flexWrap: 'wrap' },
  tab: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: 10,
    borderWidth: 1,
  },
  card: { padding: spacing.md, gap: spacing.sm },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 15, fontWeight: '700' },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
});
