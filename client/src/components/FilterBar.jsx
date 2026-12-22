import { useId, useState } from 'react';
import { SlidersHorizontal } from 'lucide-react';
import Button from './ui/Button.jsx';

/**
 * Search with filters beside it. On phones the filters wait behind a button.
 * @param {{ search: import('react').ReactNode, activeCount: number, children: import('react').ReactNode }} props
 */
export default function FilterBar({ search, activeCount, children }) {
  const [open, setOpen] = useState(false);
  const id = useId();

  return (
    <div className="flex flex-wrap items-end gap-3 md:flex-nowrap md:gap-4">
      <div className="min-w-0 flex-1">{search}</div>
      <Button
        variant="secondary"
        className="px-4 md:hidden"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((current) => !current)}
      >
        <SlidersHorizontal aria-hidden="true" className="size-5" />
        {activeCount > 0 ? `Filters (${activeCount})` : 'Filters'}
      </Button>
      <div
        id={id}
        className={`w-full gap-3 sm:grid-cols-2 md:flex md:w-auto md:gap-4 md:*:w-44 lg:*:w-56 ${open ? 'grid' : 'hidden'}`}
      >
        {children}
      </div>
    </div>
  );
}
