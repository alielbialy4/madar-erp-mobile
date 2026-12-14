import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppBadge, AppButton, AppIcon } from '@/components/ui';
import { MetricBlock } from '@/components/madar';
import { DashboardHero } from './DashboardHero';
import { DashboardScopePill } from './DashboardScopePill';
import { DashboardSection } from './DashboardSection';
import { createDashboardStyles } from './dashboardStyles';
import { diningAPI } from '@/api/dining';
import type { DiningTable } from '@/types/api';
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
import { extractData } from '@/utils/data';
import { numberText } from '@/utils/format';
import { tableStatusLabel } from '@/utils/diningTableStatus';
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

export function WaiterDashboardView({ shell, navigation }: Props) {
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

  const [tables, setTables] = useState<DiningTable[]>([]);
  const [loading, setLoading] = useState(false);

  const loadTables = useCallback(async () => {
    if (!branchId) {
      setTables([]);
      return;
    }
    setLoading(true);
    try {
      const res = await diningAPI.listTablesForBranch(branchId);
      const payload = extractData<{ tables?: DiningTable[] } | DiningTable[]>(res);
      const list = Array.isArray(payload)
        ? payload
        : Array.isArray(payload?.tables)
          ? payload.tables
          : [];
      setTables(list);
    } catch {
      setTables([]);
    } finally {
      setLoading(false);
    }
  }, [branchId]);

  useEffect(() => {
    void loadTables();
  }, [loadTables]);

  const counts = useMemo(() => {
    let occupied = 0;
    let available = 0;
    let reserved = 0;
    for (const tb of tables) {
      const st = String(tb.status ?? 'available').toLowerCase();
      if (st === 'occupied' || st === 'busy') occupied += 1;
      else if (st === 'reserved' || st === 'cleaning') reserved += 1;
      else available += 1;
    }
    return {
      total: tables.length,
      occupied,
      available,
      reserved,
      occupancyPct: tables.length > 0 ? Math.round((occupied / tables.length) * 100) : 0,
    };
  }, [tables]);

  const activeOrTopTables = useMemo(() => {
    const occupiedList = tables.filter((t) => {
      const st = String(t.status ?? '').toLowerCase();
      return st === 'occupied' || st === 'busy' || st === 'reserved';
    });
    return (occupiedList.length > 0 ? occupiedList : tables).slice(0, 8);
  }, [tables]);

  const handleRefresh = () => {
    shell.onRefresh();
    void loadTables();
  };

  return (
    <View style={[ds.page, styles.fullWidth]}>
      <DashboardHero
        eyebrow={activeBranch?.name ?? L('خدمة الصالة', 'Dining Service', 'Service en salle')}
        title={
          user?.name
            ? `${L('لوحة النادل', 'Waiter Workspace', 'Espace Serveur')} · ${user.name}`
            : L('لوحة النادل والصالة', 'Waiter & Floor Workspace', 'Espace Serveur')
        }
        subtitle={L(
          'متابعة حالة الطاولات في الوقت الفعلي، فتح طلبات الصالة، وإرسال التذاكر للمطبخ بسرعة.',
          'Track live table occupancy, take table orders, and dispatch kitchen tickets.',
          'Suivez les tables en direct, prenez les commandes et envoyez en cuisine.',
        )}
        scopeBadges={
          <>
            {activeBranch?.name ? (
              <DashboardScopePill variant="hero" label={activeBranch.name} dotColor={c.accent} />
            ) : null}
            <DashboardScopePill
              variant="hero"
              label={`${numberText(counts.occupied)} / ${numberText(counts.total)} ${L('مشغولة', 'occupied', 'occupées')}`}
              dotColor={counts.occupied > 0 ? c.warning : c.success}
            />
          </>
        }
        lastUpdatedLabel={shell.lastUpdatedLabel}
        isLoading={loading || shell.isLoading}
        onRefresh={handleRefresh}
      />

      {/* Primary Waiter Action Command Bar */}
      <View
        style={[
          styles.commandStrip,
          { backgroundColor: c.surface, borderColor: c.borderSubtle },
          elevation(c, 'sm'),
        ]}
      >
        <View style={styles.commandLead}>
          <View style={[styles.commandIcon, { backgroundColor: c.softPrimary, borderColor: c.softPrimaryBorder }]}>
            <AppIcon name="table-restaurant" size={20} color={c.accent} weight="duotone" />
          </View>
          <View style={styles.commandCopy}>
            <Text style={[styles.commandTitle, { color: c.text }]}>
              {L('بدء الخدمة السريعة', 'Quick Floor Actions', 'Actions rapides en salle')}
            </Text>
            <Text style={[styles.commandSubtitle, { color: c.textMuted }]}>
              {L(
                `نسبة الإشغال الحالية ${numberText(counts.occupancyPct)}% — اختر طاولة أو افتح وضع النادل مباشرة.`,
                `Current occupancy ${numberText(counts.occupancyPct)}% — jump straight to Waiter POS or floor map.`,
                `Occupation actuelle ${numberText(counts.occupancyPct)}% — ouvrez le mode serveur ou le plan de salle.`,
              )}
            </Text>
          </View>
        </View>
        <View style={styles.commandButtons}>
          <AppButton
            title={L('فتح وضع النادل', 'Open Waiter POS', 'Mode Serveur')}
            variant="primary"
            leftIcon="point-of-sale"
            onPress={() => navigation.navigate('MoreTab', { screen: 'WaiterPos' })}
          />
          <AppButton
            title={L('القاعات والطاولات', 'Floor & Tables', 'Salle & tables')}
            variant="secondary"
            leftIcon="table-restaurant"
            onPress={() => navigation.navigate('MoreTab', { screen: 'Dining' })}
          />
        </View>
      </View>

      {/* Live Floor KPIs */}
      <View style={styles.kpiRow}>
        <MetricBlock
          label={L('طاولات مشغولة', 'Occupied Tables', 'Tables occupées')}
          value={numberText(counts.occupied)}
          hint={`${numberText(counts.occupancyPct)}% ${L('من سعة الصالة', 'of floor', 'de la salle')}`}
          level="C"
          tone={counts.occupied > 0 ? 'warning' : 'neutral'}
          icon="table-restaurant"
          style={styles.kpiTile}
        />
        <MetricBlock
          label={L('طاولات متاحة', 'Available Tables', 'Tables libres')}
          value={numberText(counts.available)}
          hint={L('جاهزة لاستقبال الضيوف', 'Ready for seating', 'Prêtes à accueillir')}
          level="C"
          tone="positive"
          icon="check-circle"
          style={styles.kpiTile}
        />
        <MetricBlock
          label={L('محجوزة / تنظيف', 'Reserved / Prep', 'Réservées')}
          value={numberText(counts.reserved)}
          hint={L('حجز مسبق أو تجهيز', 'Booked or turning over', 'Réservées ou préparation')}
          level="C"
          tone="info"
          icon="schedule"
          style={styles.kpiTile}
        />
        <MetricBlock
          label={L('إجمالي الطاولات', 'Total Tables', 'Total des tables')}
          value={numberText(counts.total)}
          hint={L('سعة طاولات الفرع', 'Configured branch tables', 'Capacité de la succursale')}
          level="C"
          icon="store"
          style={styles.kpiTile}
        />
      </View>

      {/* Live Tables Quick-Jump Grid */}
      {activeOrTopTables.length > 0 ? (
        <DashboardSection
          title={
            counts.occupied > 0
              ? L('الطاولات النشطة حالياً', 'Active Floor Tables', 'Tables actives')
              : L('طاولات الصالة الجاهزة', 'Floor Tables', 'Tables de la salle')
          }
          hint={L(
            'اضغط على أي طاولة لفتح طلبها أو إضافة أصناف جديدة فوراً.',
            'Tap any table to open its order or add items immediately.',
            'Appuyez sur une table pour ouvrir ou compléter sa commande.',
          )}
          icon="table-restaurant"
          iconTone="warning"
          badge={`${activeOrTopTables.length}`}
          badgeTone={counts.occupied > 0 ? 'warning' : 'success'}
        >
          <View style={styles.tablesGrid}>
            {activeOrTopTables.map((tb) => {
              const st = String(tb.status ?? 'available').toLowerCase();
              const isOcc = st === 'occupied' || st === 'busy';
              const isRes = st === 'reserved';
              return (
                <Pressable
                  key={String(tb.id)}
                  onPress={() =>
                    navigation.navigate('MoreTab', {
                      screen: 'DiningTableOrder',
                      params: { tableId: String(tb.id), tableName: tb.name },
                    })
                  }
                  accessibilityRole="button"
                  accessibilityLabel={tb.name}
                  style={({ pressed }) => [
                    styles.tableCard,
                    isWide ? styles.tableCardQuarter : styles.tableCardHalf,
                    {
                      backgroundColor: pressed
                        ? c.softPrimary
                        : isOcc
                          ? c.softWarning
                          : c.surface,
                      borderColor: isOcc
                        ? c.softWarningBorder
                        : isRes
                          ? c.softInfoBorder
                          : c.borderSubtle,
                    },
                  ]}
                >
                  <View style={styles.tableCardTop}>
                    <Text style={[styles.tableName, { color: c.text }]} numberOfLines={1}>
                      {tb.name}
                    </Text>
                    <AppBadge
                      label={tableStatusLabel(tb.status)}
                      tone={isOcc ? 'warning' : isRes ? 'info' : 'success'}
                    />
                  </View>
                  <View style={styles.tableCardMeta}>
                    <Text style={[styles.tableCap, { color: c.textMuted }]}>
                      {tb.capacity
                        ? `${L('السعة', 'Seats', 'Places')}: ${numberText(tb.capacity)}`
                        : L('طلب صالة', 'Dine-in', 'Sur place')}
                    </Text>
                    <AppIcon name={chevronForwardIcon()} size={14} color={c.textCaption} />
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
  tablesGrid: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.sm + 2,
  },
  tableCard: {
    borderRadius: radius.xl,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    gap: spacing.sm,
  },
  tableCardQuarter: {
    flexGrow: 1,
    flexBasis: '23%',
    minWidth: 196,
  },
  tableCardHalf: {
    flexGrow: 1,
    flexBasis: '47%',
    minWidth: 148,
  },
  tableCardTop: {
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  tableName: {
    ...textStart,
    flex: 1,
    minWidth: 0,
    fontSize: 14,
    fontFamily: fonts.bold,
  },
  tableCardMeta: {
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  tableCap: {
    ...textStart,
    fontSize: typography.caption,
    fontFamily: fonts.medium,
  },
});
