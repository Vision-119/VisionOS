import { Card, PageHeader, PlannedBadge } from "../../../../components/ui";

/** A common page that's planned but not built yet: title + what it will do. */
export default function Planned({ crumb, title, description, features }: { crumb: string; title: string; description: string; features: string[] }) {
  return (
    <>
      <PageHeader crumb={crumb} title={title} description={description} />
      <Card title="이 화면에서 할 일" aside={<PlannedBadge />}>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((f) => (
            <li key={f} className="rounded-xl border border-line p-4">
              <p className="text-sm font-semibold text-ink">{f}</p>
              <div className="mt-3 space-y-1.5" aria-hidden>
                <div className="h-2 w-3/4 rounded bg-sunk" />
                <div className="h-2 w-1/2 rounded bg-sunk" />
              </div>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
