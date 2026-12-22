/** Page title with an optional description and main action. */
export default function PageHeader({ title, description, children }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <h1 className="text-3xl font-extrabold tracking-tight text-ink-900 [overflow-wrap:anywhere] lg:text-4xl">
          {title}
        </h1>
        {description && <p className="mt-1 text-ink-500">{description}</p>}
      </div>
      {children}
    </div>
  );
}
