import Image from "next/image";

/** Gradient backdrop + white card with the VISION logo, shared by the login screens. */
export default function AuthCard({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen flex-1 items-center justify-center bg-[radial-gradient(ellipse_at_center,#cfe8f0_0%,#9fd0e0_30%,#4fa3c4_70%,#2a7fa3_100%)] px-4 py-12">
      <div className="w-full max-w-[462px] rounded-3xl bg-white px-8 py-10 shadow-[0_24px_60px_-12px_rgba(15,60,85,0.35)] sm:px-12">
        <Image src="/logo_black.svg" alt="VISION" width={186} height={37} priority className="mx-auto h-9 w-auto" />
        <p className="mt-3 text-center text-sm text-slate-600">VISION OS · (주)비전정보통신 업무 포털</p>
        {children}
      </div>
    </main>
  );
}
