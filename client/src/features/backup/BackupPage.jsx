import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import Alert from '../../components/ui/Alert.jsx';
import Button from '../../components/ui/Button.jsx';
import Card from '../../components/ui/Card.jsx';
import PageHeader from '../../components/ui/PageHeader.jsx';
import DownloadBackupForm from './DownloadBackupForm.jsx';
import RestoreDialog from './RestoreDialog.jsx';

/** Admin only: save all data as a file, and put it back. */
export default function BackupPage() {
  const [restoring, setRestoring] = useState(false);

  return (
    <div className="space-y-6">
      <PageHeader title="Backup" description="Save all data as a file, or put it back." />

      <Alert tone="warning" title="Keep backup files safe">
        A backup holds private data: names, email addresses, grades, essays, quiz answers, and
        protected passwords. Don&apos;t email it or put it in a shared folder.
      </Alert>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Card as="section" aria-labelledby="download-title" className="space-y-4">
          <h2 id="download-title" className="text-xl font-bold text-ink-900">
            Download a backup
          </h2>
          <p className="text-ink-700">
            Includes teachers, students, subjects, classes, lessons, quizzes, question banks,
            results, and alerts.
          </p>
          <p className="text-ink-700">
            Not included: admin accounts, the activity log, and lesson images. Images are stored at
            Cloudinary; the backup only has links to them.
          </p>
          <DownloadBackupForm label="Download a backup" />
        </Card>

        <Card as="section" aria-labelledby="restore-title" className="space-y-4">
          <h2 id="restore-title" className="text-xl font-bold text-ink-900">
            Restore a backup
          </h2>
          <p className="text-ink-700">
            Replaces all current data with that of a backup. It is not added to what is there.
          </p>
          <p className="text-ink-700">
            You can also use this to check a backup: choose the file, look at the result, and
            cancel.
          </p>
          <Button
            icon={RotateCcw}
            variant="secondary"
            className="max-sm:w-full"
            onClick={() => setRestoring(true)}
          >
            Choose a backup…
          </Button>
        </Card>
      </div>

      <RestoreDialog open={restoring} onClose={() => setRestoring(false)} />
    </div>
  );
}
