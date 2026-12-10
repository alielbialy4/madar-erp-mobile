import { apiClient } from './client';
import { downloadApiFileToDevice, type SavedFileResult } from '@/utils/fileTransfer';

export type DatabaseBackupCreateResponse = {
  status?: string;
  message?: string;
  data?: {
    filename?: string;
    size?: number;
    created_at?: string;
  };
};

export const backupAPI = {
  createDatabaseBackup: async (): Promise<DatabaseBackupCreateResponse> => {
    const response = await apiClient.post<DatabaseBackupCreateResponse>('/backups/database');
    return response.data;
  },
  downloadBackupFile: async (filename: string, dialogTitle?: string): Promise<SavedFileResult> =>
    downloadApiFileToDevice(`/backups/${encodeURIComponent(filename)}/download`, filename, {
      dialogTitle: dialogTitle ?? filename,
    }),
};
