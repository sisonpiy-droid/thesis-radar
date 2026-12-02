import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#0E0C0A] px-6 text-[#F5EFE6]">
      <div className="w-full max-w-md rounded-2xl border border-[#2A241E] bg-[#171411] p-8 text-center">
        <p className="font-mono text-xs uppercase tracking-widest text-[#E07A5F]">404 · ThesisRadar</p>
        <h1 className="mt-2 font-display text-2xl font-semibold text-[#F5EFE6]">Radar route not found</h1>
        <p className="mt-2 text-sm text-[#B8ADA0]">
          Return to ThesisRadar to run live GitHub/web sourcing and manage your pipeline CRM.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex items-center rounded-lg bg-[#E07A5F] px-4 py-2 text-xs font-semibold text-[#0E0C0A] hover:bg-[#EB8D73]"
        >
          Back to ThesisRadar
        </Link>
      </div>
    </div>
  );
}
