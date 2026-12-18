import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getPendingUser } from "../../../lib/auth";
import AuthCard from "../_components/AuthCard";
import FirstLoginForm from "../_components/FirstLoginForm";

export const metadata: Metadata = { title: "처음 로그인 | Vision119 OS" };

// Reads cookies (runtime data), so it renders inside <Suspense> and the card shell can prerender.
async function Form() {
  const user = await getPendingUser();
  if (!user) redirect("/login");
  return <FirstLoginForm email={user.email} />;
}

export default function FirstLoginPage() {
  return (
    <AuthCard>
      <h1 className="mt-9 text-2xl font-bold text-slate-900">처음 로그인</h1>
      <p className="mt-2 mb-7 text-sm text-slate-600">임시 비밀번호를 내 비밀번호로 바꿔 주세요.</p>
      <Suspense fallback={<div className="h-80" />}>
        <Form />
      </Suspense>
    </AuthCard>
  );
}
