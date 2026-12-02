'use client';

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#0E0C0A] px-6 text-[#F5EFE6]">
      <div className="w-full max-w-md rounded-2xl border border-[#2A241E] bg-[#171411] p-7">
        <p className="font-mono text-[11px] uppercase tracking-wider text-[#E07A5F]">
          ThesisRadar · Signal Fault Boundary
        </p>
        <h1 className="mt-2 font-display text-2xl font-semibold text-[#F5EFE6]">
          Sourcing desk encountered a state error
        </h1>
        <p className="mt-2 text-sm text-[#B8ADA0]">
          {error.message || 'A rendering error was isolated. Your mandates, scouted startups, and Pipeline CRM state remain intact.'}
        </p>
        <div className="mt-6 flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={reset}
            className="rounded-lg bg-[#E07A5F] px-4 py-2 text-xs font-semibold text-[#0E0C0A] hover:bg-[#EB8D73]"
          >
            Recover Radar
          </button>
          <button
            type="button"
            onClick={() => {
              if (typeof window !== 'undefined') window.location.href = '/';
            }}
            className="rounded-lg border border-[#2A241E] bg-[#0E0C0A] px-4 py-2 text-xs font-medium text-[#F5EFE6] hover:bg-[#211C17]"
          >
            Return to How to Use
          </button>
        </div>
      </div>
    </div>
  );
}
