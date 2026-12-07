import type { OfflineOwner } from '@/utils/offlineOwnership';

export async function getCurrentOfflineOwner(): Promise<OfflineOwner> {
  const { useAuthStore } = await import('@/store/authStore');
  const auth = useAuthStore.getState();
  return {
    userId: auth.user?.id != null ? Number(auth.user.id) : null,
    tenantSlug: auth.tenantSlug,
  };
}
