import { apiClient } from './apiClient.js';

/** Larger files are refused by the server; its `restore` command takes them. */
export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

/** These take as long as the data and the connection need. */
const NO_TIMEOUT = { timeout: 0 };

/**
 * Resolves to the whole file, or rejects: an incomplete download never resolves.
 * @param {{ password: string, uploadId?: string }} input `uploadId` marks it as the
 *   way back before restoring that file
 * @returns {Promise<Blob>}
 */
export async function downloadBackup(input) {
  const { data } = await apiClient.post('/backup/download', input, {
    ...NO_TIMEOUT,
    responseType: 'blob',
  });
  return data;
}

/** Send a file to be checked. Nothing is changed yet. */
export async function uploadBackup(file, { onProgress, signal }) {
  const { data } = await apiClient.post('/backup/uploads', file, {
    ...NO_TIMEOUT,
    signal,
    headers: { 'Content-Type': 'application/gzip' },
    onUploadProgress: ({ progress }) => onProgress(Math.floor((progress ?? 0) * 100)),
  });
  return data.data.upload;
}

export async function fetchUpload(id, { signal } = {}) {
  const { data } = await apiClient.get(`/backup/uploads/${id}`, { signal });
  return data.data.upload;
}

export async function cancelUpload(id) {
  await apiClient.delete(`/backup/uploads/${id}`);
}

export async function startRestore({ uploadId, password, confirmation }) {
  const { data } = await apiClient.post('/backup/restores', { uploadId, password, confirmation });
  return data.data.restore;
}

export async function fetchRestore(id, { signal } = {}) {
  const { data } = await apiClient.get(`/backup/restores/${id}`, { signal });
  return data.data.restore;
}
