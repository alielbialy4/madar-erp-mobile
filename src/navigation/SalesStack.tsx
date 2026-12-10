import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SalesScreen } from '@/screens/sales/SalesScreen';
import { SaleDetailScreen } from '@/screens/sales/SaleDetailScreen';
import { PartialRefundScreen } from '@/screens/refunds/PartialRefundScreen';
import { RefundsScreen } from '@/screens/refunds/RefundsScreen';
import { withViewModeGuard } from '@/components/security/withViewModeGuard';
import type { SalesStackParamList } from '@/types/navigation';
import { rtlStackScreenOptions } from './rtlScreenOptions';

const Stack = createNativeStackNavigator<SalesStackParamList>();
const GuardedSalesHome = withViewModeGuard(SalesScreen, ['branch']);

export function SalesStack() {
  return (
    <Stack.Navigator screenOptions={rtlStackScreenOptions}>
      <Stack.Screen name="SalesHome" component={GuardedSalesHome} />
      <Stack.Screen name="SaleDetail" component={SaleDetailScreen} />
      <Stack.Screen name="PartialRefund" component={PartialRefundScreen} />
      <Stack.Screen name="Refunds" component={RefundsScreen} />
    </Stack.Navigator>
  );
}
