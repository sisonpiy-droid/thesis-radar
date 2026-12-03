import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#E4EAE7] px-6 text-[#14171A]">
      <div className="w-full max-w-md rounded-2xl border border-[#BECEC6] bg-[#FBFAF6] p-8 text-center">
        <p className="font-mono text-xs uppercase tracking-widest text-[#D93A0F]">404 · ThesisRadar</p>
        <h1 className="mt-2 font-display text-2xl font-semibold text-[#14171A]">Radar route not found</h1>
        <p className="mt-2 text-sm text-[#3F4542]">
          Return to ThesisRadar to run live GitHub/web sourcing and manage your pipeline CRM.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex items-center rounded-lg bg-[#D93A0F] px-4 py-2 text-xs font-semibold text-[#E4EAE7] hover:bg-[#BF2F08]"
        >
          Back to ThesisRadar
        </Link>
      </div>
    </div>
  );
}
