import { useIsPhone } from '../hooks/useMediaQuery.js';

const TH = 'px-4 py-3 font-semibold';
const wideOnly = (column) => (column.wideOnly ? 'hidden lg:table-cell' : '');

function Table({ label, titleHeader, rows, title, badge, badgeHeader, columns, actions }) {
  return (
    <table className="w-full text-left">
      <caption className="sr-only">{label}</caption>
      <thead className="border-b border-ink-200 text-sm text-ink-500">
        <tr>
          <th scope="col" className={TH}>
            {titleHeader}
          </th>
          {columns.map((column) => (
            <th key={column.header} scope="col" className={`${TH} ${wideOnly(column)}`}>
              {column.header}
            </th>
          ))}
          {badge && (
            <th scope="col" className={TH}>
              {badgeHeader}
            </th>
          )}
          {actions && (
            <th scope="col" className={`${TH} text-right`}>
              Actions
            </th>
          )}
        </tr>
      </thead>
      <tbody className="divide-y divide-ink-200">
        {rows.map((row) => (
          <tr key={row.id}>
            <th scope="row" className="px-4 py-3 font-normal [overflow-wrap:anywhere]">
              {title(row)}
            </th>
            {columns.map((column) => (
              <td
                key={column.header}
                className={`px-4 py-3 text-ink-700 [overflow-wrap:anywhere] ${wideOnly(column)}`}
              >
                {column.cell(row)}
              </td>
            ))}
            {badge && <td className="px-4 py-3">{badge(row)}</td>}
            {actions && (
              <td className="px-4 py-3">
                <div className="flex justify-end gap-1">{actions(row)}</div>
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Cards({ label, rows, title, badge, columns, actions }) {
  return (
    <ul aria-label={label} className="space-y-3">
      {rows.map((row) => {
        const rowActions = actions?.(row);
        return (
          <li key={row.id} className="rounded-xl bg-surface p-4 ring-1 ring-ink-200">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 [overflow-wrap:anywhere]">{title(row)}</div>
              {badge && <div className="shrink-0">{badge(row)}</div>}
            </div>
            <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
              <dl className="min-w-0 flex-1 text-sm">
                {columns.map((column) => (
                  <div key={column.header} className="flex flex-wrap gap-x-2">
                    <dt className="text-ink-500">{column.header}</dt>
                    <dd className="min-w-0 text-ink-900 [overflow-wrap:anywhere]">
                      {column.cell(row)}
                    </dd>
                  </div>
                ))}
              </dl>
              {rowActions && <div className="flex gap-1">{rowActions}</div>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * A management list: a table, or cards on phones.
 * @param {{
 *   label: string,
 *   rows: { id: string }[],
 *   titleHeader: string,
 *   title: (row: object) => import('react').ReactNode,
 *   columns: { header: string, cell: (row: object) => import('react').ReactNode, wideOnly?: boolean }[],
 *   badgeHeader?: string,
 *   badge?: (row: object) => import('react').ReactNode,
 *   actions?: (row: object) => import('react').ReactNode,
 * }} props `wideOnly` columns are left out of tables on tablets
 */
export default function DataList(props) {
  const isPhone = useIsPhone();
  if (isPhone) return <Cards {...props} />;
  return (
    <div className="rounded-xl bg-surface ring-1 ring-ink-200">
      <Table {...props} />
    </div>
  );
}
