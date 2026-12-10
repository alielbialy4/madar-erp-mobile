import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { employeesAPI } from '@/api/employees';
import { settingsAPI } from '@/api/settings';
import { AppBottomSheet, FormScreenLayout } from '@/components/layout';
import { FormSection, SwitchRow } from '@/components/forms/FormSection';
import { AppErrorState, AppLoadingState, ConfirmDialog, useToast } from '@/components/feedback';
import { AppAmountInput, AppButton, AppDatePicker, AppInput, AppSelect } from '@/components/ui';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { hasPermission } from '@/utils/permissions';
import { extractArray } from '@/utils/data';
import { normalizeYmd } from '@/utils/dateLocal';
import { normalizeApiError } from '@/utils/errors';
import { hapticError, hapticSuccess } from '@/utils/haptics';
import { flexRow } from '@/constants/layout';
import { spacing } from '@/constants/spacing';
import type { SelectOption } from '@/components/ui/AppSelect';

const EMP_TYPE_OPTIONS: SelectOption[] = [
  { label: 'راتب ثابت', value: 'salary' },
  { label: 'عمولة فقط', value: 'commission' },
  { label: 'راتب + عمولة', value: 'hybrid' },
];

const EMP_STATUS_OPTIONS: SelectOption[] = [
  { label: 'نشط', value: 'active' },
  { label: 'في إجازة', value: 'on_leave' },
  { label: 'موقوف', value: 'suspended' },
  { label: 'منتهي الخدمة', value: 'terminated' },
];

const HH_MM_RE = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

export function UserFormScreen({ route, navigation }: { route: any; navigation: any }) {
  const { t, i18n } = useTranslation();
  const id = route.params?.id as number | undefined;
  const user = useAuthStore((s) => s.user);
  const branches = useBranchStore((s) => s.branches);
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const viewMode = useBranchStore((s) => s.viewMode);
  const canManage = hasPermission(user, ['manage_users', 'manage_employees']);
  const canManageUsers = hasPermission(user, 'manage_users');
  const toast = useToast();

  const [loading, setLoading] = useState(Boolean(id));
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [department, setDepartment] = useState('');
  const [employmentStatus, setEmploymentStatus] = useState('active');
  const [hireDate, setHireDate] = useState('');
  const [terminationDate, setTerminationDate] = useState('');

  const [branchIds, setBranchIds] = useState<string[]>(
    !id && viewMode === 'branch' && activeBranch?.id ? [String(activeBranch.id)] : [],
  );

  const [employeeType, setEmployeeType] = useState('salary');
  const [baseSalary, setBaseSalary] = useState('');
  const [commission, setCommission] = useState('');
  const [bankTransfer, setBankTransfer] = useState('');

  const [shiftStart, setShiftStart] = useState('09:00');
  const [shiftEnd, setShiftEnd] = useState('17:00');
  const [lateGrace, setLateGrace] = useState('15');
  const [lateDeduction, setLateDeduction] = useState('');
  const [absenceDeduction, setAbsenceDeduction] = useState('');

  const [canLogin, setCanLogin] = useState(false);
  const [initialCanLogin, setInitialCanLogin] = useState(false);
  const [password, setPassword] = useState('');
  const [userType, setUserType] = useState('cashier');
  const [isActive, setIsActive] = useState(true);
  const [roleOptions, setRoleOptions] = useState<SelectOption[]>([]);

  const translateRoleSlug = useCallback(
    (slug: string, fallback?: string | null) => {
      const key = `labels.roles.${slug}`;
      if (slug && i18n.exists(key)) {
        const val = String(t(key));
        if (val && val !== key) return val;
      }
      return fallback?.trim() || slug;
    },
    [i18n, t],
  );

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [blockConfirm, setBlockConfirm] = useState(false);
  const [passwordSheetOpen, setPasswordSheetOpen] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [passwordBusy, setPasswordBusy] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(Boolean(id));
    try {
      const [rolesRes, emp] = await Promise.all([
        settingsAPI.getRoles().catch(() => null),
        id ? employeesAPI.get(id) : Promise.resolve(null),
      ]);
      if (rolesRes) {
        const list = extractArray<Record<string, unknown>>(rolesRes);
        setRoleOptions(
          list.map((r) => {
            const slug = String(r.name ?? r.slug ?? r.id ?? '');
            const rawLabel = typeof r.label === 'string' && r.label.trim() ? r.label.trim() : null;
            return {
              label: translateRoleSlug(slug, rawLabel),
              value: slug,
            };
          }),
        );
      }
      if (emp) {
        setName(String(emp.name ?? ''));
        setEmail(String(emp.email ?? ''));
        setPhone(String(emp.phone ?? ''));
        setJobTitle(String(emp.job_title ?? ''));
        setDepartment(String(emp.department ?? ''));
        setEmploymentStatus(String(emp.employment_status ?? 'active'));
        setHireDate(normalizeYmd(emp.hire_date ? String(emp.hire_date) : ''));
        setTerminationDate(normalizeYmd(emp.termination_date ? String(emp.termination_date) : ''));
        setBranchIds(Array.isArray(emp.branch_ids) ? emp.branch_ids.map(String) : []);
        setEmployeeType(String(emp.employee_type ?? 'salary'));
        setBaseSalary(emp.base_salary != null ? String(emp.base_salary) : '');
        setCommission((emp.commission ?? emp.commission_rate) != null ? String(emp.commission ?? emp.commission_rate) : '');
        setBankTransfer(emp.bank_transfer != null ? String(emp.bank_transfer) : '');
        setShiftStart(emp.shift_start ? String(emp.shift_start).slice(0, 5) : '09:00');
        setShiftEnd(emp.shift_end ? String(emp.shift_end).slice(0, 5) : '17:00');
        setLateGrace(emp.late_grace_minutes != null ? String(emp.late_grace_minutes) : '15');
        setLateDeduction(emp.late_deduction_per_minute != null ? String(emp.late_deduction_per_minute) : '');
        setAbsenceDeduction(emp.absence_deduction_amount != null ? String(emp.absence_deduction_amount) : '');
        const empCanLogin = Boolean(emp.can_login);
        setCanLogin(empCanLogin);
        setInitialCanLogin(empCanLogin);
        setUserType(String(emp.user_type || 'cashier'));
        setIsActive(emp.is_active !== 0 && emp.is_active !== false && emp.approved !== 0);
      }
      setError(null);
    } catch (err) {
      setError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  }, [id, translateRoleSlug]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const toggleBranch = (bId: string) => {
    setBranchIds((prev) => (prev.includes(bId) ? prev.filter((item) => item !== bId) : [...prev, bId]));
  };

  const roleChoices = useMemo(
    () => (roleOptions.length > 0 ? roleOptions : [{ label: translateRoleSlug('cashier', 'كاشير'), value: 'cashier' }]),
    [roleOptions, translateRoleSlug],
  );

  const save = async () => {
    if (!canManage) {
      setError('ليس لديك صلاحية لإدارة الموظفين.');
      return;
    }
    if (!name.trim() || !email.trim() || !phone.trim()) {
      setError('أدخل الاسم والبريد الإلكتروني ورقم الهاتف.');
      return;
    }
    if (viewMode === 'branch' && branchIds.length === 0) {
      setError('اختر فرعاً واحداً على الأقل للموظف.');
      return;
    }
    const mustProvidePassword = (!id && canLogin) || (Boolean(id) && !initialCanLogin && canLogin);
    if (mustProvidePassword && password.trim().length < 6) {
      setError('أدخل كلمة مرور من 6 أحرف على الأقل عند تفعيل الدخول للنظام.');
      return;
    }
    if (password.trim().length > 0 && password.trim().length < 6) {
      setError('كلمة المرور يجب أن لا تقل عن 6 أحرف.');
      return;
    }
    const normStart = shiftStart.trim();
    const normEnd = shiftEnd.trim();
    if ((normStart && !HH_MM_RE.test(normStart)) || (normEnd && !HH_MM_RE.test(normEnd))) {
      setError('أدخل وقت الدوام بصيغة HH:mm (مثال: 09:00 و 17:00).');
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const basePayload: Record<string, unknown> = {
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        can_login: canLogin,
        is_active: isActive,
        employee_type: employeeType,
        base_salary: baseSalary.trim() ? Number(baseSalary) : 0,
        commission: commission.trim() ? Number(commission) : 0,
        bank_transfer: bankTransfer.trim() ? Number(bankTransfer) : 0,
        employment_status: employmentStatus,
        job_title: jobTitle.trim() || null,
        department: department.trim() || null,
        hire_date: hireDate.trim() || null,
        termination_date: terminationDate.trim() ? terminationDate.trim() : null,
        branch_ids: branchIds,
        shift_start: normStart ? normStart.slice(0, 5) : null,
        shift_end: normEnd ? normEnd.slice(0, 5) : null,
        late_grace_minutes: lateGrace.trim() ? Number(lateGrace) : 0,
        late_deduction_per_minute: lateDeduction.trim() ? Number(lateDeduction) : 0,
        absence_deduction_amount: absenceDeduction.trim() ? Number(absenceDeduction) : 0,
        ...(canLogin && userType ? { user_type: userType } : {}),
        ...(password.trim() ? { password: password.trim() } : {}),
      };

      if (id) {
        await employeesAPI.update(id, basePayload);
      } else {
        await employeesAPI.create(basePayload);
      }
      toast.success(id ? 'تم تحديث بيانات الموظف' : 'تم إنشاء الموظف بنجاح');
      void hapticSuccess();
      navigation.goBack();
    } catch (err) {
      const msg = normalizeApiError(err).message;
      setError(msg);
      toast.error(msg);
      void hapticError();
    } finally {
      setBusy(false);
    }
  };

  const toggleBlock = async () => {
    if (!id || !canManage) return;
    setBusy(true);
    try {
      await employeesAPI.block(id);
      toast.success(isActive ? 'تم حظر/تعطيل الحساب' : 'تم تفعيل الحساب');
      setBlockConfirm(false);
      await loadData();
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setBusy(false);
    }
  };

  const submitPasswordChange = async () => {
    if (!id || newPassword.trim().length < 6) {
      toast.error('كلمة المرور يجب أن لا تقل عن 6 أحرف.');
      return;
    }
    setPasswordBusy(true);
    try {
      await employeesAPI.updatePassword({ employee_id: id, password: newPassword.trim() });
      toast.success('تم تغيير كلمة المرور بنجاح');
      setPasswordSheetOpen(false);
      setNewPassword('');
    } catch (err) {
      toast.error(normalizeApiError(err).message);
    } finally {
      setPasswordBusy(false);
    }
  };

  const remove = async () => {
    if (!id || !canManageUsers) return;
    setBusy(true);
    try {
      await settingsAPI.deleteUser(id);
      toast.success('تم حذف المستخدم');
      void hapticSuccess();
      navigation.goBack();
    } catch (err) {
      const msg = normalizeApiError(err).message;
      setError(msg);
      toast.error(msg);
      void hapticError();
    } finally {
      setBusy(false);
      setDeleteConfirm(false);
    }
  };

  if (!canManage && !id) {
    return (
      <FormScreenLayout title="موظف" onBack={navigation.goBack}>
        <AppErrorState message="ليس لديك صلاحية لإدارة الموظفين والمستخدمين." />
      </FormScreenLayout>
    );
  }

  if (loading) {
    return (
      <FormScreenLayout title="بيانات الموظف" onBack={navigation.goBack}>
        <AppLoadingState />
      </FormScreenLayout>
    );
  }

  return (
    <FormScreenLayout
      title={id ? 'تعديل موظف' : 'موظف جديد'}
      onBack={navigation.goBack}
      onSave={canManage ? () => void save() : undefined}
      saveLoading={busy}
      onDelete={id && canManageUsers ? () => setDeleteConfirm(true) : undefined}
    >
      {error ? <AppErrorState message={error} /> : null}

      <FormSection title="البيانات الأساسية والوظيفة" icon="person">
        <AppInput label="الاسم *" value={name} onChangeText={setName} editable={canManage} />
        <AppInput label="البريد الإلكتروني *" value={email} onChangeText={setEmail} keyboardType="email-address" editable={canManage} />
        <AppInput label="رقم الهاتف *" value={phone} onChangeText={setPhone} keyboardType="phone-pad" editable={canManage} />
        <AppInput label="المسمى الوظيفي" value={jobTitle} onChangeText={setJobTitle} editable={canManage} placeholder="كاشير / طباخ / مدير فرع" />
        <AppInput label="القسم" value={department} onChangeText={setDepartment} editable={canManage} />
        <AppSelect label="حالة التوظيف" value={employmentStatus} options={EMP_STATUS_OPTIONS} onChange={setEmploymentStatus} />
        <AppDatePicker label="تاريخ التعيين" value={hireDate} onChange={setHireDate} />
        <AppDatePicker label="تاريخ انتهاء الخدمة (اختياري)" value={terminationDate} onChange={setTerminationDate} />
      </FormSection>

      <FormSection title="الفروع المسموحة" icon="store">
        <View style={styles.chipWrap}>
          {branches.map((b) => {
            const bId = String(b.id);
            const selected = branchIds.includes(bId);
            return (
              <AppButton
                key={bId}
                title={b.name}
                size="sm"
                variant={selected ? 'primary' : 'outline'}
                onPress={canManage ? () => toggleBranch(bId) : undefined}
              />
            );
          })}
        </View>
      </FormSection>

      <FormSection title="الراتب والعمولة" icon="payments">
        <AppSelect label="نوع التعاقد والأجر" value={employeeType} options={EMP_TYPE_OPTIONS} onChange={setEmployeeType} />
        {employeeType === 'salary' || employeeType === 'hybrid' ? (
          <AppAmountInput label="الراتب الأساسي" value={baseSalary} onChangeText={setBaseSalary} editable={canManage} />
        ) : null}
        {employeeType === 'commission' || employeeType === 'hybrid' ? (
          <AppInput label="نسبة العمولة (%)" value={commission} onChangeText={setCommission} keyboardType="decimal-pad" editable={canManage} />
        ) : null}
        <AppAmountInput label="مبلغ التحويل البنكي الثابت" value={bankTransfer} onChangeText={setBankTransfer} editable={canManage} />
      </FormSection>

      <FormSection title="قواعد الدوام والتأخير" icon="schedule">
        <View style={styles.rowGap}>
          <View style={{ flex: 1 }}>
            <AppInput label="بداية الدوام (HH:mm)" value={shiftStart} onChangeText={setShiftStart} placeholder="09:00" editable={canManage} />
          </View>
          <View style={{ flex: 1 }}>
            <AppInput label="نهاية الدوام (HH:mm)" value={shiftEnd} onChangeText={setShiftEnd} placeholder="17:00" editable={canManage} />
          </View>
        </View>
        <AppInput label="فترة السماح للتأخير (دقيقة)" value={lateGrace} onChangeText={setLateGrace} keyboardType="number-pad" editable={canManage} />
        <AppAmountInput label="خصم التأخير / دقيقة" value={lateDeduction} onChangeText={setLateDeduction} editable={canManage} />
        <AppAmountInput label="خصم يوم الغياب" value={absenceDeduction} onChangeText={setAbsenceDeduction} editable={canManage} />
      </FormSection>

      <FormSection title="دخول النظام والأدوار" icon="admin-panel-settings">
        <SwitchRow label="يمتلك صلاحية الدخول للنظام" value={canLogin} onValueChange={setCanLogin} disabled={!canManage} />
        {canLogin ? (
          <>
            <AppSelect label="الدور الوظيفي *" value={userType} options={roleChoices} onChange={setUserType} />
            <AppInput
              label={id ? 'كلمة مرور جديدة (اختياري)' : 'كلمة المرور *'}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              editable={canManage}
            />
          </>
        ) : null}
        <SwitchRow label="الحساب نشط" value={isActive} onValueChange={setIsActive} disabled={!canManage} />
        {id && canManage ? (
          <View style={styles.chipWrap}>
            {canLogin ? (
              <AppButton
                title="تغيير كلمة المرور"
                size="sm"
                variant="secondary"
                onPress={() => {
                  setNewPassword('');
                  setPasswordSheetOpen(true);
                }}
              />
            ) : null}
            <AppButton
              title={isActive ? 'حظر / تعطيل الحساب' : 'فك حظر الحساب'}
              size="sm"
              variant={isActive ? 'danger' : 'outline'}
              onPress={() => setBlockConfirm(true)}
            />
          </View>
        ) : null}
      </FormSection>

      <AppBottomSheet visible={passwordSheetOpen} onClose={() => setPasswordSheetOpen(false)} title="تغيير كلمة المرور" size="default">
        <View style={{ gap: spacing.md, paddingBottom: spacing.md }}>
          <AppInput label="كلمة المرور الجديدة (6 أحرف فأكثر)" value={newPassword} onChangeText={setNewPassword} secureTextEntry />
          <AppButton title="حفظ كلمة المرور" loading={passwordBusy} onPress={() => void submitPasswordChange()} />
        </View>
      </AppBottomSheet>

      <ConfirmDialog
        visible={blockConfirm}
        title={isActive ? 'حظر / تعطيل الموظف' : 'إعادة تفعيل الموظف'}
        message={isActive ? `تعطيل دخول ونشاط ${name}؟` : `إعادة تفعيل حساب ${name}؟`}
        confirmLabel={isActive ? 'تعطيل' : 'تفعيل'}
        onConfirm={() => void toggleBlock()}
        onCancel={() => setBlockConfirm(false)}
        loading={busy}
      />

      <ConfirmDialog
        visible={deleteConfirm}
        title="حذف المستخدم"
        message="حذف هذا المستخدم نهائياً؟ لا يمكن التراجع."
        confirmLabel="حذف"
        onConfirm={() => void remove()}
        onCancel={() => setDeleteConfirm(false)}
        loading={busy}
      />
    </FormScreenLayout>
  );
}

const styles = StyleSheet.create({
  chipWrap: {
    ...flexRow,
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  rowGap: {
    ...flexRow,
    gap: spacing.sm,
  },
});
