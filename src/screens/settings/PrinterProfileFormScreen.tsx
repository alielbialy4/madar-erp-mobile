import React, { useEffect, useMemo, useState } from 'react';
import { Platform, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { FormScreenLayout } from '@/components/layout';
import { FormSection, SwitchRow } from '@/components/forms/FormSection';
import { AppInlineAlert, useToast } from '@/components/feedback';
import { AppButton, AppChip, AppInput, AppSelect, AppText as Text } from '@/components/ui';
import { connectionOptionsForPlatform, normalizeFormEncoding } from '@/constants/printerFormOptions';
import { getConnectionCapability, recommendedConnectionForPlatform } from '@/services/printing/printerCapabilities';
import { getPrinterProfile, upsertPrinterProfile } from '@/services/printing/printerProfiles';
import { printEngine } from '@/services/printing/printEngine';
import { classifyPrinterTestError } from '@/services/printing/printerTestError';
import { testReceiptCapture } from '@/services/printing/receiptCaptureTest';
import { isViewShotAvailable, VIEW_SHOT_UNAVAILABLE_MESSAGE } from '@/utils/viewShotAvailability';
import { requestBluetoothPermissions, listPairedBluetoothPrinters, type BluetoothDevice } from '@/services/printing/androidBluetoothPrinter';
import { CLONE_CODE_PAGE_TABLE, EPSON_CODE_PAGE_TABLE } from '@/services/printing/codePageTables';
import { useBranchStore } from '@/store/branchStore';
import { spacing } from '@/constants/spacing';
import { flexRow } from '@/constants/layout';
import { hapticError, hapticSuccess } from '@/utils/haptics';
import { createUuid } from '@/utils/uuid';
import type { CodePagePreset, EscPosEncoding, PaperWidth, PrinterConnectionType, PrinterProfile, PrinterRole } from '@/types/printing';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { MoreStackParamList } from '@/types/navigation';
import { useColors } from '@/hooks/useColors';
import { useAuthStore } from '@/store/authStore';
import { hasPermission } from '@/utils/permissions';

type Props = NativeStackScreenProps<MoreStackParamList, 'PrinterProfileForm'>;
type TestState = 'sent' | 'failed' | null;

const ROLE_VALUES: PrinterRole[] = ['cashier', 'kitchen', 'bar', 'shift', 'report'];
const PAPER_VALUES: PaperWidth[] = ['58mm', '80mm'];

function profileSignature(value: Partial<PrinterProfile>): string {
  const canonical = (input: unknown): unknown => {
    if (Array.isArray(input)) return input.map(canonical);
    if (input && typeof input === 'object') {
      return Object.fromEntries(Object.entries(input as Record<string, unknown>)
        .filter(([key, child]) => key !== 'test_evidence' && key !== 'owner' && child !== undefined)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, child]) => [key, canonical(child)]));
    }
    return input;
  };
  return JSON.stringify(canonical(value));
}

export function PrinterProfileFormScreen({ navigation, route }: Props) {
  const { t } = useTranslation();
  const c = useColors();
  const currentUser = useAuthStore((state) => state.user);
  const canManage = hasPermission(currentUser, ['manage_branches', 'manage_settings']);
  const toast = useToast();
  const id = route.params?.id;
  const draftId = useMemo(() => id ?? createUuid(), [id]);
  const branchId = route.params?.branchId ?? useBranchStore.getState().activeBranch?.id ?? null;
  const [original, setOriginal] = useState<PrinterProfile | null>(null);
  const [loadedProfileId, setLoadedProfileId] = useState<string | null>(null);
  const loadingExisting = Boolean(id && loadedProfileId !== id);
  const [step, setStep] = useState(1);
  const [name, setName] = useState('');
  const [role, setRole] = useState<PrinterRole>(route.params?.presetRole ?? 'cashier');
  const [connectionType, setConnectionType] = useState<PrinterConnectionType>(recommendedConnectionForPlatform());
  const [paperWidth, setPaperWidth] = useState<PaperWidth>('80mm');
  const [ip, setIp] = useState('');
  const [port, setPort] = useState('9100');
  const [bluetoothAddress, setBluetoothAddress] = useState('');
  const [encoding, setEncoding] = useState<EscPosEncoding>('utf8_image');
  const [mode, setMode] = useState<PrinterProfile['mode']>('escpos_image');
  const [codePagePreset, setCodePagePreset] = useState<CodePagePreset>('generic_clone');
  const [cp864Table, setCp864Table] = useState('');
  const [cp720Table, setCp720Table] = useState('');
  const [w1256Table, setW1256Table] = useState('');
  const [charsPerLine, setCharsPerLine] = useState('');
  const [cutPaper, setCutPaper] = useState(true);
  const [enabled, setEnabled] = useState(true);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [advancedEdited, setAdvancedEdited] = useState(false);
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testState, setTestState] = useState<TestState>(null);
  const [testAt, setTestAt] = useState<string | null>(null);
  const [testedSignature, setTestedSignature] = useState<string | null>(null);
  const [physicalConfirmed, setPhysicalConfirmed] = useState(false);
  const [pairedDevices, setPairedDevices] = useState<BluetoothDevice[]>([]);
  const [discovering, setDiscovering] = useState(false);
  const [discoveryMessage, setDiscoveryMessage] = useState('');
  const [showPort, setShowPort] = useState(false);

  const connectionOptions = useMemo(() => connectionOptionsForPlatform().map((option) => ({
    ...option,
    label: t(`printerSetup.connection.${option.value}`),
  })), [t]);
  const cap = getConnectionCapability(connectionType);

  useEffect(() => {
    if (!id) {
      return;
    }
    let active = true;
    void getPrinterProfile(id).then((profile) => {
      if (!active || !profile) return;
      setOriginal(profile);
      setName(profile.name);
      setRole(profile.role);
      setConnectionType(profile.connection_type);
      setPaperWidth(profile.paper_width);
      setIp(profile.ip ?? '');
      setPort(String(profile.port ?? 9100));
      setBluetoothAddress(profile.bluetoothAddress ?? '');
      setEncoding(normalizeFormEncoding(profile.encoding));
      setMode(profile.mode);
      setCodePagePreset(profile.code_page_preset ?? 'generic_clone');
      setCp864Table(profile.code_page_table?.cp864 != null ? String(profile.code_page_table.cp864) : '');
      setCp720Table(profile.code_page_table?.cp720 != null ? String(profile.code_page_table.cp720) : '');
      setW1256Table(profile.code_page_table?.windows1256 != null ? String(profile.code_page_table.windows1256) : '');
      setCharsPerLine(String(profile.characters_per_line ?? ''));
      setCutPaper(profile.cut_paper);
      setEnabled(profile.enabled);
      const evidence = profile.test_evidence;
      if (evidence?.status === 'sent' || evidence?.status === 'physical_confirmed') {
        setTestState('sent');
        setTestAt(evidence.tested_at ?? null);
        setPhysicalConfirmed(evidence.status === 'physical_confirmed');
      }
    }).finally(() => { if (active) setLoadedProfileId(id); });
    return () => { active = false; };
  }, [id]);

  const markAdvancedEdited = () => setAdvancedEdited(true);
  const buildProfile = (forTest = false): Partial<PrinterProfile> & Pick<PrinterProfile, 'name' | 'role'> => {
    const resolvedId = original?.id ?? (forTest ? draftId : undefined);
    const payload: Partial<PrinterProfile> & Pick<PrinterProfile, 'name' | 'role'> = {
      ...(original ?? {}),
      ...(resolvedId ? { id: resolvedId } : {}),
      name: name.trim() || t(`printerSetup.role.${role}`),
      role,
      connection_type: connectionType,
      paper_width: paperWidth,
      branch_id: original ? (original.branch_id ?? null) : branchId,
      enabled: forTest ? true : enabled,
      port: connectionType === 'network_tcp' ? (Number.parseInt(port, 10) || 9100) : (original?.port ?? 9100),
    };
    if (!original) {
      payload.encoding = 'utf8_image';
      payload.mode = connectionType === 'airprint_ios' ? 'airprint' : 'escpos_image';
      payload.code_page_preset = 'generic_clone';
      payload.characters_per_line = paperWidth === '58mm' ? 32 : 48;
      payload.cut_paper = true;
    }
    if (connectionType === 'network_tcp') payload.ip = ip.trim();
    else if (original?.connection_type === 'network_tcp') payload.ip = null;
    if (connectionType === 'bluetooth_android') payload.bluetoothAddress = bluetoothAddress.trim();
    else if (original?.connection_type === 'bluetooth_android') payload.bluetoothAddress = null;
    if (connectionType === 'airprint_ios') payload.mode = 'airprint';
    else if (advancedEdited) payload.mode = mode === 'airprint' ? (encoding === 'utf8_image' ? 'escpos_image' : 'escpos_text') : mode;
    else if (original?.mode && original.mode !== 'airprint') payload.mode = original.mode;
    else if (original?.mode === 'airprint') payload.mode = encoding === 'utf8_image' ? 'escpos_image' : 'escpos_text';

    if (advancedEdited || !original) {
      payload.encoding = encoding;
      payload.code_page_preset = codePagePreset;
      payload.code_page_table = {
        ...(cp864Table.trim() ? { cp864: Number.parseInt(cp864Table, 10) } : {}),
        ...(cp720Table.trim() ? { cp720: Number.parseInt(cp720Table, 10) } : {}),
        ...(w1256Table.trim() ? { windows1256: Number.parseInt(w1256Table, 10) } : {}),
      };
      payload.characters_per_line = Number.parseInt(charsPerLine, 10) || (paperWidth === '58mm' ? 32 : 48);
      payload.cut_paper = cutPaper;
    } else if (original.paper_width !== paperWidth) {
      payload.characters_per_line = paperWidth === '58mm' ? 32 : 48;
    }
    return payload;
  };

  const validate = (): boolean => {
    if (!branchId) { toast.error(t('printerSetup.branchRequired')); return false; }
    if (!name.trim()) { toast.error(t('printerSetup.nameRequired')); setStep(2); return false; }
    if (connectionType === 'network_tcp') {
      const numberPort = Number.parseInt(port, 10);
      if (!ip.trim()) { toast.error(t('printerSetup.ipRequired')); setStep(2); return false; }
      if (!Number.isInteger(numberPort) || numberPort < 1 || numberPort > 65535) {
        toast.error(t('printerSetup.portInvalid')); setShowPort(true); setStep(2); return false;
      }
    }
    if (connectionType === 'bluetooth_android' && !bluetoothAddress.trim()) {
      toast.error(t('printerSetup.bluetoothRequired')); setStep(2); return false;
    }
    if (advancedEdited) {
      const integerValues = [cp864Table, cp720Table, w1256Table, charsPerLine].filter((value) => value.trim() !== '');
      if (integerValues.some((value) => !Number.isInteger(Number(value)) || Number(value) < 0)) {
        toast.error(t('printerSetup.advancedInvalid'));
        setStep(6);
        setShowAdvanced(true);
        return false;
      }
      if (charsPerLine.trim() && Number(charsPerLine) === 0) {
        toast.error(t('printerSetup.advancedInvalid'));
        setStep(6);
        setShowAdvanced(true);
        return false;
      }
    }
    return true;
  };

  const discoverBluetooth = async () => {
    setDiscovering(true);
    setDiscoveryMessage('');
    try {
      const granted = await requestBluetoothPermissions();
      if (!granted) { setDiscoveryMessage(t('printerSetup.bluetoothPermission')); return; }
      const devices = await listPairedBluetoothPrinters();
      setPairedDevices(devices);
      setDiscoveryMessage(devices.length ? '' : t('printerSetup.bluetoothNone'));
    } catch (error) {
      setDiscoveryMessage(error instanceof Error ? error.message : t('printerSetup.bluetoothUnavailable'));
    } finally {
      setDiscovering(false);
    }
  };

  const runTest = async () => {
    if (!validate()) return;
    setTesting(true);
    const signature = profileSignature(buildProfile());
    try {
      await printEngine.printTestPage(buildProfile(true) as PrinterProfile);
      setTestState('sent');
      setTestAt(new Date().toISOString());
      setTestedSignature(signature);
      setPhysicalConfirmed(false);
      toast.success(t('printerSetup.testSent'));
      void hapticSuccess();
    } catch (error) {
      setTestState('failed');
      setTestAt(new Date().toISOString());
      setTestedSignature(signature);
      setPhysicalConfirmed(false);
      toast.error(t(`printerSetup.error.${classifyPrinterTestError(error, cap.supported)}`));
      void hapticError();
    } finally {
      setTesting(false);
    }
  };

  const runCaptureTest = async () => {
    setTesting(true);
    try {
      const result = await testReceiptCapture(buildProfile(true) as PrinterProfile);
      if (result.ok) toast.success(result.message); else toast.error(result.message);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('printerSetup.testFailed'));
    } finally {
      setTesting(false);
    }
  };

  const save = async () => {
    if (!validate()) return;
    setBusy(true);
    try {
      const payload = buildProfile();
      const signature = profileSignature(payload);
      if (testState && testedSignature === signature) {
        payload.test_evidence = {
          status: testState === 'failed' ? 'failed' : physicalConfirmed ? 'physical_confirmed' : 'sent',
          tested_at: testAt ?? new Date().toISOString(),
        };
      } else if (original?.test_evidence && signature !== profileSignature(original)) {
        payload.test_evidence = null;
      }
      await upsertPrinterProfile(payload, branchId);
      toast.success(t('printerSetup.saved'));
      void hapticSuccess();
      navigation.goBack();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('printerSetup.saveFailed'));
      void hapticError();
    } finally {
      setBusy(false);
    }
  };

  const testStateForCurrentConfig = testState && testedSignature === profileSignature(buildProfile()) ? testState : null;

  const previous = () => step > 1 ? setStep((value) => value - 1) : navigation.goBack();
  const next = () => {
    if (step === 2 && connectionType === 'network_tcp' && (!ip.trim() || !Number.isInteger(Number.parseInt(port, 10)) || Number.parseInt(port, 10) < 1 || Number.parseInt(port, 10) > 65535)) {
      toast.error(t('printerSetup.ipRequired'));
      return;
    }
    if (step === 2 && connectionType === 'bluetooth_android' && !bluetoothAddress.trim()) {
      toast.error(t('printerSetup.bluetoothRequired'));
      return;
    }
    if (step < 6) setStep((value) => value + 1);
  };

  if (loadingExisting) return <FormScreenLayout title={t('printerSetup.title')} onBack={navigation.goBack}><Text>{t('printerSetup.loading')}</Text></FormScreenLayout>;
  if (!canManage) return <FormScreenLayout title={t('printerSetup.title')} onBack={navigation.goBack}><AppInlineAlert message={t('printerSetup.permissionDenied')} /></FormScreenLayout>;
  if (id && !original) return <FormScreenLayout title={t('printerSetup.title')} onBack={navigation.goBack}><AppInlineAlert message={t('printerSetup.profileUnavailable')} /></FormScreenLayout>;

  const title = id ? t('printerSetup.editTitle') : t('printerSetup.addTitle');
  const subtitle = `${t(`printerSetup.step.${step}`)} · ${step} / 6`;
  const selectedPaper = (value: PaperWidth) => {
    setPaperWidth(value);
    if (!advancedEdited) {
      setCharsPerLine(value === '58mm' ? '32' : '48');
    }
  };

  return (
    <FormScreenLayout
      title={title}
      subtitle={subtitle}
      onBack={navigation.goBack}
      saveLabel={step === 6 ? t('printerSetup.save') : t('printerSetup.continue')}
      onSave={() => step === 6 ? void save() : next()}
      saveLoading={step === 6 ? busy : testing}
      saveDisabled={step === 6 && busy}
      cancelLabel={step === 1 ? t('printerSetup.cancel') : t('printerSetup.back')}
      onCancel={previous}
    >
      <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.xs, marginBottom: spacing.sm }}>
        {[1, 2, 3, 4, 5, 6].map((number) => (
          <AppChip key={number} label={String(number)} active={step === number} />
        ))}
      </View>

      {step === 1 ? (
        <FormSection title={t('printerSetup.connectionTitle')} subtitle={t('printerSetup.connectionBody')} icon="device-hub">
          <View style={{ gap: spacing.sm }}>
            {connectionOptions.map((option) => (
              <AppChip key={option.value} label={option.label} active={connectionType === option.value} onPress={() => setConnectionType(option.value as PrinterConnectionType)} />
            ))}
          </View>
          <Text style={{ color: c.textMuted }}>{t(`printerSetup.connectionHelp.${connectionType}`)}</Text>
          {!cap.supported ? <AppInlineAlert message={cap.reasonAr ?? t('printerSetup.transportUnavailable')} /> : null}
        </FormSection>
      ) : null}

      {step === 2 ? (
        <FormSection title={t('printerSetup.selectTitle')} subtitle={t('printerSetup.selectBody')} icon="print">
          <AppInput label={t('printerSetup.name')} value={name} onChangeText={setName} placeholder={t('printerSetup.namePlaceholder')} />
          {connectionType === 'network_tcp' ? <>
            <AppInput label={t('printerSetup.ip')} value={ip} onChangeText={setIp} placeholder="192.168.1.100" autoCapitalize="none" />
            <AppButton title={showPort ? t('printerSetup.hidePort') : t('printerSetup.portOptional')} variant="ghost" onPress={() => setShowPort((value) => !value)} />
            {showPort ? <AppInput label={t('printerSetup.port')} value={port} onChangeText={setPort} keyboardType="numeric" /> : null}
          </> : null}
          {connectionType === 'bluetooth_android' ? <>
            <Text style={{ color: c.textMuted }}>{t('printerSetup.bluetoothPairing')}</Text>
            <AppButton title={t('printerSetup.findBluetooth')} variant="secondary" onPress={() => void discoverBluetooth()} loading={discovering} />
            {discoveryMessage ? <AppInlineAlert message={discoveryMessage} tone={discoveryMessage === t('printerSetup.bluetoothNone') ? 'info' : 'warning'} /> : null}
            {pairedDevices.map((device) => <AppChip key={device.address} label={`${device.name} · ${device.address}`} active={bluetoothAddress === device.address} onPress={() => { setBluetoothAddress(device.address); if (!name.trim()) setName(device.name); }} />)}
            <AppInput label={t('printerSetup.bluetoothAddress')} value={bluetoothAddress} onChangeText={setBluetoothAddress} placeholder="AA:BB:CC:DD:EE:FF" autoCapitalize="characters" />
          </> : null}
          {connectionType === 'airprint_ios' ? <AppInlineAlert tone="info" message={t('printerSetup.airprintHelp')} /> : null}
          <Text style={{ color: c.textMuted }}>{t('printerSetup.localOnly')}</Text>
        </FormSection>
      ) : null}

      {step === 3 ? (
        <FormSection title={t('printerSetup.paperTitle')} subtitle={t('printerSetup.paperBody')} icon="straighten">
          <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.sm }}>
            {PAPER_VALUES.map((value) => <AppChip key={value} label={t(`printerSetup.paper.${value}`)} active={paperWidth === value} onPress={() => selectedPaper(value)} />)}
          </View>
        </FormSection>
      ) : null}

      {step === 4 ? (
        <FormSection title={t('printerSetup.purposeTitle')} subtitle={t('printerSetup.purposeBody')} icon="category">
          <View style={{ ...flexRow, flexWrap: 'wrap', gap: spacing.sm }}>
            {ROLE_VALUES.map((value) => <AppChip key={value} label={t(`printerSetup.role.${value}`)} active={role === value} onPress={() => setRole(value)} />)}
          </View>
        </FormSection>
      ) : null}

      {step === 5 ? (
        <FormSection title={t('printerSetup.testTitle')} subtitle={t('printerSetup.testBody')} icon="print">
          {connectionType === 'airprint_ios' ? <AppInlineAlert tone="info" message={t('printerSetup.airprintTest')} /> : null}
          <AppButton title={t('printerSetup.printTest')} onPress={() => void runTest()} loading={testing} />
          {testStateForCurrentConfig === 'sent' ? <AppInlineAlert tone="info" message={t('printerSetup.testSentExplain')} /> : null}
          {testStateForCurrentConfig === 'failed' ? <AppInlineAlert tone="warning" message={t('printerSetup.testFailed')} /> : null}
          {testStateForCurrentConfig === 'sent' ? <SwitchRow label={t('printerSetup.physicalConfirmed')} value={physicalConfirmed} onValueChange={setPhysicalConfirmed} /> : null}
          <Text style={{ color: c.textMuted }}>{t('printerSetup.testCanSkip')}</Text>
        </FormSection>
      ) : null}

      {step === 6 ? (
        <>
          <FormSection title={t('printerSetup.summaryTitle')} subtitle={t('printerSetup.summaryBody')} icon="task-alt">
            <Text style={{ color: c.text }}>{name.trim() || t(`printerSetup.role.${role}`)}</Text>
            <Text style={{ color: c.textMuted }}>{t(`printerSetup.connection.${connectionType}`)} · {t(`printerSetup.paper.${paperWidth}`)}</Text>
            <Text style={{ color: c.textMuted }}>{t(`printerSetup.role.${role}`)} · {branchId ?? t('printerSetup.shared')}</Text>
            <Text style={{ color: c.textMuted }}>{testStateForCurrentConfig === 'failed' ? t('printerSetup.status.failed') : physicalConfirmed && testStateForCurrentConfig === 'sent' ? t('printerSetup.status.confirmed') : testStateForCurrentConfig === 'sent' ? t('printerSetup.status.sent') : t('printerSetup.status.unverified')}</Text>
            <SwitchRow label={t('printerSetup.enabled')} value={enabled} onValueChange={setEnabled} />
          </FormSection>
          <AppButton title={showAdvanced ? t('printerSetup.hideAdvanced') : t('printerSetup.showAdvanced')} variant="secondary" onPress={() => setShowAdvanced((value) => !value)} />
          {showAdvanced ? (
            <FormSection title={t('printerSetup.advancedTitle')} subtitle={t('printerSetup.advancedBody')} icon="tune">
              {!isViewShotAvailable() ? <AppInlineAlert tone="warning" message={VIEW_SHOT_UNAVAILABLE_MESSAGE} /> : null}
              <AppSelect label={t('printerSetup.encoding')} value={encoding} options={[
                { label: t('printerSetup.encoding.image'), value: 'utf8_image' },
                { label: t('printerSetup.encoding.utf8'), value: 'utf8' },
                { label: 'CP864', value: 'cp864' }, { label: 'CP720', value: 'cp720' },
                { label: 'Windows-1256', value: 'windows1256' },
              ]} onChange={(value) => { markAdvancedEdited(); setEncoding(value as EscPosEncoding); setMode(value === 'utf8_image' ? 'escpos_image' : 'escpos_text'); }} />
              {encoding === 'windows1256' ? <AppSelect label={t('printerSetup.codePage')} value={codePagePreset} options={[
                { label: 'Epson', value: 'epson' }, { label: 'Generic clone / Xprinter', value: 'generic_clone' },
              ]} onChange={(value) => { markAdvancedEdited(); setCodePagePreset(value as CodePagePreset); }} /> : null}
              <AppInput label="CP864" value={cp864Table} onChangeText={(value) => { markAdvancedEdited(); setCp864Table(value); }} keyboardType="numeric" placeholder={String(codePagePreset === 'epson' ? EPSON_CODE_PAGE_TABLE.cp864 : CLONE_CODE_PAGE_TABLE.cp864)} />
              <AppInput label="CP720" value={cp720Table} onChangeText={(value) => { markAdvancedEdited(); setCp720Table(value); }} keyboardType="numeric" placeholder={String(CLONE_CODE_PAGE_TABLE.cp720)} />
              <AppInput label="Windows-1256" value={w1256Table} onChangeText={(value) => { markAdvancedEdited(); setW1256Table(value); }} keyboardType="numeric" placeholder={String(codePagePreset === 'epson' ? EPSON_CODE_PAGE_TABLE.windows1256 : CLONE_CODE_PAGE_TABLE.windows1256)} />
              <AppInput label={t('printerSetup.charactersPerLine')} value={charsPerLine || (paperWidth === '58mm' ? '32' : '48')} onChangeText={(value) => { markAdvancedEdited(); setCharsPerLine(value); }} keyboardType="numeric" />
              <SwitchRow label={t('printerSetup.cutPaper')} value={cutPaper} onValueChange={(value) => { markAdvancedEdited(); setCutPaper(value); }} />
              {encoding === 'utf8_image' ? <AppButton title={t('printerSetup.captureTest')} variant="outline" onPress={() => void runCaptureTest()} loading={testing} /> : null}
              {connectionType === 'network_tcp' ? <Text style={{ color: c.textMuted }}>{t('printerSetup.portValue', { port: port || '9100' })}</Text> : null}
            </FormSection>
          ) : null}
          {!cap.supported ? <AppInlineAlert message={cap.reasonAr ?? t('printerSetup.transportUnavailable')} /> : null}
        </>
      ) : null}
      {Platform.OS === 'web' ? <AppInlineAlert tone="info" message={t('printerSetup.nativeOnly')} /> : null}
    </FormScreenLayout>
  );
}
