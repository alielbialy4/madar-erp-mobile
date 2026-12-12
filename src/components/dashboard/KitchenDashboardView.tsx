import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppBadge, AppButton, AppIcon } from '@/components/ui';
import { MetricBlock } from '@/components/madar';
import { DashboardHero } from './DashboardHero';
import { DashboardScopePill } from './DashboardScopePill';
import { DashboardSection } from './DashboardSection';
import { createDashboardStyles } from './dashboardStyles';
import { kitchenAPI } from '@/api/kitchen';
import type { KitchenOrder } from '@/types/api';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { MainTabParamList } from '@/types/navigation';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { useColors } from '@/hooks/useColors';
import { elevation } from '@/constants/elevation';
import { fonts } from '@/constants/fonts';
import { flexRow, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { Text } from '@/components/ui/AppText';
import { extractArray } from '@/utils/data';
import { dateText, numberText } from '@/utils/format';
import { chevronForwardIcon } from '@/utils/rtl';

type Shell = {
  lastUpdatedLabel: string;
  isLoading?: boolean;
  onRefresh: () => void;
};

type Props = {
  shell: Shell;
  navigation: BottomTabNavigationProp<MainTabParamList>;
};

export function KitchenDashboardView({ shell, navigation }: Props) {
  const { i18n } = useTranslation();
  const c = useColors();
  const ds = useMemo(() => createDashboardStyles(c), [c]);
  const { width } = useWindowDimensions();
  const isWide = width >= 760;
  const user = useAuthStore((s) => s.user);
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const branchId = activeBranch?.id ?? null;

  const langPrefix = (i18n.resolvedLanguage ?? i18n.language ?? 'ar').slice(0, 2);
  const L = (ar: string, en: string, fr: string) =>
    langPrefix === 'fr' ? fr : langPrefix === 'en' ? en : ar;

  const [orders, setOrders] = useState<KitchenOrder[]>([]);
  const [loading, setLoading] = useState(false);

  const loadOrders = useCallback(async () => {
    if (!branchId) {
      setOrders([]);
      return;
    }
    setLoading(true);
    try {
      const res = await kitchenAPI.getOrders({ per_page: 24 });
      setOrders(extractArray<KitchenOrder>(res));
    } catch {
      setOrders([]);
    } finally {
      setLoading(false);
    }
  }, [branchId]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const stats = useMemo(() => {
    let pending = 0;
    let preparing = 0;
    let ready = 0;
    for (const ord of orders) {
      const st = String(ord.kitchen_status ?? ord.status ?? '').toLowerCase();
      if (st === 'pending' || st === 'new' || st === 'queued') pending += 1;
      else if (st === 'preparing' || st === 'in_progress') preparing += 1;
      else if (st === 'ready') ready += 1;
    }
    return {
      pending,
      preparing,
      ready,
      activeTotal: pending + preparing + ready,
    };
  }, [orders]);

  const activeTickets = useMemo(
    () =>
      orders
        .filter((o) => {
          const st = String(o.kitchen_status ?? o.status ?? '').toLowerCase();
          return st !== 'served' && st !== 'completed' && st !== 'cancelled';
        })
        .slice(0, 8),
    [orders],
  );

  const statusMeta = (raw?: string | null) => {
    const st = String(raw ?? '').toLowerCase();
    if (st === 'ready') {
      return { label: L('جاهز للتقديم', 'Ready', 'Prêt'), tone: 'success' as const };
    }
    if (st === 'preparing' || st === 'in_progress') {
      return { label: L('قيد التحضير', 'Preparing', 'En préparation'), tone: 'info' as const };
    }
    return { label: L('قيد الانتظار', 'Queued', 'En attente'), tone: 'warning' as const };
  };

  const handleRefresh = () => {
    shell.onRefresh();
    void loadOrders();
  };

  return (
    <View style={[ds.page, styles.fullWidth]}>
      <DashboardHero
        eyebrow={activeBranch?.name ?? L('شاشة المطبخ', 'Kitchen Operations', 'Opérations Cuisine')}
        title={
          user?.name
            ? `${L('لوحة المطبخ', 'Kitchen Display Home', 'Espace Cuisine')} · ${user.name}`
            : L('لوحة عمليات المطبخ (KDS)', 'Kitchen Operations (KDS)', 'Opérations Cuisine (KDS)')
        }
        subtitle={L(
          'متابعة التذاكر الواردة وتحديث حالات التحضير والتسليم ومحطات الطباعة لحظة بلحظة.',
          'Monitor incoming kitchen tickets, preparation progress, and station queues in real time.',
          'Suivez les bons de commande, la préparation et les postes de cuisine en direct.',
        )}
        scopeBadges={
          <>
            {activeBranch?.name ? (
              <DashboardScopePill variant="hero" label={activeBranch.name} dotColor={c.accent} />
            ) : null}
            <DashboardScopePill
              variant="hero"
              label={`${numberText(stats.activeTotal)} ${L('تذكرة نشطة', 'active tickets', 'bons actifs')}`}
              dotColor={stats.pending > 0 ? c.warning : c.success}
            />
          </>
        }
        lastUpdatedLabel={shell.lastUpdatedLabel}
        isLoading={loading || shell.isLoading}
        onRefresh={handleRefresh}
      />

      {/* Primary KDS Action Bar */}
      <View
        style={[
          styles.commandStrip,
          { backgroundColor: c.surface, borderColor: c.borderSubtle },
          elevation(c, 'sm'),
        ]}
      >
        <View style={styles.commandLead}>
          <View style={[styles.commandIcon, { backgroundColor: c.softWarning, borderColor: c.softWarningBorder }]}>
            <AppIcon name="soup-kitchen" size={22} color={c.warning} weight="duotone" />
          </View>
          <View style={styles.commandCopy}>
            <Text style={[styles.commandTitle, { color: c.text }]}>
              {L('شاشة التحضير الفورية (KDS)', 'Live Kitchen Display (KDS)', 'Écran Cuisine (KDS)')}
            </Text>
            <Text style={[styles.commandSubtitle, { color: c.textMuted }]}>
              {stats.pending > 0
                ? L(
                    `يوجد ${numberText(stats.pending)} تذكرة بانتظار بدء التحضير الآن.`,
                    `${numberText(stats.pending)} ticket(s) waiting to start preparation.`,
                    `${numberText(stats.pending)} bon(s) en attente de préparation.`,
                  )
                : L(
                    'افتح شاشة المطبخ الكاملة لمتابعة التذاكر الجديدة فور وصولها.',
                    'Open the full KDS board to process incoming tickets.',
                    'Ouvrez l’écran KDS complet pour traiter les nouveaux bons.',
                  )}
            </Text>
          </View>
        </View>

        <View style={styles.commandButtons}>
          <AppButton
            title={L('فتح شاشة المطبخ (KDS)', 'Open Kitchen KDS', 'Ouvrir l’écran KDS')}
            variant="primary"
            leftIcon="soup-kitchen"
            onPress={() => navigation.navigate('MoreTab', { screen: 'Kitchen' })}
          />
          <AppButton
            title={L('محطات المطبخ', 'Kitchen Stations', 'Postes cuisine')}
            variant="secondary"
            leftIcon="grid-view"
            onPress={() => navigation.navigate('MoreTab', { screen: 'KitchenStationsList' })}
          />
          <AppButton
            title={L('طوابير الطباعة', 'Print Queue', 'File d’impression')}
            variant="secondary"
            leftIcon="print"
            onPress={() => navigation.navigate('MoreTab', { screen: 'KitchenPrintJobs' })}
          />
        </View>
      </View>

      {/* Live Queue Status KPIs */}
      <View style={styles.kpiRow}>
        <MetricBlock
          label={L('قيد الانتظار', 'Queued / New', 'En attente')}
          value={numberText(stats.pending)}
          hint={L('بانتظار بدء التحضير', 'Awaiting prep start', 'À démarrer')}
          level="C"
          tone={stats.pending > 0 ? 'warning' : 'neutral'}
          icon="schedule"
          style={styles.kpiTile}
        />
        <MetricBlock
          label={L('قيد التحضير', 'In Preparation', 'En préparation')}
          value={numberText(stats.preparing)}
          hint={L('يجري تحضيرها حالياً', 'Currently cooking', 'En cours')}
          level="C"
          tone={stats.preparing > 0 ? 'info' : 'neutral'}
          icon="soup-kitchen"
          style={styles.kpiTile}
        />
        <MetricBlock
          label={L('جاهز للتقديم', 'Ready to Serve', 'Prêts à servir')}
          value={numberText(stats.ready)}
          hint={L('بانتظار الاستلام', 'Awaiting pickup', 'Prêts')}
          level="C"
          tone={stats.ready > 0 ? 'positive' : 'neutral'}
          icon="check-circle"
          style={styles.kpiTile}
        />
        <MetricBlock
          label={L('إجمالي النشطة', 'Total Active', 'Total actifs')}
          value={numberText(stats.activeTotal)}
          hint={L('تذاكر مفتوحة حالياً', 'Open tickets in queue', 'Bons actifs en cuisine')}
          level="C"
          icon="receipt"
          style={styles.kpiTile}
        />
      </View>

      {/* Live Active Tickets Preview */}
      {activeTickets.length > 0 ? (
        <DashboardSection
          title={L('التذاكر النشطة الآن', 'Active Kitchen Tickets', 'Bons actifs en cuisine')}
          hint={L(
            'اضغط على أي تذكرة لعرض الأصناف والملاحظات وتحديث حالة التحضير.',
            'Tap any ticket to inspect items, notes, and update preparation status.',
            'Appuyez sur un bon pour voir les articles et mettre à jour le statut.',
          )}
          icon="receipt"
          iconTone="warning"
          badge={`${activeTickets.length}`}
          badgeTone={stats.pending > 0 ? 'warning' : 'info'}
        >
          <View style={styles.ticketsGrid}>
            {activeTickets.map((ord) => {
              const meta = statusMeta(ord.kitchen_status ?? ord.status);
              const itemsCount = Array.isArray(ord.items) ? ord.items.length : 0;
              const orderRef = ord.invoice_number || `#${ord.id}`;
              return (
                <Pressable
                  key={String(ord.id)}
                  onPress={() =>
                    navigation.navigate('MoreTab', {
                      screen: 'KitchenOrder',
                      params: { id: Number(ord.id) },
                    })
                  }
                  accessibilityRole="button"
                  accessibilityLabel={orderRef}
                  style={({ pressed }) => [
                    styles.ticketCard,
                    isWide ? styles.ticketCardHalf : styles.ticketCardFull,
                    {
                      backgroundColor: pressed ? c.softPrimary : c.surface,
                      borderColor:
                        meta.tone === 'warning'
                          ? c.softWarningBorder
                          : meta.tone === 'success'
                            ? c.softSuccessBorder
                            : c.borderSubtle,
                    },
                  ]}
                >
                  <View style={styles.ticketTop}>
                    <Text translate={false} style={[styles.ticketId, { color: c.text }]} numberOfLines={1}>
                      {orderRef}
                    </Text>
                    <AppBadge label={meta.label} tone={meta.tone} />
                  </View>
                  <View style={styles.ticketBottom}>
                    <Text style={[styles.ticketMeta, { color: c.textMuted }]} numberOfLines={1}>
                      {[
                        itemsCount > 0 ? `${numberText(itemsCount)} ${L('أصناف', 'items', 'articles')}` : null,
                        ord.created_at ? dateText(ord.created_at) : null,
                      ]
                        .filter(Boolean)
                        .join(' · ') || L('تذكرة مطبخ', 'Kitchen ticket', 'Bon cuisine')}
                    </Text>
                    <AppIcon name={chevronForwardIcon()} size={15} color={c.textCaption} />
                  </View>
                </Pressable>
              );
            })}
          </View>
        </DashboardSection>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fullWidth: {
    width: '100%',
  },
  commandStrip: {
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radius.xxl,
    borderWidth: 1,
  },
  commandLead: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.md,
    flex: 1,
    minWidth: 220,
  },
  commandIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.lg,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  commandCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  commandTitle: {
    ...textStart,
    fontSize: typography.cardTitle,
    fontFamily: fonts.extraBold,
  },
  commandSubtitle: {
    ...textStart,
    fontSize: typography.caption,
    fontFamily: fonts.regular,
    lineHeight: 18,
  },
  commandButtons: {
    ...flexRow,
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
  },
  kpiRow: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  kpiTile: {
    flexGrow: 1,
    flexBasis: '22%',
    minWidth: 150,
  },
  ticketsGrid: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.sm + 2,
  },
  ticketCard: {
    borderRadius: radius.xl,
    borderWidth: 1,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: spacing.xs + 2,
  },
  ticketCardHalf: {
    flexGrow: 1,
    flexBasis: '48%',
    minWidth: 260,
  },
  ticketCardFull: {
    width: '100%',
    flexBasis: '100%',
  },
  ticketTop: {
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  ticketId: {
    ...textStart,
    flex: 1,
    minWidth: 0,
    fontSize: 15,
    fontFamily: fonts.extraBold,
  },
  ticketBottom: {
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  ticketMeta: {
    ...textStart,
    flex: 1,
    minWidth: 0,
    fontSize: typography.caption,
    fontFamily: fonts.medium,
  },
});
