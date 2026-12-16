import React, { useCallback, useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { AppBottomSheet, ListScreenLayout } from '@/components/layout';
import { AppBanner } from '@/components/feedback';
import { AppBadge, AppButton, AppSelect, AppText as Text } from '@/components/ui';
import { DenseRow, MadarSection, MadarSurface } from '@/components/madar';
import { ResourceList } from '@/components/lists';
import {
  importExportAPI,
  runImportExportChunkLoop,
  type ImportExportModuleInfo,
  type ImportExportOperation,
} from '@/api/importExport';
import { extractArray, extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { asText, dateText } from '@/utils/format';
import { spacing } from '@/constants/spacing';

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const dataUrl = String(reader.result ?? '');
      resolve(dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

async function shareBlob(blob: Blob, filename: string, mimeType: string) {
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
    return;
  }
  const base64 = await blobToBase64(blob);
  const dir = FileSystem.cacheDirectory ?? FileSystem.documentDirectory;
  if (!dir) throw new Error('تعذر الوصول إلى مجلد الملفات على الجهاز.');
  const path = `${dir}${filename}`;
  await FileSystem.writeAsStringAsync(path, base64, { encoding: FileSystem.EncodingType.Base64 });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(path, { mimeType, dialogTitle: filename });
  }
}

function unwrapOperation(payload: unknown): ImportExportOperation {
  const data = extractData<ImportExportOperation>(payload as never) ?? (payload as ImportExportOperation);
  return data;
}

const IMPORT_EXPORT_MODULE_LABELS: Record<string, string> = {
  products: 'المنتجات',
  categories: 'التصنيفات',
  customers: 'العملاء',
  suppliers: 'الموردون',
  opening_stock: 'الأرصدة الافتتاحية',
  sales: 'المبيعات',
  expenses: 'المصروفات',
  raw_materials: 'الخامات',
};

const IMPORT_EXPORT_RISK_LABELS: Record<string, string> = {
  normal: 'عادي',
  controlled: 'خاضع للتحكم',
  export_only: 'تصدير فقط',
  high: 'حساس',
};

const IMPORT_EXPORT_POLICY_LABELS: Record<string, string> = {
  valid_rows_partial_commit: 'اعتماد الصفوف الصالحة',
  atomic_all_or_nothing: 'الكل أو لا شيء',
  export_only: 'تصدير فقط',
};

const IMPORT_EXPORT_JOB_LABELS: Record<string, string> = {
  export: 'تصدير',
  import: 'استيراد',
  pending: 'معلق',
  processing: 'قيد التنفيذ',
  completed: 'مكتمل',
  done: 'مكتمل',
  failed: 'فاشل',
};

function labelForMap(map: Record<string, string>, raw: unknown): string {
  const key = String(raw ?? '').trim();
  if (!key) return '—';
  return map[key] ?? map[key.toLowerCase()] ?? key;
}

export function ImportExportScreen({ navigation }: { navigation: any }) {
  const [modules, setModules] = useState<ImportExportModuleInfo[]>([]);
  const [jobs, setJobs] = useState<ImportExportOperation[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyModule, setBusyModule] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [selectedModule, setSelectedModule] = useState<ImportExportModuleInfo | null>(null);
  const [importMode, setImportMode] = useState('preview');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [modulesRes, jobsRes] = await Promise.all([importExportAPI.modules(), importExportAPI.jobs({ per_page: '30' })]);
      const modulePayload = extractData<{ modules?: ImportExportModuleInfo[] }>(modulesRes as never) ?? modulesRes.data;
      const moduleList = Array.isArray(modulePayload)
        ? modulePayload
        : Array.isArray((modulePayload as { modules?: ImportExportModuleInfo[] })?.modules)
          ? (modulePayload as { modules: ImportExportModuleInfo[] }).modules
          : extractArray<ImportExportModuleInfo>(modulesRes);
      setModules(moduleList);
      setJobs(extractArray<ImportExportOperation>(jobsRes));
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const runExport = async (moduleKey: string, format: 'csv' | 'xlsx') => {
    setBusyModule(moduleKey);
    setProgress('بدء التصدير...');
    setError(null);
    try {
      const startRes = await importExportAPI.startExport(moduleKey, { format, scope: 'all' });
      let op = unwrapOperation(startRes);
      op = await runImportExportChunkLoop(
        op,
        async (id) => unwrapOperation(await importExportAPI.processNextChunk(id)),
        (next) => setProgress(`${next.processed}/${next.total || '?'} · ${next.status}`),
      );
      if (op.download_ready || op.status === 'completed' || op.status === 'done') {
        const blob = await importExportAPI.downloadResultBlob(op.id);
        await shareBlob(blob, op.filename || `${moduleKey}-export.${format}`, format === 'csv' ? 'text/csv' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      }
      await load();
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setBusyModule(null);
      setProgress(null);
    }
  };

  const downloadTemplate = async (moduleKey: string) => {
    setBusyModule(moduleKey);
    setError(null);
    try {
      const blob = await importExportAPI.downloadTemplateBlob(moduleKey, 'csv');
      await shareBlob(blob, `${moduleKey}-template.csv`, 'text/csv');
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setBusyModule(null);
    }
  };

  const runImport = async () => {
    if (!selectedModule) return;
    setBusyModule(selectedModule.key);
    setProgress('اختيار الملف...');
    setError(null);
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: [
          'text/csv',
          'application/vnd.ms-excel',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          '*/*',
        ],
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (picked.canceled || !picked.assets?.[0]) {
        setBusyModule(null);
        setProgress(null);
        return;
      }
      const asset = picked.assets[0];
      const formData = new FormData();
      formData.append('file', {
        uri: asset.uri,
        name: asset.name || `${selectedModule.key}.csv`,
        type: asset.mimeType || 'text/csv',
      } as unknown as Blob);
      formData.append('mode', importMode);
      setProgress('رفع الملف...');
      const uploadRes = await importExportAPI.upload(selectedModule.key, formData);
      let op = unwrapOperation(uploadRes);
      op = await runImportExportChunkLoop(
        op,
        async (id) => unwrapOperation(await importExportAPI.processPreviewChunk(id)),
        (next) => setProgress(`معاينة ${next.processed}/${next.total || '?'} · ${next.status}`),
      );
      if (importMode !== 'preview' && op.status !== 'failed') {
        setProgress('تأكيد الاستيراد...');
        op = unwrapOperation(await importExportAPI.confirm(op.id));
        op = await runImportExportChunkLoop(
          op,
          async (id) => unwrapOperation(await importExportAPI.processNextChunk(id)),
          (next) => setProgress(`تنفيذ ${next.processed}/${next.total || '?'} · ${next.status}`),
        );
      }
      setSelectedModule(null);
      await load();
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setBusyModule(null);
      setProgress(null);
    }
  };

  const downloadJob = async (job: ImportExportOperation) => {
    try {
      const blob = await importExportAPI.downloadResultBlob(job.id);
      await shareBlob(blob, job.filename || `job-${job.id}.${job.format || 'csv'}`, 'application/octet-stream');
    } catch (err) {
      setError(normalizeApiError(err).message);
    }
  };

  return (
    <ListScreenLayout
      title="الاستيراد والتصدير"
      subtitle="مهام الخادم الآمنة — معالجة متسلسلة"
      onBack={navigation.goBack}
      onRefresh={() => void load()}
      refreshing={loading}
      hero={{
        eyebrow: 'النظام',
        title: 'الاستيراد والتصدير',
        stats: [
          { label: 'الوحدات', value: modules.length },
          { label: 'المهام', value: jobs.length },
        ],
        compact: true,
      }}
    >
      {error ? <AppBanner tone="danger" message={error} /> : null}
      {progress ? <AppBanner tone="info" message={progress} /> : null}

      <MadarSection title="الوحدات">
        <View style={{ gap: spacing.sm }}>
          {modules.map((mod) => (
            <MadarSurface key={mod.key}>
              <View style={{ gap: spacing.sm }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text>{labelForMap(IMPORT_EXPORT_MODULE_LABELS, mod.key)}</Text>
                  <AppBadge label={labelForMap(IMPORT_EXPORT_RISK_LABELS, mod.risk_class)} tone={mod.risk_class === 'high' ? 'danger' : 'info'} />
                </View>
                <Text>السياسة: {labelForMap(IMPORT_EXPORT_POLICY_LABELS, mod.commit_policy)}</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
                  {mod.supports_export ? (
                    <>
                      <AppButton
                        title="تصدير CSV"
                        size="sm"
                        variant="secondary"
                        disabled={!!busyModule}
                        onPress={() => void runExport(mod.key, 'csv')}
                      />
                      <AppButton
                        title="تصدير Excel"
                        size="sm"
                        variant="secondary"
                        disabled={!!busyModule}
                        onPress={() => void runExport(mod.key, 'xlsx')}
                      />
                    </>
                  ) : null}
                  <AppButton
                    title="قالب"
                    size="sm"
                    variant="outline"
                    disabled={!!busyModule}
                    onPress={() => void downloadTemplate(mod.key)}
                  />
                  {mod.supports_import ? (
                    <AppButton
                      title="استيراد"
                      size="sm"
                      disabled={!!busyModule}
                      onPress={() => setSelectedModule(mod)}
                    />
                  ) : null}
                </View>
              </View>
            </MadarSurface>
          ))}
          {!modules.length && !loading ? <Text>لا وحدات متاحة.</Text> : null}
        </View>
      </MadarSection>

      <MadarSection title="المهام الأخيرة">
        <ResourceList
          data={jobs}
          loading={loading}
          refreshing={loading}
          error={null}
          onRefresh={() => void load()}
          emptyTitle="لا مهام"
          keyExtractor={(item, i) => String(item.id ?? i)}
          renderItem={({ item }) => (
            <DenseRow
              primary={`${labelForMap(IMPORT_EXPORT_JOB_LABELS, item.type)} · ${labelForMap(IMPORT_EXPORT_MODULE_LABELS, item.module_key)}`}
              secondary={`${item.processed}/${item.total || 0} · ${dateText(asText((item as { created_at?: string }).created_at, ''))}`}
              status={<AppBadge label={labelForMap(IMPORT_EXPORT_JOB_LABELS, item.status)} tone={item.status === 'failed' ? 'danger' : 'info'} />}
              onPress={item.download_ready ? () => void downloadJob(item) : undefined}
            />
          )}
        />
      </MadarSection>

      <AppBottomSheet visible={!!selectedModule} onClose={() => setSelectedModule(null)}>
        <View style={{ gap: spacing.md }}>
          <Text>استيراد: {labelForMap(IMPORT_EXPORT_MODULE_LABELS, selectedModule?.key)}</Text>
          <AppSelect
            label="الوضع"
            value={importMode}
            onChange={setImportMode}
            options={[
              { label: 'معاينة فقط', value: 'preview' },
              { label: 'تنفيذ بعد المعاينة', value: 'commit' },
            ]}
          />
          <AppBanner
            tone="warning"
            message="الاستيراد يمر عبر معاينة ثم تأكيد على الخادم. لا تتجاوز سياسة الالتزام المحددة للوحدة."
          />
          <AppButton title={busyModule ? 'جاري العمل...' : 'اختيار ملف ورفع'} onPress={() => void runImport()} disabled={!!busyModule} />
        </View>
      </AppBottomSheet>
    </ListScreenLayout>
  );
}
