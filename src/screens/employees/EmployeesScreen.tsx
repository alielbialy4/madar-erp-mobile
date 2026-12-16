import React from 'react';
import { View } from 'react-native';
import { employeesAPI, type Employee } from '@/api/employees';
import { ListScreenTemplate } from '@/components/layout';
import { AppButton } from '@/components/ui';
import { useAuthStore } from '@/store/authStore';
import { hasPermission } from '@/utils/permissions';
import { asText, money } from '@/utils/format';

function compensationLabel(item: Employee): string {
  const type = String(item.employee_type ?? 'salary');
  const parts: string[] = [];
  if (type === 'salary' || type === 'hybrid') {
    if (item.base_salary != null) parts.push(money(item.base_salary));
  }
  if (type === 'commission' || type === 'hybrid') {
    if (item.commission != null) parts.push(`${item.commission}%`);
  }
  return parts.join(' · ') || type;
}

export function EmployeesScreen({ navigation }: { navigation: any }) {
  const user = useAuthStore((s) => s.user);
  const canManage = hasPermission(user, ['manage_employees', 'manage_users']);

  return (
    <ListScreenTemplate<Employee & Record<string, unknown>>
      title="الموظفون"
      subtitle="ملفات الرواتب والحضور — غير حسابات الدخول"
      moduleIcon="users"
      invalidateDomains={['employees']}
      loader={(p) => employeesAPI.getAll(p) as never}
      onItemPress={(item) => navigation.navigate('EmployeeForm', { id: Number(item.id) })}
      itemTitle={(item) => asText(item.name)}
      itemSubtitle={(item) =>
        [item.job_title, item.email ?? item.phone, compensationLabel(item)].filter(Boolean).join(' · ')}
      itemMeta={(item) => String(item.employment_status ?? 'active')}
      itemBadge={(item) => ({
        label: item.is_active === false || item.is_active === 0 || item.approved === 0 ? 'معطل' : 'نشط',
        tone: item.is_active === false || item.is_active === 0 || item.approved === 0 ? 'danger' : 'success',
      })}
      emptyTitle="لا موظفون"
      emptyCtaLabel="موظف جديد"
      onEmptyCta={canManage ? () => navigation.navigate('EmployeeForm', {}) : undefined}
      fab={canManage ? { onPress: () => navigation.navigate('EmployeeForm', {}), label: 'موظف جديد' } : undefined}
      headerRight={
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {canManage ? <AppButton title="جديد" onPress={() => navigation.navigate('EmployeeForm', {})} /> : null}
          <AppButton title="الحضور" variant="secondary" onPress={() => navigation.navigate('AttendanceToday')} />
          <AppButton title="الرواتب" variant="secondary" onPress={() => navigation.navigate('PayrollRuns')} />
          <AppButton title="حسابات الدخول" variant="ghost" onPress={() => navigation.navigate('Users')} />
        </View>
      }
    />
  );
}
