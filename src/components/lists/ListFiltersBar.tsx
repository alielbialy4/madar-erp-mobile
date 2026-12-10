import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppSelect } from '@/components/ui';
import { spacing } from '@/constants/spacing';

export type ProductListFilters = {
  category_id?: string | null;
  stock_status?: 'low' | 'out' | null;
  featured?: '0' | '1' | null;
  active?: '0' | '1' | null;
  sort_by?:
    | 'name'
    | 'barcode'
    | 'category'
    | 'cost_price'
    | 'selling_price'
    | 'stock_quantity'
    | 'inventory_mode'
    | 'active'
    | 'featured'
    | 'product_role'
    | 'avg_cost'
    | 'min_stock_alert'
    | null;
  sort_dir?: 'asc' | 'desc' | null;
  include_raw_materials?: boolean;
  product_role?: string | null;
  raw_status?: 'low' | 'expiry' | 'inactive' | null;
};

type CategoryOption = { id: number; name: string };

type Props = {
  categories: CategoryOption[];
  filters: ProductListFilters;
  onChange: (next: ProductListFilters) => void;
};

export function ListFiltersBar({ categories, filters, onChange }: Props) {
  const { i18n } = useTranslation();
  const lang = i18n.resolvedLanguage ?? i18n.language ?? 'ar';
  const copy = lang.startsWith('fr')
    ? {
        all: 'Tout',
        category: 'Catégorie',
        stock: 'Stock',
        low: 'Stock bas',
        out: 'Rupture',
        featured: 'Mis en avant',
        featuredYes: 'Mis en avant',
        featuredNo: 'Standard',
      }
    : lang.startsWith('en')
      ? {
          all: 'All',
          category: 'Category',
          stock: 'Stock',
          low: 'Low stock',
          out: 'Out of stock',
          featured: 'Featured',
          featuredYes: 'Featured',
          featuredNo: 'Not featured',
        }
      : {
          all: 'الكل',
          category: 'التصنيف',
          stock: 'المخزون',
          low: 'منخفض',
          out: 'نفد',
          featured: 'مميز',
          featuredYes: 'مميز',
          featuredNo: 'غير مميز',
        };

  return (
    <View style={styles.wrap}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.scroll}>
        <View key="filter-category" style={styles.block}>
          <AppSelect
            label={copy.category}
            value={filters.category_id ?? ''}
            options={[
              { label: copy.all, value: '' },
              ...categories.map((c) => ({ label: c.name, value: String(c.id) })),
            ]}
            onChange={(category_id) => onChange({ ...filters, category_id: category_id || null })}
          />
        </View>
        <View key="filter-stock" style={styles.block}>
          <AppSelect
            label={copy.stock}
            value={filters.stock_status ?? ''}
            options={[
              { label: copy.all, value: '' },
              { label: copy.low, value: 'low' },
              { label: copy.out, value: 'out' },
            ]}
            onChange={(stock_status) =>
              onChange({ ...filters, stock_status: (stock_status || null) as ProductListFilters['stock_status'] })
            }
          />
        </View>
        <View key="filter-featured" style={styles.block}>
          <AppSelect
            label={copy.featured}
            value={filters.featured ?? ''}
            options={[
              { label: copy.all, value: '' },
              { label: copy.featuredYes, value: '1' },
              { label: copy.featuredNo, value: '0' },
            ]}
            onChange={(featured) =>
              onChange({ ...filters, featured: (featured || null) as ProductListFilters['featured'] })
            }
          />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
  },
  scroll: {
    gap: spacing.sm + 2,
    alignItems: 'flex-end',
  },
  block: {
    minWidth: 152,
  },
});
