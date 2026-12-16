import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { orderingAPI, type OrderingSettingsRecord } from '@/api/ordering';
import { AppScreen } from '@/components/layout';
import { AppButton, AppSwitch } from '@/components/ui';
import { AppText as Text } from '@/components/ui/AppText';
import { MadarSurface } from '@/components/madar';
import { AppErrorState, AppLoadingState } from '@/components/feedback';
import { useColors } from '@/hooks/useColors';
import { useBranchStore } from '@/store/branchStore';
import { spacing } from '@/constants/spacing';
import type { MoreStackParamList } from '@/types/navigation';
import { normalizeApiError } from '@/utils/errors';

type Nav = NativeStackNavigationProp<MoreStackParamList, 'OrderingSettings'>;

export function OrderingSettingsScreen({ navigation }: { navigation: Nav }) {
  const c = useColors();
  const activeBranchId = useBranchStore((s) => s.activeBranch?.id ?? null);
  const [settings, setSettings] = useState<OrderingSettingsRecord>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    setSavedNotice(false);
    try {
      const res = await orderingAPI.getSettings();
      setSettings(res.data ?? {});
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [activeBranchId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSave = useCallback(async () => {
    setSaving(true);
    setSavedNotice(false);
    setError(null);
    try {
      const payload: Partial<OrderingSettingsRecord> = {
        is_published: Boolean(settings.is_published),
        dine_in_enabled: Boolean(settings.dine_in_enabled),
        pickup_enabled: Boolean(settings.pickup_enabled),
        delivery_enabled: Boolean(settings.delivery_enabled),
      };
      const res = await orderingAPI.updateSettings(payload);
      setSettings(res.data ?? { ...settings, ...payload });
      setSavedNotice(true);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setSaving(false);
    }
  }, [settings]);

  const toggle = (key: keyof OrderingSettingsRecord) => (value: boolean) => {
    setSavedNotice(false);
    setSettings((prev) => ({ ...prev, [key]: value }));
  };

  return (
    <AppScreen
      title="إعدادات الطلب الذاتي (QR)"
      subtitle="تهيئة القائمة الرقمية وقبول طلبات الطاولات."
      onBack={navigation.goBack}
    >
      {loading ? (
        <AppLoadingState message="جاري تحميل إعدادات القائمة الرقمية..." />
      ) : error && !settings.public_slug && settings.is_published === undefined ? (
        <AppErrorState message={error} onRetry={load} />
      ) : (
        <ScrollView contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.xl }}>
          <MadarSurface style={styles.card}>
            <SettingSwitchRow
              label="تفعيل الطلب الذاتي عبر QR"
              value={Boolean(settings.is_published)}
              onValueChange={toggle('is_published')}
              textColor={c.text}
            />
            <SettingSwitchRow
              label="قبول طلبات الصالة"
              value={Boolean(settings.dine_in_enabled)}
              onValueChange={toggle('dine_in_enabled')}
              textColor={c.text}
            />
            <SettingSwitchRow
              label="قبول طلبات الاستلام"
              value={Boolean(settings.pickup_enabled)}
              onValueChange={toggle('pickup_enabled')}
              textColor={c.text}
            />
            <SettingSwitchRow
              label="قبول طلبات التوصيل"
              value={Boolean(settings.delivery_enabled)}
              onValueChange={toggle('delivery_enabled')}
              textColor={c.text}
            />
          </MadarSurface>

          {error ? <Text style={{ color: c.danger, fontSize: 13 }}>{error}</Text> : null}
          {savedNotice ? (
            <Text style={{ color: c.success, fontSize: 13, fontWeight: '600' }}>تم حفظ الإعدادات بنجاح</Text>
          ) : null}

          <AppButton title="حفظ التغييرات" onPress={handleSave} loading={saving} />
        </ScrollView>
      )}
    </AppScreen>
  );
}

function SettingSwitchRow({
  label,
  value,
  onValueChange,
  textColor,
}: {
  label: string;
  value: boolean;
  onValueChange: (val: boolean) => void;
  textColor: string;
}) {
  return (
    <View style={styles.row}>
      <Text style={{ color: textColor, fontSize: 15, fontWeight: '600', flex: 1 }}>{label}</Text>
      <AppSwitch value={value} onValueChange={onValueChange} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: spacing.md, gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4 },
});
