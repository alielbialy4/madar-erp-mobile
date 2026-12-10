import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useTranslation } from 'react-i18next';
import { AppScreen, ModuleHeader } from '@/components/layout';
import { AppBadge, AppButton, AppSelect, AppText as Text } from '@/components/ui';
import { AppEmptyState, AppInlineAlert, useToast } from '@/components/feedback';
import { DenseRow, MadarSection, MadarSurface } from '@/components/madar';
import {
  importExportAPI,
  runImportExportChunkLoop,
  type ImportExportModuleInfo,
  type ImportExportOperation,
} from '@/api/importExport';
import { useColors } from '@/hooks/useColors';
import { fonts } from '@/constants/fonts';
import { flexRow, textLtr, textStart } from '@/constants/layout';
import { radius, rowHeight, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { normalizeApiError } from '@/utils/errors';

function statusTone(status: string): 'default' | 'success' | 'warning' | 'danger' | 'info' | 'neutral' {
  if (status === 'completed') return 'success';
  if (status === 'failed' || status === 'error') return 'danger';
  if (status === 'preview_ready') return 'info';
  if (['processing', 'preview_processing', 'validating', 'confirmed', 'uploaded'].includes(status)) return 'warning';
  return 'neutral';
}

function formatModuleLabel(key: string, riskClass: string, lang: string): string {
  const isEn = lang.startsWith('en');
  const isFr = lang.startsWith('fr');
  const moduleNames: Record<string, { ar: string; en: string; fr: string }> = {
    categories: { ar: 'التصنيفات', en: 'Categories', fr: 'Catégories' },
    products: { ar: 'المنتجات', en: 'Products', fr: 'Produits' },
    raw_materials: { ar: 'المواد الخام', en: 'Raw Materials', fr: 'Matières premières' },
    customers: { ar: 'العملاء', en: 'Customers', fr: 'Clients' },
    suppliers: { ar: 'الموردون', en: 'Suppliers', fr: 'Fournisseurs' },
    expenses: { ar: 'المصروفات', en: 'Expenses', fr: 'Dépenses' },
    inventory_opening_balances: { ar: 'أرصدة المخزون الافتتاحية', en: 'Opening Inventory Balances', fr: 'Soldes initiaux de stock' },
    sales: { ar: 'المبيعات', en: 'Sales', fr: 'Ventes' },
    purchases: { ar: 'المشتريات', en: 'Purchases', fr: 'Achats' },
  };
  const riskNames: Record<string, { ar: string; en: string; fr: string }> = {
    normal: { ar: 'عادي', en: 'Standard', fr: 'Standard' },
    low: { ar: 'منخفض', en: 'Low risk', fr: 'Risque faible' },
    medium: { ar: 'متوسط', en: 'Medium risk', fr: 'Risque moyen' },
    high: { ar: 'حساس', en: 'High sensitivity', fr: 'Sensibilité élevée' },
    financial: { ar: 'مالي', en: 'Financial', fr: 'Financier' },
  };
  const modEntry = moduleNames[key];
  const riskEntry = riskNames[riskClass];
  const modText = modEntry ? (isFr ? modEntry.fr : isEn ? modEntry.en : modEntry.ar) : key;
  const riskText = riskEntry ? (isFr ? riskEntry.fr : isEn ? riskEntry.en : riskEntry.ar) : riskClass;
  return riskText ? `${modText} (${riskText})` : modText;
}

function formatCommitPolicy(policy: string, lang: string): string {
  const isEn = lang.startsWith('en');
  const isFr = lang.startsWith('fr');
  const map: Record<string, { ar: string; en: string; fr: string }> = {
    valid_rows_partial_commit: {
      ar: 'اعتماد الصفوف الصحيحة وتخطي الصفوف الخاطئة',
      en: 'Commit valid rows (partial commit)',
      fr: 'Valider les lignes correctes (validation partielle)',
    },
    all_or_nothing: {
      ar: 'اعتماد الكل أو إلغاء الكل عند وجود خطأ',
      en: 'All or nothing (atomic commit)',
      fr: 'Tout ou rien (validation atomique)',
    },
    atomic: {
      ar: 'اعتماد ذري متكامل',
      en: 'Atomic commit',
      fr: 'Validation atomique',
    },
  };
  const entry = map[policy];
  if (!entry) return policy;
  return isFr ? entry.fr : isEn ? entry.en : entry.ar;
}

function triggerBlobDownload(blob: Blob, filename: string) {
  if (Platform.OS !== 'web' || typeof window === 'undefined' || typeof document === 'undefined') return;
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
}

export function ImportExportScreen({ navigation }: { navigation: { goBack: () => void; canGoBack?: () => boolean } }) {
  const c = useColors();
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const lang = i18n.resolvedLanguage ?? i18n.language ?? 'ar';

  const [modules, setModules] = useState<ImportExportModuleInfo[]>([]);
  const [jobs, setJobs] = useState<ImportExportOperation[]>([]);
  const [moduleKey, setModuleKey] = useState('categories');
  const [mode, setMode] = useState('create_update');
  const [webFile, setWebFile] = useState<File | null>(null);
  const [active, setActive] = useState<ImportExportOperation | null>(null);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const copy = lang.startsWith('fr')
    ? {
        eyebrow: 'Système & Données',
        title: t('importExport.title', { defaultValue: 'Import / Export de données' }),
        subtitle: t('importExport.subtitle', {
          defaultValue:
            'Échange de données en masse par étapes sécurisées. Utilisez Reprendre pour continuer une opération interrompue.',
        }),
        moduleSection: t('importExport.module', { defaultValue: 'Module' }),
        modeLabel: t('importExport.mode', { defaultValue: 'Mode d’importation' }),
        createOnly: t('importExport.createOnly', { defaultValue: 'Création uniquement' }),
        updateOnly: t('importExport.updateOnly', { defaultValue: 'Mise à jour uniquement' }),
        createUpdate: t('importExport.createUpdate', { defaultValue: 'Création + mise à jour' }),
        commitPolicy: t('importExport.commitPolicy', { defaultValue: 'Politique de validation' }),
        importSection: t('importExport.import', { defaultValue: 'Importer' }),
        downloadTemplate: t('importExport.downloadTemplate', { defaultValue: 'Télécharger le modèle CSV' }),
        chooseFile: 'Choisir un fichier (.csv / .xlsx)',
        uploadValidate: t('importExport.uploadValidate', { defaultValue: 'Téléverser et valider' }),
        confirmImport: t('importExport.confirmImport', { defaultValue: 'Confirmer l’importation' }),
        exportSection: t('importExport.export', { defaultValue: 'Exporter' }),
        exportCsv: t('importExport.exportCsv', { defaultValue: 'Exporter CSV' }),
        exportXlsx: t('importExport.exportXlsx', { defaultValue: 'Exporter XLSX' }),
        largeCsvHint: t('importExport.largeCsvHint', {
          defaultValue: 'Pour les grands volumes, le format CSV est recommandé.',
        }),
        historySection: t('importExport.history', { defaultValue: 'Opérations récentes' }),
        emptyHistory: t('importExport.emptyHistory', { defaultValue: 'Aucune opération récente' }),
        resume: t('importExport.resume', { defaultValue: 'Reprendre' }),
      }
    : lang.startsWith('en')
      ? {
          eyebrow: 'System & Data',
          title: t('importExport.title', { defaultValue: 'Data Import / Export' }),
          subtitle: t('importExport.subtitle', {
            defaultValue:
              'Bulk data exchange in small safe steps. Closing pauses processing; use Resume to continue.',
          }),
          moduleSection: t('importExport.module', { defaultValue: 'Module' }),
          modeLabel: t('importExport.mode', { defaultValue: 'Import Mode' }),
          createOnly: t('importExport.createOnly', { defaultValue: 'Create only' }),
          updateOnly: t('importExport.updateOnly', { defaultValue: 'Update only' }),
          createUpdate: t('importExport.createUpdate', { defaultValue: 'Create + update' }),
          commitPolicy: t('importExport.commitPolicy', { defaultValue: 'Commit policy' }),
          importSection: t('importExport.import', { defaultValue: 'Import' }),
          downloadTemplate: t('importExport.downloadTemplate', { defaultValue: 'Download CSV template' }),
          chooseFile: 'Choose file (.csv / .xlsx)',
          uploadValidate: t('importExport.uploadValidate', { defaultValue: 'Upload & validate' }),
          confirmImport: t('importExport.confirmImport', { defaultValue: 'Confirm import' }),
          exportSection: t('importExport.export', { defaultValue: 'Export' }),
          exportCsv: t('importExport.exportCsv', { defaultValue: 'Export CSV' }),
          exportXlsx: t('importExport.exportXlsx', { defaultValue: 'Export XLSX' }),
          largeCsvHint: t('importExport.largeCsvHint', {
            defaultValue: 'For large datasets, CSV is recommended.',
          }),
          historySection: t('importExport.history', { defaultValue: 'Recent operations' }),
          emptyHistory: t('importExport.emptyHistory', { defaultValue: 'No recent operations' }),
          resume: t('importExport.resume', { defaultValue: 'Resume' }),
        }
      : {
          eyebrow: 'النظام والبيانات',
          title: 'استيراد وتصدير البيانات',
          subtitle: 'تبادل البيانات الجماعية على دفعات آمنة؛ يمكنك استئناف أي عملية متوقفة من السجل أدناه.',
          moduleSection: 'الوحدة المستهدفة',
          modeLabel: 'وضع الاستيراد',
          createOnly: 'إنشاء جديد فقط',
          updateOnly: 'تحديث الحالي فقط',
          createUpdate: 'إنشاء + تحديث',
          commitPolicy: 'سياسة الاعتماد',
          importSection: 'الاستيراد',
          downloadTemplate: 'تنزيل قالب CSV',
          chooseFile: 'اختيار ملف (.csv / .xlsx)',
          uploadValidate: 'رفع والتحقق',
          confirmImport: 'تأكيد الاستيراد',
          exportSection: 'التصدير',
          exportCsv: 'تصدير CSV',
          exportXlsx: 'تصدير XLSX',
          largeCsvHint: 'للحجوم الكبيرة يُوصى بصيغة CSV.',
          historySection: 'العمليات الأخيرة',
          emptyHistory: 'لا توجد عمليات استيراد أو تصدير حديثة',
          resume: 'استئناف',
        };

  const refresh = useCallback(async () => {
    try {
      const [m, j] = await Promise.all([importExportAPI.modules(), importExportAPI.jobs()]);
      const moduleRows = m?.data ?? [];
      setModules(moduleRows);
      setJobs(j?.data ?? []);
      if (moduleRows.length > 0 && !moduleRows.some((item) => item.key === moduleKey)) {
        setModuleKey(moduleRows[0]!.key);
      }
      setError(null);
    } catch (err) {
      setError(normalizeApiError(err).message);
    }
  }, [moduleKey]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const selected = modules.find((m) => m.key === moduleKey);

  const handlePickWebFile = () => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') {
      toast.error('رفع ملفات الاستيراد الجماعي مدعوم عبر المتصفح (Expo Web / سطح المكتب).');
      return;
    }
    if (!fileInputRef.current) {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.csv,.xlsx';
      input.onchange = (ev) => {
        const target = ev.target as HTMLInputElement;
        setWebFile(target.files?.[0] ?? null);
      };
      fileInputRef.current = input;
    }
    fileInputRef.current.value = '';
    fileInputRef.current.click();
  };

  const handleDownloadTemplate = async () => {
    try {
      const res = await importExportAPI.downloadTemplate(moduleKey, 'csv');
      triggerBlobDownload(res.data, `${moduleKey}_template.csv`);
      toast.success(`${moduleKey}_template.csv`);
    } catch (err) {
      setError(normalizeApiError(err).message);
    }
  };

  const startImport = async () => {
    if (!webFile) return;
    setBusy(true);
    setError(null);
    try {
      const uploaded = await importExportAPI.uploadWebFile(moduleKey, webFile, mode);
      let op = uploaded.data;
      setActive(op);
      op = await runImportExportChunkLoop(op, importExportAPI.processPreviewChunk, setActive);
      setActive(op);
      if (op.status !== 'preview_ready') {
        setError(op.error_message || 'تعذر تجهيز معاينة الاستيراد');
      }
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setBusy(false);
      void refresh();
    }
  };

  const confirmAndProcess = async () => {
    if (!active) return;
    setBusy(true);
    setError(null);
    try {
      const confirmed = await importExportAPI.confirm(active.id);
      let op = confirmed.data;
      setActive(op);
      op = await runImportExportChunkLoop(op, importExportAPI.processNextChunk, setActive);
      setActive(op);
      toast.success(copy.confirmImport);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setBusy(false);
      void refresh();
    }
  };

  const resumeJob = async (job: ImportExportOperation) => {
    setBusy(true);
    setError(null);
    try {
      let op = job;
      setActive(op);
      if (['uploaded', 'validating', 'preview_processing'].includes(op.status)) {
        op = await runImportExportChunkLoop(op, importExportAPI.processPreviewChunk, setActive);
      } else if (['confirmed', 'processing'].includes(op.status)) {
        op = await runImportExportChunkLoop(op, importExportAPI.processNextChunk, setActive);
      }
      setActive(op);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setBusy(false);
      void refresh();
    }
  };

  const startExport = async (format: 'csv' | 'xlsx') => {
    setBusy(true);
    setError(null);
    try {
      const started = await importExportAPI.startExport(moduleKey, { format, scope: 'all' });
      let op = started.data;
      setActive(op);
      op = await runImportExportChunkLoop(op, importExportAPI.processNextChunk, setActive);
      setActive(op);
      if (op.status === 'completed') {
        const blobRes = await importExportAPI.downloadResult(op.id);
        triggerBlobDownload(blobRes.data, `${moduleKey}_export.${format}`);
        toast.success(`${moduleKey}_export.${format}`);
      }
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setBusy(false);
      void refresh();
    }
  };

  const progressPct =
    active && active.total > 0 ? Math.min(100, Math.round((active.processed / active.total) * 100)) : 0;

  return (
    <AppScreen
      title={copy.title}
      noHeader
      refreshing={refreshing}
      onRefresh={() => {
        setRefreshing(true);
        void refresh().finally(() => setRefreshing(false));
      }}
    >
      <ModuleHeader
        eyebrow={copy.eyebrow}
        title={copy.title}
        subtitle={copy.subtitle}
        onBack={navigation.canGoBack?.() !== false ? navigation.goBack : undefined}
        onRefresh={() => void refresh()}
        refreshing={refreshing}
        compact
      />

      {error ? <AppInlineAlert tone="danger" message={error} /> : null}

      <MadarSection title={copy.moduleSection}>
        <MadarSurface style={styles.sectionCard}>
          <View style={styles.controlsGrid}>
            <View style={styles.controlCol}>
              <AppSelect
                label={copy.moduleSection}
                value={moduleKey}
                disabled={busy || modules.length === 0}
                options={modules.map((m) => ({
                  value: m.key,
                  label: formatModuleLabel(m.key, m.risk_class, lang),
                }))}
                onChange={setModuleKey}
              />
            </View>

            {selected?.supports_import ? (
              <View style={styles.controlCol}>
                <AppSelect
                  label={copy.modeLabel}
                  value={mode}
                  disabled={busy}
                  options={[
                    { value: 'create', label: copy.createOnly },
                    { value: 'update', label: copy.updateOnly },
                    { value: 'create_update', label: copy.createUpdate },
                  ]}
                  onChange={setMode}
                />
              </View>
            ) : null}
          </View>

          {selected ? (
            <Text style={[styles.policyNote, { color: c.textMuted }]}>
              {`${copy.commitPolicy}: ${formatCommitPolicy(selected.commit_policy, lang)}`}
            </Text>
          ) : null}
        </MadarSurface>
      </MadarSection>

      <MadarSection title={copy.importSection}>
        <MadarSurface style={styles.sectionCard}>
          <View style={styles.actionsRow}>
            <AppButton
              title={copy.downloadTemplate}
              variant="outline"
              size="sm"
              disabled={!selected?.supports_import || busy}
              icon={<MaterialIcons name="download" size={16} color={c.text} />}
              onPress={() => void handleDownloadTemplate()}
            />
            <AppButton
              title={webFile ? webFile.name : copy.chooseFile}
              variant="secondary"
              size="sm"
              disabled={!selected?.supports_import || busy}
              icon={<MaterialIcons name="attach-file" size={16} color={c.text} />}
              onPress={handlePickWebFile}
            />
            <AppButton
              title={copy.uploadValidate}
              size="sm"
              disabled={!webFile || busy || !selected?.supports_import}
              loading={busy}
              icon={<MaterialIcons name="upload" size={16} color={c.primaryForeground} />}
              onPress={() => void startImport()}
            />
            {active?.status === 'preview_ready' ? (
              <AppButton
                title={copy.confirmImport}
                variant="success"
                size="sm"
                disabled={busy}
                onPress={() => void confirmAndProcess()}
              />
            ) : null}
          </View>

          {active ? (
            <View style={[styles.progressBox, { backgroundColor: c.surfaceMuted, borderColor: c.borderSubtle }]}>
              <View style={styles.progressHeader}>
                <AppBadge label={active.status} tone={statusTone(active.status)} />
                <Text numeric translate={false} style={[styles.progressCount, { color: c.text }]}>
                  {`${active.processed}/${active.total} (${progressPct}%)`}
                </Text>
              </View>
              <View style={[styles.progressTrack, { backgroundColor: c.border }]}>
                <View
                  style={[
                    styles.progressFill,
                    { backgroundColor: c.accent, width: `${progressPct}%` as `${number}%` },
                  ]}
                />
              </View>
              <Text translate={false} style={[styles.progressSummary, { color: c.textMuted }]}>
                {`+${active.created} · ~${active.updated} · -${active.skipped} · !${active.failed}`}
              </Text>
            </View>
          ) : null}
        </MadarSurface>
      </MadarSection>

      <MadarSection title={copy.exportSection}>
        <MadarSurface style={styles.sectionCard}>
          <View style={styles.actionsRow}>
            <AppButton
              title={copy.exportCsv}
              size="sm"
              disabled={!selected?.supports_export || busy}
              loading={busy}
              icon={<MaterialIcons name="file-download" size={16} color={c.primaryForeground} />}
              onPress={() => void startExport('csv')}
            />
            <AppButton
              title={copy.exportXlsx}
              variant="outline"
              size="sm"
              disabled={!selected?.supports_export || busy}
              icon={<MaterialIcons name="table-view" size={16} color={c.text} />}
              onPress={() => void startExport('xlsx')}
            />
          </View>
          <Text style={[styles.policyNote, { color: c.textMuted }]}>{copy.largeCsvHint}</Text>
        </MadarSurface>
      </MadarSection>

      <MadarSection
        title={copy.historySection}
        action={jobs.length > 0 ? <AppBadge label={String(jobs.length)} tone="neutral" /> : undefined}
      >
        <MadarSurface padded={false}>
          {jobs.length === 0 ? (
            <AppEmptyState title={copy.emptyHistory} />
          ) : (
            jobs.map((job, idx) => {
              const resumable = [
                'processing',
                'preview_processing',
                'validating',
                'confirmed',
                'preview_ready',
              ].includes(job.status);
              return (
                <DenseRow
                  key={job.id}
                  height={rowHeight.operational}
                  showDivider={idx < jobs.length - 1}
                  primary={job.module_key}
                  secondary={`${job.type} · ${job.processed}/${job.total}`}
                  status={<AppBadge label={job.status} tone={statusTone(job.status)} />}
                  trailing={
                    resumable ? (
                      <AppButton
                        title={job.status === 'preview_ready' ? copy.confirmImport : copy.resume}
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onPress={() => void (job.status === 'preview_ready' ? confirmAndProcess() : resumeJob(job))}
                      />
                    ) : undefined
                  }
                />
              );
            })
          )}
        </MadarSurface>
      </MadarSection>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  sectionCard: {
    gap: spacing.md,
  },
  controlsGrid: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  controlCol: {
    flex: 1,
    minWidth: 200,
  },
  policyNote: {
    ...textStart,
    fontSize: typography.caption,
    fontFamily: fonts.medium,
  },
  actionsRow: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.sm,
    alignItems: 'center',
  },
  progressBox: {
    padding: spacing.md,
    borderRadius: radius.button,
    borderWidth: 1,
    gap: spacing.sm,
  },
  progressHeader: {
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  progressCount: {
    ...textLtr,
    fontSize: typography.small,
    fontFamily: fonts.bold,
  },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
  },
  progressSummary: {
    ...textLtr,
    fontSize: typography.caption,
    fontFamily: fonts.medium,
  },
});
