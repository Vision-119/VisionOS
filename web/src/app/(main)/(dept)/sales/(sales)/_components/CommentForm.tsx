"use client";

import { useActionState } from "react";
import { primaryButton } from "../../../../../../components/ui";
import { addCommentAction } from "../actions";

export function CommentForm({ projectId }: { projectId: string }) {
  const [state, action, pending] = useActionState(addCommentAction.bind(null, projectId), undefined);
  return (
    <form action={action} className="grid gap-2">
      <label htmlFor="comment-text" className="sr-only">
        진행 사항
      </label>
      <textarea
        id="comment-text"
        name="text"
        required
        maxLength={2000}
        rows={3}
        placeholder="진행 사항을 남기세요"
        className="w-full rounded-lg border border-line-strong bg-surface px-3 py-2 text-sm text-ink placeholder:text-ink-soft"
      />
      <div className="flex items-center justify-between gap-3">
        <p role="status" className={`text-xs ${state?.error ? "text-status-late" : "text-ink-soft"}`}>
          {state?.error ?? (state?.ok ? "남겼습니다." : "")}
        </p>
        <button type="submit" disabled={pending} className={primaryButton}>
          {pending ? "저장 중…" : "남기기"}
        </button>
      </div>
    </form>
  );
}
