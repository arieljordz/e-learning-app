import LoadError from '../../components/LoadError.jsx';
import CheckboxField from '../../components/ui/CheckboxField.jsx';
import SelectField from '../../components/ui/SelectField.jsx';
import Spinner from '../../components/ui/Spinner.jsx';
import { useApiQuery } from '../../hooks/useApiQuery.js';
import { listClasses } from '../../services/classesService.js';
import { classTitle } from '../classes/format.js';

const OPTIONS = [
  { value: 'everyone', label: 'Every student' },
  { value: 'classes', label: 'Only the classes I choose' },
];

/**
 * Who can see a lesson: every student, or only chosen classes of its teacher.
 * `assigned` are the lesson's saved classes, listed even when archived.
 */
export default function AudienceField({
  teacherId,
  assigned,
  audience,
  classIds,
  onAudienceChange,
  onClassIdsChange,
  error,
}) {
  const {
    status,
    data,
    error: loadError,
    reload,
  } = useApiQuery(listClasses, {
    teacherId,
    limit: 100,
  });
  const active = data?.items ?? [];
  const activeIds = new Set(active.map(({ id }) => id));
  const classes = [...active, ...assigned.filter(({ id }) => !activeIds.has(id))];

  const toggle = (id) =>
    onClassIdsChange(
      classIds.includes(id) ? classIds.filter((other) => other !== id) : [...classIds, id],
    );

  return (
    <div className="space-y-3">
      <SelectField
        label="Who can see it"
        options={OPTIONS}
        value={audience}
        onChange={(event) => onAudienceChange(event.target.value)}
        error={error}
      />
      {audience === 'classes' && (
        <>
          {status === 'loading' && <Spinner label="Loading classes" />}
          {status === 'error' && (
            <LoadError title="Couldn't load classes" error={loadError} onRetry={reload} />
          )}
          {data && classes.length === 0 && (
            <p className="text-ink-700">
              There are no classes to choose from yet. A lesson can be given only to classes of its
              own teacher.
            </p>
          )}
          {classes.length > 0 && (
            <fieldset>
              <legend className="sr-only">Classes</legend>
              <div className="max-h-[40dvh] divide-y divide-ink-200 overflow-y-auto rounded-lg px-3 ring-1 ring-inset ring-ink-200">
                {classes.map((item) => (
                  <CheckboxField
                    key={item.id}
                    label={item.isArchived ? `${classTitle(item)} (archived)` : classTitle(item)}
                    checked={classIds.includes(item.id)}
                    onChange={() => toggle(item.id)}
                  />
                ))}
              </div>
            </fieldset>
          )}
        </>
      )}
    </div>
  );
}
