import React from 'react';
import { ScrollView, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { ModuleHeader, type ModuleHeaderStat } from '@/components/layout/ModuleHeader';
import { HeroActionChip } from '@/components/layout/HeroActionChip';
import { HeroStatPill } from '@/components/layout/HeroStatPill';
import { HeroRefreshFooter } from '@/components/layout/HeroRefreshFooter';
import { flexRow } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { useColors } from '@/hooks/useColors';
import { SurfaceProvider } from '@/providers/SurfaceContext';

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
  statsOnly?: boolean;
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
  compact = true,
  statsOnly = false,
  showActions = false,
}: Props) {
  const { i18n } = useTranslation();
  const lang = (i18n.resolvedLanguage ?? i18n.language ?? 'ar').slice(0, 2);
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
            loaded: 'Total',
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
            low: 'منخفض المخزون',
            out: 'نفد المخزون',
            promo: 'عروض نشطة',
            categories: 'التصنيفات',
            barcode: 'طباعة باركود',
            reorder: 'ترتيب POS',
            add: 'منتج جديد',
            metaSuffix: 'منتج في القائمة',
          };

  const resolvedEyebrow = eyebrow === 'الكتالوج' ? copy.eyebrow : eyebrow;
  const resolvedTitle = title === 'المنتجات' ? copy.title : title;
  const resolvedAddLabel = addLabel === 'منتج جديد' ? copy.add : addLabel;
  const resolvedSubtitle = subtitle ?? (categoryHint ? copy.subtitleCat : copy.subtitleDefault);

  const stats: ModuleHeaderStat[] = statItems ?? [
    { label: statLabels?.total ?? copy.loaded, value: totalCount },
    { label: statLabels?.low ?? copy.low, value: lowStockCount, tone: lowStockCount > 0 ? 'warning' : 'default' },
    { label: statLabels?.out ?? copy.out, value: outOfStockCount, tone: outOfStockCount > 0 ? 'danger' : 'default' },
    { label: statLabels?.promo ?? copy.promo, value: promoCount, tone: promoCount > 0 ? 'success' : 'default' },
  ];

  const actionNodes = (
    <>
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
    </>
  );

  if (statsOnly) {
    const metaSuffix = statLabels?.metaSuffix ?? copy.metaSuffix;
    const c = useColors();
    return (
      <SurfaceProvider tier="light">
        <View
          style={{
            gap: spacing.sm,
            backgroundColor: c.surface,
            borderColor: c.borderSubtle,
            borderWidth: 1,
            borderRadius: radius.card,
            padding: spacing.md,
          }}
        >
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
            {stats.map((item) => (
              <HeroStatPill key={item.label} label={item.label} value={item.value} tone={item.tone} compact />
            ))}
          </ScrollView>
          {showActions ? <View style={{ ...flexRow, gap: spacing.sm, flexWrap: 'wrap' }}>{actionNodes}</View> : null}
          <HeroRefreshFooter metaText={`${totalCount} ${metaSuffix}`} onRefresh={onRefresh} isLoading={isLoading} />
        </View>
      </SurfaceProvider>
    );
  }

  return (
    <ModuleHeader
      eyebrow={resolvedEyebrow}
      title={resolvedTitle}
      subtitle={resolvedSubtitle}
      stats={stats}
      actions={actionNodes}
      onRefresh={onRefresh}
      refreshing={isLoading}
      compact={compact}
    />
  );
}
