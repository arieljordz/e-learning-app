import { actorContext, sendSuccess } from '../../utils/apiResponse.js';
import * as service from './questionBanks.service.js';

const sendBank = (res, questionBank, message, statusCode) =>
  sendSuccess(res, { data: { questionBank }, message, statusCode });

export async function list(req, res) {
  sendSuccess(res, { data: await service.listBanks(req.validated.query, req.user) });
}

export async function getById(req, res) {
  sendBank(res, await service.getBank(req.validated.params.id, req.user));
}

export async function create(req, res) {
  const bank = await service.createBank(req.validated.body, actorContext(req));
  sendBank(res, bank, 'Question bank created.', 201);
}

export async function update(req, res) {
  const { params, body } = req.validated;
  const bank = await service.updateBank(params.id, body, actorContext(req));
  sendBank(res, bank, 'Question bank updated.');
}

export const setArchived = (isArchived) => async (req, res) => {
  const bank = await service.setBankArchived(
    req.validated.params.id,
    isArchived,
    actorContext(req),
  );
  sendBank(res, bank, isArchived ? 'Question bank archived.' : 'Question bank restored.');
};
