'use client';

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#E4EAE7] px-6 text-[#14171A]">
      <div className="w-full max-w-md rounded-2xl border border-[#BECEC6] bg-[#FBFAF6] p-7">
        <p className="font-mono text-[11px] uppercase tracking-wider text-[#D93A0F]">
          ThesisRadar · Signal Fault Boundary
        </p>
        <h1 className="mt-2 font-display text-2xl font-semibold text-[#14171A]">
          Sourcing desk encountered a state error
        </h1>
        <p className="mt-2 text-sm text-[#3F4542]">
          {error.message || 'A rendering error was isolated. Your mandates, scouted startups, and Pipeline CRM state remain intact.'}
        </p>
        <div className="mt-6 flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={reset}
            className="rounded-lg bg-[#D93A0F] px-4 py-2 text-xs font-semibold text-[#E4EAE7] hover:bg-[#BF2F08]"
          >
            Recover Radar
          </button>
          <button
            type="button"
            onClick={() => {
              if (typeof window !== 'undefined') window.location.href = '/';
            }}
            className="rounded-lg border border-[#BECEC6] bg-[#E4EAE7] px-4 py-2 text-xs font-medium text-[#14171A] hover:bg-[#DFE6E2]"
          >
            Return to How to Use
          </button>
        </div>
      </div>
    </div>
  );
}
