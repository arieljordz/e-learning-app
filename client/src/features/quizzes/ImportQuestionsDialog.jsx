import { useId, useState } from 'react';
import { Download, X } from 'lucide-react';
import Alert from '../../components/ui/Alert.jsx';
import Button from '../../components/ui/Button.jsx';
import Dialog from '../../components/ui/Dialog.jsx';
import { labelClass } from '../../components/ui/fieldClass.js';
import { downloadCsv, readTextFile } from '../../utils/csv.js';
import { questionsFromCsv, TEMPLATE_CSV } from './questionCsv.js';

const MAX_FILE_BYTES = 1_000_000;
const SHOWN_PROBLEMS = 10;

/** Add questions from a CSV file to the editor. Mount it fresh each time it opens. */
export default function ImportQuestionsDialog({ max, onClose, onAdd }) {
  const id = useId();
  const [problems, setProblems] = useState([]);

  async function onChange(event) {
    const input = event.target;
    const [file] = input.files;
    if (!file) return;
    setProblems([]);
    if (file.size > MAX_FILE_BYTES) {
      setProblems(['The file is too large. Use one of at most 1 MB.']);
    } else if (!/\.(csv|txt)$/i.test(file.name)) {
      setProblems(['Choose a CSV file. In a spreadsheet, use “Save as” and pick CSV.']);
    } else {
      try {
        const result = questionsFromCsv(await readTextFile(file), { max });
        if (result.problems.length === 0) {
          onAdd(result.questions);
          return;
        }
        setProblems(result.problems);
      } catch {
        setProblems(["Couldn't read the file. Try again."]);
      }
    }
    // So the same file can be chosen again after it was corrected.
    input.value = '';
  }

  const hidden = problems.length - SHOWN_PROBLEMS;
  return (
    <Dialog open onClose={onClose} title="Import questions">
      <div className="space-y-4">
        <p className="text-ink-700">
          Use a CSV file from a spreadsheet, with one question in each row. The example has a
          question of every type.
        </p>
        <Button
          icon={Download}
          variant="secondary"
          size="sm"
          onClick={() => downloadCsv('Example questions', TEMPLATE_CSV)}
        >
          Download example
        </Button>
        <div>
          <label htmlFor={`${id}-file`} className={labelClass}>
            CSV file
          </label>
          <input
            id={`${id}-file`}
            type="file"
            accept=".csv,text/csv"
            onChange={onChange}
            className="mt-1 block min-h-11 w-full text-ink-700 file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-lg file:border-0 file:bg-brand-100 file:px-4 file:font-semibold file:text-brand-700"
          />
        </div>
        {problems.length > 0 && (
          <Alert tone="error" title="Nothing was imported">
            <ul className="space-y-1">
              {problems.slice(0, SHOWN_PROBLEMS).map((problem) => (
                <li key={problem}>{problem}</li>
              ))}
              {hidden > 0 && <li>And {hidden} more.</li>}
            </ul>
          </Alert>
        )}
        <div className="flex justify-end">
          <Button icon={X} variant="secondary" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
