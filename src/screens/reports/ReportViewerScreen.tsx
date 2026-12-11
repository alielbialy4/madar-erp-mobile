import React, { useEffect } from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { MoreStackParamList } from '@/types/navigation';
import { BaseReportScreen } from './BaseReportScreen';
import { FinancialAccountsReportScreen } from './FinancialAccountsReportScreen';
import { ReportsOverviewScreen } from './ReportsOverviewScreen';
import { SavedReportsScreen } from './SavedReportsScreen';

type Props = NativeStackScreenProps<MoreStackParamList, 'ReportViewer'>;

export function ReportViewerScreen({ navigation, route }: Props) {
  useEffect(() => {
    if (route.params.reportId === 'raw-materials') {
      navigation.replace('RawMaterialsReport', { initialFilters: route.params.initialFilters });
    }
  }, [navigation, route.params.initialFilters, route.params.reportId]);

  if (route.params.reportId === 'reports-overview') {
    return <ReportsOverviewScreen navigation={navigation} initialFilters={route.params.initialFilters} />;
  }
  if (route.params.reportId === 'financial-accounts') {
    return <FinancialAccountsReportScreen navigation={navigation} initialFilters={route.params.initialFilters} />;
  }
  if (route.params.reportId === 'saved-reports') {
    return <SavedReportsScreen navigation={navigation} />;
  }
  if (route.params.reportId === 'raw-materials') {
    return null;
  }
  return <BaseReportScreen reportId={route.params.reportId} initialFilters={route.params.initialFilters} navigation={navigation} />;
}
