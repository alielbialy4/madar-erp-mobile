import React from 'react';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import { purchaseReturnsAPI } from '@/api/purchases';
import { DetailScreen } from '@/screens/shared/DetailScreen';
import { AppListItem } from '@/components/ui';
import { MadarSection, MadarSurface } from '@/components/madar';
import { dateText, money, numberText , asText } from '@/utils/format';
import type { MoreStackParamList } from '@/types/navigation';

type Nav = NativeStackNavigationProp<MoreStackParamList, 'PurchaseReturnDetail'>;
type Route = RouteProp<MoreStackParamList, 'PurchaseReturnDetail'>;

export function PurchaseReturnDetailScreen({ navigation, route }: { navigation: Nav; route: Route }) {
  const id = route.params.id;
  return (
    <DetailScreen
      title="مرتجع شراء"
      onBack={navigation.goBack}
      loader={() => purchaseReturnsAPI.getById(id)}
      fields={[
        { label: 'المرجع', value: (i) => asText(i.reference_no ?? i.id, '—'), ltr: true },
        { label: 'التاريخ', value: (i) => dateText(String(i.created_at ?? '')) },
        { label: 'الإجمالي', value: (i) => money(i.total ?? 0) },
        { label: 'السبب', value: (i) => asText(i.reason, '—') },
      ]}
    >
      {(doc) => {
        const items = Array.isArray(doc.items) ? (doc.items as Record<string, unknown>[]) : [];
        return (
          <MadarSection title="الأصناف">
            <MadarSurface padded={false}>
              {items.map((it, index) => {
                const nestedProduct =
                  (it.product as Record<string, unknown> | undefined) ??
                  ((it.purchase_item as Record<string, unknown> | undefined)?.product as Record<string, unknown> | undefined);
                const itemTitle = asText(nestedProduct?.name ?? it.product_name, 'صنف');
                return (
                  <AppListItem
                    key={String(it.id ?? index)}
                    title={itemTitle}
                    subtitle={it.subtotal != null ? `الإجمالي: ${money(it.subtotal)}` : undefined}
                    meta={`× ${numberText(it.quantity)}`}
                  />
                );
              })}
            </MadarSurface>
          </MadarSection>
        );
      }}
    </DetailScreen>
  );
}
