import React from 'react';
import { ScrollView, View } from 'react-native';
import { ModuleHeader, type ModuleHeaderStat } from '@/components/layout/ModuleHeader';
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
  compact = true,
  statsOnly = false,
  showActions = false,
}: Props) {
  const language = useLocaleStore((s) => s.language);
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
          productsAction: 'Produits',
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
            productsAction: 'Products',
            reorder: 'POS Order',
            newCategory: 'New Category',
            meta: `${totalCount} categories`,
          }
        : {
            eyebrow: 'الكتالوج',
            title: 'التصنيفات',
            subtitle: 'نظّم كتالوج المنتجات — الترتيب هنا يظهر في نقطة البيع.',
            total: 'إجمالي التصنيفات',
            active: 'نشط',
            inactive: 'غير نشط',
            products: 'إجمالي المنتجات',
            productsAction: 'المنتجات',
            reorder: 'ترتيب POS',
            newCategory: 'تصنيف جديد',
            meta: `${totalCount} تصنيف في القائمة`,
          };

  const stats: ModuleHeaderStat[] = [
    { label: copy.total, value: totalCount },
    { label: copy.active, value: activeCount, tone: 'success' },
    { label: copy.inactive, value: inactiveCount, tone: inactiveCount > 0 ? 'warning' : 'default' },
    ...(productsTotal > 0 ? [{ label: copy.products, value: productsTotal }] : []),
  ];

  const actionNodes = (
    <>
      {onProducts ? (
        <HeroActionChip label={copy.productsAction} icon="inventory-2" onPress={onProducts} />
      ) : null}
      {canManage && onReorder ? (
        <HeroActionChip label={copy.reorder} icon="swap-vert" onPress={onReorder} />
      ) : null}
      {canManage && onAdd ? (
        <HeroActionChip label={copy.newCategory} icon="add" variant="primary" onPress={onAdd} />
      ) : null}
    </>
  );

  if (statsOnly) {
    return (
      <View style={{ gap: spacing.sm }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
          {stats.map((s) => (
            <HeroStatPill key={s.label} label={s.label} value={s.value} tone={s.tone} compact />
          ))}
        </ScrollView>
        {showActions ? <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.sm }}>{actionNodes}</View> : null}
        <HeroRefreshFooter metaText={copy.meta} onRefresh={onRefresh} isLoading={isLoading} />
      </View>
    );
  }

  return (
    <ModuleHeader
      eyebrow={copy.eyebrow}
      title={copy.title}
      subtitle={copy.subtitle}
      stats={stats}
      actions={actionNodes}
      onBack={onBack}
      onRefresh={onRefresh}
      refreshing={isLoading}
      compact={compact}
    />
  );
}
