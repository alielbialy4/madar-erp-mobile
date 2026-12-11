import React from 'react';
import { ScrollView, View , useWindowDimensions } from 'react-native';
import { PremiumHeroPanel } from '@/components/layout/PremiumHeroPanel';
import { HeroActionChip } from '@/components/layout/HeroActionChip';
import { HeroStatPill } from '@/components/layout/HeroStatPill';
import { HeroRefreshFooter } from '@/components/layout/HeroRefreshFooter';
import { useLocaleStore } from '@/store/localeStore';
import { flexRow } from '@/constants/layout';
import { spacing } from '@/constants/spacing';

type Props = {
  totalCount: number;
  activeCount: number;
  inactiveCount: number;
  productsTotal?: number;
  isLoading?: boolean;
  onRefresh: () => void;
  canManage: boolean;
  onAdd?: () => void;
  onReorder?: () => void;
  onProducts?: () => void;
  onBack?: () => void;
  compact?: boolean;
  statsOnly?: boolean;
  showActions?: boolean;
};

export function CategoriesHero({
  totalCount,
  activeCount,
  inactiveCount,
  productsTotal = 0,
  isLoading,
  onRefresh,
  canManage,
  onAdd,
  onReorder,
  onProducts,
  onBack,
  compact: compactProp,
  statsOnly = false,
  showActions = false,
}: Props) {
  const { width } = useWindowDimensions();
  const language = useLocaleStore((s) => s.language);
  const isTablet = width >= 900;
  const compact = compactProp ?? width < 600;
  const copy =
    language === 'fr'
      ? {
          eyebrow: 'Catalogue',
          title: 'Catégories',
          subtitle: 'Organisez votre catalogue de produits — l’ordre ici apparaît en caisse.',
          total: 'Total',
          active: 'Actives',
          inactive: 'Inactives',
          products: 'Produits',
          reorder: 'Ordre POS',
          newCategory: 'Nouvelle catégorie',
          meta: `${totalCount} catégories`,
        }
      : language === 'en'
        ? {
            eyebrow: 'Catalog',
            title: 'Categories',
            subtitle: 'Organize your product catalog — display order here appears in POS.',
            total: 'Total',
            active: 'Active',
            inactive: 'Inactive',
            products: 'Products',
            reorder: 'POS Order',
            newCategory: 'New Category',
            meta: `${totalCount} categories`,
          }
        : {
            eyebrow: 'الكتالوج',
            title: 'التصنيفات',
            subtitle: 'نظّم كتالوج المنتجات — الترتيب هنا يظهر في نقطة البيع.',
            total: 'إجمالي',
            active: 'نشط',
            inactive: 'غير نشط',
            products: 'منتجات',
            reorder: 'ترتيب POS',
            newCategory: 'تصنيف جديد',
            meta: `${totalCount} تصنيف في القائمة`,
          };

  const badges = (
    <>
      <HeroStatPill label={copy.total} value={totalCount} compact />
      <HeroStatPill label={copy.active} value={activeCount} tone="success" compact />
      <HeroStatPill label={copy.inactive} value={inactiveCount} tone="warning" compact />
      {productsTotal > 0 ? (
        <HeroStatPill label={copy.products} value={productsTotal} compact />
      ) : null}
    </>
  );

  const actions = (
    <ScrollView
      horizontal={!isTablet}
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ ...flexRow, gap: spacing.sm, flexWrap: isTablet ? 'wrap' : undefined }}
    >
      {onProducts ? (
        <HeroActionChip label={copy.products} icon="inventory-2" onPress={onProducts} />
      ) : null}
      {canManage && onReorder ? (
        <HeroActionChip label={copy.reorder} icon="swap-vert" onPress={onReorder} />
      ) : null}
      {canManage && onAdd ? (
        <HeroActionChip label={copy.newCategory} icon="add" variant="primary" onPress={onAdd} />
      ) : null}
    </ScrollView>
  );

  if (statsOnly) {
    return (
      <View style={{ gap: spacing.sm }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
          {badges}
        </ScrollView>
        {showActions ? actions : null}
        <HeroRefreshFooter
          metaText={copy.meta}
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
        metaText={copy.meta}
        onRefresh={onRefresh}
        isLoading={isLoading}
      />
    </View>
  );

  return (
    <PremiumHeroPanel
      eyebrow={copy.eyebrow}
      title={copy.title}
      subtitle={copy.subtitle}
      badges={badges}
      rail={rail}
      compact={compact}
      edgeInset={false}
      onBack={onBack}
    />
  );
}
