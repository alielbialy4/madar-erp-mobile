import React from 'react';
import { ScrollView, View , useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import { PremiumHeroPanel } from '@/components/layout/PremiumHeroPanel';
import { HeroActionChip } from '@/components/layout/HeroActionChip';
import { HeroStatPill } from '@/components/layout/HeroStatPill';
import { HeroRefreshFooter } from '@/components/layout/HeroRefreshFooter';
import { flexRow } from '@/constants/layout';
import { spacing } from '@/constants/spacing';

type Props = {
  totalCount: number;
  lowStockCount: number;
  outOfStockCount: number;
  promoCount: number;
  isLoading?: boolean;
  onRefresh: () => void;
  canManage: boolean;
  onAdd?: () => void;
  onReorder?: () => void;
  onCategories?: () => void;
  onBarcodePrint?: () => void;
  categoryHint?: string | null;
  eyebrow?: string;
  title?: string;
  subtitle?: string;
  addLabel?: string;
  statLabels?: {
    total?: string;
    low?: string;
    out?: string;
    promo?: string;
    metaSuffix?: string;
  };
  statItems?: { label: string; value: string | number; tone?: 'default' | 'success' | 'warning' | 'danger' }[];
  compact?: boolean;
  /** Light stats row only — no PremiumHeroPanel (phone list header). */
  statsOnly?: boolean;
  /** Show action chips under stats row when statsOnly. */
  showActions?: boolean;
};

export function ProductsHero({
  totalCount,
  lowStockCount,
  outOfStockCount,
  promoCount,
  isLoading,
  onRefresh,
  canManage,
  onAdd,
  onReorder,
  onCategories,
  onBarcodePrint,
  categoryHint,
  eyebrow = 'الكتالوج',
  title = 'المنتجات',
  subtitle,
  addLabel = 'منتج جديد',
  statLabels,
  statItems,
  compact: compactProp,
  statsOnly = false,
  showActions = false,
}: Props) {
  const { width } = useWindowDimensions();
  const { i18n } = useTranslation();
  const lang = (i18n.resolvedLanguage ?? i18n.language ?? 'ar').slice(0, 2);
  const compact = compactProp ?? width < 600;
  const copy =
    lang === 'fr'
      ? {
          eyebrow: 'Catalogue',
          title: 'Produits',
          subtitleCat: `Produits de « ${categoryHint ?? ''} » — prix et stock selon la succursale active.`,
          subtitleDefault: 'Gérez les prix, codes-barres et stocks — l’ordre s’applique à la caisse.',
          loaded: 'Total',
          low: 'Stock bas',
          out: 'Rupture',
          promo: 'Offres',
          categories: 'Catégories',
          barcode: 'Codes-barres',
          reorder: 'Ordre Caisse',
          add: 'Nouveau produit',
          metaSuffix: 'produits affichés',
        }
      : lang === 'en'
        ? {
            eyebrow: 'Catalog',
            title: 'Products',
            subtitleCat: `Products in "${categoryHint ?? ''}" — pricing and stock for current branch.`,
            subtitleDefault: 'Manage pricing, barcodes, and inventory — display order applies to POS.',
            loaded: 'Loaded',
            low: 'Low stock',
            out: 'Out of stock',
            promo: 'Promos',
            categories: 'Categories',
            barcode: 'Print Barcodes',
            reorder: 'POS Order',
            add: 'New Product',
            metaSuffix: 'products listed',
          }
        : {
            eyebrow: 'الكتالوج',
            title: 'المنتجات',
            subtitleCat: `عرض منتجات تصنيف «${categoryHint ?? ''}» — الأسعار والمخزون حسب الفرع الحالي.`,
            subtitleDefault: 'إدارة الأسعار والباركود والمخزون — الترتيب يظهر في نقطة البيع.',
            loaded: 'الإجمالي',
            low: 'منخفض',
            out: 'نفد',
            promo: 'عروض',
            categories: 'التصنيفات',
            barcode: 'طباعة باركود',
            reorder: 'ترتيب POS',
            add: 'منتج جديد',
            metaSuffix: 'منتج في القائمة',
          };

  const resolvedEyebrow = eyebrow === 'الكتالوج' ? copy.eyebrow : eyebrow;
  const resolvedTitle = title === 'المنتجات' ? copy.title : title;
  const resolvedAddLabel = addLabel === 'منتج جديد' ? copy.add : addLabel;
  const resolvedSubtitle =
    subtitle ?? (categoryHint ? copy.subtitleCat : copy.subtitleDefault);

  const badges = (
    statItems ? (
      <>
        {statItems.map((item) => (
          <HeroStatPill key={item.label} label={item.label} value={item.value} tone={item.tone} compact />
        ))}
      </>
    ) : (
      <>
        <HeroStatPill label={statLabels?.total ?? copy.loaded} value={totalCount} compact />
        <HeroStatPill label={statLabels?.low ?? copy.low} value={lowStockCount} tone="warning" compact />
        <HeroStatPill label={statLabels?.out ?? copy.out} value={outOfStockCount} tone="danger" compact />
        <HeroStatPill label={statLabels?.promo ?? copy.promo} value={promoCount} tone="success" compact />
      </>
    )
  );

  const actions = (
    <View style={{ ...flexRow, gap: spacing.sm, flexWrap: 'wrap', width: '100%' }}>
      {onCategories ? (
        <HeroActionChip label={copy.categories} icon="category" onPress={onCategories} />
      ) : null}
      {onBarcodePrint ? (
        <HeroActionChip label={copy.barcode} icon="qr-code-2" onPress={onBarcodePrint} />
      ) : null}
      {canManage && onReorder ? (
        <HeroActionChip label={copy.reorder} icon="swap-vert" onPress={onReorder} />
      ) : null}
      {canManage && onAdd ? (
        <HeroActionChip label={resolvedAddLabel} icon="add" variant="primary" onPress={onAdd} />
      ) : null}
    </View>
  );

  const metaSuffix = statLabels?.metaSuffix ?? copy.metaSuffix;

  if (statsOnly) {
    return (
      <View style={{ gap: spacing.sm }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
          {badges}
        </ScrollView>
        {showActions ? actions : null}
        <HeroRefreshFooter
          metaText={`${totalCount} ${metaSuffix}`}
          onRefresh={onRefresh}
          isLoading={isLoading}
        />
      </View>
    );
  }

  const rail = (
    <View style={{ width: '100%', gap: spacing.sm }}>
      <View style={{ width: '100%' }}>{actions}</View>
      <HeroRefreshFooter
        metaText={`${totalCount} ${metaSuffix}`}
        onRefresh={onRefresh}
        isLoading={isLoading}
      />
    </View>
  );

  return (
    <PremiumHeroPanel
      eyebrow={resolvedEyebrow}
      title={resolvedTitle}
      subtitle={resolvedSubtitle}
      badges={badges}
      rail={rail}
      compact={compact}
      edgeInset={false}
    />
  );
}
