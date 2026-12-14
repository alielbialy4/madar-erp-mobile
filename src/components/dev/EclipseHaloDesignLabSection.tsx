import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  EclipseHaloNav,
  type EclipseDestinationItem,
  type EclipseVariantMode,
} from '@/components/navigation/eclipse';
import {
  AppBadge,
  AppCard,
  AppSectionHeader,
  AppSegmentedControl,
  AppSwitch,
  AppText,
} from '@/components/ui';
import { flexRow, textStart } from '@/constants/layout';
import { fonts } from '@/constants/fonts';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import type { AppColors } from '@/constants/colors';

type Props = {
  c: AppColors;
  isDark: boolean;
  language: 'ar' | 'en' | 'fr';
  reducedMotion: boolean;
  availableWidth: number;
};

type DemoTabKey = 'DashboardTab' | 'SalesTab' | 'POSTab' | 'ProductsTab' | 'MoreTab';

const DEMO_TABS: {
  key: DemoTabKey;
  ar: string;
  en: string;
  fr: string;
  icon: string;
  isCenterPos?: boolean;
}[] = [
  { key: 'DashboardTab', ar: 'الرئيسية', en: 'Home', fr: 'Accueil', icon: 'home' },
  { key: 'SalesTab', ar: 'المبيعات', en: 'Sales', fr: 'Ventes', icon: 'receipt-long' },
  { key: 'POSTab', ar: 'نقطة البيع', en: 'POS', fr: 'Caisse', icon: 'point-of-sale', isCenterPos: true },
  { key: 'ProductsTab', ar: 'المنتجات', en: 'Products', fr: 'Produits', icon: 'inventory-2' },
  { key: 'MoreTab', ar: 'العمليات', en: 'Modules', fr: 'Modules', icon: 'apps' },
];

type VariantSpec = {
  id: EclipseVariantMode;
  code: string;
  title: string;
  summary: { ar: string; en: string; fr: string };
  badge: string;
  recommended?: boolean;
};

const VARIANTS: VariantSpec[] = [
  {
    id: 'precision_metal',
    code: 'VARIANT A',
    title: 'Eclipse Halo X — Precision Metal',
    summary: {
      ar: 'هدوء معدني كحلي صلب مع حلقة مدارية مصقولة بدون إضاءة هالة أثناء اللمس.',
      en: 'Calm machined navy armor with anodized metallic orbital bezel and zero luminous halo pulse.',
      fr: 'Finition métal marine calme avec anneau orbital usiné sans halo lumineux.',
    },
    badge: 'Calm Metal',
  },
  {
    id: 'luminous_halo',
    code: 'VARIANT B',
    title: 'Eclipse Halo X — Controlled Luminous Halo',
    summary: {
      ar: 'هالة زرقاء مضبوطة تبقى مفعّلة بهدوء حول زر نقطة البيع عند اختياره مع توهج لحظي.',
      en: 'Soft controlled blue halo stays lit around active POS control with touch illumination.',
      fr: 'Halo bleu maîtrisé persistant autour du bouton Caisse actif avec impulsion tactile.',
    },
    badge: 'Luminous Active',
  },
  {
    id: 'hybrid',
    code: 'VARIANT C',
    title: 'Eclipse Halo X — Final Hybrid (Approved)',
    summary: {
      ar: 'ثبات المعدن المصقول في السكون + نبضة قوس مداري وهالة قصيرة (420ms) عند التفعيل.',
      en: 'Precision Metal resting state paired with a 420ms orbital light arc & controlled halo on selection.',
      fr: 'Aspect métal calme au repos + arc orbital 420ms et halo maîtrisé lors de la sélection.',
    },
    badge: 'APPROVED',
    recommended: true,
  },
];

export function EclipseHaloDesignLabSection({
  c,
  isDark,
  language,
  reducedMotion,
  availableWidth,
}: Props) {
  const [simWidth, setSimWidth] = useState<'auto' | '320' | '360' | '390' | '430'>('390');
  const [includePos, setIncludePos] = useState(true);
  const [showAttentionDot, setShowAttentionDot] = useState(false);

  const [activeA, setActiveA] = useState<DemoTabKey>('DashboardTab');
  const [activeB, setActiveB] = useState<DemoTabKey>('POSTab');
  const [activeC, setActiveC] = useState<DemoTabKey>('POSTab');

  const activeMap: Record<EclipseVariantMode, DemoTabKey> = {
    precision_metal: activeA,
    luminous_halo: activeB,
    hybrid: activeC,
  };

  const setVariantTab = (variant: EclipseVariantMode, next: DemoTabKey) => {
    if (variant === 'precision_metal') setActiveA(next);
    else if (variant === 'luminous_halo') setActiveB(next);
    else setActiveC(next);
  };

  const [stageWidth, setStageWidth] = useState<number>(Math.max(300, availableWidth - spacing.lg * 4));
  const langKey: 'ar' | 'en' | 'fr' = language;
  const isRtlDirection = langKey === 'ar';

  const previewWidth = useMemo(() => {
    const cap = Math.max(300, stageWidth);
    if (simWidth === 'auto') return Math.min(430, cap);
    return Math.min(Number(simWidth), cap);
  }, [simWidth, stageWidth]);

  const buildItems = (variant: EclipseVariantMode): EclipseDestinationItem[] => {
    const visibleTabs = includePos ? DEMO_TABS : DEMO_TABS.filter((t) => !t.isCenterPos);
    const active = activeMap[variant];
    const resolvedActive =
      !includePos && active === 'POSTab' ? 'DashboardTab' : active;

    return visibleTabs.map((tab) => ({
      key: tab.key,
      label: tab[langKey],
      icon: tab.icon,
      isCenterPos: Boolean(tab.isCenterPos),
      focused: resolvedActive === tab.key,
      attentionDot:
        showAttentionDot && ((tab.key === 'POSTab' && includePos) || (!includePos && tab.key === 'MoreTab')),
      onPress: () => setVariantTab(variant, tab.key),
    }));
  };

  const syncAll = (next: DemoTabKey) => {
    setActiveA(next);
    setActiveB(next);
    setActiveC(next);
  };

  return (
    <View style={styles.section}>
      <AppSectionHeader
        title="MADAR ECLIPSE HALO X — Navigation Prototypes"
        action={<AppBadge label="3 Variants" tone="info" />}
      />
      <AppText style={[styles.variantDesc, { color: c.textSecondary }]}>
        {langKey === 'fr'
          ? 'Comparaison interactive en direct des trois variantes sculptées avec arc orbital et indicateur supérieur.'
          : langKey === 'en'
            ? 'Live interactive comparison of the three sculpted SVG prototypes, orbital arc, and edge indicator.'
            : 'مقارنة تفاعلية حية للثلاث نسخ المعتمدة بالـ SVG المصقول، القوس المداري، ومؤشر الحافة المتحرك.'}
      </AppText>

      {/* Interactive Geometry & Role Controls */}
      <AppCard variant="elevated">
        <View style={styles.controlsStack}>
          <View style={styles.controlGroup}>
            <AppText style={[styles.caption, { color: c.textMuted }]}>
              Phone Width Simulation ({previewWidth}pt)
            </AppText>
            <AppSegmentedControl
              value={simWidth}
              onChange={(v) => setSimWidth(v as typeof simWidth)}
              options={[
                { label: '320', value: '320' },
                { label: '360', value: '360' },
                { label: '390', value: '390' },
                { label: '430', value: '430' },
                { label: 'Auto', value: 'auto' },
              ]}
            />
          </View>

          <View style={styles.togglesRow}>
            <View style={styles.toggleItem}>
              <AppText style={[styles.toggleLabel, { color: c.text }]}>
                POS Authorized (5 tabs vs 4 tabs)
              </AppText>
              <AppSwitch value={includePos} onValueChange={setIncludePos} />
            </View>
            <View style={styles.toggleItem}>
              <AppText style={[styles.toggleLabel, { color: c.text }]}>
                Sync Attention Dot
              </AppText>
              <AppSwitch value={showAttentionDot} onValueChange={setShowAttentionDot} />
            </View>
          </View>

          <View style={styles.controlGroup}>
            <AppText style={[styles.caption, { color: c.textMuted }]}>
              Switch Active Destination Across All Variants
            </AppText>
            <AppSegmentedControl
              value={activeC}
              onChange={(v) => syncAll(v as DemoTabKey)}
              options={(includePos ? DEMO_TABS : DEMO_TABS.filter((t) => !t.isCenterPos)).map((t) => ({
                label: t[langKey],
                value: t.key,
              }))}
            />
          </View>
        </View>
      </AppCard>

      {/* Variants A, B, C Side-by-Side / Stacked Interactive Stage */}
      {VARIANTS.map((spec) => (
        <AppCard
          key={spec.id}
          style={
            spec.recommended
              ? { borderColor: c.primary, borderWidth: 1.5 }
              : undefined
          }
        >
          <View style={styles.variantHeader}>
            <View style={{ flex: 1, gap: 2 }}>
              <AppText style={[styles.codeText, { color: spec.recommended ? c.accent : c.textMuted }]}>
                {spec.code}
              </AppText>
              <AppText style={[styles.variantTitle, { color: c.text }]}>
                {spec.title}
              </AppText>
              <AppText style={[styles.variantDesc, { color: c.textSecondary }]}>
                {spec.summary[langKey]}
              </AppText>
            </View>
            <AppBadge
              label={spec.badge}
              tone={spec.recommended ? 'info' : 'neutral'}
              solid={Boolean(spec.recommended)}
            />
          </View>

          <View
            onLayout={(e) => {
              const measured = Math.floor(e.nativeEvent.layout.width);
              if (measured > 0 && Math.abs(measured - stageWidth) > 1) {
                setStageWidth(measured);
              }
            }}
            style={[
              styles.stage,
              {
                backgroundColor: c.canvas,
                borderColor: c.border,
              },
            ]}
          >
            <EclipseHaloNav
              c={c}
              isDark={isDark}
              availableWidth={previewWidth}
              items={buildItems(spec.id)}
              isRtlDirection={isRtlDirection}
              variant={spec.id}
              forceReducedMotion={reducedMotion}
            />
          </View>
        </AppCard>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: spacing.md,
  },
  controlsStack: {
    gap: spacing.md,
  },
  controlGroup: {
    gap: spacing.xs,
  },
  caption: {
    ...textStart,
    fontSize: typography.caption,
    fontFamily: fonts.bold,
  },
  togglesRow: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.lg,
  },
  toggleItem: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.sm,
  },
  toggleLabel: {
    fontSize: typography.small,
    fontFamily: fonts.medium,
  },
  variantHeader: {
    ...flexRow,
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  codeText: {
    ...textStart,
    fontSize: typography.caption,
    fontFamily: fonts.bold,
    letterSpacing: 0.6,
  },
  variantTitle: {
    ...textStart,
    fontSize: typography.cardTitle,
    fontFamily: fonts.bold,
  },
  variantDesc: {
    ...textStart,
    fontSize: typography.small,
    fontFamily: fonts.regular,
  },
  stage: {
    width: '100%',
    borderRadius: radius.card,
    borderWidth: 1,
    paddingTop: spacing.xl,
    paddingBottom: spacing.md,
    alignItems: 'center',
    justifyContent: 'flex-end',
    overflow: 'visible',
  },
});
