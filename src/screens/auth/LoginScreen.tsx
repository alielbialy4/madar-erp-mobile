import React, { useMemo, useRef, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useTranslation } from 'react-i18next';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { spacing } from '@/constants/spacing';
import { useKeyboardHeight } from '@/hooks/useKeyboardHeight';
import { LoginFormPanel } from '@/components/auth/LoginFormPanel';
import { LoginHeroPanel } from '@/components/auth/LoginHeroPanel';
import { GradientMesh } from '@/components/ui';
import { rootRtl } from '@/constants/layout';
import { responsive } from '@/constants/responsive';
import { env } from '@/config/env';
import { useAuthStore } from '@/store/authStore';
import { useColors } from '@/hooks/useColors';
import { useLocaleStore } from '@/store/localeStore';

type LoginForm = {
  tenant_slug?: string;
  email: string;
  password: string;
};

export function LoginScreen() {
  const { t } = useTranslation();
  const c = useColors();
  const language = useLocaleStore((s) => s.language);
  const { width } = useWindowDimensions();
  const navigation = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const keyboardHeight = useKeyboardHeight();
  const scrollRef = useRef<ScrollView>(null);
  const submittingRef = useRef(false);
  const isTablet = width >= responsive.tabletMinSplit;
  const keyboardOpen = keyboardHeight > 0;
  const login = useAuthStore((state) => state.login);
  const loading = useAuthStore((state) => state.loading);
  const storeError = useAuthStore((state) => state.error);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const schema = useMemo(
    () =>
      z.object({
        tenant_slug: z.string().optional(),
        email: z.string().min(1, t('auth.emailRequired')).email(t('auth.emailInvalid')),
        password: z.string().min(6, t('auth.passwordMinLength')),
      }),
    [t, language],
  );

  const keyboardVerticalOffset = Platform.OS === 'ios' ? insets.top : 0;
  const scrollPaddingBottom =
    Platform.OS === 'android'
      ? Math.max(insets.bottom, spacing.md) + (keyboardOpen ? spacing.lg : spacing.xl)
      : insets.bottom + spacing.xl;

  const styles = useMemo(
    () =>
      StyleSheet.create({
        safe: { flex: 1, backgroundColor: c.background },
        flex: { flex: 1 },
        row: { flexDirection: 'row', flex: 1 },
        column: { flex: 1 },
        formColumn: { flex: isTablet ? 1 : undefined },
        heroColumn: { flex: isTablet ? 1 : undefined },
        scroll: { flexGrow: 1 },
        formSection: { flexGrow: keyboardOpen ? 0 : 1 },
      }),
    [c.background, isTablet, keyboardOpen],
  );

  const { control, handleSubmit, formState: { errors } } = useForm<LoginForm>({
    resolver: zodResolver(schema),
    defaultValues: { tenant_slug: env.defaultTenantSlug, email: '', password: '' },
  });

  const submit = handleSubmit(async (values) => {
    if (submittingRef.current || loading) return;
    submittingRef.current = true;
    try {
      setSuccessMessage(null);
      const ok = await login({
        email: values.email,
        password: values.password,
        tenant_slug: values.tenant_slug?.trim() || undefined,
      });
      if (ok) {
        setSuccessMessage(t('auth.loginSuccess'));
      }
    } finally {
      submittingRef.current = false;
    }
  });

  const scrollToForm = () => {
    requestAnimationFrame(() => {
      scrollRef.current?.scrollToEnd({ animated: true });
    });
  };

  const formPanel = (
    <LoginFormPanel
      control={control}
      errors={errors}
      loading={loading}
      errorMessage={storeError}
      successMessage={successMessage}
      onSubmit={submit}
      keyboardOpen={keyboardOpen}
      onFieldFocus={scrollToForm}
      onOpenLegalSupport={() => navigation.navigate('LegalSupport')}
    />
  );

  const keyboardWrapper = (content: React.ReactNode) => (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.select({ ios: 'padding', android: undefined })}
      keyboardVerticalOffset={keyboardVerticalOffset}
    >
      {content}
    </KeyboardAvoidingView>
  );

  return (
    <View style={[styles.safe, rootRtl]}>
      {!isTablet ? <GradientMesh variant="subtle" /> : null}
      <SafeAreaView style={styles.flex} edges={['top', 'bottom', 'left', 'right']}>
        {isTablet ? (
          <View style={styles.row}>
            <View style={styles.formColumn}>
              {keyboardWrapper(
                <ScrollView
                  ref={scrollRef}
                  style={styles.flex}
                  contentContainerStyle={[styles.scroll, { justifyContent: 'center', paddingBottom: scrollPaddingBottom }]}
                  keyboardShouldPersistTaps="handled"
                  keyboardDismissMode="on-drag"
                  showsVerticalScrollIndicator={false}
                >
                  {formPanel}
                </ScrollView>,
              )}
            </View>
            <View style={styles.heroColumn}>
              <LoginHeroPanel />
            </View>
          </View>
        ) : (
          keyboardWrapper(
            <ScrollView
              ref={scrollRef}
              style={styles.flex}
              contentContainerStyle={[styles.scroll, { paddingBottom: scrollPaddingBottom }]}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
              showsVerticalScrollIndicator={false}
              automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
            >
              <View style={styles.formSection}>{formPanel}</View>
            </ScrollView>,
          )
        )}
      </SafeAreaView>
    </View>
  );
}
