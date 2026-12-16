import React from 'react';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { purchaseReturnsAPI } from '@/api/purchases';
import { docRowMeta, docRowSubtitle, docRowTitle, ResourceListScreen } from '@/components/inventory/ResourceListScreen';
import type { MoreStackParamList } from '@/types/navigation';

type Nav = NativeStackNavigationProp<MoreStackParamList, 'PurchaseReturnsList'>;

export function PurchaseReturnsListScreen({ navigation }: { navigation: Nav }) {
  return (
    <ResourceListScreen
      title="مرتجعات الشراء"
      subtitle="سجل مرتجعات الموردين."
      eyebrow="المشتريات"
      surface="purchaseReturns"
      searchEnabled={false}
      loader={(params) => purchaseReturnsAPI.getAll(params)}
      onBack={navigation.goBack}
      onItemPress={(row) => navigation.navigate('PurchaseReturnDetail', { id: Number(row.id) })}
      mapRow={(row) => {
        const status = typeof row.status === 'string' && row.status.trim() ? row.status : 'completed';
        const isCancelled = status === 'cancelled' || status === 'canceled';
        return {
          title: docRowTitle(row, 'مرتجع'),
          subtitle: docRowSubtitle(row),
          meta: docRowMeta(row),
          badgeLabel: status,
          badgeTone: isCancelled ? 'danger' : 'success',
          icon: 'undo',
        };
      }}
      emptyTitle="لا توجد مرتجعات"
    />
  );
}
