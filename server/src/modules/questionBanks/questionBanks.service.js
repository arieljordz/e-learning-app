import { AppError } from '../../utils/AppError.js';
import { visibilityScope } from '../../utils/contentStatus.js';
import { toPersonRef } from '../../utils/dto.js';
import { buildPage, toSkip } from '../../utils/pagination.js';
import { escapeRegex } from '../../utils/validators.js';
import { recordAudit } from '../audit/audit.service.js';
import { toStaffQuestion } from '../quizzes/quiz.dto.js';
import { toStoredQuestions } from '../quizzes/storedQuestions.js';
import { QuestionBank } from './questionBank.model.js';

const TEACHER = { path: 'teacherId', select: 'firstName lastName' };

const toSummary = (bank) => ({
  id: String(bank._id),
  title: bank.title,
  description: bank.description,
  questionCount: bank.questions.length,
  teacher: toPersonRef(bank.teacherId),
  isArchived: bank.isArchived,
  createdAt: bank.createdAt,
  updatedAt: bank.updatedAt,
});

/** Includes the answer key: only for the owner and admins. */
const toBank = (bank) => ({ ...toSummary(bank), questions: bank.questions.map(toStaffQuestion) });

/** Someone else's bank is reported as 404. */
async function findManagedBank(id, actor) {
  const bank = await QuestionBank.findOne({ $and: [{ _id: id }, visibilityScope(actor)] });
  if (!bank) throw AppError.notFound('Question bank not found.');
  return bank;
}

async function saveBank(bank, action, { actor, ip }, metadata = {}) {
  await bank.save();
  await recordAudit({
    actorId: actor.id,
    action,
    targetType: 'question_bank',
    targetId: bank._id,
    // Field names only: question content would put answer keys in the log.
    metadata: { title: bank.title, ...metadata },
    ip,
  });
  return toBank(await bank.populate(TEACHER));
}

export async function listBanks({ page, limit, q, status }, requester) {
  const conditions = [visibilityScope(requester), { isArchived: status === 'archived' }];
  if (q) conditions.push({ title: new RegExp(escapeRegex(q), 'i') });
  const filter = { $and: conditions };
  const [banks, total] = await Promise.all([
    QuestionBank.find(filter)
      // Only their number is needed.
      .select('title description teacherId isArchived createdAt updatedAt questions._id')
      .sort({ updatedAt: -1, _id: -1 })
      .skip(toSkip({ page, limit }))
      .limit(limit)
      .populate(TEACHER)
      .lean(),
    QuestionBank.countDocuments(filter),
  ]);
  return buildPage({ items: banks.map(toSummary), total, page, limit });
}

export async function getBank(id, requester) {
  const bank = await findManagedBank(id, requester);
  return toBank(await bank.populate(TEACHER));
}

export function createBank(input, context) {
  const bank = new QuestionBank({
    ...input,
    questions: toStoredQuestions(input.questions),
    teacherId: context.actor.id,
  });
  return saveBank(bank, 'question_bank.created', context);
}

/** Quizzes hold their own copies, so this never changes a quiz. */
export async function updateBank(id, { questions, ...changes }, context) {
  const bank = await findManagedBank(id, context.actor);
  if (bank.isArchived) {
    throw AppError.conflict('QUESTION_BANK_ARCHIVED', 'Restore this question bank first.');
  }
  bank.set(changes);
  if (questions) bank.questions = toStoredQuestions(questions, bank.questions);
  const fields = [...Object.keys(changes), ...(questions ? ['questions'] : [])];
  return saveBank(bank, 'question_bank.updated', context, { fields });
}

export async function setBankArchived(id, isArchived, context) {
  const bank = await findManagedBank(id, context.actor);
  if (bank.isArchived === isArchived) return toBank(await bank.populate(TEACHER));
  bank.isArchived = isArchived;
  return saveBank(bank, isArchived ? 'question_bank.archived' : 'question_bank.restored', context);
}
