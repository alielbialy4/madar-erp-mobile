import React from 'react';
import { Platform, ScrollView } from 'react-native';
import { AppScreen } from '@/components/layout';
import {
  SettingsNavigationRow,
  SettingsSection,
  SettingsStatusBanner,
  SettingsValueRow,
} from '@/components/settings/SettingsPrimitives';
import { useBranchPrintSummary } from '@/hooks/useBranchPrintSummary';
import { spacing } from '@/constants/spacing';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { MoreStackParamList } from '@/types/navigation';

type Props = NativeStackScreenProps<MoreStackParamList, 'BranchPrintHub'>;

export function BranchPrintHubScreen({ navigation, route }: Props) {
  const branchId = String(route.params?.id ?? '');
  const printSummary = useBranchPrintSummary(branchId);

  const platformTransportBanner =
    Platform.OS === 'web'
      ? {
          title: 'الطباعة عبر متصفح الويب',
          message:
            'تُحفظ إعدادات الفاتورة وتوجيه المطبخ على السيرفر لجميع الأجهزة. الطباعة المباشرة عبر الشبكة (IP) أو البلوتوث تتطلب تطبيق الجوال الأصلي (iOS أو Android).',
        }
      : Platform.OS === 'ios'
        ? {
            title: 'خيارات الطباعة على iOS',
            message: 'يدعم هذا الجهاز طابعات الشبكة الحرارية (IP:9100) وAirPrint لطابعات النظام.',
          }
        : {
            title: 'خيارات الطباعة على Android',
            message: 'يدعم هذا الجهاز طابعات الشبكة الحرارية (IP:9100) وطابعات البلوتوث المقترنة.',
          };

  return (
    <AppScreen
      title="الطباعة والإيصالات"
      subtitle={printSummary.branchName ?? ''}
      onBack={navigation.goBack}
    >
      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl }}>
        <SettingsStatusBanner
          title={platformTransportBanner.title}
          message={platformTransportBanner.message}
          tone="info"
        />

        {printSummary.useServerKitchenQueue ? (
          <SettingsStatusBanner
            title="طابور طباعة السيرفر مفعّل"
            message="تُرسل تذاكر المطبخ عبر السيرفر ولن تُطبع محلياً من هذا الجهاز. يمكنك تعديل ذلك من إعدادات الإيصال والسلوك."
            tone="warning"
          />
        ) : null}

        <SettingsSection
          title="حالة الطباعة في هذا الفرع"
          icon="fact-check"
          badge={printSummary.hasDefaultReceipt ? 'طابعة محددة' : 'بحاجة لإعداد'}
          badgeTone={printSummary.hasDefaultReceipt ? 'success' : 'warning'}
        >
          <SettingsValueRow
            label="طابعة الإيصال الافتراضية"
            value={
              printSummary.hasDefaultReceipt
                ? (printSummary.defaultReceiptName ?? 'محددة')
                : 'غير محددة'
            }
            tone={printSummary.hasDefaultReceipt ? 'success' : 'warning'}
          />
          <SettingsValueRow
            label="الطباعة التلقائية بعد البيع"
            value={printSummary.autoPrintReceipt ? 'مفعّلة' : 'يدوية'}
            tone={printSummary.autoPrintReceipt ? 'success' : 'neutral'}
          />
          <SettingsValueRow
            label="طباعة تذاكر المطبخ"
            value={printSummary.enableKitchenPrint ? 'مفعّلة' : 'معطّلة'}
            tone={printSummary.enableKitchenPrint ? 'success' : 'neutral'}
          />
          <SettingsValueRow
            label="طابعات هذا الجهاز"
            value={`${printSummary.printerCount} طابعة`}
            showDivider={false}
          />
        </SettingsSection>

        <SettingsSection
          title="إعدادات الطباعة والتوجيه"
          description="تحكّم في شكل الفاتورة، طابعات الكاشير، وطابعات المطبخ"
          icon="print"
        >
          <SettingsNavigationRow
            title="تصميم الإيصال وسلوك الطباعة"
            subtitle="الشعار، التذييل، أحجام الخط، والطباعة التلقائية"
            icon="receipt-long"
            iconTone="accent"
            onPress={() => navigation.navigate('BranchPrintSettings', { id: branchId })}
          />
          <SettingsNavigationRow
            title="طابعات هذا الجهاز"
            subtitle={
              Platform.OS === 'web'
                ? 'إدارة ملفات الطابعات (التنفيذ الفعلي على أجهزة iOS/Android)'
                : `${printSummary.printerCount} طابعة مسجلة`
            }
            icon="devices"
            iconTone="info"
            onPress={() => navigation.navigate('PrinterProfiles', { branchId })}
          />
          <SettingsNavigationRow
            title="طابعات المطبخ"
            subtitle="إدارة طابعات المطبخ المسجلة للفرع"
            icon="restaurant"
            iconTone="neutral"
            onPress={() => navigation.navigate('BranchKitchenPrinters', { branchId })}
          />
          <SettingsNavigationRow
            title="توجيه أصناف المطبخ"
            subtitle="تحديد طابعة أو محطة المطبخ لكل تصنيف أو صنف"
            icon="alt-route"
            iconTone="neutral"
            onPress={() => navigation.navigate('BranchKitchenRouting', { branchId })}
            showDivider={false}
          />
        </SettingsSection>
      </ScrollView>
    </AppScreen>
  );
}
