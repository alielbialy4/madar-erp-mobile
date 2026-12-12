import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { settingsAPI } from '@/api/settings';
import { ListScreenLayout } from '@/components/layout';
import { AppBadge, AppIcon, AppSegmentedControl } from '@/components/ui';
import { DenseRow, MadarSurface } from '@/components/madar';
import { AppText as Text } from '@/components/ui/AppText';
import { AppEmptyState, AppErrorState, AppLoadingState } from '@/components/feedback';
import { extractArray } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { numberText } from '@/utils/format';
import { radius, spacing } from '@/constants/spacing';
import { flexRow, textStart } from '@/constants/layout';
import { useColors } from '@/hooks/useColors';
import { useAuthStore } from '@/store/authStore';
import { hasPermission } from '@/utils/permissions';

type RoleRow = {
  id?: string | number;
  name: string;
  label?: string | null;
  permissions: string[];
};

export function RolesScreen({ navigation }: { navigation: any }) {
  const c = useColors();
  const { t, i18n } = useTranslation();
  const user = useAuthStore((s) => s.user);
  const canViewRoles = hasPermission(user, 'manage_users');
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'catalog' | 'matrix'>('catalog');
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const getRoleLabel = (name: string, fallback?: string | null): string => {
    const key = `labels.roles.${name}`;
    if (i18n.exists(key)) {
      const val = String(t(key));
      if (val && val !== key) return val;
    }
    return fallback?.trim() || name;
  };

  const getPermLabel = (perm: string): string => {
    const key = `labels.permissions.${perm}`;
    if (i18n.exists(key)) {
      const val = String(t(key));
      if (val && val !== key) return val;
    }
    return perm;
  };

  const load = () => {
    setLoading(true);
    void settingsAPI
      .getRoles()
      .then((res) => {
        const list = extractArray<Record<string, unknown>>(res).map((r) => ({
          id: r.id as string | number | undefined,
          name: String(r.name ?? r.slug ?? ''),
          label: typeof r.label === 'string' ? r.label : null,
          permissions: Array.isArray(r.permissions) ? r.permissions.map(String) : [],
        }));
        setRoles(list);
        setError(null);
      })
      .catch((err) => setError(normalizeApiError(err).message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (canViewRoles) load();
    else setLoading(false);
  }, [canViewRoles]);

  if (!canViewRoles) {
    return (
      <ListScreenLayout title="الأدوار والصلاحيات" onBack={navigation.goBack}>
        <AppErrorState message="تتطلب هذه الشاشة صلاحية إدارة المستخدمين." onRetry={navigation.goBack} />
      </ListScreenLayout>
    );
  }

  const allPermissions = useMemo(() => {
    const set = new Set<string>();
    roles.forEach((r) => r.permissions.forEach((p) => set.add(p)));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [roles]);

  const filteredRoles = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return roles;
    return roles.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        getRoleLabel(r.name, r.label).toLowerCase().includes(q) ||
        r.permissions.some((p) => p.toLowerCase().includes(q) || getPermLabel(p).toLowerCase().includes(q)),
    );
  }, [query, roles, i18n.language]);

  const filteredPermissions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allPermissions;
    return allPermissions.filter(
      (p) => p.toLowerCase().includes(q) || getPermLabel(p).toLowerCase().includes(q),
    );
  }, [allPermissions, query, i18n.language]);

  const toggleRole = (name: string) =>
    setExpanded((prev) => ({ ...prev, [name]: !prev[name] }));

  return (
    <ListScreenLayout
      title={t('Roles catalog tab', { defaultValue: 'الأدوار والصلاحيات' })}
      subtitle="كتالوج الأدوار المعتمدة ومصفوفة الصلاحيات المرتبطة بكل دور"
      noHeader
      onBack={navigation.goBack}
      searchValue={query}
      onSearchChange={setQuery}
      searchPlaceholder="بحث باسم الدور أو الصلاحية..."
      onRefresh={load}
      refreshing={loading}
      filters={
        <AppSegmentedControl
          value={tab}
          onChange={(v) => setTab(v as 'catalog' | 'matrix')}
          options={[
            { label: t('Roles catalog tab', { defaultValue: 'كتالوج الأدوار' }), value: 'catalog' },
            { label: t('Permission matrix tab', { defaultValue: 'مصفوفة الصلاحيات' }), value: 'matrix' },
          ]}
        />
      }
      hero={{
        eyebrow: 'الموارد البشرية والوصول',
        title: 'الأدوار والصلاحيات',
        subtitle: 'مرجع الأدوار الوظيفية وصلاحياتها المعتمدة لتعيينها من ملف الموظف',
        stats: [
          { label: 'الأدوار', value: numberText(roles.length) },
          { label: 'الصلاحيات', value: numberText(allPermissions.length) },
        ],
        compact: true,
      }}
    >
      {loading && roles.length === 0 ? <AppLoadingState /> : null}
      {error && roles.length === 0 ? <AppErrorState message={error} onRetry={load} /> : null}

      {!loading && !error ? (
        <ScrollView
          contentContainerStyle={{
            maxWidth: 1120,
            width: '100%',
            alignSelf: 'center',
            gap: spacing.md,
            paddingBottom: spacing.xxl,
          }}
        >
          {tab === 'catalog' ? (
            filteredRoles.length === 0 ? (
              <AppEmptyState title="لا توجد أدوار مطابقة" />
            ) : (
              filteredRoles.map((role) => {
                const isExpanded = Boolean(expanded[role.name]);
                const sortedPerms = [...role.permissions].sort((a, b) => a.localeCompare(b));
                return (
                  <MadarSurface key={role.name} padded={false}>
                    <DenseRow
                      leading={(
                        <View
                          style={{
                            width: 38,
                            height: 38,
                            borderRadius: radius.md,
                            alignItems: 'center',
                            justifyContent: 'center',
                            backgroundColor: isExpanded ? c.softInfo : c.softSuccess,
                            borderWidth: StyleSheet.hairlineWidth,
                            borderColor: isExpanded ? c.softInfoBorder : c.softSuccessBorder,
                          }}
                        >
                          <AppIcon
                            name="admin-panel-settings"
                            size={18}
                            color={isExpanded ? c.info : c.success}
                          />
                        </View>
                      )}
                      primary={getRoleLabel(role.name, role.label)}
                      secondary={`${numberText(role.permissions.length)} صلاحية معتمدة\u200F · \u200F\u2066${role.name}\u2069`}
                      trailing={
                        <AppBadge
                          label={isExpanded ? 'إخفاء الصلاحيات' : 'عرض الصلاحيات'}
                          tone={isExpanded ? 'info' : 'neutral'}
                        />
                      }
                      onPress={() => toggleRole(role.name)}
                      showDivider={isExpanded && sortedPerms.length > 0}
                    />
                    {isExpanded && sortedPerms.length > 0 ? (
                      <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs, padding: spacing.md, backgroundColor: c.surfaceMuted }}>
                        {sortedPerms.map((perm) => (
                          <AppBadge key={perm} label={getPermLabel(perm)} tone="info" />
                        ))}
                      </View>
                    ) : null}
                  </MadarSurface>
                );
              })
            )
          ) : filteredPermissions.length === 0 ? (
            <AppEmptyState title="لا توجد صلاحيات مطابقة" />
          ) : (
            <MadarSurface padded={false}>
              {filteredPermissions.map((perm, idx) => {
                const holders = roles.filter((r) => r.permissions.includes(perm));
                return (
                  <View
                    key={perm}
                    style={{
                      ...flexRow,
                      alignItems: 'flex-start',
                      padding: spacing.md,
                      gap: spacing.md,
                      borderBottomWidth: idx < filteredPermissions.length - 1 ? StyleSheet.hairlineWidth : 0,
                      borderBottomColor: c.borderSubtle,
                    }}
                  >
                    <View
                      style={{
                        width: 36,
                        height: 36,
                        borderRadius: radius.md,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: c.softInfo,
                        borderWidth: StyleSheet.hairlineWidth,
                        borderColor: c.softInfoBorder,
                      }}
                    >
                      <AppIcon name="vpn-key" size={17} color={c.info} />
                    </View>
                    <View style={{ flex: 1, gap: spacing.xs }}>
                      <Text style={{ ...textStart, color: c.text, fontWeight: '700' }}>
                        {getPermLabel(perm)}
                      </Text>
                      <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs }}>
                        {holders.map((h) => (
                          <AppBadge key={h.name} label={getRoleLabel(h.name, h.label)} tone="success" />
                        ))}
                      </View>
                    </View>
                  </View>
                );
              })}
            </MadarSurface>
          )}
        </ScrollView>
      ) : null}
    </ListScreenLayout>
  );
}
