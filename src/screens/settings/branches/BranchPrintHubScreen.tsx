import React from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { ListScreenLayout } from '@/components/layout';
import { AppBadge, AppIcon, AppSectionHeader } from '@/components/ui';
import { DenseRow, MadarSurface } from '@/components/madar';
import { AppText as Text } from '@/components/ui/AppText';
import { AppInlineAlert } from '@/components/feedback';
import { useBranchPrintSummary } from '@/hooks/useBranchPrintSummary';
import { useColors } from '@/hooks/useColors';
import { fonts } from '@/constants/fonts';
import { flexRow, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { MoreStackParamList } from '@/types/navigation';

type Props = NativeStackScreenProps<MoreStackParamList, 'BranchPrintHub'>;

function PrintNavIcon({ icon }: { icon: string }) {
  const c = useColors();
  return (
    <View
      style={[
        styles.iconWell,
        { backgroundColor: c.surfaceMuted, borderColor: c.borderSubtle },
      ]}
    >
      <AppIcon name={icon} size={18} color={c.accent} weight="duotone" />
    </View>
  );
}

export function BranchPrintHubScreen({ navigation, route }: Props) {
  const branchId = String(route.params?.id ?? '');
  const c = useColors();
  const printSummary = useBranchPrintSummary(branchId);
  const transportHint =
    Platform.OS === 'ios'
      ? 'وسائل الطباعة المدعومة على هذا الجهاز: طابعات الشبكة الحرارية (TCP/IP:9100) أو AirPrint.'
      : 'وسائل الطباعة المدعومة على هذا الجهاز: طابعات الشبكة الحرارية (TCP/IP:9100) أو البلوتوث.';

  const statusLine = printSummary.loading
    ? 'جاري التحميل…'
    : [
        printSummary.hasDefaultReceipt
          ? `إيصال: \u2068${printSummary.defaultReceiptName}\u2069`
          : 'لم تُحدَّد طابعة إيصال افتراضية',
        printSummary.autoPrintReceipt ? 'طباعة تلقائية' : 'طباعة يدوية',
        printSummary.enableKitchenPrint ? 'طباعة مطبخ مفعلة' : 'مطبخ غير مفعل',
        `\u2066${printSummary.printerCount}\u2069 طابعة محلية`,
      ].join(' · ');

  const checklist = [
    {
      key: 'receipt',
      done: printSummary.hasDefaultReceipt,
      label: 'تعريف ملف طابعة كاشير وربطه كطابعة إيصال افتراضية',
    },
    {
      key: 'auto',
      done: printSummary.autoPrintReceipt,
      label: 'تفعيل طباعة إيصال العميل تلقائياً بعد إتمام البيع',
    },
    {
      key: 'kitchen',
      done: printSummary.enableKitchenPrint,
      label: 'تفعيل طباعة المطبخ وربط طابعات التحضير بملفات الجهاز',
    },
    {
      key: 'routing',
      done: printSummary.printerCount > 0 && printSummary.enableKitchenPrint,
      label: 'ضبط توجيه الأصناف والتصنيفات إلى شاشات أو طابعات المطبخ',
    },
  ];

  const completedChecks = checklist.filter((item) => item.done).length;

  return (
    <ListScreenLayout
      title="الطباعة والإيصالات"
      subtitle={printSummary.branchName ? `\u2068${printSummary.branchName}\u2069` : branchId}
      onBack={navigation.goBack}
      hero={{
        eyebrow: 'إعدادات الفرع',
        title: 'الطباعة والإيصالات',
        subtitle: statusLine,
        stats: [{ label: 'الطابعات المحلية', value: printSummary.printerCount }],
        compact: true,
      }}
    >
      <ScrollView contentContainerStyle={{ gap: spacing.lg, paddingBottom: spacing.xxl }} showsVerticalScrollIndicator={false}>
        <AppInlineAlert tone="info" message={transportHint} />
        {printSummary.useServerKitchenQueue ? (
          <AppInlineAlert
            tone="warning"
            message="طابور طباعة الخادم مفعّل حالياً؛ لن تُطبع تذاكر المطبخ محلياً من هذا الجهاز إلا بعد إيقافه من إعدادات الإيصال."
          />
        ) : null}

        <MadarSurface style={{ gap: spacing.sm + 2 }}>
          <View style={styles.checklistHeader}>
            <Text style={[styles.checklistTitle, { color: c.text }]}>قائمة جاهزية الطباعة على هذا الجهاز</Text>
            <AppBadge
              label={`\u2066${completedChecks}/${checklist.length}\u2069 مكتمل`}
              tone={completedChecks === checklist.length ? 'success' : 'info'}
            />
          </View>
          <View style={{ gap: spacing.xs + 4 }}>
            {checklist.map((item) => (
              <View key={item.key} style={styles.checkRow}>
                <AppIcon
                  name={item.done ? 'check-circle' : 'radio-button-unchecked'}
                  size={18}
                  color={item.done ? c.success : c.textMuted}
                  weight={item.done ? 'fill' : 'regular'}
                />
                <Text
                  style={[
                    styles.checkLabel,
                    { color: item.done ? c.text : c.textMuted },
                  ]}
                >
                  {item.label}
                </Text>
              </View>
            ))}
          </View>
        </MadarSurface>

        <View style={{ gap: spacing.sm }}>
          <AppSectionHeader title="أقسام الطباعة والتوجيه" />
          <MadarSurface padded={false}>
            <DenseRow
              leading={<PrintNavIcon icon="receipt-long" />}
              primary="إعدادات الإيصال والسلوك"
              secondary="طابعة الإيصال الافتراضية، الطباعة التلقائية، الترويسة، وأحجام الخط"
              onPress={() => navigation.navigate('BranchPrintSettings', { id: branchId })}
              showDivider
            />
            <DenseRow
              leading={<PrintNavIcon icon="print" />}
              primary="طابعات هذا الجهاز"
              secondary={`\u2066${printSummary.printerCount}\u2069 ملف طابعة · شبكة TCP/IP · بلوتوث · AirPrint`}
              onPress={() => navigation.navigate('PrinterProfiles', { branchId })}
              showDivider
            />
            <DenseRow
              leading={<PrintNavIcon icon="kitchen" />}
              primary="طابعات المطبخ"
              secondary="تعريف طابعات التحضير للفرع وربطها بالطابعات المحلية على الجهاز"
              onPress={() => navigation.navigate('BranchKitchenPrinters', { branchId })}
              showDivider
            />
            <DenseRow
              leading={<PrintNavIcon icon="route" />}
              primary="توجيه المطبخ"
              secondary="توجيه التصنيفات والأصناف إلى محطات العرض أو طابعات المطبخ"
              onPress={() => navigation.navigate('BranchKitchenRouting', { branchId })}
              showDivider={false}
            />
          </MadarSurface>
        </View>
      </ScrollView>
    </ListScreenLayout>
  );
}

const styles = StyleSheet.create({
  iconWell: {
    width: 38,
    height: 38,
    borderRadius: radius.control,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  checklistHeader: {
    ...flexRow,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  checklistTitle: {
    ...textStart,
    fontSize: typography.cardTitle,
    fontFamily: fonts.bold,
  },
  checkRow: {
    ...flexRow,
    alignItems: 'center',
    gap: spacing.sm,
  },
  checkLabel: {
    ...textStart,
    flex: 1,
    fontSize: typography.small,
    fontFamily: fonts.medium,
  },
});
