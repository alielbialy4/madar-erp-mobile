import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { posRegistersAPI, type RegisterReconciliationAdjustment } from '@/api/posRegisters';
import { ListScreenLayout } from '@/components/layout';
import { AppBanner, useToast } from '@/components/feedback';
import { AppBadge } from '@/components/ui/AppBadge';
import { AppButton, AppInput, AppText as Text } from '@/components/ui';
import { MadarSection } from '@/components/madar';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { normalizeApiError } from '@/utils/errors';
import { money, numberText } from '@/utils/format';
import { hasPermission } from '@/utils/permissions';
import { flexRow } from '@/constants/layout';
import { spacing } from '@/constants/spacing';

function reviewStatusLabel(status?: string | null): string {
  switch (status) {
    case 'open':
    case 'pending':
      return 'قيد المراجعة';
    case 'resolved':
    case 'reviewed':
      return 'تمت المراجعة';
    default:
      return status || 'قيد المراجعة';
  }
}

function directionLabel(direction?: string | null): string {
  if (direction === 'in' || direction === 'credit') return 'وارد (+)';
  if (direction === 'out' || direction === 'debit') return 'صادر (−)';
  return direction || '';
}

export function RegisterReconciliationScreen({ navigation }: { navigation: any }) {
  const toast = useToast();
  const user = useAuthStore((state) => state.user);
  const activeBranch = useBranchStore((state) => state.activeBranch);
  const viewMode = useBranchStore((state) => state.viewMode);
  const isGlobalView = viewMode === 'global' || !activeBranch?.id;
  const canView = hasPermission(user, [
    'view_register_session_reconciliation',
    'access_admin_routes',
  ]);
  const canResolve = hasPermission(user, [
    'force_close_register_session',
    'view_register_session_reconciliation',
    'access_admin_routes',
  ]);

  const [items, setItems] = useState<RegisterReconciliationAdjustment[]>([]);
  const [openCount, setOpenCount] = useState(0);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [resolvingId, setResolvingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!canView || isGlobalView || !activeBranch?.id) return;
    setLoading(true);
    try {
      const data = await posRegistersAPI.listReconciliationAdjustments('open', undefined, activeBranch.id);
      setItems(data.items ?? []);
      setOpenCount(data.open_count ?? 0);
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [activeBranch?.id, canView, isGlobalView, toast]);

  useEffect(() => {
    void load();
  }, [load]);

  const resolve = async (item: RegisterReconciliationAdjustment) => {
    const trimmedNote = (notes[item.id] ?? '').trim();
    if (trimmedNote.length < 3) {
      toast.error('أدخل ملاحظة المراجعة (3 أحرف على الأقل)');
      return;
    }
    setResolvingId(item.id);
    try {
      await posRegistersAPI.resolveReconciliationAdjustment(item.id, trimmedNote, activeBranch?.id);
      toast.success('تمت مراجعة التسوية');
      await load();
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setResolvingId(null);
    }
  };

  if (!canView) {
    return (
      <ListScreenLayout title="مركز مراجعة التسويات" subtitle="مراجعة فروقات المزامنة المتأخرة" onBack={navigation.goBack}>
        <AppBanner tone="warning" message="تتطلب هذه الشاشة صلاحية متابعة جلسات الأدراج." />
      </ListScreenLayout>
    );
  }

  if (isGlobalView) {
    return (
      <ListScreenLayout title="مركز مراجعة التسويات" subtitle="مراجعة فروقات المزامنة المتأخرة" onBack={navigation.goBack}>
        <AppBanner tone="info" message="اختر فرعاً محدداً من مبدّل الفروع لعرض واعتماد تسويات جلسات الأدراج." />
      </ListScreenLayout>
    );
  }

  return (
    <ListScreenLayout
      title="مركز مراجعة التسويات"
      subtitle="فروقات المزامنة المتأخرة تُضاف للجلسة دون إعادة كتابة لحظة الإغلاق"
      onBack={navigation.goBack}
      onRefresh={() => void load()}
      refreshing={loading}
      hero={{
        eyebrow: 'الورديات',
        title: 'مراجعة الفروقات',
        subtitle: `${numberText(openCount)} تسوية مفتوحة`,
        compact: true,
      }}
    >
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.xxl }} showsVerticalScrollIndicator={false}>
        {!loading && items.length === 0 ? (
          <AppBanner tone="success" message="لا توجد تسويات مزامنة متأخرة بحاجة لمراجعة." />
        ) : null}

        {items.map((item) => {
          const shortage = Number(item.shortage ?? 0);
          const overage = Number(item.overage ?? 0);
          return (
            <MadarSection
              key={item.id}
              title={item.register?.code ? `درج ${item.register.code}` : 'درج'}
              action={<AppBadge label={reviewStatusLabel(item.review_status)} tone="warning" />}
            >
              <View style={{ gap: spacing.sm }}>
                <Text>
                  {item.cashier?.name ? `${item.cashier.name} · ` : ''}
                  {directionLabel(item.direction)} {money(item.amount)}
                  {item.reason ? ` — ${item.reason}` : ''}
                </Text>
                <View style={styles.metaRow}>
                  {item.expected_cash != null ? <AppBadge label={`متوقع ${money(item.expected_cash)}`} tone="neutral" /> : null}
                  {item.counted_cash != null ? <AppBadge label={`معدود ${money(item.counted_cash)}`} tone="neutral" /> : null}
                  {shortage > 0 ? <AppBadge label={`عجز ${money(shortage)}`} tone="danger" /> : null}
                  {overage > 0 ? <AppBadge label={`زيادة ${money(overage)}`} tone="warning" /> : null}
                </View>
                <AppButton
                  title="عرض الجلسة"
                  variant="outline"
                  onPress={() => navigation.navigate('RegisterSessionDetail', { id: item.register_session_id })}
                />
                <AppInput
                  label="ملاحظة المراجعة"
                  value={notes[item.id] ?? ''}
                  onChangeText={(v) => setNotes((prev) => ({ ...prev, [item.id]: v }))}
                  placeholder="سبب القرار أو ملاحظة"
                  multiline
                />
                {canResolve ? (
                  <AppButton
                    title="اعتماد المراجعة"
                    onPress={() => void resolve(item)}
                    loading={resolvingId === item.id}
                    disabled={(resolvingId !== null && resolvingId !== item.id) || (notes[item.id] ?? '').trim().length < 3}
                  />
                ) : null}
              </View>
            </MadarSection>
          );
        })}
      </ScrollView>
    </ListScreenLayout>
  );
}

const styles = StyleSheet.create({
  metaRow: { ...flexRow, flexWrap: 'wrap', gap: spacing.xs },
});
