import React from 'react';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { FormScreenLayout } from '@/components/layout';
import { AppBadge } from '@/components/ui';
import { ProductRecipeBuilder } from '@/components/products/ProductRecipeBuilder';
import { useProductFormContext } from '@/components/products/ProductFormContext';
import { numberText } from '@/utils/format';
import type { ProductsStackParamList } from '@/types/navigation';

type Nav = NativeStackNavigationProp<ProductsStackParamList, 'ProductFormRecipe'>;

export function ProductFormRecipeScreen({ navigation }: { navigation: Nav }) {
  const form = useProductFormContext();
  const activeCount = form.recipes.filter((r) => Boolean(r.ingredient_product_id)).length;

  return (
    <FormScreenLayout
      title="مكونات الوصفة"
      subtitle="مكونات الخصم التلقائي عند البيع"
      onBack={navigation.goBack}
      onCancel={navigation.goBack}
      cancelLabel="رجوع"
      onSave={navigation.goBack}
      saveLabel="حفظ الوصفة والعودة"
      heroTitle={form.name?.trim() ? `وصفة «${form.name.trim()}»` : 'بناء وصفة المنتج'}
      heroSubtitle="تُخصم كميات الخامات المحددة تلقائياً من المخزون مع احتساب نسبة الهالك عند كل عملية بيع"
      heroBadge={<AppBadge label={`${numberText(activeCount)} مكون في الوصفة`} tone={activeCount > 0 ? 'success' : 'neutral'} dot />}
    >
      <ProductRecipeBuilder
        recipes={form.recipes}
        onChange={form.setRecipes}
        warehouses={form.warehouses}
        productVariants={form.productVariants}
        optionGroups={form.optionGroups}
        currentProductId={form.productId}
        recipeCostPreview={form.recipeCostPreview}
        onAddRawMaterial={() => navigation.push('ProductForm', { mode: 'raw_material' })}
      />
    </FormScreenLayout>
  );
}
