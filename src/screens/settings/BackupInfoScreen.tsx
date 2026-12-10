import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useTranslation } from 'react-i18next';
import { AppScreen, ModuleHeader } from '@/components/layout';
import { AppButton, AppText as Text } from '@/components/ui';
import { MadarSurface } from '@/components/madar';
import { AppBanner, useAppDialog, useToast } from '@/components/feedback';
import { backupAPI } from '@/api/backup';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { hasPermission } from '@/utils/permissions';
import { useColors } from '@/hooks/useColors';
import { fonts } from '@/constants/fonts';
import { flexRow, textLtr, textStart } from '@/constants/layout';
import { radius, spacing } from '@/constants/spacing';
import { typography } from '@/constants/typography';
import { normalizeApiError } from '@/utils/errors';

export function BackupInfoScreen({ navigation }: { navigation: { goBack: () => void; canGoBack?: () => boolean } }) {
  const c = useColors();
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const dialog = useAppDialog();
  const user = useAuthStore((s) => s.user);
  const viewMode = useBranchStore((s) => s.viewMode);
  const canBackup = hasPermission(user, 'manage_settings');
  const isGlobalView = viewMode === 'global';
  const [loading, setLoading] = useState(false);
  const [redownloading, setRedownloading] = useState(false);
  const [lastFilename, setLastFilename] = useState<string | null>(null);

  const lang = i18n.resolvedLanguage ?? i18n.language ?? 'ar';
  const copy = lang.startsWith('fr')
    ? {
        eyebrow: 'Système & Sécurité',
        title: t('Database Backup', { defaultValue: 'Sauvegarde de la base de données' }),
        subtitle: t('Create and download a full copy of your database', {
          defaultValue: 'Créez et téléchargez une copie complète de la base de données du locataire.',
        }),
        sectionTitle: t('backup.workspaceTitle', { defaultValue: 'Instantané de la base de données' }),
        sectionHint: t('backup.workspaceHint', {
          defaultValue:
            'Génère une copie téléchargeable pour ce compte. Conservez le fichier hors ligne et traitez-le comme confidentiel.',
        }),
        secureTitle: t('backup.secureCopyTitle', { defaultValue: 'Téléchargement local sécurisé' }),
        secureHint: t('backup.secureCopyHint', {
          defaultValue:
            'Le fichier reste sur votre appareil après le téléchargement. Aucune tâche planifiée en arrière-plan n’est démarrée.',
        }),
        cta: t('Download Database Backup', { defaultValue: 'Télécharger la sauvegarde' }),
        creating: t('Creating...', { defaultValue: 'Création en cours...' }),
        success: t('Backup created successfully', { defaultValue: 'Sauvegarde créée avec succès' }),
        lastCreated: 'Dernier fichier généré',
        redownload: 'Télécharger à nouveau / Partager',
        savedTitle: 'Fichier enregistré',
      }
    : lang.startsWith('en')
      ? {
          eyebrow: 'System & Security',
          title: t('Database Backup', { defaultValue: 'Database Backup' }),
          subtitle: t('Create and download a full copy of your database', {
            defaultValue: 'Create and download a full copy of your tenant database.',
          }),
          sectionTitle: t('backup.workspaceTitle', { defaultValue: 'Database snapshot' }),
          sectionHint: t('backup.workspaceHint', {
            defaultValue:
              'Generates a downloadable copy for this tenant. Keep the file offline and treat it as sensitive.',
          }),
          secureTitle: t('backup.secureCopyTitle', { defaultValue: 'Secure local download' }),
          secureHint: t('backup.secureCopyHint', {
            defaultValue:
              'The file stays on your device after download. No schedule or background job is started.',
          }),
          cta: t('Download Database Backup', { defaultValue: 'Download Database Backup' }),
          creating: t('Creating...', { defaultValue: 'Creating...' }),
          success: t('Backup created successfully', { defaultValue: 'Backup created successfully' }),
          lastCreated: 'Last generated file',
          redownload: 'Download / Share again',
          savedTitle: 'File saved',
        }
      : {
          eyebrow: 'النظام والأمان',
          title: 'النسخ الاحتياطي لقاعدة البيانات',
          subtitle: 'إنشاء وتنزيل نسخة احتياطية كاملة من قاعدة بيانات المنشأة.',
          sectionTitle: 'لقطة فورية لقاعدة البيانات',
          sectionHint: 'تُنشئ نسخة قابلة للتنزيل لهذه المنشأة. احتفظ بالملف في مكان آمن وعامله كبيانات حساسة.',
          secureTitle: 'تنزيل محلي آمن',
          secureHint: 'يبقى الملف على جهازك بعد التنزيل، ولا يتم تشغيل أي مهام خلفية أو جدولة تلقائية.',
          cta: 'إنشاء وتنزيل النسخة الاحتياطية',
          creating: 'جاري إنشاء النسخة...',
          success: 'تم إنشاء النسخة الاحتياطية بنجاح',
          lastCreated: 'آخر ملف تم إنشاؤه',
          redownload: 'تنزيل / مشاركة الملف مرة أخرى',
          savedTitle: 'تم حفظ الملف',
        };

  const triggerCrossPlatformDownload = async (filename: string) => {
    const saved = await backupAPI.downloadBackupFile(filename, copy.title);
    if (!saved.shared && saved.uri) {
      await dialog.alert({
        title: copy.savedTitle,
        message: saved.uri,
        tone: 'info',
      });
    }
  };

  const handleDatabaseBackup = async () => {
    setLoading(true);
    try {
      const response = await backupAPI.createDatabaseBackup();
      const filename = response?.data?.filename;
      if (response?.status === 'success' && filename) {
        setLastFilename(filename);
        toast.success(copy.success);
        await triggerCrossPlatformDownload(filename);
      } else {
        toast.error(response?.message || t('Failed to create backup', { defaultValue: 'تعذر إنشاء النسخة الاحتياطية' }));
      }
    } catch (error) {
      toast.error(normalizeApiError(error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleRedownload = async () => {
    if (!lastFilename || redownloading) return;
    setRedownloading(true);
    try {
      await triggerCrossPlatformDownload(lastFilename);
    } catch (error) {
      toast.error(normalizeApiError(error).message);
    } finally {
      setRedownloading(false);
    }
  };

  return (
    <AppScreen title={copy.title} noHeader>
      <ModuleHeader
        eyebrow={copy.eyebrow}
        title={copy.title}
        subtitle={copy.subtitle}
        onBack={navigation.canGoBack?.() !== false ? navigation.goBack : undefined}
        compact
      />

      {!canBackup ? (
        <AppBanner
          tone="warning"
          message={
            lang.startsWith('fr')
              ? 'Vous n’avez pas la permission de gérer les sauvegardes système.'
              : lang.startsWith('en')
                ? 'You do not have permission to create database backups.'
                : 'تتطلب هذه الشاشة صلاحية إدارة الإعدادات لإنشاء نسخة احتياطية.'
          }
        />
      ) : !isGlobalView ? (
        <AppBanner
          tone="warning"
          message={
            lang.startsWith('fr')
              ? 'Passez en vue globale (toutes les succursales) pour créer une sauvegarde complète du locataire.'
              : lang.startsWith('en')
                ? 'Switch to Global View (All Branches) to create a full tenant database backup.'
                : 'النسخ الاحتياطي يشمل قاعدة بيانات المنشأة بالكامل — انتقل إلى «العرض العام (كل الفروع)» أولاً.'
          }
        />
      ) : (
      <MadarSurface style={styles.card}>
        <View style={[styles.cardHead, { borderBottomColor: c.borderSubtle }]}>
          <Text style={[styles.sectionTitle, { color: c.text }]}>{copy.sectionTitle}</Text>
          <Text style={[styles.sectionHint, { color: c.textMuted }]}>{copy.sectionHint}</Text>
        </View>

        <View style={styles.bodyRow}>
          <View style={styles.securityInfo}>
            <View
              style={[
                styles.iconWell,
                { backgroundColor: c.softPrimary, borderColor: c.softPrimaryBorder },
              ]}
            >
              <MaterialIcons name="verified-user" size={22} color={c.accent} />
            </View>
            <View style={styles.securityCopy}>
              <Text style={[styles.secureTitle, { color: c.text }]}>{copy.secureTitle}</Text>
              <Text style={[styles.secureHint, { color: c.textMuted }]}>{copy.secureHint}</Text>
            </View>
          </View>

          <AppButton
            title={loading ? copy.creating : copy.cta}
            onPress={() => void handleDatabaseBackup()}
            loading={loading}
            icon={<MaterialIcons name="storage" size={17} color={c.primaryForeground} />}
          />
        </View>

        {lastFilename ? (
          <View
            style={[
              styles.lastFileBanner,
              { backgroundColor: c.softSuccess, borderColor: c.softSuccessBorder },
            ]}
          >
            <MaterialIcons name="check-circle" size={18} color={c.success} />
            <Text style={[styles.lastFileLabel, { color: c.success }]}>{`${copy.lastCreated}:`}</Text>
            <Text translate={false} style={[styles.lastFileName, { color: c.text }]}>
              {lastFilename}
            </Text>
            <AppButton
              title={copy.redownload}
              size="sm"
              variant="outline"
              loading={redownloading}
              disabled={loading || redownloading}
              onPress={() => void handleRedownload()}
            />
          </View>
        ) : null}
      </MadarSurface>
      )}
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 0,
  },
  cardHead: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    gap: 4,
  },
  sectionTitle: {
    ...textStart,
    fontSize: typography.cardTitle,
    fontFamily: fonts.bold,
  },
  sectionHint: {
    ...textStart,
    fontSize: typography.small,
    fontFamily: fonts.regular,
    lineHeight: 20,
  },
  bodyRow: {
    padding: spacing.lg,
    gap: spacing.lg,
  },
  securityInfo: {
    ...flexRow,
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  iconWell: {
    width: 44,
    height: 44,
    borderRadius: radius.card,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  securityCopy: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  secureTitle: {
    ...textStart,
    fontSize: typography.body,
    fontFamily: fonts.bold,
  },
  secureHint: {
    ...textStart,
    fontSize: typography.small,
    fontFamily: fonts.regular,
    lineHeight: 20,
  },
  lastFileBanner: {
    ...flexRow,
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs + 2,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.button,
    borderWidth: 1,
  },
  lastFileLabel: {
    ...textStart,
    fontSize: typography.small,
    fontFamily: fonts.bold,
  },
  lastFileName: {
    ...textLtr,
    fontSize: typography.small,
    fontFamily: fonts.medium,
  },
});
