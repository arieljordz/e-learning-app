import { sendSuccess } from '../../utils/apiResponse.js';
import * as service from './certificates.service.js';

export async function list(req, res) {
  sendSuccess(res, { data: await service.listCertificates(req.validated.query, req.user) });
}

export async function getById(req, res) {
  const certificate = await service.getCertificate(req.validated.params.id, req.user);
  sendSuccess(res, { data: { certificate } });
}
