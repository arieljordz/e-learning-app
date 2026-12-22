import { Award, Printer } from 'lucide-react';
import { useSelector } from 'react-redux';
import { useParams } from 'react-router';
import ResourceLoader from '../../components/ResourceLoader.jsx';
import BackLink from '../../components/ui/BackLink.jsx';
import Button from '../../components/ui/Button.jsx';
import { getCertificate } from '../../services/certificatesService.js';
import { formatLongDate } from '../../utils/forms.js';
import { selectCurrentUser } from '../auth/authSlice.js';

/** Printed alone on one landscape page; see `.certificate` in index.css. */
function Certificate({ certificate }) {
  const { studentName, quizTitle, lessonTitle, teacherName, percentage, earnedAt } = certificate;
  return (
    <article
      aria-labelledby="certificate-title"
      className="certificate rounded-xl border-4 border-double border-brand-600 bg-surface px-5 py-10 text-center [overflow-wrap:anywhere] sm:px-12 sm:py-14"
    >
      <Award aria-hidden="true" className="mx-auto size-14 text-brand-600" />
      <h1
        id="certificate-title"
        className="mt-4 text-3xl font-extrabold tracking-tight text-brand-700 sm:text-4xl"
      >
        Certificate of achievement
      </h1>
      <p className="mt-6 text-lg text-ink-700">This certifies that</p>
      <p className="mt-2 text-4xl font-extrabold text-ink-900 sm:text-5xl">{studentName}</p>
      <p className="mt-4 text-lg text-ink-700">passed the quiz</p>
      <p className="mt-1 text-2xl font-bold text-ink-900">{quizTitle}</p>
      {lessonTitle && <p className="mt-1 text-lg text-ink-700">in the lesson {lessonTitle}</p>}
      <dl className="mx-auto mt-10 grid max-w-2xl gap-6 border-t border-ink-200 pt-6 sm:grid-cols-3">
        {[
          ['Score', `${percentage}%`],
          ['Date', formatLongDate(earnedAt)],
          ...(teacherName ? [['Teacher', teacherName]] : []),
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="text-ink-500">{label}</dt>
            <dd className="text-lg font-bold text-ink-900">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-8 text-sm text-ink-500">LearnHub, certificate {certificate.id}</p>
    </article>
  );
}

/** For the student who earned it and for staff who can see the result. */
export default function CertificatePage() {
  const { id } = useParams();
  const { role } = useSelector(selectCurrentUser);
  const back =
    role === 'student'
      ? { to: '/student/certificates', label: 'My certificates' }
      : { to: `/${role}/results/${id}`, label: 'Result' };

  return (
    <div className="space-y-4 lg:max-w-4xl">
      <div className="print:hidden">
        <BackLink to={back.to}>{back.label}</BackLink>
      </div>
      <ResourceLoader key={id} fetcher={getCertificate} id={id} noun="certificate">
        {(certificate) => (
          <>
            <Certificate certificate={certificate} />
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 print:hidden">
              <Button className="max-sm:w-full" onClick={() => window.print()}>
                <Printer aria-hidden="true" className="size-5" />
                Print or save as PDF
              </Button>
            </div>
          </>
        )}
      </ResourceLoader>
    </div>
  );
}
