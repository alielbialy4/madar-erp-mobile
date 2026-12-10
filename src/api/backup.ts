import { apiClient } from './client';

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
  downloadBackupBlob: async (filename: string): Promise<Blob> => {
    const response = await apiClient.get<Blob>(`/backups/${encodeURIComponent(filename)}/download`, {
      responseType: 'blob',
    });
    return response.data;
  },
};
