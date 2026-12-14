import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SalesScreen } from '@/screens/sales/SalesScreen';
import { SaleDetailScreen } from '@/screens/sales/SaleDetailScreen';
import { PartialRefundScreen } from '@/screens/refunds/PartialRefundScreen';
import { RefundsScreen } from '@/screens/refunds/RefundsScreen';
import { withViewModeGuard } from '@/components/security/withViewModeGuard';
import type { SalesStackParamList } from '@/types/navigation';
import { useRtlStackScreenOptions } from './rtlScreenOptions';

const Stack = createNativeStackNavigator<SalesStackParamList>();
const GuardedSalesHome = withViewModeGuard(SalesScreen, ['branch']);
const GuardedSaleDetail = withViewModeGuard(SaleDetailScreen, ['branch']);
const GuardedPartialRefund = withViewModeGuard(PartialRefundScreen, ['branch']);
const GuardedRefunds = withViewModeGuard(RefundsScreen, ['branch']);

export function SalesStack() {
  const screenOptions = useRtlStackScreenOptions();
  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen name="SalesHome" component={GuardedSalesHome} />
      <Stack.Screen name="SaleDetail" component={GuardedSaleDetail} />
      <Stack.Screen name="PartialRefund" component={GuardedPartialRefund} />
      <Stack.Screen name="Refunds" component={GuardedRefunds} />
    </Stack.Navigator>
  );
}
