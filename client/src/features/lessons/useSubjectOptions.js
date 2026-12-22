import { useApiQuery } from '../../hooks/useApiQuery.js';
import { listSubjects } from '../../services/subjectsService.js';

const PARAMS = { limit: 100 };

/** Active subjects as <select> options (the first 100 by name). */
export function useSubjectOptions() {
  const { status, data, error, reload } = useApiQuery(listSubjects, PARAMS);
  const options = (data?.items ?? []).map(({ id, name }) => ({ value: id, label: name }));
  return { status, error, reload, options };
}
