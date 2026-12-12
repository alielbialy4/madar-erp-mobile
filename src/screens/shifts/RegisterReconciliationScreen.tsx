import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { posRegistersAPI, type RegisterReconciliationAdjustment } from '@/api/posRegisters';
import { ListScreenLayout } from '@/components/layout';
import { AppBanner, AppEmptyState, useToast } from '@/components/feedback';
import { AppBadge } from '@/components/ui/AppBadge';
import { AppButton, AppIcon, AppInput, AppText as Text } from '@/components/ui';
import { FinancialValue, MadarSurface, MetricBlock } from '@/components/madar';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { useColors } from '@/hooks/useColors';
import { normalizeApiError } from '@/utils/errors';
import { numberText } from '@/utils/format';
import { hasPermission } from '@/utils/permissions';
import { flexRow, textStart } from '@/constants/layout';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';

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
  const c = useColors();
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
        eyebrow: activeBranch?.name ?? 'الورديات',
        title: 'مراجعة الفروقات',
        subtitle: `${numberText(openCount)} تسوية مفتوحة بانتظار الاعتماد`,
        stats: [
          { label: 'تسويات مفتوحة', value: numberText(openCount), tone: openCount > 0 ? 'warning' : 'success' },
        ],
        actions: (
          <AppButton
            title="لوحة الأدراج"
            variant="secondary"
            size="sm"
            leftIcon="point-of-sale"
            onPress={() => navigation.navigate('RegisterManagerDashboard')}
          />
        ),
        compact: true,
      }}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {!loading && items.length === 0 ? (
          <View style={{ gap: spacing.md }}>
            <AppBanner tone="success" message="لا توجد تسويات مزامنة متأخرة بحاجة لمراجعة." />
            <MadarSurface>
              <AppEmptyState
                icon="fact-check"
                title="سجل الأدراج مطابق"
                message="لا توجد فروقات مزامنة متأخرة معلقة على جلسات هذا الفرع."
              />
            </MadarSurface>
          </View>
        ) : null}

        {items.map((item) => {
          const shortage = Number(item.shortage ?? 0);
          const overage = Number(item.overage ?? 0);
          const isCredit = item.direction === 'in' || item.direction === 'credit';
          return (
            <MadarSurface key={item.id} style={{ gap: spacing.md }}>
              <View style={styles.cardHeader}>
                <View style={styles.headerLeft}>
                  <View
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: radius.md,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: shortage > 0 ? c.softDanger : c.softWarning,
                      borderWidth: StyleSheet.hairlineWidth,
                      borderColor: shortage > 0 ? c.softDangerBorder : c.softWarningBorder,
                    }}
                  >
                    <AppIcon name="fact-check" size={20} color={shortage > 0 ? c.danger : c.warning} />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={[styles.cardTitle, { color: c.text }]}>
                      {item.register?.code ? `درج \u2066${item.register.code}\u2069` : 'درج نقطة بيع'}
                    </Text>
                    <Text style={[styles.cardSubtitle, { color: c.textMuted }]}>
                      {[
                        item.cashier?.name ? `الكاشير: ${item.cashier.name}` : null,
                        directionLabel(item.direction),
                        item.reason || null,
                      ].filter(Boolean).join('\u200F · \u200F')}
                    </Text>
                  </View>
                </View>
                <View style={{ alignItems: 'flex-end', gap: spacing.xs }}>
                  <FinancialValue amount={item.amount} currency="ج.م" level="inline" tone={isCredit ? 'positive' : 'negative'} />
                  <AppBadge label={reviewStatusLabel(item.review_status)} tone="warning" />
                </View>
              </View>

              <View style={styles.kpiRow}>
                {item.expected_cash != null ? (
                  <MetricBlock label="المتوقع" value={Number(item.expected_cash)} currency="ج.م" level="C" style={styles.kpiTile} />
                ) : null}
                {item.counted_cash != null ? (
                  <MetricBlock label="المعدود" value={Number(item.counted_cash)} currency="ج.م" level="C" style={styles.kpiTile} />
                ) : null}
                {shortage > 0 ? (
                  <MetricBlock label="العجز" value={shortage} currency="ج.م" level="C" tone="negative" style={styles.kpiTile} />
                ) : null}
                {overage > 0 ? (
                  <MetricBlock label="الزيادة" value={overage} currency="ج.م" level="C" tone="warning" style={styles.kpiTile} />
                ) : null}
              </View>

              <AppInput
                label="ملاحظة المراجعة *"
                value={notes[item.id] ?? ''}
                onChangeText={(v) => setNotes((prev) => ({ ...prev, [item.id]: v }))}
                placeholder="اكتب سبب القرار أو ملاحظة المراجعة (3 أحرف على الأقل)"
                multiline
              />

              <View style={styles.actionRow}>
                <AppButton
                  title="عرض الجلسة"
                  variant="secondary"
                  size="sm"
                  leftIcon="open-in-new"
                  onPress={() => navigation.navigate('RegisterSessionDetail', { id: item.register_session_id })}
                />
                {canResolve ? (
                  <AppButton
                    title="اعتماد المراجعة"
                    size="sm"
                    leftIcon="check-circle"
                    onPress={() => void resolve(item)}
                    loading={resolvingId === item.id}
                    disabled={(resolvingId !== null && resolvingId !== item.id) || (notes[item.id] ?? '').trim().length < 3}
                  />
                ) : null}
              </View>
            </MadarSurface>
          );
        })}
      </ScrollView>
    </ListScreenLayout>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    maxWidth: 1120,
    width: '100%',
    alignSelf: 'center',
    gap: spacing.md,
    paddingBottom: spacing.xxl,
  },
  cardHeader: {
    ...flexRow,
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  headerLeft: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.sm,
    flex: 1,
  },
  cardTitle: {
    ...textStart,
    fontFamily: fonts.bold,
    fontWeight: '700',
    fontSize: typography.entityTitle,
  },
  cardSubtitle: {
    ...textStart,
    fontFamily: fonts.regular,
    fontSize: typography.small,
  },
  kpiRow: { ...flexRow, flexWrap: 'wrap', gap: spacing.sm },
  kpiTile: { flex: 1, minWidth: 145 },
  actionRow: { ...flexRow, flexWrap: 'wrap', justifyContent: 'flex-end', gap: spacing.sm },
});
