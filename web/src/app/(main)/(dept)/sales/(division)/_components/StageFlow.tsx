import { stagesOf, type ArtifactType, type BoardStatus } from "../../../../../../lib/sales/rules";

/** 단계 흐름 + 단계별 서류. 서류 체크는 폴더에서 판정된 값(docs["단계-서류"]) 그대로 보여 준다. 현재 단계는 노란(진행) 토큰. */
export function StageFlow({ type, status, stage, docs }: { type: ArtifactType; status: BoardStatus; stage: number; docs: Record<string, true> }) {
  const stages = stagesOf(type, status);
  const done = status === "done";
  return (
    <ol className="grid gap-3">
      {stages.map((s, i) => {
        const current = !done && i === stage;
        const passed = done || i < stage;
        return (
          <li
            key={s.n}
            aria-current={current ? "step" : undefined}
            className={`rounded-xl border p-4 ${current ? "border-status-progress bg-status-progress-bg" : "border-line bg-surface"}`}
          >
            <div className="flex items-center gap-2">
              <span
                aria-hidden
                className={`grid size-6 place-items-center rounded-full text-xs font-bold ${
                  current ? "bg-status-progress text-white" : passed ? "bg-brand-300 text-gray-900 dark:bg-brand-600 dark:text-white" : "bg-sunk text-ink-soft"
                }`}
              >
                {i + 1}
              </span>
              <h3 className={`text-sm font-bold ${current ? "text-status-progress" : "text-ink"}`}>{s.n}</h3>
              {current && <span className="text-xs font-semibold text-status-progress">현재 단계</span>}
            </div>
            <ul className="mt-3 grid gap-1.5">
              {s.d.map(([name, where], j) => {
                const ok = docs[`${i}-${j}`] === true;
                return (
                  <li key={name} className="flex items-start gap-2 text-sm">
                    <span
                      aria-hidden
                      className={`mt-0.5 grid size-4 shrink-0 place-items-center rounded border text-[11px] font-bold ${ok ? "border-brand-500 bg-brand-500 text-white" : "border-line-strong bg-surface text-transparent"}`}
                    >
                      ✓
                    </span>
                    <span className={ok ? "text-ink-soft" : "text-ink"}>
                      <span className="sr-only">{ok ? "준비됨: " : "미준비: "}</span>
                      <span className={ok ? "line-through" : ""}>{name}</span>
                      <span className="ml-1.5 text-xs text-ink-soft">· {where}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </li>
        );
      })}
    </ol>
  );
}
