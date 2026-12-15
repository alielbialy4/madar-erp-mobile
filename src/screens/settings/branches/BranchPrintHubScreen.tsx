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
import { useBranchSettingsLocale } from '@/utils/branchSettingsCopy';
import { spacing } from '@/constants/spacing';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { MoreStackParamList } from '@/types/navigation';

type Props = NativeStackScreenProps<MoreStackParamList, 'BranchPrintHub'>;

export function BranchPrintHubScreen({ navigation, route }: Props) {
  const branchId = String(route.params?.id ?? '');
  const printSummary = useBranchPrintSummary(branchId);
  const { t } = useBranchSettingsLocale();

  const platformTransportBanner =
    Platform.OS === 'web'
      ? {
          title: t('الطباعة عبر متصفح الويب', 'Printing on Web Browser'),
          message: t(
            'تُحفظ إعدادات الفاتورة وتوجيه المطبخ على السيرفر لجميع الأجهزة. الطباعة المباشرة عبر الشبكة (IP) أو البلوتوث تتطلب تطبيق الجوال الأصلي (iOS أو Android).',
            'Receipt and kitchen routing settings are saved to the server for all devices. Direct network (IP) or Bluetooth printing requires the native mobile app (iOS or Android).',
          ),
        }
      : Platform.OS === 'ios'
        ? {
            title: t('خيارات الطباعة على iOS', 'Printing Options on iOS'),
            message: t('يدعم هذا الجهاز طابعات الشبكة الحرارية (IP:9100) وAirPrint لطابعات النظام.', 'This device supports thermal network printers (IP:9100) and system AirPrint.'),
          }
        : {
            title: t('خيارات الطباعة على Android', 'Printing Options on Android'),
            message: t('يدعم هذا الجهاز طابعات الشبكة الحرارية (IP:9100) وطابعات البلوتوث المقترنة.', 'This device supports thermal network printers (IP:9100) and paired Bluetooth printers.'),
          };

  return (
    <AppScreen
      title={t('الطباعة والإيصالات', 'Printing & Receipts')}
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
            title={t('طابور طباعة السيرفر مفعّل', 'Server Print Queue Enabled')}
            message={t(
              'تُرسل تذاكر المطبخ عبر السيرفر ولن تُطبع محلياً من هذا الجهاز. يمكنك تعديل ذلك من إعدادات الإيصال والسلوك.',
              'Kitchen tickets are routed through the server queue and will not print locally from this device. You can change this in Receipt & Print Behavior.',
            )}
            tone="warning"
          />
        ) : null}

        <SettingsSection
          title={t('حالة الطباعة في هذا الفرع', 'Branch Print Status')}
          icon="fact-check"
          badge={printSummary.hasDefaultReceipt ? t('طابعة محددة', 'Configured') : t('بحاجة لإعداد', 'Needs setup')}
          badgeTone={printSummary.hasDefaultReceipt ? 'success' : 'warning'}
        >
          <SettingsValueRow
            label={t('طابعة الإيصال الافتراضية', 'Default Receipt Printer')}
            value={
              printSummary.hasDefaultReceipt
                ? (printSummary.defaultReceiptName ?? t('محددة', 'Selected'))
                : t('غير محددة', 'Not set')
            }
            tone={printSummary.hasDefaultReceipt ? 'success' : 'warning'}
          />
          <SettingsValueRow
            label={t('الطباعة التلقائية بعد البيع', 'Auto-Print After Sale')}
            value={printSummary.autoPrintReceipt ? t('مفعّلة', 'Enabled') : t('يدوية', 'Manual')}
            tone={printSummary.autoPrintReceipt ? 'success' : 'neutral'}
          />
          <SettingsValueRow
            label={t('طباعة تذاكر المطبخ', 'Kitchen Ticket Printing')}
            value={printSummary.enableKitchenPrint ? t('مفعّلة', 'Enabled') : t('معطّلة', 'Disabled')}
            tone={printSummary.enableKitchenPrint ? 'success' : 'neutral'}
          />
          <SettingsValueRow
            label={t('طابعات هذا الجهاز', 'This Device Printers')}
            value={t(`${printSummary.printerCount} طابعة`, `${printSummary.printerCount} printers`)}
            showDivider={false}
          />
        </SettingsSection>

        <SettingsSection
          title={t('إعدادات الطباعة والتوجيه', 'Printing & Routing Settings')}
          description={t('تحكّم في شكل الفاتورة، طابعات الكاشير، وطابعات المطبخ', 'Manage receipt layout, cashier printers, and kitchen routing')}
          icon="print"
        >
          <SettingsNavigationRow
            title={t('تصميم الإيصال وسلوك الطباعة', 'Receipt Design & Print Behavior')}
            subtitle={t('الشعار، التذييل، أحجام الخط، والطباعة التلقائية', 'Logo, footer, font sizes, and auto-print')}
            icon="receipt-long"
            iconTone="accent"
            onPress={() => navigation.navigate('BranchPrintSettings', { id: branchId })}
          />
          <SettingsNavigationRow
            title={t('طابعات هذا الجهاز', 'Device Printer Profiles')}
            subtitle={
              Platform.OS === 'web'
                ? t('إدارة ملفات الطابعات (التنفيذ الفعلي على أجهزة iOS/Android)', 'Manage printer profiles (direct printing runs on native iOS/Android)')
                : t(`${printSummary.printerCount} طابعة مسجلة`, `${printSummary.printerCount} registered printers`)
            }
            icon="devices"
            iconTone="info"
            onPress={() => navigation.navigate('PrinterProfiles', { branchId })}
          />
          <SettingsNavigationRow
            title={t('طابعات المطبخ', 'Kitchen Printers')}
            subtitle={t('إدارة طابعات المطبخ المسجلة للفرع', 'Manage kitchen printers registered for this branch')}
            icon="restaurant"
            iconTone="neutral"
            onPress={() => navigation.navigate('BranchKitchenPrinters', { branchId })}
          />
          <SettingsNavigationRow
            title={t('توجيه أصناف المطبخ', 'Kitchen Item Routing')}
            subtitle={t('تحديد طابعة أو محطة المطبخ لكل تصنيف أو صنف', 'Assign kitchen printer or station per category or item')}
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
