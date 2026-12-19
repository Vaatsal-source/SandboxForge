"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Wordmark from "@/components/Wordmark";
import run from "@/data/demo-run.json";

/**
 * Replays a real session that was recorded from the live backend.
 * Nothing here talks to a server or runs code, so it is safe to expose publicly.
 */

type Telemetry = { input_tokens: number; output_tokens: number; total_cost_usd: number; execution_time_ms: number };
type RecordedEvent = {
  t: number;
  node?: string;
  event?: string;
  current_code?: string;
  latest_explanation?: string;
  latest_stdout?: string;
  latest_stderr?: string;
  latest_exit_code?: number;
  is_resolved?: boolean;
  telemetry?: Telemetry;
};

const events = run.events as RecordedEvent[];
const steps = events.filter((e) => e.node); // node updates; the final "complete" event just ends the run

type LogLine = { text: string; tone: "plain" | "error" | "ok" | "done" };

/** Everything visible on screen after `upTo` recorded steps have been applied. */
function stateAt(upTo: number) {
  let code = "";
  let attempt = 0;
  let explanation = "";
  let stdout = "";
  let stderr = "";
  let tokens = 0;
  let cost = 0;
  let status = "Waiting";
  let passed = false;
  const log: LogLine[] = [];

  for (const e of steps.slice(0, upTo)) {
    if (e.telemetry) {
      tokens = e.telemetry.input_tokens + e.telemetry.output_tokens;
      cost = e.telemetry.total_cost_usd;
    }
    if (e.node === "generate_initial_code" || e.node === "debug_failed_code") {
      code = e.current_code ?? code;
      attempt += 1;
      explanation = e.latest_explanation ?? explanation;
      status = e.node === "generate_initial_code" ? "Writing code" : "Fixing the error";
      log.push({ text: `[${e.node}] ${e.latest_explanation ?? ""}`, tone: "plain" });
    }
    if (e.node === "execute_sandbox_code") {
      stdout = e.latest_stdout ?? "";
      stderr = e.latest_stderr ?? "";
      if (e.is_resolved) {
        passed = true;
        status = "Passed";
        log.push({ text: "[execute_sandbox_code] exit 0: sandbox output clean.", tone: "ok" });
      } else {
        const lastErr = (e.latest_stderr ?? "").trim().split("\n").pop() ?? "";
        status = "Running tests";
        log.push({ text: `[execute_sandbox_code] exit ${e.latest_exit_code}: ${lastErr}`, tone: "error" });
      }
    }
  }
  if (upTo === 0) status = "Waiting";
  if (upTo > 0 && upTo < steps.length && steps[upTo - 1].node === "execute_sandbox_code" && !passed) status = "Debugging errors";
  if (upTo > 0 && upTo < steps.length && steps[upTo - 1].node !== "execute_sandbox_code") status = "Running tests";
  if (passed) log.push({ text: "Execution finished. In the live app this session is saved to history.", tone: "done" });

  const elapsedMs = upTo > 0 ? steps[upTo - 1].t : 0;
  return { code, attempt, explanation, stdout, stderr, tokens, cost, status, passed, log, elapsedMs };
}

const toneClass: Record<LogLine["tone"], string> = {
  plain: "text-paper",
  error: "text-alert",
  ok: "text-signal",
  done: "text-hazard",
};

export default function DemoPage() {
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [ready, setReady] = useState(false);
  const outputRef = useRef<HTMLDivElement | null>(null);

  // Autoplay once, unless the visitor prefers reduced motion. Then they step through manually.
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setReady(true);
    if (!reduce) setPlaying(true);
  }, []);

  useEffect(() => {
    if (!playing) return;
    if (step >= steps.length) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPlaying(false);
      return;
    }
    // Recorded gaps are uneven (0.5 s to 3 s), so smooth them into something readable
    const gap = step === 0 ? steps[0].t : steps[step].t - steps[step - 1].t;
    const wait = Math.min(Math.max(gap, 1100), 2400) / speed;
    const id = setTimeout(() => setStep((s) => s + 1), step === 0 ? 900 / speed : wait);
    return () => clearTimeout(id);
  }, [playing, step, speed]);

  const view = useMemo(() => stateAt(step), [step]);

  // Like a terminal, keep the newest output (the actual result) in view
  useEffect(() => {
    const el = outputRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [view.stdout, view.stderr]);
  const finished = step >= steps.length;

  const restart = useCallback(() => {
    setStep(0);
    setPlaying(true);
  }, []);

  const lines = view.code ? view.code.replace(/\n$/, "").split("\n") : [];

  return (
    <div className="min-h-screen">
      <div className="tape-thin" aria-hidden="true" />
      <div className="mx-auto max-w-[1500px] p-4 md:p-6">
        <header className="mb-5 flex flex-col gap-4 border-b border-line pb-5 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-5">
            <Wordmark size="text-lg" />
            <span className="text-dim">Recorded demo</span>
          </div>
          <nav aria-label="Demo" className="flex flex-wrap items-center gap-3 text-[12px] font-bold">
            <Link href="/" className="text-dim underline underline-offset-4 hover:text-hazard">
              Home
            </Link>
            <Link href="/auth" className="btn btn-ghost !px-4 !py-2.5 !text-[12px]">
              Open live workspace
            </Link>
          </nav>
        </header>

        <p className="frame mb-5 p-4 text-[13px] leading-relaxed">
          <strong className="text-hazard">This is a real session, replayed.</strong> It was recorded from the live
          backend on {run.recordedAt} using {run.model}. Nothing on this page runs code. Running your own tasks needs
          an access login, because the live workspace executes code on a server.
        </p>

        {/* Prompt */}
        <div className="frame mb-5 p-4">
          <p className="mb-2 text-[12px] font-bold">What should the code do?</p>
          <p className="border border-line bg-ink p-3">{run.task}</p>
        </div>

        {/* Controls + status */}
        <div className="mb-5 flex flex-wrap items-center gap-2">
          {finished ? (
            <button onClick={restart} className="btn !py-2.5 !text-[12px]">
              Replay
            </button>
          ) : (
            <button onClick={() => setPlaying((p) => !p)} className="btn !py-2.5 !text-[12px]" aria-pressed={playing}>
              {playing ? "Pause" : step === 0 ? "Play" : "Resume"}
            </button>
          )}
          <button
            onClick={() => {
              setPlaying(false);
              setStep((s) => Math.min(s + 1, steps.length));
            }}
            disabled={finished}
            className="btn btn-ghost !py-2.5 !text-[12px]"
          >
            Next step
          </button>
          <label className="ml-1 flex items-center gap-2 text-[12px] text-dim">
            Speed
            <select
              value={speed}
              onChange={(e) => setSpeed(Number(e.target.value))}
              className="field !w-auto !py-2 !text-[12px]"
            >
              <option value={1}>1x</option>
              <option value={2}>2x</option>
              <option value={0.5}>0.5x</option>
            </select>
          </label>
          <div className="ml-auto flex flex-wrap gap-2" aria-live="polite">
            <Stat label="Step" value={`${step} of ${steps.length}`} />
            <Stat label="Tokens" value={view.tokens} />
            <Stat label="Cost" value={`$${view.cost.toFixed(5)}`} tone="text-hazard" />
            <Stat label="Elapsed" value={`${(view.elapsedMs / 1000).toFixed(1)} s`} />
            <Stat
              label="Status"
              value={view.status}
              tone={view.passed ? "text-signal" : playing ? "text-hazard animate-pulse" : "text-paper"}
            />
          </div>
        </div>

        <div className="mb-4 h-1 bg-line" role="progressbar" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={step} aria-label="Replay progress">
          <div className="h-full bg-hazard transition-[width] duration-500" style={{ width: `${(step / steps.length) * 100}%` }} />
        </div>

        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Left: reasoning + code */}
          <div className="flex flex-col gap-5">
            <section className="frame min-h-28 p-4">
              <h2 className="mb-2 border-b border-line pb-2 text-[12px] font-bold text-hazard">Why the agent chose this</h2>
              <p className="text-dim">{view.explanation || (ready ? "Waiting for the first step." : "")}</p>
            </section>

            <section className="frame flex flex-col overflow-hidden">
              <div className="flex items-center justify-between border-b border-line bg-ink px-4 py-2">
                <div className="flex items-center gap-3">
                  <span className="text-[12px] text-dim">workspace_output.py</span>
                  {view.attempt > 0 && (
                    <span className="border border-hazard/40 px-1.5 text-[10px] font-bold text-hazard">
                      Version {view.attempt}
                    </span>
                  )}
                </div>
                <span className="text-[11px] text-dim">Read-only recording</span>
              </div>
              <pre className="min-h-[300px] flex-1 overflow-auto bg-ink p-4 text-[13px] leading-6" aria-label="Generated code">
                {lines.length === 0 ? (
                  <span className="text-dim">No code yet.</span>
                ) : (
                  lines.map((line, i) => (
                    <div key={`${view.attempt}-${i}`} className="flex gap-4">
                      <span className="w-6 shrink-0 select-none text-right text-dim">{i + 1}</span>
                      <span className="whitespace-pre-wrap break-all">{line || " "}</span>
                    </div>
                  ))
                )}
              </pre>
            </section>
          </div>

          {/* Right: log + sandbox output */}
          <div className="flex flex-col gap-5">
            <section className="frame min-h-56 p-4 text-[13px]">
              <h2 className="mb-2 border-b border-line pb-2 text-[12px] font-bold text-hazard">Pipeline log</h2>
              <div className="space-y-2" role="log" aria-live="polite">
                {view.log.length === 0 && <p className="text-dim">Nothing yet. Press Play.</p>}
                {view.log.map((l, i) => (
                  <p key={i} className={`whitespace-pre-wrap leading-relaxed ${toneClass[l.tone]}`}>
                    {l.text}
                  </p>
                ))}
              </div>
            </section>

            <section className="frame p-4 text-[13px]">
              <h2 className="mb-2 border-b border-line pb-2 text-[12px] font-bold text-hazard">Sandbox output</h2>
              <div ref={outputRef} className="max-h-[320px] space-y-3 overflow-auto border border-line bg-ink p-3">
                <div>
                  <span className="font-bold text-signal">stdout</span>
                  <pre className="mt-1 whitespace-pre-wrap pl-2">{view.stdout || "None"}</pre>
                </div>
                <div className="border-t border-line pt-3">
                  <span className="font-bold text-alert">stderr</span>
                  <pre className="mt-1 whitespace-pre-wrap pl-2 text-alert/90">{view.stderr || "None"}</pre>
                </div>
              </div>
            </section>
          </div>
        </div>

        {finished && (
          <section className="frame mt-6 p-5">
            <h2 className="display text-[clamp(1.1rem,2.4vw,1.6rem)]">What happened</h2>
            <p className="mt-3 max-w-[70ch] text-dim">
              The first script imported a library the sandbox did not have, so it crashed. The agent read the error,
              rewrote the code to use only the standard library, ran it again, and it passed. That took{" "}
              {(steps[steps.length - 1].t / 1000).toFixed(1)} seconds and about ${view.cost.toFixed(4)} in model usage.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <button onClick={restart} className="btn btn-ghost !text-[12px]">
                Replay
              </button>
              <a
                href="https://github.com/Vaatsal-source/SandboxForge"
                className="btn !text-[12px]"
                target="_blank"
                rel="noreferrer"
              >
                View the code on GitHub
              </a>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: React.ReactNode; tone?: string }) {
  return (
    <div className="flex h-11 min-w-[88px] flex-col justify-center border border-line bg-ink px-3">
      <span className="text-[10px] font-bold leading-none text-dim">{label}</span>
      <span className={`mt-1 text-[13px] font-bold leading-none ${tone ?? "text-paper"}`}>{value}</span>
    </div>
  );
}
