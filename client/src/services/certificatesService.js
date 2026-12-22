import { apiClient } from './apiClient.js';

/** The signed-in student's certificates, newest first. */
export async function listCertificates(params = {}, { signal } = {}) {
  const { data } = await apiClient.get('/certificates', { params, signal });
  return data.data;
}

/** @param {string} id of the passed attempt */
export async function getCertificate(id, { signal } = {}) {
  const { data } = await apiClient.get(`/certificates/${id}`, { signal });
  return data.data.certificate;
}
