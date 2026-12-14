import React, { useState } from 'react';
import { View } from 'react-native';
import { AppButton } from '@/components/ui';
import { reportsAPI } from '@/api/reports';
import { buildReportQueryParams } from '@/hooks/useReport';
import { usePermissions } from '@/hooks/usePermissions';
import type { ReportDefinition, ReportFilters } from '@/reports/types';
import { spacing } from '@/constants/spacing';
import { normalizeApiError } from '@/utils/errors';
import { downloadApiFileToDevice, saveBlobToDevice } from '@/utils/fileTransfer';
import { useToast, useAppDialog } from '@/components/feedback';

type Props = {
  definition: ReportDefinition;
  filters: ReportFilters;
};

export function ReportExportActions({ definition, filters }: Props) {
  const toast = useToast();
  const dialog = useAppDialog();
  const { can } = usePermissions();
  const canExport = can('export_data');
  const [exporting, setExporting] = useState(false);

  if (!canExport || !definition.exportSupported || (!definition.exportEndpoint && !definition.exportType)) {
    return null;
  }

  const formats = definition.exportFormats ?? (definition.exportEndpoint ? ['xlsx', 'csv'] : ['xlsx', 'pdf']);

  const runExport = async (format: 'xlsx' | 'csv' | 'pdf') => {
    setExporting(true);
    try {
      const exportParams = buildReportQueryParams(definition, filters, 1, true);
      const ext = format;
      const dateStamp = filters.to_date || new Date().toISOString().slice(0, 10);
      const filename = `report-${definition.id}-${dateStamp}.${ext}`;
      const mimeType =
        format === 'pdf'
          ? 'application/pdf'
          : format === 'csv'
            ? 'text/csv'
            : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

      let saved;
      if (definition.exportEndpoint) {
        saved = await downloadApiFileToDevice(definition.exportEndpoint, filename, {
          params: {
            ...(exportParams as Record<string, string | number | boolean | (string | number)[] | undefined>),
            format,
          } as Record<string, string | number | boolean | undefined>,
          mimeType,
          dialogTitle: definition.title,
        });
      } else {
        const legacyFormat = format === 'pdf' ? 'pdf' : 'excel';
        const blob = await reportsAPI.exportReport(definition.exportType!, legacyFormat, exportParams);
        saved = await saveBlobToDevice(blob, filename, {
          mimeType,
          dialogTitle: definition.title,
        });
      }

      toast.success('تم تصدير التقرير بنجاح');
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
      {formats.includes('xlsx') ? (
        <AppButton
          title="Excel"
          variant="secondary"
          size="sm"
          leftIcon="download"
          loading={exporting}
          disabled={exporting}
          onPress={() => void runExport('xlsx')}
        />
      ) : null}
      {formats.includes('csv') ? (
        <AppButton
          title="CSV"
          variant="secondary"
          size="sm"
          leftIcon="download"
          loading={exporting}
          disabled={exporting}
          onPress={() => void runExport('csv')}
        />
      ) : null}
      {formats.includes('pdf') ? (
        <AppButton
          title="PDF"
          variant="secondary"
          size="sm"
          leftIcon="download"
          loading={exporting}
          disabled={exporting}
          onPress={() => void runExport('pdf')}
        />
      ) : null}
    </View>
  );
}

export function ReportExportButton({ supported }: { supported?: boolean }) {
  if (!supported) return null;
  return <AppButton title="تصدير" variant="secondary" disabled style={{ opacity: 0.85 }} />;
}
