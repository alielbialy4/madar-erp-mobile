import React from 'react';
import { useTranslation } from 'react-i18next';
import { AppBanner } from '@/components/feedback/AppBanner';
import { useHeaderOfflineAttention } from '@/hooks/useHeaderOfflineAttention';
import { useNetworkStore } from '@/store/networkStore';

export function OfflineBanner() {
  const { i18n } = useTranslation();
  const isOnline = useNetworkStore((state) => state.isOnline);
  const attention = useHeaderOfflineAttention();

  if (isOnline) return null;

  const lang = i18n.resolvedLanguage ?? i18n.language ?? 'ar';
  const pendingSuffix =
    attention.attentionCount > 0
      ? lang.startsWith('fr')
        ? ` (${attention.attentionCount} en attente de synchronisation)`
        : lang.startsWith('en')
          ? ` (${attention.attentionCount} queued for sync)`
          : ` (${attention.attentionCount} عملية بانتظار المزامنة)`
      : '';

  const baseMessage = lang.startsWith('fr')
    ? 'Mode hors ligne actif — utilisation du catalogue local sécurisé'
    : lang.startsWith('en')
      ? 'Offline mode active — using cached catalog & safe queue'
      : 'وضع عدم الاتصال نشط — يتم الحفظ المحلي الآمن تلقائيًا';

  return (
    <AppBanner
      tone="warning"
      icon="wifi-off"
      message={`${baseMessage}${pendingSuffix}`}
    />
  );
}
