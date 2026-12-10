import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import { apiClient, buildAuthenticatedDownloadTarget, type RequestParams } from '@/api/client';

export type PickedImportDocument = {
  name: string;
  uri?: string;
  size?: number;
  mimeType: string;
  webFile?: File;
};

export type SavedFileResult = {
  filename: string;
  uri?: string;
  shared: boolean;
};

export function inferMimeTypeFromFilename(filename: string): { mimeType: string; uti?: string } {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.csv')) {
    return { mimeType: 'text/csv', uti: 'public.comma-separated-values-text' };
  }
  if (lower.endsWith('.xlsx')) {
    return {
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      uti: 'org.openxmlformats.spreadsheetml.sheet',
    };
  }
  if (lower.endsWith('.xls')) {
    return { mimeType: 'application/vnd.ms-excel', uti: 'com.microsoft.excel.xls' };
  }
  if (lower.endsWith('.pdf')) {
    return { mimeType: 'application/pdf', uti: 'com.adobe.pdf' };
  }
  if (lower.endsWith('.sql')) {
    return { mimeType: 'application/sql', uti: 'public.plain-text' };
  }
  if (lower.endsWith('.zip') || lower.endsWith('.gz')) {
    return { mimeType: 'application/zip', uti: 'public.archive' };
  }
  if (lower.endsWith('.json')) {
    return { mimeType: 'application/json', uti: 'public.json' };
  }
  return { mimeType: 'application/octet-stream', uti: 'public.data' };
}

function sanitizeFilename(filename: string): string {
  const cleaned = filename.replace(/[<>:"/\\|?*\u0000-\u001F]+/g, '_').trim();
  return cleaned || `madar_file_${Date.now()}`;
}

function extractFilenameFromDisposition(headerValue?: string | null): string | null {
  if (!headerValue) return null;
  const utf8Match = /filename\*=UTF-8''([^;\n]+)/i.exec(headerValue);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1].trim().replace(/^["']|["']$/g, ''));
    } catch {
      return utf8Match[1].trim();
    }
  }
  const simpleMatch = /filename=([^;\n]+)/i.exec(headerValue);
  if (simpleMatch?.[1]) {
    return simpleMatch[1].trim().replace(/^["']|["']$/g, '');
  }
  return null;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const dataUrl = String(reader.result ?? '');
      const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] ?? '' : dataUrl;
      resolve(base64);
    };
    reader.onerror = () => reject(reader.error ?? new Error('تعذر قراءة بيانات الملف'));
    reader.readAsDataURL(blob);
  });
}

async function shareOrReportNativeFile(
  fileUri: string,
  filename: string,
  options?: { mimeType?: string; dialogTitle?: string; uti?: string },
): Promise<SavedFileResult> {
  const inferred = inferMimeTypeFromFilename(filename);
  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    return { filename, uri: fileUri, shared: false };
  }
  await Sharing.shareAsync(fileUri, {
    mimeType: options?.mimeType ?? inferred.mimeType,
    dialogTitle: options?.dialogTitle ?? filename,
    UTI: options?.uti ?? inferred.uti,
  });
  return { filename, uri: fileUri, shared: true };
}

/**
 * Saves an already-fetched `Blob` on Expo Web (via browser download) and on Android/iOS
 * (writes to local cache/documents via `expo-file-system` and opens the native save/share sheet).
 */
export async function saveBlobToDevice(
  blob: Blob,
  filename: string,
  options?: { mimeType?: string; dialogTitle?: string },
): Promise<SavedFileResult> {
  const safeName = sanitizeFilename(filename);
  const inferred = inferMimeTypeFromFilename(safeName);

  if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof document !== 'undefined') {
    const typedBlob =
      blob instanceof Blob && blob.type
        ? blob
        : new Blob([blob], { type: options?.mimeType ?? inferred.mimeType });
    const url = window.URL.createObjectURL(typedBlob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', safeName);
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => {
      window.URL.revokeObjectURL(url);
    }, 1500);
    return { filename: safeName, shared: true };
  }

  const dir = FileSystem.cacheDirectory ?? FileSystem.documentDirectory;
  if (!dir) {
    throw new Error('تعذر الوصول إلى مجلد حفظ الملفات على الجهاز.');
  }
  const targetUri = `${dir}${safeName}`;
  const base64 = await blobToBase64(blob);
  await FileSystem.writeAsStringAsync(targetUri, base64, {
    encoding: FileSystem.EncodingType.Base64,
  });
  return shareOrReportNativeFile(targetUri, safeName, {
    mimeType: options?.mimeType ?? inferred.mimeType,
    dialogTitle: options?.dialogTitle,
    uti: inferred.uti,
  });
}

/**
 * Downloads an authenticated API endpoint directly to disk on Android/iOS (via `FileSystem.downloadAsync`
 * with tenant/branch/bearer headers and stale-context enforcement) or triggers a browser download on Expo Web.
 */
export async function downloadApiFileToDevice(
  endpoint: string,
  fallbackFilename: string,
  options?: {
    params?: RequestParams;
    mimeType?: string;
    dialogTitle?: string;
  },
): Promise<SavedFileResult> {
  if (Platform.OS === 'web') {
    const response = await apiClient.get<Blob>(endpoint, {
      params: options?.params,
      responseType: 'blob',
    });
    const disposition =
      (response.headers?.['content-disposition'] as string | undefined) ??
      (response.headers?.['Content-Disposition'] as string | undefined);
    const resolvedName = extractFilenameFromDisposition(disposition) ?? fallbackFilename;
    return saveBlobToDevice(response.data, resolvedName, {
      mimeType: options?.mimeType,
      dialogTitle: options?.dialogTitle,
    });
  }

  const dir = FileSystem.cacheDirectory ?? FileSystem.documentDirectory;
  if (!dir) {
    throw new Error('تعذر الوصول إلى مجلد حفظ الملفات على الجهاز.');
  }

  const target = await buildAuthenticatedDownloadTarget(endpoint, options?.params);
  const safeName = sanitizeFilename(fallbackFilename);
  const tempUri = `${dir}${Date.now()}_${safeName}`;
  const result = await FileSystem.downloadAsync(target.url, tempUri, {
    headers: target.headers,
  });

  try {
    await target.assertContextFresh();
  } catch (contextErr) {
    await FileSystem.deleteAsync(result.uri, { idempotent: true }).catch(() => undefined);
    throw contextErr;
  }

  if (result.status < 200 || result.status >= 300) {
    let serverMessage = `فشل تنزيل الملف (HTTP ${result.status})`;
    try {
      const text = await FileSystem.readAsStringAsync(result.uri, {
        encoding: FileSystem.EncodingType.UTF8,
      });
      const parsed = JSON.parse(text) as { message?: string };
      if (parsed?.message) serverMessage = parsed.message;
    } catch {
      // Non-JSON error payload
    } finally {
      await FileSystem.deleteAsync(result.uri, { idempotent: true }).catch(() => undefined);
    }
    throw new Error(serverMessage);
  }

  const disposition =
    result.headers?.['content-disposition'] ?? result.headers?.['Content-Disposition'];
  const finalName = sanitizeFilename(extractFilenameFromDisposition(disposition) ?? fallbackFilename);
  const finalUri = `${dir}${finalName}`;
  if (finalUri !== result.uri) {
    await FileSystem.deleteAsync(finalUri, { idempotent: true }).catch(() => undefined);
    await FileSystem.moveAsync({ from: result.uri, to: finalUri });
  }

  return shareOrReportNativeFile(finalUri, finalName, {
    mimeType: options?.mimeType,
    dialogTitle: options?.dialogTitle,
  });
}

/**
 * Opens the native system document picker on Android/iOS (via `expo-document-picker`) or a file
 * chooser on Expo Web for `.csv` / `.xlsx` spreadsheet import files.
 */
export async function pickSpreadsheetDocument(): Promise<PickedImportDocument | null> {
  if (Platform.OS === 'web' && typeof document !== 'undefined') {
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept =
        '.csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel';
      let settled = false;
      const finish = (doc: PickedImportDocument | null) => {
        if (settled) return;
        settled = true;
        resolve(doc);
      };
      input.onchange = () => {
        const file = input.files?.[0] ?? null;
        if (!file) {
          finish(null);
          return;
        }
        const inferred = inferMimeTypeFromFilename(file.name);
        finish({
          name: file.name,
          size: file.size,
          mimeType: file.type || inferred.mimeType,
          webFile: file,
        });
      };
      input.oncancel = () => finish(null);
      input.click();
    });
  }

  const picked = await DocumentPicker.getDocumentAsync({
    type: [
      'text/csv',
      'text/comma-separated-values',
      'application/csv',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ],
    copyToCacheDirectory: true,
    multiple: false,
  });

  if (picked.canceled || !picked.assets?.[0]) {
    return null;
  }

  const asset = picked.assets[0];
  const inferred = inferMimeTypeFromFilename(asset.name);
  return {
    name: asset.name,
    uri: asset.uri,
    size: asset.size,
    mimeType: asset.mimeType || inferred.mimeType,
    webFile: asset.file,
  };
}

export function appendPickedDocumentToFormData(
  formData: FormData,
  field: string,
  doc: PickedImportDocument,
): void {
  if (doc.webFile) {
    formData.append(field, doc.webFile, doc.name);
    return;
  }
  if (!doc.uri) {
    throw new Error('لم يتم العثور على مسار الملف المحدد للرفع.');
  }
  formData.append(
    field,
    {
      uri: doc.uri,
      name: doc.name,
      type: doc.mimeType || inferMimeTypeFromFilename(doc.name).mimeType,
    } as unknown as Blob,
  );
}
