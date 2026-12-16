import React, { useEffect, useState } from 'react';
import { employeesAPI } from '@/api/employees';
import { FormScreenLayout } from '@/components/layout';
import { FormSection } from '@/components/forms';
import { ConfirmDialog, useToast } from '@/components/feedback';
import { AppInput, AppSelect } from '@/components/ui';
import { useAuthStore } from '@/store/authStore';
import { useBranchStore } from '@/store/branchStore';
import { emitDomainInvalidation } from '@/services/cache/domainInvalidation';
import { hasPermission } from '@/utils/permissions';
import { extractData } from '@/utils/data';
import { normalizeApiError } from '@/utils/errors';
import { hapticError, hapticSuccess } from '@/utils/haptics';
import { buildEmployeeCreatePayload, buildEmployeeUpdatePayload } from '@/utils/employeeFormPayload';

export function EmployeeFormScreen({ route, navigation }: { route: any; navigation: any }) {
  const id = route.params?.id as number | undefined;
  const user = useAuthStore((s) => s.user);
  const branches = useBranchStore((s) => s.branches);
  const activeBranch = useBranchStore((s) => s.activeBranch);
  const canManage = hasPermission(user, ['manage_employees', 'manage_users']);
  const toast = useToast();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [canLogin, setCanLogin] = useState('0');
  const [branchId, setBranchId] = useState(activeBranch?.id ? String(activeBranch.id) : '');
  const [employeeType, setEmployeeType] = useState<'salary' | 'commission' | 'hybrid'>('salary');
  const [baseSalary, setBaseSalary] = useState('');
  const [commission, setCommission] = useState('');
  const [bankTransfer, setBankTransfer] = useState('0');
  const [employmentStatus, setEmploymentStatus] = useState('active');
  const [jobTitle, setJobTitle] = useState('');
  const [shiftStart, setShiftStart] = useState('09:00');
  const [shiftEnd, setShiftEnd] = useState('17:00');
  const [lateGraceMinutes, setLateGraceMinutes] = useState('15');
  const [lateDeductionPerMinute, setLateDeductionPerMinute] = useState('0');
  const [absenceDeductionAmount, setAbsenceDeductionAmount] = useState('0');
  const [newPassword, setNewPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [blockConfirm, setBlockConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    void employeesAPI.getById(id).then((res) => {
      const row = extractData(res) as Record<string, unknown> | undefined;
      if (!row) return;
      setName(String(row.name ?? ''));
      setEmail(String(row.email ?? ''));
      setPhone(String(row.phone ?? ''));
      setCanLogin(row.can_login === true || row.can_login === 1 ? '1' : '0');
      const ids = Array.isArray(row.branch_ids) ? (row.branch_ids as string[]) : [];
      setBranchId(ids[0] ? String(ids[0]) : '');
      const type = String(row.employee_type ?? 'salary');
      setEmployeeType(type === 'commission' || type === 'hybrid' ? type : 'salary');
      setBaseSalary(row.base_salary != null ? String(row.base_salary) : '');
      setCommission(row.commission != null ? String(row.commission) : '');
      setBankTransfer(row.bank_transfer != null ? String(row.bank_transfer) : '0');
      setEmploymentStatus(String(row.employment_status ?? 'active'));
      setJobTitle(String(row.job_title ?? ''));
      setShiftStart(String(row.shift_start ?? '09:00').slice(0, 5));
      setShiftEnd(String(row.shift_end ?? '17:00').slice(0, 5));
      setLateGraceMinutes(row.late_grace_minutes != null ? String(row.late_grace_minutes) : '15');
      setLateDeductionPerMinute(
        row.late_deduction_per_minute != null ? String(row.late_deduction_per_minute) : '0',
      );
      setAbsenceDeductionAmount(
        row.absence_deduction_amount != null ? String(row.absence_deduction_amount) : '0',
      );
    });
  }, [id]);

  const fields = () => ({
    name,
    email,
    phone,
    password,
    canLogin: canLogin === '1',
    branchId,
    employeeType,
    baseSalary,
    commission,
    bankTransfer,
    employmentStatus,
    jobTitle,
    shiftStart,
    shiftEnd,
    lateGraceMinutes,
    lateDeductionPerMinute,
    absenceDeductionAmount,
  });

  const save = async () => {
    if (!canManage) {
      setError('ليس لديك صلاحية لتنفيذ هذه العملية.');
      return;
    }
    if (!name.trim()) {
      setError('أدخل اسم الموظف');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (id) {
        await employeesAPI.update(id, buildEmployeeUpdatePayload(fields()));
        if (newPassword.trim()) {
          await employeesAPI.updatePassword({ employee_id: id, password: newPassword.trim() });
        }
        toast.success('تم تحديث الموظف');
      } else {
        await employeesAPI.create(buildEmployeeCreatePayload(fields()));
        toast.success('تم إنشاء الموظف');
      }
      emitDomainInvalidation('employees');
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

  const block = async () => {
    if (!id || !canManage) return;
    setBusy(true);
    try {
      await employeesAPI.block(id);
      emitDomainInvalidation('employees');
      toast.success('تم تحديث حالة الموظف');
      emitDomainInvalidation('employees');
      void hapticSuccess();
      navigation.goBack();
    } catch (err) {
      const msg = normalizeApiError(err).message;
      setError(msg);
      toast.error(msg);
      void hapticError();
    } finally {
      setBusy(false);
      setBlockConfirm(false);
    }
  };

  return (
    <FormScreenLayout
      title={id ? 'تعديل موظف' : 'موظف جديد'}
      onBack={navigation.goBack}
      onSave={canManage ? () => void save() : undefined}
      onDelete={id && canManage ? () => setBlockConfirm(true) : undefined}
      saveLoading={busy}
    >
      <FormSection title="البيانات الأساسية" icon="badge">
        {error ? <AppInput label="خطأ" value={error} editable={false} /> : null}
        <AppInput label="الاسم" value={name} onChangeText={setName} editable={canManage} />
        <AppInput label="البريد" value={email} onChangeText={setEmail} editable={canManage} autoCapitalize="none" />
        <AppInput label="الهاتف" value={phone} onChangeText={setPhone} editable={canManage} keyboardType="phone-pad" />
        <AppSelect
          label="الفرع"
          value={branchId}
          options={branches.map((b) => ({ label: b.name, value: String(b.id) }))}
          onChange={setBranchId}
        />
        <AppInput label="المسمى الوظيفي" value={jobTitle} onChangeText={setJobTitle} editable={canManage} />
        <AppSelect
          label="حالة التوظيف"
          value={employmentStatus}
          options={[
            { label: 'نشط', value: 'active' },
            { label: 'إجازة', value: 'on_leave' },
            { label: 'موقوف', value: 'suspended' },
            { label: 'منتهي', value: 'terminated' },
          ]}
          onChange={setEmploymentStatus}
        />
        <AppSelect
          label="يمكنه تسجيل الدخول"
          value={canLogin}
          options={[
            { label: 'لا', value: '0' },
            { label: 'نعم', value: '1' },
          ]}
          onChange={setCanLogin}
        />
        {!id && canLogin === '1' ? (
          <AppInput
            label="كلمة المرور"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            editable={canManage}
          />
        ) : null}
        {id ? (
          <AppInput
            label="كلمة مرور جديدة (اختياري)"
            value={newPassword}
            onChangeText={setNewPassword}
            secureTextEntry
            editable={canManage}
          />
        ) : null}
      </FormSection>

      <FormSection title="الراتب والقواعد" icon="payments">
        <AppSelect
          label="نوع التعويض"
          value={employeeType}
          options={[
            { label: 'راتب', value: 'salary' },
            { label: 'عمولة', value: 'commission' },
            { label: 'مختلط', value: 'hybrid' },
          ]}
          onChange={(v) => setEmployeeType(v as 'salary' | 'commission' | 'hybrid')}
        />
        {employeeType !== 'commission' ? (
          <AppInput
            label="الراتب الأساسي"
            value={baseSalary}
            onChangeText={setBaseSalary}
            keyboardType="decimal-pad"
            editable={canManage}
          />
        ) : null}
        {employeeType !== 'salary' ? (
          <AppInput
            label="نسبة العمولة %"
            value={commission}
            onChangeText={setCommission}
            keyboardType="decimal-pad"
            editable={canManage}
          />
        ) : null}
        <AppInput
          label="تحويل بنكي"
          value={bankTransfer}
          onChangeText={setBankTransfer}
          keyboardType="decimal-pad"
          editable={canManage}
        />
        <AppInput label="بداية الوردية (HH:mm)" value={shiftStart} onChangeText={setShiftStart} editable={canManage} />
        <AppInput label="نهاية الوردية (HH:mm)" value={shiftEnd} onChangeText={setShiftEnd} editable={canManage} />
        <AppInput
          label="سماح التأخير (دقيقة)"
          value={lateGraceMinutes}
          onChangeText={setLateGraceMinutes}
          keyboardType="number-pad"
          editable={canManage}
        />
        <AppInput
          label="خصم التأخير لكل دقيقة"
          value={lateDeductionPerMinute}
          onChangeText={setLateDeductionPerMinute}
          keyboardType="decimal-pad"
          editable={canManage}
        />
        <AppInput
          label="خصم الغياب"
          value={absenceDeductionAmount}
          onChangeText={setAbsenceDeductionAmount}
          keyboardType="decimal-pad"
          editable={canManage}
        />
      </FormSection>

      <ConfirmDialog
        visible={blockConfirm}
        title="تعطيل / حظر الموظف"
        message="تغيير حالة دخول/تفعيل هذا الموظف؟"
        confirmLabel="تنفيذ"
        onConfirm={() => void block()}
        onCancel={() => setBlockConfirm(false)}
        loading={busy}
      />
    </FormScreenLayout>
  );
}
