import React, { useState } from 'react';
import { View } from 'react-native';
import { AppButton } from '@/components/ui';
import { reportsAPI } from '@/api/reports';
import type { ReportDefinition, ReportFilters } from '@/reports/types';
import { spacing } from '@/constants/spacing';
import { normalizeApiError } from '@/utils/errors';
import { saveBlobToDevice } from '@/utils/fileTransfer';
import { useToast, useAppDialog } from '@/components/feedback';

type Props = {
  definition: ReportDefinition;
  filters: ReportFilters;
};

export function ReportExportActions({ definition, filters }: Props) {
  const toast = useToast();
  const dialog = useAppDialog();
  const [exporting, setExporting] = useState(false);

  if (!definition.exportSupported || !definition.exportType) {
    return null;
  }

  const buildExportFilters = (): Record<string, string | number | boolean | undefined> => {
    const params: Record<string, string | number | boolean | undefined> = {};
    if (definition.filters.includes('dateRange')) {
      params.from_date = filters.from_date;
      params.to_date = filters.to_date;
    }
    if (filters.branch_id) params.branch_id = filters.branch_id;
    if (filters.warehouse_id) params.warehouse_id = filters.warehouse_id;
    return params;
  };

  const runExport = async (format: 'pdf' | 'excel') => {
    setExporting(true);
    try {
      const blob = await reportsAPI.exportReport(definition.exportType!, format, buildExportFilters());
      const ext = format === 'pdf' ? 'pdf' : 'xlsx';
      const filename = `report-${definition.id}-${filters.to_date}.${ext}`;
      const saved = await saveBlobToDevice(blob, filename, {
        mimeType:
          format === 'pdf'
            ? 'application/pdf'
            : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        dialogTitle: definition.title,
      });
      if (!saved.shared && saved.uri) {
        await dialog.alert({ title: 'تم الحفظ', message: `تم حفظ الملف في:\n${saved.uri}`, tone: 'info' });
      }
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setExporting(false);
    }
  };

  return (
    <View style={{ flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap' }}>
      <AppButton title="Excel" variant="outline" size="sm" disabled={exporting} onPress={() => void runExport('excel')} />
      <AppButton title="PDF" variant="outline" size="sm" disabled={exporting} onPress={() => void runExport('pdf')} />
    </View>
  );
}

export function ReportExportButton({ supported }: { supported?: boolean }) {
  if (!supported) return null;
  return <AppButton title="تصدير" variant="secondary" disabled style={{ opacity: 0.85 }} />;
}
