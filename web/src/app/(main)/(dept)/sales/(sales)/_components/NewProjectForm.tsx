"use client";

import { useActionState, useState } from "react";
import { primaryButton, secondaryButton } from "../../../../../../components/ui";
import { isScanned, parseContract, pdfText } from "../../../../../../lib/parse/bunnap";
import { TYPES, type ArtifactType } from "../../../../../../lib/sales/rules";
import { createProjectAction } from "../actions";

const PROMPT = "첨부한 분납서에서 납품요구번호·납품요구일자·사업명·수요기관·계약자·납품기한을 표로 뽑아 줘.";
const SCANNED = "글자를 읽을 수 없는 PDF입니다 (스캔 이미지일 수 있음). 직접 입력하세요.";
const input = "h-10 w-full rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink placeholder:text-ink-soft";

function Field({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className="text-xs font-medium text-ink-soft">
        {label}
      </label>
      {children}
    </div>
  );
}

export function NewProjectForm() {
  const [state, action, pending] = useActionState(createProjectAction, undefined);
  // 제어 입력: 서버 검증 오류 뒤 폼이 초기화돼도 입력값이 남는다.
  const [v, setV] = useState({ type: "nap", lead: false, client: "", name: "", contractNo: "", contractDate: "", dueDate: "", contractor: "", contactPerson: "", contactPhone: "" });
  const bind = (k: keyof typeof v) => ({ name: k, value: v[k] as string, onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV((o) => ({ ...o, [k]: e.target.value })) });
  const [note, setNote] = useState<{ text: string; scanned: boolean } | null>(null);
  const [copied, setCopied] = useState(false);

  async function onPdf(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!(file.type === "application/pdf" || (file.type === "" && file.name.toLowerCase().endsWith(".pdf"))) || file.size > 20 * 1024 * 1024) {
      setNote({ text: "20MB 이하의 PDF 파일만 읽을 수 있습니다. 직접 입력하세요.", scanned: false });
      return;
    }
    setNote({ text: "PDF를 읽는 중…", scanned: false });
    try {
      const text = await pdfText(file); // 브라우저 안에서만 읽음 (서버로 올리지 않음)
      if (isScanned(text)) {
        setNote({ text: SCANNED, scanned: true });
        return;
      }
      const p = parseContract(text);
      setV((o) => ({
        ...o,
        type: p.type || o.type,
        client: p.client || o.client,
        name: p.name || o.name,
        contractNo: p.cno || o.contractNo,
        contractDate: p.cdate || o.contractDate,
        dueDate: p.due || o.dueDate,
        contractor: p.contractor || o.contractor,
        contactPerson: p.cperson || o.contactPerson,
        contactPhone: p.cphone || o.contactPhone,
      }));
      setNote({ text: "읽은 내용을 채웠습니다. 틀린 곳은 고쳐서 저장하세요.", scanned: false });
    } catch {
      setNote({ text: SCANNED, scanned: true });
    }
  }

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(PROMPT);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <form action={action} className="grid gap-5">
      <div className="grid gap-2 rounded-xl border border-dashed border-line-strong p-4">
        <label htmlFor="np-pdf" className="text-sm font-semibold text-ink">
          분납서 PDF로 채우기 (선택)
        </label>
        <input id="np-pdf" type="file" accept="application/pdf" onChange={onPdf} className="text-sm text-ink-muted" />
        <p className="text-xs text-ink-soft">파일은 이 브라우저에서만 읽고 서버로 올리지 않습니다.</p>
        {note && (
          <div role="status" className="grid gap-2 text-sm">
            <p className={note.scanned ? "text-status-late" : "text-ink-muted"}>{note.text}</p>
            {note.scanned && (
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={copyPrompt} className={secondaryButton}>
                  Claude에서 읽기
                </button>
                <span className="text-xs text-ink-soft">
                  {copied ? "요청 문구를 복사했습니다. Claude에 PDF와 함께 붙여 넣으세요." : "누르면 요청 문구가 복사됩니다."}
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="np-type" label="사업 유형">
          <select id="np-type" required {...bind("type")} className={input}>
            {(Object.entries(TYPES) as [ArtifactType, { n: string; d: string }][]).map(([k, t]) => (
              <option key={k} value={k}>
                {t.n} · {t.d}
              </option>
            ))}
          </select>
        </Field>
        <label className="flex items-center gap-2 self-end pb-2 text-sm text-ink">
          <input type="checkbox" name="lead" checked={v.lead} onChange={(e) => setV((o) => ({ ...o, lead: e.target.checked }))} className="size-4" />
          영업 중(계약 전)
        </label>
        <Field id="np-client" label="발주처 *">
          <input id="np-client"  required maxLength={200} {...bind("client")} className={input} />
        </Field>
        <Field id="np-name" label="사업명 *">
          <input id="np-name"  required maxLength={200} {...bind("name")} className={input} />
        </Field>
        <Field id="np-cno" label="계약번호">
          <input id="np-cno"  maxLength={200} {...bind("contractNo")} className={input} />
        </Field>
        <Field id="np-contractor" label="계약자">
          <input id="np-contractor"  maxLength={200} {...bind("contractor")} className={input} />
        </Field>
        <Field id="np-cdate" label="계약일">
          <input id="np-cdate" type="date" {...bind("contractDate")} className={input} />
        </Field>
        <Field id="np-due" label="납기">
          <input id="np-due" type="date" {...bind("dueDate")} className={input} />
        </Field>
        <Field id="np-person" label="실수요부서 담당자">
          <input id="np-person"  maxLength={200} {...bind("contactPerson")} className={input} />
        </Field>
        <Field id="np-phone" label="담당자 연락처">
          <input id="np-phone"  maxLength={200} {...bind("contactPhone")} className={input} />
        </Field>
      </div>

      <div className="flex items-center justify-between gap-3">
        <p role="alert" className="text-sm text-status-late">
          {state?.error ?? ""}
        </p>
        <button type="submit" disabled={pending} className={primaryButton}>
          {pending ? "저장 중…" : "등록"}
        </button>
      </div>
    </form>
  );
}
