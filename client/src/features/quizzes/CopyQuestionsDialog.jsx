import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import LoadError from '../../components/LoadError.jsx';
import Button from '../../components/ui/Button.jsx';
import CheckboxField from '../../components/ui/CheckboxField.jsx';
import Dialog from '../../components/ui/Dialog.jsx';
import SelectField from '../../components/ui/SelectField.jsx';
import Spinner from '../../components/ui/Spinner.jsx';
import { useApiQuery } from '../../hooks/useApiQuery.js';
import { getQuestionBank, listQuestionBanks } from '../../services/questionBanksService.js';
import { getQuiz, listQuizzes } from '../../services/quizzesService.js';
import { copyQuestion } from './quizForm.js';
import { QUESTION_TYPE_LABELS } from './labels.js';

const QUERY = { limit: 100 };
const SOURCES = {
  bank: {
    title: 'Add from a question bank',
    label: 'Question bank',
    list: listQuestionBanks,
    get: getQuestionBank,
    none: 'No question banks yet',
  },
  quiz: {
    title: 'Add from a quiz',
    label: 'Quiz',
    list: listQuizzes,
    get: getQuiz,
    none: 'No quizzes yet',
  },
};

function QuestionPicker({ source, id, max, onClose, onAdd }) {
  const { status, data, error, reload } = useApiQuery(source.get, id);
  const [selected, setSelected] = useState(() => new Set());

  if (status === 'error') {
    return <LoadError title="Couldn't load the questions" error={error} onRetry={reload} />;
  }
  if (!data) return <Spinner label="Loading questions" />;
  const { questions } = data;
  if (questions.length === 0) return <p className="text-ink-500">It has no questions.</p>;

  const allSelected = selected.size === questions.length;
  const toggle = (questionId) =>
    setSelected((current) => {
      const next = new Set(current);
      if (!next.delete(questionId)) next.add(questionId);
      return next;
    });
  const tooMany = selected.size > max;

  return (
    <>
      <CheckboxField
        label={`Select all ${questions.length}`}
        checked={allSelected}
        onChange={() => setSelected(new Set(allSelected ? [] : questions.map((q) => q.id)))}
      />
      <ul
        aria-label="Questions to add"
        className="max-h-[40dvh] divide-y divide-ink-200 overflow-y-auto rounded-lg px-3 ring-1 ring-ink-200"
      >
        {questions.map((question) => (
          <li key={question.id}>
            <CheckboxField
              className="py-2"
              label={
                <span className="min-w-0 [overflow-wrap:anywhere]">
                  <span className="line-clamp-3">{question.prompt}</span>
                  <span className="block text-sm text-ink-500">
                    {QUESTION_TYPE_LABELS[question.type]}, {question.points}{' '}
                    {question.points === 1 ? 'point' : 'points'}
                  </span>
                </span>
              }
              checked={selected.has(question.id)}
              onChange={() => toggle(question.id)}
            />
          </li>
        ))}
      </ul>
      {tooMany && (
        <p role="alert" className="text-danger-700">
          There is room for only {max} more.
        </p>
      )}
      <div className="flex justify-end gap-2 max-sm:*:flex-1">
        <Button icon={X} variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button
          icon={Plus}
          disabled={selected.size === 0 || tooMany}
          onClick={() => onAdd(questions.filter((q) => selected.has(q.id)).map(copyQuestion))}
        >
          Add {selected.size} {selected.size === 1 ? 'question' : 'questions'}
        </Button>
      </div>
    </>
  );
}

/**
 * Copy questions from a bank or a quiz into the editor. They are copies: later
 * changes on one side never reach the other.
 * @param {{ from: 'bank' | 'quiz', max: number }} props
 */
export default function CopyQuestionsDialog({ from, max, onClose, onAdd }) {
  const source = SOURCES[from];
  const [id, setId] = useState('');
  const { status, data, error, reload } = useApiQuery(source.list, QUERY);
  const items = data?.items ?? [];

  return (
    <Dialog open onClose={onClose} title={source.title} closeButton>
      <div className="space-y-4">
        {status === 'loading' && <Spinner label="Loading list" />}
        {status === 'error' && (
          <LoadError title="Couldn't load the list" error={error} onRetry={reload} />
        )}
        {status === 'success' && (
          <SelectField
            label={source.label}
            options={[
              { value: '', label: items.length ? 'Choose one' : source.none },
              ...items.map((item) => ({ value: item.id, label: item.title })),
            ]}
            value={id}
            onChange={(event) => setId(event.target.value)}
          />
        )}
        {id && (
          <QuestionPicker
            key={id}
            source={source}
            id={id}
            max={max}
            onClose={onClose}
            onAdd={onAdd}
          />
        )}
      </div>
    </Dialog>
  );
}
