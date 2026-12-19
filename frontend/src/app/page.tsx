import Link from "next/link";
import HeroStage from "@/components/HeroStage";
import SiteNav from "@/components/SiteNav";
import Wordmark from "@/components/Wordmark";

const steps = [
  {
    title: "Describe it",
    body: "Write what the script should do, in plain language. No template, no setup.",
  },
  {
    title: "Generate",
    body: "The orchestrator model drafts the code and works out which packages it needs.",
  },
  {
    title: "Run it for real",
    body: "The code executes inside an isolated Docker container. You watch stdout, stderr and the exit code as they arrive.",
  },
  {
    title: "Fix and repeat",
    body: "When it crashes, the debugger model reads the error and patches the code. The loop runs until the exit code is zero.",
  },
];

const capabilities = [
  {
    name: "Isolated by default",
    body: "Every run happens in a Docker container. Generated code never touches your machine.",
  },
  {
    name: "Two models, two jobs",
    body: "One Gemini model plans and writes. A second, separate one does nothing but debug.",
  },
  {
    name: "You can take over",
    body: "Edit the code in the built-in editor and re-run it, or send a new instruction to refine what's there.",
  },
  {
    name: "Cost stays visible",
    body: "Latency, token count and spend are shown for every session, updating as the agent works.",
  },
  {
    name: "Every run is kept",
    body: "Sessions are saved to Postgres. Reopen any past run with its code, explanation and metrics.",
  },
];

export default function Landing() {
  return (
    <main>
      {/* ── Hero ───────────────────────────────────────────── */}
      <section className="relative isolate flex min-h-[100svh] flex-col overflow-hidden">
        <SiteNav />

        {/* Hazard band sits behind the 3D core so the form cuts through it */}
        <div
          className="tape absolute inset-x-0 top-[34%] z-0 h-[26vh] min-h-[150px] max-h-[260px]"
          aria-hidden="true"
        />
        <div className="absolute inset-0 z-10">
          <HeroStage />
        </div>

        {/* Viewfinder marks */}
        <span className="cross left-[14%] top-[18%] z-20 opacity-50" aria-hidden="true" />
        <span className="cross right-[22%] top-[22%] z-20" aria-hidden="true" />
        <span className="cross bottom-[24%] left-[30%] z-20" aria-hidden="true" />
        <span className="cross right-[10%] bottom-[18%] z-20 opacity-50" aria-hidden="true" />

        <div className="relative z-20 mt-auto flex flex-col items-center px-5 pb-14 text-center md:pb-16">
          <h1 className="rise flex flex-col items-center [animation-delay:150ms]">
            <span className="display text-[13px] tracking-[0.35em] text-paper md:text-lg">Autonomous</span>
            <span className="display mt-2 text-[clamp(2.1rem,7.4vw,5.6rem)] text-paper">
              <span className="skew">Sandbox Forge</span>
            </span>
          </h1>
          <p className="rise mt-5 max-w-[34ch] text-[15px] font-medium [animation-delay:350ms] md:max-w-none md:text-base">
            {"{an agent that writes code, runs it, and fixes what breaks}"}
          </p>
          <div className="rise mt-8 flex flex-col items-center gap-3 sm:flex-row [animation-delay:550ms]">
            <Link href="/demo" className="btn">
              Watch a demo run
            </Link>
            <Link href="/auth" className="btn btn-ghost">
              Open live workspace
            </Link>
          </div>
          <p className="rise mt-4 max-w-[46ch] text-[12px] text-dim [animation-delay:700ms]">
            The demo is a real recorded session. Live runs execute code on a server, so the workspace is invite-only.
          </p>
        </div>
      </section>

      <div className="tape-thin" aria-hidden="true" />

      {/* ── Manifesto ──────────────────────────────────────── */}
      <section className="mx-auto max-w-[1200px] px-5 py-24 md:px-8 md:py-36">
        <h2 className="display max-w-[16ch] text-[clamp(1.9rem,5.2vw,4.2rem)]">
          Code that runs beats code that looks right
        </h2>
        <p className="mt-8 max-w-[58ch] text-[15px] leading-[1.85] text-dim md:text-base">
          Most assistants hand you a guess and leave you to find out whether it works. Sandbox Forge runs its
          own answer in a sealed sandbox, reads the failure, and rewrites until the program exits clean.
          You get the working script and the full trail of what it tried.
        </p>
      </section>

      {/* ── How it works ───────────────────────────────────── */}
      <section id="how" className="border-y border-line bg-ink-2 scroll-mt-4">
        <div className="mx-auto grid max-w-[1200px] gap-12 px-5 py-20 md:grid-cols-[1fr_1.6fr] md:gap-20 md:px-8 md:py-28">
          <div>
            <h2 className="display text-[clamp(1.5rem,3.4vw,2.6rem)]">How it works</h2>
            <p className="mt-5 max-w-[34ch] text-dim">
              One loop, four moves. It stops when the code passes or you stop it.
            </p>
          </div>
          <ol className="divide-y divide-line border-y border-line">
            {steps.map((s, i) => (
              <li key={s.title} className="grid grid-cols-[3rem_1fr] gap-4 py-7">
                <span className="display text-2xl text-hazard">{i + 1}</span>
                <div>
                  <h3 className="text-base font-bold uppercase tracking-[0.1em]">{s.title}</h3>
                  <p className="mt-2 max-w-[52ch] text-dim">{s.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ── Capabilities ───────────────────────────────────── */}
      <section id="capabilities" className="mx-auto max-w-[1200px] scroll-mt-4 px-5 py-24 md:px-8 md:py-32">
        <h2 className="display text-[clamp(1.5rem,3.4vw,2.6rem)]">What you get</h2>
        <dl className="mt-12 border-t border-hazard">
          {capabilities.map((c) => (
            <div
              key={c.name}
              className="grid gap-2 border-b border-line py-6 transition-colors hover:bg-ink-2 md:grid-cols-[1fr_1.6fr] md:gap-12 md:px-4"
            >
              <dt className="text-base font-bold uppercase tracking-[0.1em]">{c.name}</dt>
              <dd className="max-w-[56ch] text-dim">{c.body}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* ── Example run ────────────────────────────────────── */}
      <section id="run" className="scroll-mt-4 border-t border-line bg-ink-2">
        <div className="mx-auto grid max-w-[1200px] items-start gap-10 px-5 py-20 md:grid-cols-[1fr_1.5fr] md:gap-16 md:px-8 md:py-28">
          <div>
            <h2 className="display text-[clamp(1.5rem,3.4vw,2.6rem)]">Watch it fail, then not</h2>
            <p className="mt-5 max-w-[34ch] text-dim">
              This is the shape of a real session. The workspace streams every step to you live.
            </p>
            <p className="mt-3 text-[12px] text-dim">
              This one is illustrative.{" "}
              <Link href="/demo" className="text-hazard underline underline-offset-4">
                Watch a real recorded run
              </Link>
              .
            </p>
          </div>
          <div className="frame p-5 text-[13px] leading-7" role="img" aria-label="Example agent log showing a failed run followed by a fix and a passing run">
            <p className="text-dim">objective: parse a CSV and print the average of the price column</p>
            <p className="mt-3 text-paper">[generate_initial_code] Drafted a script using pandas.</p>
            <p className="text-paper">[execute_sandbox_code] Running in container.</p>
            <p className="text-alert">exit 1: ModuleNotFoundError: No module named &apos;pandas&apos;</p>
            <p className="text-paper">[debug_failed_code] Missing dependency. Adding pandas to the package list.</p>
            <p className="text-paper">[execute_sandbox_code] Running in container.</p>
            <p className="text-signal">average price: 24.60</p>
            <p className="text-hazard">exit 0: sandbox output clean. Saved to history.</p>
          </div>
        </div>
      </section>

      {/* ── Closing call ───────────────────────────────────── */}
      <section className="relative overflow-hidden px-5 py-28 text-center md:py-40">
        <div className="tape absolute inset-x-0 top-1/2 h-24 -translate-y-1/2 opacity-90 md:h-32" aria-hidden="true" />
        <div className="relative mx-auto max-w-[760px] bg-ink px-6 py-12 md:px-14">
          <h2 className="display text-[clamp(1.6rem,4.4vw,3.2rem)]">Give it something broken</h2>
          <p className="mx-auto mt-5 max-w-[42ch] text-dim">
            See the agent fail, read its own error and fix the code, then ask for access to run your own.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link href="/demo" className="btn">
              Watch the demo
            </Link>
            <Link href="/auth" className="btn btn-ghost">
              Live workspace
            </Link>
          </div>
        </div>
      </section>

      <footer className="flex flex-col items-start justify-between gap-4 border-t border-line px-5 py-8 md:flex-row md:items-center md:px-8">
        <Wordmark size="text-base" />
        <p className="text-[12px] text-dim">Built with FastAPI, Docker, Postgres and Next.js.</p>
      </footer>
    </main>
  );
}
