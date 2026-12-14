import React, { useCallback, useState } from 'react';
import { Platform, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppScreen, ModuleHeader } from '@/components/layout';
import { AppEmptyState, AppInlineAlert } from '@/components/feedback';
import { AppBadge, AppButton, AppIcon, AppSectionHeader, AppText as Text } from '@/components/ui';
import { DenseRow, MadarSurface } from '@/components/madar';
import { getPrinterProfiles, getPrinterProfilesStrict } from '@/services/printing/printerProfiles';
import { printEngine } from '@/services/printing/printEngine';
import {
  emptyTiming,
  getPrintDiagnostics,
  type PrintDiagnosticState,
  type PrintTimingSnapshot,
} from '@/services/printing/printDiagnostics';
import {
  describeNativeModuleStatus,
  isNativeThermalPrintAvailable,
  ThermalPrinter,
} from '@/services/printing/androidNativeThermalPrinter';
import { testTcpConnection } from '@/services/printing/networkTcpPrinter';
import { testReceiptCapture } from '@/services/printing/receiptCaptureTest';
import { usePrintStore } from '@/store/printStore';
import { useBranchStore } from '@/store/branchStore';
import type { PrinterProfile } from '@/types/printing';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { MoreStackParamList } from '@/types/navigation';
import { fonts } from '@/constants/fonts';
import { flexRow, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { useColors } from '@/hooks/useColors';
import { isViewShotAvailable, VIEW_SHOT_UNAVAILABLE_MESSAGE } from '@/utils/viewShotAvailability';

type Props = NativeStackScreenProps<MoreStackParamList, 'PrinterDiagnostics'>;

const PRINT_PATH_LABELS: Record<string, string> = {
  native_android: 'مسار أندرويد الأصلي (Kotlin)',
  fast_text: 'نص سريع (Windows-1256)',
};

const PATH_LABELS: Record<string, string> = {
  raster: 'صورة (GS v 0)',
  text_cp864_clone: 'نص CP864 + متوافقة (22)',
  text_windows1256: 'نص Windows-1256',
  text_cp864_epson: 'نص CP864 + إبسون (37)',
};

const CONNECTION_LABELS_AR: Record<string, string> = {
  network_tcp: 'شبكة (TCP/IP)',
  bluetooth_android: 'بلوتوث',
  airprint_ios: 'طباعة نظام iOS (AirPrint)',
  vendor_sdk: 'حزمة المصنّع (SDK)',
  disabled: 'غير متاح',
};

const ENCODING_LABELS_AR: Record<string, string> = {
  utf8_image: 'صورة عالية الجودة (UTF-8)',
  utf8: 'نص UTF-8',
  cp864: 'نص عربي CP864',
  cp720: 'نص عربي CP720',
  windows1256: 'نص عربي Windows-1256',
};

const CODE_PAGE_PRESET_LABELS_AR: Record<string, string> = {
  generic_clone: 'طابعة متوافقة (Xprinter / Clone)',
  epson: 'إبسون الأصلية (Epson)',
};

const RECEIPT_MODE_LABELS_AR: Record<string, string> = {
  quality_image: 'صورة عالية الجودة',
  fast_text: 'نص سريع',
};

function ms(v: number | null | undefined): string {
  return v == null ? '—' : `\u2066${v} ms\u2069`;
}

function bytes(v: number | null | undefined): string {
  return v == null ? '—' : `\u2066${v} B\u2069`;
}

function MetricCell({
  label,
  value,
  tone = 'default',
  wide,
}: {
  label: string;
  value: string;
  tone?: 'default' | 'danger' | 'warning' | 'success';
  wide?: boolean;
}) {
  const c = useColors();
  const valueColor =
    tone === 'danger'
      ? c.danger
      : tone === 'warning'
        ? c.warning
        : tone === 'success'
          ? c.success
          : c.text;
  return (
    <View
      style={[
        styles.metricCell,
        wide ? styles.metricCellWide : null,
        { backgroundColor: c.surfaceMuted, borderColor: c.borderSubtle },
      ]}
    >
      <Text style={[styles.metricLabel, { color: c.textMuted }]}>{label}</Text>
      <Text translate={false} style={[styles.metricValue, { color: valueColor }]} numberOfLines={2}>
        {value}
      </Text>
    </View>
  );
}

function buildTimingEntries(timing: PrintTimingSnapshot): Array<{ label: string; value: string }> {
  return [
    { label: 'إجمالي زمن الطباعة', value: ms(timing.total_print_ms) },
    { label: 'مسار المعالجة', value: PRINT_PATH_LABELS[timing.print_path ?? ''] ?? timing.print_path ?? '—' },
    {
      label: 'وضع الإيصال',
      value: timing.receipt_print_mode
        ? (RECEIPT_MODE_LABELS_AR[timing.receipt_print_mode] ?? timing.receipt_print_mode)
        : '—',
    },
    { label: 'طباعة مباشرة من الدفع', value: timing.direct_checkout == null ? '—' : timing.direct_checkout ? 'نعم' : 'لا' },
    { label: 'حجم بيانات الإرسال', value: bytes(timing.raster_payload_bytes) },
    { label: 'ارتفاع الإيصال', value: timing.receipt_height_px == null ? '—' : `\u2066${timing.receipt_height_px} px\u2069` },
    { label: 'بوابات الالتقاط', value: ms(timing.capture_gates_ms) },
    { label: 'التقاط الصورة', value: ms(timing.view_shot_ms) },
    { label: 'إجمالي الالتقاط', value: ms(timing.capture_total_ms) },
    { label: 'فك صورة PNG', value: ms(timing.png_decode_ms) },
    { label: 'التحويل الأحادي', value: ms(timing.mono_convert_ms) },
    { label: 'قص الهوامش', value: ms(timing.mono_crop_ms) },
    { label: 'بناء مصفوفة النقاط', value: ms(timing.gs_v0_build_ms) },
    { label: 'إجمالي التجهيز النقطي', value: ms(timing.raster_ms) },
    { label: 'اتصال الشبكة TCP', value: ms(timing.tcp_connect_ms) },
    { label: 'إرسال البيانات TCP', value: ms(timing.tcp_write_ms) },
    { label: 'استقرار الإرسال TCP', value: ms(timing.tcp_settle_ms) },
    { label: 'إجمالي الشبكة TCP', value: ms(timing.tcp_ms) },
    { label: 'بناء أمر الإرسال', value: ms(timing.dispatch_ms) },
    { label: 'حفظ سجل التشخيص', value: ms(timing.diagnostics_flush_ms) },
    { label: 'محاولات الالتقاط', value: timing.capture_attempts == null ? '—' : String(timing.capture_attempts) },
    { label: 'أخطاء كثافة الحبر', value: timing.ink_fail_count == null ? '—' : String(timing.ink_fail_count) },
    { label: 'قراءة التخزين', value: ms(timing.storage_ms) },
    { label: 'زمن استجابة المطبخ', value: ms(timing.kitchen_api_ms) },
    { label: 'فك الصورة الأصلي', value: ms(timing.native_decode_ms) },
    { label: 'تجهيز الصورة الأصلي', value: ms(timing.native_bitmap_ms) },
    { label: 'التحويل النقطي الأصلي', value: ms(timing.native_raster_ms) },
    { label: 'الاتصال الأصلي', value: ms(timing.native_connect_ms) },
    { label: 'النقل الأصلي', value: ms(timing.native_transfer_ms) },
    { label: 'الإجمالي الأصلي', value: ms(timing.native_total_ms) },
    { label: 'سبب التحول عن المسار الأصلي', value: timing.native_fallback_reason ?? '—' },
  ];
}

export function PrinterDiagnosticsScreen({ navigation, route }: Props) {
  const { t } = useTranslation();
  const c = useColors();
  const { width } = useWindowDimensions();
  const isWide = width >= 700;
  const routeBranchId = route.params?.branchId;
  const refreshPrint = usePrintStore((s) => s.refresh);
  const [profiles, setProfiles] = useState<PrinterProfile[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showDetailedTimings, setShowDetailedTimings] = useState(false);
  const [diag, setDiag] = useState<PrintDiagnosticState>({
    last_error: null,
    last_error_at: null,
    last_success_at: null,
    last_profile_id: null,
    last_profile_name: null,
    last_print_path: null,
    capture_failed_reason: null,
    capture_ok_at: null,
    timing: { ...emptyTiming },
  });
  const [result, setResult] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const scrollRef = React.useRef<ScrollView>(null);

  React.useEffect(() => {
    if (!result) return;
    requestAnimationFrame(() => {
      scrollRef.current?.scrollToEnd({ animated: true });
    });
  }, [result]);

  const load = useCallback(async () => {
    const branchId = routeBranchId ?? useBranchStore.getState().activeBranch?.id ?? null;
    const list = branchId ? await getPrinterProfilesStrict(branchId) : await getPrinterProfiles(undefined);
    setProfiles(list);
    if (!selectedId && list[0]) setSelectedId(list[0].id);
    setDiag(await getPrintDiagnostics());
    await refreshPrint();
  }, [selectedId, refreshPrint, routeBranchId]);

  React.useEffect(() => {
    const timer = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(timer);
  }, [load]);

  const selected = profiles.find((p) => p.id === selectedId) ?? profiles[0];
  const editBranchId = routeBranchId ?? useBranchStore.getState().activeBranch?.id;

  const run = async (action: 'test' | 'page' | 'arabic' | 'capture') => {
    if (!selected) {
      setResult('اختر طابعة أولاً');
      return;
    }
    setBusy(true);
    setResult(null);
    try {
      if (action === 'test') await printEngine.testConnection(selected);
      else if (action === 'page') await printEngine.printTestPage(selected);
      else if (action === 'arabic') await printEngine.printArabicTest(selected);
      else {
        const captureResult = await testReceiptCapture(selected);
        setResult(captureResult.message);
        await load();
        return;
      }
      setResult(action === 'test' ? 'تم الاتصال بنجاح' : 'تم إرسال أمر الطباعة');
      await load();
    } catch (err) {
      setResult(err instanceof Error ? err.message : 'فشلت الطباعة، يمكنك إعادة المحاولة');
      await load();
    } finally {
      setBusy(false);
    }
  };

  const viewShotReady = isViewShotAvailable();
  const timingEntries = buildTimingEntries(diag.timing);

  return (
    <AppScreen title="تشخيص الطابعات" noHeader scrollRef={scrollRef}>
      <ModuleHeader
        eyebrow="الطباعة والأجهزة"
        title="تشخيص الطابعات"
        subtitle={t('printerTroubleshooting.intro')}
        onBack={navigation.canGoBack?.() !== false ? navigation.goBack : undefined}
        onRefresh={() => void load()}
        compact
      />

      {!viewShotReady ? (
        <AppInlineAlert tone="warning" message={VIEW_SHOT_UNAVAILABLE_MESSAGE} />
      ) : null}

      {/* Printer Selector & Quick Tests */}
      <MadarSurface style={{ gap: spacing.md }}>
        <View style={styles.sectionHeadRow}>
          <AppSectionHeader title="الطابعة المستهدفة والاختبارات الفورية" />
          <AppButton
            title="قائمة انتظار الطباعة"
            variant="secondary"
            size="sm"
            leftIcon="list"
            onPress={() => navigation.navigate('PrintQueue')}
          />
        </View>

        {profiles.length === 0 ? (
          <AppEmptyState
            title="لا توجد ملفات طابعات معرّفة"
            message="أضف ملف طابعة أولاً لإجراء اختبارات الاتصال والطباعة العربية."
            ctaLabel={editBranchId ? 'إضافة ملف طابعة' : undefined}
            onCtaPress={
              editBranchId
                ? () => navigation.navigate('PrinterProfileForm', { branchId: editBranchId })
                : undefined
            }
          />
        ) : (
          <View style={[styles.profileListWrap, { borderColor: c.borderSubtle }]}>
            {profiles.map((p, idx) => {
              const isSel = selected?.id === p.id;
              return (
                <DenseRow
                  key={p.id}
                  leading={
                    <View
                      style={[
                        styles.iconWell,
                        {
                          backgroundColor: isSel ? c.softPrimary : c.surfaceMuted,
                          borderColor: isSel ? c.softPrimaryBorder : c.borderSubtle,
                        },
                      ]}
                    >
                      <AppIcon name="print" size={18} color={isSel ? c.accent : c.textMuted} weight="duotone" />
                    </View>
                  }
                  primary={`\u2068${p.name}\u2069`}
                  secondary={[
                    CONNECTION_LABELS_AR[p.connection_type] ?? p.connection_type,
                    ENCODING_LABELS_AR[p.encoding] ?? p.encoding,
                    p.connection_type === 'network_tcp' && p.ip
                      ? `\u2066${p.ip}:${p.port}\u2069`
                      : p.connection_type === 'bluetooth_android' && p.bluetoothAddress
                        ? `\u2066${p.bluetoothAddress}\u2069`
                        : p.connection_type === 'airprint_ios' && p.airprintName
                          ? `\u2066${p.airprintName}\u2069`
                          : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  onPress={() => setSelectedId(p.id)}
                  selected={isSel}
                  status={isSel ? <AppBadge label="محددة" tone="success" dot /> : undefined}
                  showDivider={idx < profiles.length - 1}
                />
              );
            })}
          </View>
        )}

        {selected ? (
          <>
            <Text style={{ ...textStart, color: c.textMuted, fontSize: typography.small }}>
              {t(`printerTroubleshooting.connection.${selected.connection_type}`)}
            </Text>
            {diag.last_error && diag.last_profile_id === selected.id ? (
              <AppInlineAlert tone="warning" message={t('printerTroubleshooting.unknownCause')} />
            ) : null}

            <View style={styles.actionsToolbar}>
              <AppButton
                title="اختبار الاتصال"
                size="sm"
                leftIcon="wifi"
                onPress={() => void run('test')}
                loading={busy}
                disabled={!selected}
              />
              <AppButton
                title="اختبار التقاط صورة"
                variant="secondary"
                size="sm"
                leftIcon="image"
                onPress={() => void run('capture')}
                loading={busy}
                disabled={!selected}
              />
              <AppButton
                title="صفحة تجريبية"
                variant="secondary"
                size="sm"
                leftIcon="print"
                onPress={() => void run('page')}
                loading={busy}
                disabled={!selected}
              />
              <AppButton
                title="اختبار النص العربي"
                variant="secondary"
                size="sm"
                leftIcon="translate"
                onPress={() => void run('arabic')}
                loading={busy}
                disabled={!selected}
              />
              <AppButton
                title="اختبار نص سريع (TCP)"
                variant="secondary"
                size="sm"
                onPress={async () => {
                  if (!selected) return;
                  setBusy(true);
                  setResult(null);
                  try {
                    await printEngine.printFastArabicTextTest(selected);
                    setResult('تم إرسال نص عربي سريع — راجع الورق.');
                    setDiag(await getPrintDiagnostics());
                  } catch (e) {
                    setResult(e instanceof Error ? e.message : 'فشل الاختبار');
                  } finally {
                    setBusy(false);
                  }
                }}
                loading={busy}
                disabled={!selected || selected.connection_type !== 'network_tcp'}
              />
              {__DEV__ && Platform.OS === 'android' ? (
                <AppButton
                  title="تشخيص المسار الأصلي (TCP)"
                  variant="secondary"
                  size="sm"
                  onPress={async () => {
                    if (!selected) {
                      setResult('اختر طابعة أولاً');
                      return;
                    }
                    if (!selected.ip?.trim()) {
                      setResult('الطابعة المحددة بدون عنوان IP — أضف IP من إعدادات الطابعة.');
                      return;
                    }
                    setBusy(true);
                    setResult('جاري تشخيص المسار الأصلي…');
                    try {
                      const port = selected.port ?? 9100;
                      const moduleStatus = describeNativeModuleStatus();
                      const available = await isNativeThermalPrintAvailable();
                      const lines = [
                        moduleStatus,
                        `وحدة الطباعة الأصلية: ${available ? 'متاحة ✓' : 'غير متاحة ✗'}`,
                      ];

                      let jsTcpOk = false;
                      try {
                        await testTcpConnection(selected.ip, port);
                        jsTcpOk = true;
                        lines.push(`TCP (JS) ${selected.ip}:${port}: متصل ✓`);
                      } catch (jsErr) {
                        lines.push(
                          `TCP (JS) ${selected.ip}:${port}: فشل ✗ — ${
                            jsErr instanceof Error ? jsErr.message : 'خطأ شبكة'
                          }`,
                        );
                      }

                      if (available) {
                        const diagResult = await ThermalPrinter.diagnosePrinter(selected.ip, port);
                        lines.push(
                          `TCP (Kotlin) ${selected.ip}:${port}: ${diagResult.reachable ? 'متصل ✓' : 'فشل ✗'}`,
                          diagResult.message,
                          `وقت اتصال Kotlin: ${diagResult.connectMs}ms`,
                        );
                      }

                      if (!available) {
                        lines.push(
                          '',
                          'تثبيت نسخة العميل الأصلية مطلوب لتفعيل مسار الطباعة المباشر على أندرويد.',
                        );
                      } else if (!jsTcpOk) {
                        lines.push(
                          '',
                          'تعذر الوصول للطابعة عبر الشبكة؛ تحقق من عنوان IP واتصال الجهاز بنفس الشبكة.',
                        );
                      } else {
                        lines.push('', 'المسار الأصلي جاهز ✓');
                      }

                      setResult(lines.join('\n'));
                    } catch (e) {
                      setResult(e instanceof Error ? e.message : 'فشل التشخيص');
                    } finally {
                      setBusy(false);
                    }
                  }}
                  loading={busy}
                  disabled={!selected?.ip}
                />
              ) : null}
              <AppButton
                title={t('printerTroubleshooting.editProfile')}
                variant="ghost"
                size="sm"
                leftIcon="edit"
                onPress={() => navigation.navigate('PrinterProfileForm', { id: selected.id, branchId: editBranchId })}
              />
            </View>
          </>
        ) : null}
      </MadarSurface>

      {result ? (
        <MadarSurface style={{ gap: spacing.sm }}>
          <AppSectionHeader title="نتيجة الاختبار" />
          <AppInlineAlert
            tone={result.includes('✗') || result.includes('فشل') || result.includes('غير متاح') ? 'warning' : 'success'}
            message={result}
          />
        </MadarSurface>
      ) : null}

      {/* Selected Profile & Last Status Summary Grid */}
      <MadarSurface style={{ gap: spacing.md }}>
        <AppSectionHeader title="إعدادات الطابعة وآخر حالة مسجلة" />
        <View style={isWide ? styles.metricsGrid : styles.metricsStack}>
          {selected ? (
            <>
              <MetricCell
                wide={isWide}
                label="الترميز النشط"
                value={ENCODING_LABELS_AR[selected.encoding] ?? selected.encoding}
              />
              <MetricCell
                wide={isWide}
                label="جدول المحارف وعرض الورق"
                value={`${CODE_PAGE_PRESET_LABELS_AR[selected.code_page_preset ?? 'generic_clone'] ?? selected.code_page_preset ?? 'طابعة متوافقة'} · \u2066${selected.paper_width}\u2069${selected.code_page_table?.cp864 != null ? ` · \u2066CP864=${selected.code_page_table.cp864}\u2069` : ''}`}
              />
            </>
          ) : null}
          <MetricCell
            wide={isWide}
            label="آخر طباعة ناجحة"
            value={diag.last_success_at ? new Date(diag.last_success_at).toLocaleString('ar-EG-u-nu-latn') : '—'}
            tone={diag.last_success_at ? 'success' : 'default'}
          />
          <MetricCell
            wide={isWide}
            label="مسار الطباعة الأخير"
            value={diag.last_print_path ? (PATH_LABELS[diag.last_print_path] ?? diag.last_print_path) : '—'}
          />
          <MetricCell
            wide={isWide}
            label="آخر خطأ طباعة"
            value={diag.last_error ?? 'لا توجد أخطاء مسجلة'}
            tone={diag.last_error ? 'danger' : 'default'}
          />
          <MetricCell
            wide={isWide}
            label="حالة التقاط الإيصال"
            value={
              diag.capture_failed_reason
                ? diag.capture_failed_reason
                : diag.capture_ok_at
                  ? `ناجح (${new Date(diag.capture_ok_at).toLocaleString('ar-EG-u-nu-latn')})`
                  : '—'
            }
            tone={diag.capture_failed_reason ? 'warning' : 'default'}
          />
        </View>
      </MadarSurface>

      {/* Structured Performance Timing Breakdown */}
      <MadarSurface style={{ gap: spacing.md }}>
        <View style={styles.sectionHeadRow}>
          <AppSectionHeader
            title={`قياسات الأداء التفصيلية${diag.timing.measured_at ? ` (\u2066${diag.timing.measured_at}\u2069)` : ''}`}
          />
          <AppButton
            title={showDetailedTimings ? 'عرض مختصر' : 'عرض كافة القياسات'}
            variant="secondary"
            size="sm"
            onPress={() => setShowDetailedTimings((v) => !v)}
          />
        </View>
        <View style={isWide ? styles.metricsGrid : styles.metricsStack}>
          {(showDetailedTimings ? timingEntries : timingEntries.slice(0, 6)).map((entry) => (
            <MetricCell key={entry.label} wide={isWide} label={entry.label} value={entry.value} />
          ))}
        </View>
      </MadarSurface>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  sectionHeadRow: {
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  profileListWrap: {
    borderWidth: 1,
    borderRadius: radius.control,
    overflow: 'hidden',
  },
  iconWell: {
    width: 38,
    height: 38,
    borderRadius: radius.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  actionsToolbar: {
    ...flexRow,
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.sm,
  },
  metricsGrid: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  metricsStack: {
    gap: spacing.sm,
  },
  metricCell: {
    padding: spacing.md,
    borderRadius: radius.control,
    borderWidth: 1,
    gap: 4,
  },
  metricCellWide: {
    flexBasis: '31.5%',
    flexGrow: 1,
    minWidth: 190,
  },
  metricLabel: {
    ...textStart,
    fontSize: typography.caption,
    fontFamily: fonts.medium,
  },
  metricValue: {
    ...textStart,
    fontSize: typography.small,
    fontFamily: fonts.bold,
  },
});
