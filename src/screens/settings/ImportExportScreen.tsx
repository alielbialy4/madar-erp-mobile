import React, { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppScreen, ModuleHeader } from '@/components/layout';
import { AppBadge, AppButton, AppIcon, AppSelect, AppText as Text } from '@/components/ui';
import { AppEmptyState, AppInlineAlert, useAppDialog, useToast } from '@/components/feedback';
import { DenseRow, MadarSection, MadarSurface } from '@/components/madar';
import {
  importExportAPI,
  runImportExportChunkLoop,
  type ImportExportModuleInfo,
  type ImportExportOperation,
} from '@/api/importExport';
import {
  pickSpreadsheetDocument,
  type PickedImportDocument,
  type SavedFileResult,
} from '@/utils/fileTransfer';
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

function formatStatusLabel(status: string, lang: string): string {
  const isEn = lang.startsWith('en');
  const isFr = lang.startsWith('fr');
  const labels: Record<string, { ar: string; en: string; fr: string }> = {
    uploaded: { ar: 'تم الرفع', en: 'Uploaded', fr: 'Téléversé' },
    validating: { ar: 'قيد التحقق', en: 'Validating', fr: 'Validation' },
    preview_processing: { ar: 'تجهيز المعاينة', en: 'Preparing preview', fr: 'Préparation aperçu' },
    preview_ready: { ar: 'جاهز للمعاينة', en: 'Preview ready', fr: 'Aperçu prêt' },
    confirmed: { ar: 'تم التأكيد', en: 'Confirmed', fr: 'Confirmé' },
    processing: { ar: 'قيد المعالجة', en: 'Processing', fr: 'En cours' },
    completed: { ar: 'مكتمل', en: 'Completed', fr: 'Terminé' },
    failed: { ar: 'فشل', en: 'Failed', fr: 'Échoué' },
    error: { ar: 'خطأ', en: 'Error', fr: 'Erreur' },
  };
  const entry = labels[status];
  if (!entry) return status;
  return isFr ? entry.fr : isEn ? entry.en : entry.ar;
}

function formatOperationTypeLabel(type: 'import' | 'export', lang: string): string {
  if (lang.startsWith('fr')) return type === 'import' ? 'Import' : 'Export';
  if (lang.startsWith('en')) return type === 'import' ? 'Import' : 'Export';
  return type === 'import' ? 'استيراد' : 'تصدير';
}

function formatModuleNameOnly(key: string, lang: string): string {
  const isEn = lang.startsWith('en');
  const isFr = lang.startsWith('fr');
  const moduleNames: Record<string, { ar: string; en: string; fr: string }> = {
    categories: { ar: 'التصنيفات', en: 'Categories', fr: 'Catégories' },
    products: { ar: 'المنتجات', en: 'Products', fr: 'Produits' },
    raw_materials: { ar: 'المواد الخام', en: 'Raw Materials', fr: 'Matières premières' },
    customers: { ar: 'العملاء', en: 'Customers', fr: 'Clients' },
    suppliers: { ar: 'الموردون', en: 'Suppliers', fr: 'Fournisseurs' },
    expenses: { ar: 'المصروفات', en: 'Expenses', fr: 'Dépenses' },
    inventory_opening_balances: {
      ar: 'أرصدة المخزون الافتتاحية',
      en: 'Opening Inventory Balances',
      fr: 'Soldes initiaux de stock',
    },
    sales: { ar: 'المبيعات', en: 'Sales', fr: 'Ventes' },
    purchases: { ar: 'المشتريات', en: 'Purchases', fr: 'Achats' },
  };
  const modEntry = moduleNames[key];
  return modEntry ? (isFr ? modEntry.fr : isEn ? modEntry.en : modEntry.ar) : key;
}

function formatModuleLabel(key: string, riskClass: string, lang: string): string {
  const isEn = lang.startsWith('en');
  const isFr = lang.startsWith('fr');
  const modText = formatModuleNameOnly(key, lang);
  const riskNames: Record<string, { ar: string; en: string; fr: string }> = {
    normal: { ar: 'عادي', en: 'Standard', fr: 'Standard' },
    low: { ar: 'منخفض', en: 'Low risk', fr: 'Risque faible' },
    medium: { ar: 'متوسط', en: 'Medium risk', fr: 'Risque moyen' },
    high: { ar: 'حساس', en: 'High sensitivity', fr: 'Sensibilité élevée' },
    financial: { ar: 'مالي', en: 'Financial', fr: 'Financier' },
  };
  const riskEntry = riskNames[riskClass];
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

export function ImportExportScreen({
  navigation,
}: {
  navigation: { goBack: () => void; canGoBack?: () => boolean };
}) {
  const c = useColors();
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const dialog = useAppDialog();
  const lang = i18n.resolvedLanguage ?? i18n.language ?? 'ar';

  const [modules, setModules] = useState<ImportExportModuleInfo[]>([]);
  const [jobs, setJobs] = useState<ImportExportOperation[]>([]);
  const [moduleKey, setModuleKey] = useState('categories');
  const [mode, setMode] = useState('create_update');
  const [pickedFile, setPickedFile] = useState<PickedImportDocument | null>(null);
  const [active, setActive] = useState<ImportExportOperation | null>(null);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
        downloadTemplateCsv: t('importExport.downloadTemplate', { defaultValue: 'Modèle CSV' }),
        downloadTemplateXlsx: 'Modèle XLSX',
        chooseFile: 'Choisir un fichier (.csv / .xlsx)',
        clearFile: 'Effacer',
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
        emptyHistoryHint: t('importExport.emptyHistoryHint', {
          defaultValue: 'Importez ou exportez un module pour suivre la progression ici.',
        }),
        resume: t('importExport.resume', { defaultValue: 'Reprendre' }),
        downloadResult: 'Télécharger',
        downloadErrors: 'Erreurs CSV',
        createStat: t('importExport.create', { defaultValue: 'Créer' }),
        updateStat: t('importExport.update', { defaultValue: 'Mettre à jour' }),
        skipStat: t('importExport.skip', { defaultValue: 'Ignorer' }),
        errorStat: t('importExport.errors', { defaultValue: 'Erreurs' }),
        pauseHint: t('importExport.notBackground', {
          defaultValue: 'Le traitement se met en pause si vous quittez cette page — utilisez Reprendre ci-dessous.',
        }),
        previewSampleTitle: 'Aperçu des lignes validées',
        savedTitle: 'Fichier enregistré',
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
          downloadTemplateCsv: t('importExport.downloadTemplate', { defaultValue: 'CSV template' }),
          downloadTemplateXlsx: 'XLSX template',
          chooseFile: 'Choose file (.csv / .xlsx)',
          clearFile: 'Clear',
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
          emptyHistoryHint: t('importExport.emptyHistoryHint', {
            defaultValue: 'Import or export a module to see progress and resume paused jobs here.',
          }),
          resume: t('importExport.resume', { defaultValue: 'Resume' }),
          downloadResult: 'Download',
          downloadErrors: 'Errors CSV',
          createStat: t('importExport.create', { defaultValue: 'Create' }),
          updateStat: t('importExport.update', { defaultValue: 'Update' }),
          skipStat: t('importExport.skip', { defaultValue: 'Skip' }),
          errorStat: t('importExport.errors', { defaultValue: 'Errors' }),
          pauseHint: t('importExport.notBackground', {
            defaultValue: 'Processing pauses if you leave this page — use Resume below.',
          }),
          previewSampleTitle: 'Validated preview sample',
          savedTitle: 'File saved',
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
          downloadTemplateCsv: 'تنزيل قالب CSV',
          downloadTemplateXlsx: 'تنزيل قالب XLSX',
          chooseFile: 'اختيار ملف (.csv / .xlsx)',
          clearFile: 'مسح الملف',
          uploadValidate: 'رفع والتحقق',
          confirmImport: 'تأكيد الاستيراد',
          exportSection: 'التصدير',
          exportCsv: 'تصدير CSV',
          exportXlsx: 'تصدير XLSX',
          largeCsvHint: 'للحجوم الكبيرة يُوصى بصيغة CSV.',
          historySection: 'العمليات الأخيرة',
          emptyHistory: 'لا توجد عمليات استيراد أو تصدير حديثة',
          emptyHistoryHint: 'استورد أو صدّر أي وحدة لمتابعة التقدم واستئناف العمليات المتوقفة هنا.',
          resume: 'استئناف',
          downloadResult: 'تنزيل الملف',
          downloadErrors: 'تنزيل الأخطاء',
          createStat: 'إنشاء',
          updateStat: 'تحديث',
          skipStat: 'تخطي',
          errorStat: 'أخطاء',
          pauseHint: 'يتوقف التنفيذ مؤقتاً عند مغادرة الصفحة — استخدم زر استئناف للمتابعة.',
          previewSampleTitle: 'معاينة الصفوف قبل الاعتماد',
          savedTitle: 'تم حفظ الملف',
        };

  const notifySaved = async (saved: SavedFileResult) => {
    toast.success(saved.filename);
    if (!saved.shared && saved.uri) {
      await dialog.alert({
        title: copy.savedTitle,
        message: saved.uri,
        tone: 'info',
      });
    }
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

  const handlePickDocument = async () => {
    try {
      const doc = await pickSpreadsheetDocument();
      if (doc) {
        setPickedFile(doc);
        setError(null);
      }
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    }
  };

  const handleDownloadTemplate = async (format: 'csv' | 'xlsx') => {
    try {
      const saved = await importExportAPI.downloadTemplateToDevice(moduleKey, format);
      await notifySaved(saved);
    } catch (err) {
      setError(normalizeApiError(err).message);
    }
  };

  const startImport = async () => {
    if (!pickedFile) return;
    setBusy(true);
    setError(null);
    try {
      const uploaded = await importExportAPI.uploadDocument(moduleKey, pickedFile, mode);
      let op = uploaded.data;
      setActive(op);
      op = await runImportExportChunkLoop(op, importExportAPI.processPreviewChunk, setActive);
      setActive(op);
      if (op.status !== 'preview_ready') {
        setError(op.error_message || t('importExport.previewFailed', { defaultValue: 'تعذر تجهيز معاينة الاستيراد' }));
      }
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setBusy(false);
      void refresh();
    }
  };

  const confirmAndProcess = async (targetOp?: ImportExportOperation) => {
    const opToConfirm = targetOp ?? active;
    if (!opToConfirm) return;
    setBusy(true);
    setError(null);
    try {
      setActive(opToConfirm);
      const confirmed = await importExportAPI.confirm(opToConfirm.id);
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
    if (job.status === 'preview_ready') {
      await confirmAndProcess(job);
      return;
    }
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

  const handleDownloadJobResult = async (job: ImportExportOperation) => {
    setBusy(true);
    setError(null);
    try {
      const ext = job.format === 'xlsx' ? 'xlsx' : 'csv';
      const fallback = job.filename || `${job.module_key}_export.${ext}`;
      const saved = await importExportAPI.downloadResultToDevice(job.id, fallback);
      await notifySaved(saved);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadJobErrors = async (job: ImportExportOperation) => {
    setBusy(true);
    setError(null);
    try {
      const saved = await importExportAPI.downloadErrorsToDevice(job.id, job.module_key);
      await notifySaved(saved);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setBusy(false);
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
        const saved = await importExportAPI.downloadResultToDevice(
          op.id,
          `${moduleKey}_export.${format}`,
        );
        await notifySaved(saved);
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
  const activeImport = active?.type === 'import' ? active : null;
  const activeExport = active?.type === 'export' ? active : null;

  const formatPreviewDecisionRow = (sampleRow: Record<string, unknown>, idx: number) => {
    const rawAction = String(sampleRow.action ?? '');
    const actionLabel =
      rawAction === 'create'
        ? copy.createStat
        : rawAction === 'update'
          ? copy.updateStat
          : rawAction === 'skip'
            ? copy.skipStat
            : rawAction === 'error'
              ? copy.errorStat
              : rawAction || `#${idx + 1}`;
    const actionTone: 'success' | 'info' | 'warning' | 'danger' | 'neutral' =
      rawAction === 'create'
        ? 'success'
        : rawAction === 'update'
          ? 'info'
          : rawAction === 'skip'
            ? 'warning'
            : rawAction === 'error'
              ? 'danger'
              : 'neutral';
    const sourceRow = sampleRow.source_row != null ? Number(sampleRow.source_row) : idx + 1;
    const rowLabel = lang.startsWith('fr')
      ? `Ligne ${sourceRow}`
      : lang.startsWith('en')
        ? `Row ${sourceRow}`
        : `صف ${sourceRow}`;
    const metaObj =
      sampleRow.meta && typeof sampleRow.meta === 'object'
        ? (sampleRow.meta as Record<string, unknown>)
        : null;
    const nestedRow =
      metaObj?.row && typeof metaObj.row === 'object'
        ? (metaObj.row as Record<string, unknown>)
        : null;
    const fieldsSource = nestedRow ?? sampleRow;
    const ignored = new Set([
      '_source_row',
      'action',
      'source_row',
      'logical_key',
      'error_code',
      'error_message',
      'diffs',
      'meta',
    ]);
    const summaryPairs = Object.entries(fieldsSource)
      .filter(([k, v]) => !ignored.has(k) && v !== null && v !== undefined && String(v).trim() !== '')
      .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : String(v)}`)
      .join(' · ');
    const errorMsg =
      typeof sampleRow.error_message === 'string' && sampleRow.error_message.trim()
        ? sampleRow.error_message.trim()
        : null;
    return { actionLabel, actionTone, rowLabel, summaryPairs, errorMsg };
  };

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
              title={copy.downloadTemplateCsv}
              variant="secondary"
              size="sm"
              disabled={!selected?.supports_import || busy}
              leftIcon="download"
              onPress={() => void handleDownloadTemplate('csv')}
            />
            <AppButton
              title={copy.downloadTemplateXlsx}
              variant="secondary"
              size="sm"
              disabled={!selected?.supports_import || busy}
              leftIcon="table-view"
              onPress={() => void handleDownloadTemplate('xlsx')}
            />
            <AppButton
              title={pickedFile ? pickedFile.name : copy.chooseFile}
              variant="secondary"
              size="sm"
              disabled={!selected?.supports_import || busy}
              leftIcon="attach-file"
              onPress={() => void handlePickDocument()}
            />
            {pickedFile ? (
              <AppButton
                title={copy.clearFile}
                variant="ghost"
                size="sm"
                disabled={busy}
                onPress={() => setPickedFile(null)}
              />
            ) : null}
            <AppButton
              title={copy.uploadValidate}
              size="sm"
              disabled={!pickedFile || busy || !selected?.supports_import}
              loading={busy}
              leftIcon="upload"
              onPress={() => void startImport()}
            />
            {activeImport?.status === 'preview_ready' ? (
              <AppButton
                title={copy.confirmImport}
                variant="success"
                size="sm"
                disabled={busy}
                onPress={() => void confirmAndProcess(activeImport)}
              />
            ) : null}
          </View>

          {activeImport ? (
            <View style={[styles.progressBox, { backgroundColor: c.surfaceMuted, borderColor: c.borderSubtle }]}>
              <View style={styles.progressHeader}>
                <AppBadge label={formatStatusLabel(activeImport.status, lang)} tone={statusTone(activeImport.status)} />
                <Text numeric translate={false} style={[styles.progressCount, { color: c.text }]}>
                  {`${activeImport.processed ?? 0}/${activeImport.total ?? 0} (${progressPct}%)`}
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
              <Text translate={false} style={[styles.progressSummaryLabeled, { color: c.textMuted }]}>
                {`${copy.createStat}: ${activeImport.created ?? 0} · ${copy.updateStat}: ${activeImport.updated ?? 0} · ${copy.skipStat}: ${activeImport.skipped ?? 0} · ${copy.errorStat}: ${activeImport.failed ?? 0}`}
              </Text>
              {['processing', 'preview_processing', 'validating', 'confirmed'].includes(activeImport.status) ? (
                <Text style={[styles.policyNote, { color: c.textMuted }]}>{copy.pauseHint}</Text>
              ) : null}
              {(activeImport.failed ?? 0) > 0 ? (
                <View style={styles.actionsRow}>
                  <AppButton
                    title={copy.downloadErrors}
                    size="sm"
                    variant="secondary"
                    disabled={busy}
                    onPress={() => void handleDownloadJobErrors(activeImport)}
                  />
                </View>
              ) : null}

              {Array.isArray(activeImport.preview_sample) && activeImport.preview_sample.length > 0 ? (
                <View style={styles.previewBox}>
                  <Text style={[styles.policyNote, { color: c.text }]}>{copy.previewSampleTitle}</Text>
                  <View style={{ gap: spacing.xs }}>
                    {activeImport.preview_sample.slice(0, 5).map((sampleRow, sIdx) => {
                      const formatted = formatPreviewDecisionRow(sampleRow as Record<string, unknown>, sIdx);
                      return (
                        <View
                          key={`preview-${sIdx}`}
                          style={{
                            ...flexRow,
                            flexWrap: 'wrap',
                            alignItems: 'center',
                            gap: spacing.xs,
                            paddingVertical: 4,
                          }}
                        >
                          <AppBadge label={formatted.actionLabel} tone={formatted.actionTone} />
                          <Text translate={false} style={[styles.policyNote, { color: c.text }]}>
                            {formatted.rowLabel}
                          </Text>
                          {formatted.summaryPairs ? (
                            <Text translate={false} style={[styles.previewRowText, { color: c.textMuted }]}>
                              {formatted.summaryPairs}
                            </Text>
                          ) : null}
                          {formatted.errorMsg ? (
                            <Text translate={false} style={[styles.policyNote, { color: c.danger }]}>
                              {formatted.errorMsg}
                            </Text>
                          ) : null}
                        </View>
                      );
                    })}
                  </View>
                </View>
              ) : null}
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
              leftIcon="file-download"
              onPress={() => void startExport('csv')}
            />
            <AppButton
              title={copy.exportXlsx}
              variant="secondary"
              size="sm"
              disabled={!selected?.supports_export || busy}
              leftIcon="table-view"
              onPress={() => void startExport('xlsx')}
            />
          </View>
          <Text style={[styles.policyNote, { color: c.textMuted }]}>{copy.largeCsvHint}</Text>
          {activeExport ? (
            <View style={[styles.progressBox, { backgroundColor: c.surfaceMuted, borderColor: c.borderSubtle }]}>
              <View style={styles.progressHeader}>
                <AppBadge label={formatStatusLabel(activeExport.status, lang)} tone={statusTone(activeExport.status)} />
                <Text numeric translate={false} style={[styles.progressCount, { color: c.text }]}>
                  {`${activeExport.processed ?? 0}/${activeExport.total ?? 0} (${progressPct}%)`}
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
              {activeExport.status === 'completed' || activeExport.download_ready ? (
                <View style={styles.actionsRow}>
                  <AppButton
                    title={copy.downloadResult}
                    size="sm"
                    variant="secondary"
                    disabled={busy}
                    onPress={() => void handleDownloadJobResult(activeExport)}
                  />
                </View>
              ) : null}
            </View>
          ) : null}
        </MadarSurface>
      </MadarSection>

      <MadarSection
        title={copy.historySection}
        action={jobs.length > 0 ? <AppBadge label={String(jobs.length)} tone="neutral" /> : undefined}
      >
        <MadarSurface padded={false}>
          {jobs.length === 0 ? (
            <AppEmptyState title={copy.emptyHistory} message={copy.emptyHistoryHint} />
          ) : (
            jobs.map((job, idx) => {
              const resumable = [
                'processing',
                'preview_processing',
                'validating',
                'confirmed',
                'preview_ready',
              ].includes(job.status);
              const canDownloadResult =
                job.type === 'export' && (job.status === 'completed' || Boolean(job.download_ready));
              const canDownloadErrors = Number(job.failed ?? 0) > 0;
              const hasTrailing = resumable || canDownloadResult || canDownloadErrors;
              return (
                <DenseRow
                  key={job.id}
                  height={rowHeight.operational}
                  showDivider={idx < jobs.length - 1}
                  leading={
                    <View
                      style={{
                        width: 38,
                        height: 38,
                        borderRadius: radius.control,
                        borderWidth: 1,
                        borderColor: c.borderSubtle,
                        backgroundColor: c.surfaceMuted,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <AppIcon
                        name={job.type === 'import' ? 'upload' : 'download'}
                        size={18}
                        color={c.accent}
                        weight="duotone"
                      />
                    </View>
                  }
                  primary={formatModuleNameOnly(job.module_key, lang)}
                  secondary={`${formatOperationTypeLabel(job.type, lang)} · \u2066${job.processed}/${job.total}\u2069`}
                  status={<AppBadge label={formatStatusLabel(job.status, lang)} tone={statusTone(job.status)} dot />}
                  trailing={
                    hasTrailing ? (
                      <View style={styles.actionsRow}>
                        {resumable ? (
                          <AppButton
                            title={job.status === 'preview_ready' ? copy.confirmImport : copy.resume}
                            size="sm"
                            variant={job.status === 'preview_ready' ? 'primary' : 'secondary'}
                            disabled={busy}
                            onPress={() => void resumeJob(job)}
                          />
                        ) : null}
                        {canDownloadResult ? (
                          <AppButton
                            title={copy.downloadResult}
                            size="sm"
                            variant="secondary"
                            leftIcon="download"
                            disabled={busy}
                            onPress={() => void handleDownloadJobResult(job)}
                          />
                        ) : null}
                        {canDownloadErrors ? (
                          <AppButton
                            title={copy.downloadErrors}
                            size="sm"
                            variant="secondary"
                            leftIcon="warning-amber"
                            disabled={busy}
                            onPress={() => void handleDownloadJobErrors(job)}
                          />
                        ) : null}
                      </View>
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
  progressSummaryLabeled: {
    ...textStart,
    fontSize: typography.caption,
    fontFamily: fonts.medium,
  },
  previewBox: {
    gap: 4,
    paddingTop: spacing.xs,
  },
  previewRowText: {
    ...textLtr,
    fontSize: typography.caption,
    fontFamily: fonts.regular,
  },
});
