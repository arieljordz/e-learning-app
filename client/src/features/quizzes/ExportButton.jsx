import { Download } from 'lucide-react';
import Button from '../../components/ui/Button.jsx';
import { downloadCsv } from '../../utils/csv.js';
import { questionsToCsv } from './questionCsv.js';

/** Save the questions, with their answers, as a file for spreadsheets or another account. */
export default function ExportButton({ title, questions }) {
  return (
    <Button
      icon={Download}
      variant="secondary"
      size="sm"
      onClick={() => downloadCsv(title, questionsToCsv(questions))}
    >
      Export questions
    </Button>
  );
}
