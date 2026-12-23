import { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ChevronsDownUp,
  ChevronsUpDown,
  Copy,
  FileText,
  ListChecks,
  TextCursorInput,
  ToggleLeft,
  Upload,
} from 'lucide-react';
import Button from '../../components/ui/Button.jsx';
import { errorClass } from '../../components/ui/fieldClass.js';
import CopyQuestionsDialog from './CopyQuestionsDialog.jsx';
import ImportQuestionsDialog from './ImportQuestionsDialog.jsx';
import QuestionEditor from './QuestionEditor.jsx';
import { moveItem, newQuestion } from './quizForm.js';

const ADD_BUTTONS = [
  ['multiple_choice', 'Add multiple choice', ListChecks],
  ['true_false', 'Add true/false', ToggleLeft],
  ['fill_blank', 'Add fill in the blank', TextCursorInput],
  ['essay', 'Add essay', FileText],
];

/**
 * The ordered questions of a quiz or a question bank.
 * @param {{
 *   questions: object[],
 *   max: number,
 *   errors: Record<string, string>,
 *   openKeys: Set<string>,
 *   setOpenKeys: Function,
 *   onEdit: (question: object) => void,
 *   onReorder: (update: (questions: object[]) => object[]) => void,
 *   copyFrom: 'bank' | 'quiz',
 *   copyLabel: string,
 * }} props `onReorder` is for anything that changes positions
 */
export default function QuestionListEditor({
  questions,
  max,
  errors,
  openKeys,
  setOpenKeys,
  onEdit,
  onReorder,
  copyFrom,
  copyLabel,
}) {
  const [dialog, setDialog] = useState(null); // 'copy' | 'import'
  const [added, setAdded] = useState('');

  const totalPoints = questions.reduce((sum, { points }) => sum + (Number(points) || 0), 0);
  const full = questions.length >= max;
  const allOpen = questions.every(({ key }) => openKeys.has(key));

  function addQuestion(type) {
    const question = newQuestion(type);
    onReorder((items) => [...items, question]);
    setOpenKeys((current) => new Set(current).add(question.key));
  }
  function addMany(items) {
    onReorder((current) => [...current, ...items]);
    setDialog(null);
    setAdded(`${items.length} ${items.length === 1 ? 'question' : 'questions'} added. `);
  }
  const toggle = (key) =>
    setOpenKeys((current) => {
      const next = new Set(current);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <div>
          <h2 className="text-xl font-bold text-ink-900">Questions</h2>
          <p className="text-ink-500" aria-live="polite">
            {added}
            {questions.length} of {max} questions, {totalPoints} total points
          </p>
          {errors.questions && (
            <p data-invalid tabIndex={-1} className={errorClass}>
              {errors.questions}
            </p>
          )}
        </div>
        {questions.length > 1 && (
          <Button
            icon={allOpen ? ChevronsDownUp : ChevronsUpDown}
            variant="ghost"
            size="sm"
            onClick={() => setOpenKeys(new Set(allOpen ? [] : questions.map(({ key }) => key)))}
          >
            {allOpen ? 'Collapse all' : 'Expand all'}
          </Button>
        )}
      </div>

      {questions.map((question, index) => (
        <QuestionEditor
          key={question.key}
          question={question}
          number={index + 1}
          isLast={index === questions.length - 1}
          open={openKeys.has(question.key)}
          onToggle={() => toggle(question.key)}
          errorFor={(path) => errors[`questions.${index}.${path}`]}
          onChange={onEdit}
          onMove={(offset) => onReorder((items) => moveItem(items, index, offset))}
          onRemove={() => onReorder((items) => items.filter((item) => item.key !== question.key))}
        />
      ))}

      <div className="flex flex-wrap gap-2 max-sm:grid max-sm:grid-cols-2 max-sm:*:px-2">
        {ADD_BUTTONS.map(([type, label, icon]) => (
          <Button
            key={type}
            icon={icon}
            variant="secondary"
            disabled={full}
            onClick={() => addQuestion(type)}
          >
            {label}
          </Button>
        ))}
        <Button icon={Copy} variant="secondary" disabled={full} onClick={() => setDialog('copy')}>
          {copyLabel}
        </Button>
        <Button
          icon={Upload}
          variant="secondary"
          disabled={full}
          onClick={() => setDialog('import')}
        >
          Import from a file
        </Button>
      </div>

      {/* Outside the form, so that Enter in a dialog doesn't save the form. */}
      {dialog &&
        createPortal(
          dialog === 'copy' ? (
            <CopyQuestionsDialog
              from={copyFrom}
              max={max - questions.length}
              onClose={() => setDialog(null)}
              onAdd={addMany}
            />
          ) : (
            <ImportQuestionsDialog
              max={max - questions.length}
              onClose={() => setDialog(null)}
              onAdd={addMany}
            />
          ),
          document.body,
        )}
    </>
  );
}
