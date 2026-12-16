"use client";

import React, { useState, useEffect, useRef } from "react";
import Editor from "@monaco-editor/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Wordmark from "@/components/Wordmark";
import { getSession, signOut, type SessionUser } from "@/lib/session";

interface TelemetryData {
  input_tokens: number;
  output_tokens: number;
  total_cost_usd: number;
  execution_time_ms: number;
}

interface HistoricalSession {
  id: number;
  task_description: string;
  final_code: string;
  explanation: string;
  metrics: TelemetryData;
  is_resolved: boolean;
  created_at: string;
}

interface AgentUpdatePacket {
  event: "node_update" | "execution_complete";
  node?: string;
  current_code?: string;
  latest_explanation?: string;
  latest_stdout?: string;
  latest_stderr?: string;
  latest_exit_code?: number;
  iteration_count?: number;
  is_resolved?: boolean;
  required_packages?: string[];
  telemetry?: TelemetryData;
}

function Stat({ label, value, tone }: { label: string; value: React.ReactNode; tone?: string }) {
  return (
    <div className="flex h-11 min-w-[96px] flex-col justify-center border border-line bg-ink px-3">
      <span className="text-[10px] font-bold leading-none text-dim">{label}</span>
      <span className={`mt-1 text-[13px] font-bold leading-none ${tone ?? "text-paper"}`}>{value}</span>
    </div>
  );
}

export default function AgentDashboard() {
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  // Gate the workspace: no session means back to the sign-in page
  useEffect(() => {
    const session = getSession();
    if (!session) {
      router.replace("/auth");
      return;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setUser(session);
    setAuthChecked(true);
  }, [router]);

  const handleSignOut = () => {
    signOut();
    router.push("/");
  };

  const [taskDescription, setTaskDescription] = useState("");
  const [isRunning, setIsRunning] = useState(false);
  const [logs, setLogs] = useState<string[]>([]);
  const [currentCode, setCurrentCode] = useState("");
  const [explanation, setExplanation] = useState("");
  const [sandboxOutput, setSandboxOutput] = useState({ stdout: "", stderr: "", exitCode: 0 });
  const [metrics, setMetrics] = useState({ loops: 0, status: "Idle" });
  const [trackedPackages, setTrackedPackages] = useState<string[]>([]);
  
  // Real-time Telemetry State
  const [telemetry, setTelemetry] = useState<TelemetryData>({
    input_tokens: 0,
    output_tokens: 0,
    total_cost_usd: 0.0,
    execution_time_ms: 0
  });

  // Database Sessions State Sidebar Drawer
  const [history, setHistory] = useState<HistoricalSession[]>([]);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  const socketRef = useRef<WebSocket | null>(null);
  const terminalEndRef = useRef<HTMLDivElement | null>(null);

  // ── DYNAMIC BACKEND CONFIGURATION ──
  const rawApiUrl = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8001";
  const cleanHost = rawApiUrl.replace(/^https?:\/\//, "");
  
  const HTTP_BASE_URL = rawApiUrl;
  const WS_BASE_URL = rawApiUrl.startsWith("https") ? `wss://${cleanHost}` : `ws://${cleanHost}`;

  useEffect(() => {
    terminalEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [logs]);

  // Load Neon history sessions list
  const loadHistoryLogs = async () => {
    try {
      const res = await fetch(`${HTTP_BASE_URL}/api/history`);
      const data = await res.json();
      setHistory(data);
    } catch (err) {
      console.error("Failed to load historical session state array:", err);
    }
  };

  useEffect(() => {
    loadHistoryLogs();
  }, []);

  // Delete a historical session from both DB and local UI state
  const deleteHistorySession = async (e: React.MouseEvent, id: number) => {
    e.stopPropagation(); // Stop parent execution row loader from firing
    if (!window.confirm("Are you sure you want to permanently delete this execution log from history?")) {
      return;
    }

    try {
      const res = await fetch(`${HTTP_BASE_URL}/api/history/${id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setHistory((prev) => prev.filter((session) => session.id !== id));
        setLogs((prev) => [...prev, `🗑️ Permanently removed session log #${id} from historical tracking.`]);
      } else {
        console.error("Failed to delete session log from backend API.");
      }
    } catch (err) {
      console.error("Network error deleting session log:", err);
    }
  };

  const selectHistoricalSession = (session: HistoricalSession) => {
    setTaskDescription(session.task_description);
    setCurrentCode(session.final_code || "");
    setExplanation(session.explanation || "");
    setTelemetry(session.metrics);
    setSandboxOutput({ stdout: "Loaded from cloud execution logs.", stderr: "", exitCode: session.is_resolved ? 0 : 1 });
    setMetrics({ loops: 0, status: "Ready" });
    setIsDrawerOpen(false);
    setLogs([`📂 Restored historical session configuration record #${session.id} from Neon cloud database.`]);
  };

  const executeStreamPipeline = (payload: object) => {
    setIsRunning(true);
    const socket = new WebSocket(`${WS_BASE_URL}/ws/agent`);
    socketRef.current = socket;
    let finished = false;

    socket.onopen = () => {
      socket.send(JSON.stringify(payload));
    };

    socket.onmessage = (event) => {
      const data: AgentUpdatePacket & { error?: string } = JSON.parse(event.data);

      // The backend answers bad requests with { error }. Show it and unlock the editor.
      if (data.error) {
        finished = true;
        setLogs((prev) => [...prev, `❌ ${data.error}`]);
        setMetrics((prev) => ({ ...prev, status: "Ready" }));
        setIsRunning(false);
        socket.close();
        return;
      }

      if (data.event === "node_update") {
        setMetrics({
          loops: data.iteration_count || 0,
          status: data.node === "generate_initial_code" ? "Planning" : data.node === "execute_sandbox_code" ? "Running Tests" : "Debugging Errors"
        });

        if (data.telemetry) {
          setTelemetry(data.telemetry);
        }

        if (data.node === "generate_initial_code" || data.node === "debug_failed_code") {
          if (data.current_code) setCurrentCode(data.current_code);
          if (data.latest_explanation) setExplanation(data.latest_explanation);
          setLogs((prev) => [...prev, `🤖 [${data.node}]: ${data.latest_explanation}`]);
        }

        if (data.node === "execute_sandbox_code") {
          setSandboxOutput({
            stdout: data.latest_stdout || "",
            stderr: data.latest_stderr || "",
            exitCode: data.latest_exit_code ?? 0
          });
          if (data.required_packages) setTrackedPackages(data.required_packages);
          
          const logStatus = data.is_resolved 
            ? "🎉 SUCCESS: Sandbox evaluation metrics clean." 
            : `❌ CRASHED: Code exited with runtime error status ${data.latest_exit_code}`;
          setLogs((prev) => [...prev, logStatus]);
        }
      }

      if (data.event === "execution_complete") {
        finished = true;
        setLogs((prev) => [...prev, "🏁 Execution cycle sequence completed. Saved to history."]);
        setMetrics((prev) => ({ ...prev, status: "Ready" }));
        setIsRunning(false);
        loadHistoryLogs(); // Automatically reload list with newest record
        socket.close();
      }
    };

    socket.onerror = () => {
      finished = true;
      setLogs((prev) => [...prev, "❌ Could not reach the backend. Check that it is running, then try again."]);
      setMetrics((prev) => ({ ...prev, status: "Ready" }));
      setIsRunning(false);
    };

    // A closed connection with no result (backend restarted, network drop) must not leave the editor locked
    socket.onclose = () => {
      if (!finished) {
        setLogs((prev) => [...prev, "⚠️ Connection closed before the run finished. You can edit and run again."]);
        setMetrics((prev) => ({ ...prev, status: "Ready" }));
      }
      setIsRunning(false);
    };
  };

  const stopRun = () => {
    socketRef.current?.close();
    setLogs((prev) => [...prev, "⏹️ Run stopped."]);
  };

  const deployAgent = () => {
    if (!taskDescription.trim()) return;

    // Check if we are performing a smart iterative refinement or an absolute clean start
    if (currentCode.trim()) {
      setLogs((prev) => [...prev, "🔄 Initializing intelligent context refinement loop on top of existing code..."]);
      executeStreamPipeline({
        action: "iterative_refinement",
        task_description: taskDescription,
        code: currentCode,
        required_packages: trackedPackages
      });
    } else {
      setLogs(["🔌 Initializing full autonomous graph pipeline from scratch..."]);
      setExplanation("");
      setTrackedPackages([]);
      setTelemetry({ input_tokens: 0, output_tokens: 0, total_cost_usd: 0.0, execution_time_ms: 0 });
      setSandboxOutput({ stdout: "", stderr: "", exitCode: 0 });
      
      executeStreamPipeline({
        action: "initial_task",
        task_description: taskDescription
      });
    }
  };

  const evaluateHumanEdits = () => {
    setLogs((prev) => [...prev, "👤 User action: Intercepting workspace canvas and rerunning sandbox..."]);
    executeStreamPipeline({
      action: "human_intervention",
      task_description: taskDescription || "Manual script override compilation.",
      code: currentCode,
      required_packages: trackedPackages
    });
  };

  const clearWorkspace = () => {
    setTaskDescription("");
    setCurrentCode("");
    setExplanation("");
    setTrackedPackages([]);
    setSandboxOutput({ stdout: "", stderr: "", exitCode: 0 });
    setTelemetry({ input_tokens: 0, output_tokens: 0, total_cost_usd: 0.0, execution_time_ms: 0 });
    setMetrics({ loops: 0, status: "Idle" });
    setLogs(["✨ Workspace canvas cleared. Ready for new coding objective."]);
  };

  if (!authChecked) return null;

  const statusTone = isRunning ? "text-hazard animate-pulse" : "text-signal";

  return (
    <div className="relative min-h-screen overflow-x-hidden">
      <div className="tape-thin" aria-hidden="true" />

      <div className="mx-auto max-w-[1800px] p-4 md:p-6">
        {/* Header */}
        <header className="mb-5 flex flex-col gap-4 border-b border-line pb-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-5">
            <Wordmark size="text-lg" />
            <span className="hidden text-dim md:inline">Workspace</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button onClick={() => setIsDrawerOpen(true)} className="btn btn-ghost !h-11 !py-0 !text-[12px]">
              History ({history.length})
            </button>
            <Stat label="Latency" value={<>{telemetry.execution_time_ms} ms</>} />
            <Stat label="Tokens" value={telemetry.input_tokens + telemetry.output_tokens} />
            <Stat label="Cost" value={`$${telemetry.total_cost_usd.toFixed(4)}`} tone="text-hazard" />
            <Stat label="Status" value={metrics.status} tone={statusTone} />
            <div className="ml-1 flex items-center gap-3 border-l border-line pl-4 text-[12px]">
              <span className="hidden max-w-[16ch] truncate text-dim xl:inline" title={user?.email}>
                {user?.name}
              </span>
              <button onClick={handleSignOut} className="font-bold text-dim underline underline-offset-4 hover:text-hazard">
                Sign out
              </button>
            </div>
          </div>
        </header>

        {/* Prompt */}
        <div className="frame mb-5 p-4">
          <div className="mb-2 flex items-center justify-between">
            <label htmlFor="objective" className="text-[12px] font-bold">
              {currentCode.trim() ? "Refinement instructions" : "What should the code do?"}
            </label>
            {currentCode.trim() && (
              <button
                onClick={clearWorkspace}
                disabled={isRunning}
                className="text-[12px] font-bold text-alert underline underline-offset-4 hover:text-paper disabled:opacity-40"
              >
                Clear and start fresh
              </button>
            )}
          </div>
          <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-end">
            <textarea
              id="objective"
              rows={2}
              className="field flex-1 resize-none"
              placeholder={
                currentCode.trim()
                  ? "Tell the agent how to change or improve the current code..."
                  : "Describe a task and the agent will build and test it..."
              }
              value={taskDescription}
              onChange={(e) => setTaskDescription(e.target.value)}
              disabled={isRunning}
            />
            {isRunning ? (
              <button onClick={stopRun} className="btn btn-ghost h-[52px] whitespace-nowrap">
                Stop
              </button>
            ) : (
              <button onClick={deployAgent} className="btn h-[52px] whitespace-nowrap">
                {currentCode.trim() ? "Refine code" : "Deploy agent"}
              </button>
            )}
          </div>
        </div>

        {/* Workspace */}
        <div className="grid h-auto grid-cols-1 gap-5 lg:h-[calc(100vh-290px)] lg:min-h-[520px] lg:grid-cols-2">
          {/* Left column */}
          <div className="flex h-[640px] flex-col gap-5 overflow-hidden lg:h-full">
            <section className="frame flex h-32 flex-col overflow-hidden p-4">
              <h2 className="mb-2 border-b border-line pb-2 text-[12px] font-bold text-hazard">
                Why the agent chose this
              </h2>
              <p className="overflow-y-auto pr-1 text-dim">
                {explanation || "Nothing yet. Describe a task above and the reasoning will show up here."}
              </p>
            </section>

            <section className="frame flex flex-1 flex-col overflow-hidden">
              <div className="flex items-center justify-between border-b border-line bg-ink px-4 py-2">
                <div className="flex items-center gap-3">
                  <span className="text-[12px] text-dim">workspace_output.py</span>
                  <span className="border border-hazard/40 px-1.5 text-[10px] font-bold text-hazard">Editable</span>
                </div>
                <button
                  onClick={evaluateHumanEdits}
                  disabled={isRunning || !currentCode}
                  className="btn btn-ghost !px-3 !py-1.5 !text-[11px]"
                >
                  {isRunning ? "Running..." : "Run in sandbox"}
                </button>
              </div>
              <div className="flex-1 bg-ink p-2">
                <Editor
                  height="100%"
                  defaultLanguage="python"
                  language="python"
                  theme="vs-dark"
                  value={currentCode}
                  onChange={(val) => setCurrentCode(val || "")}
                  options={{
                    readOnly: isRunning,
                    minimap: { enabled: false },
                    fontSize: 14,
                    fontFamily: "var(--font-mono), ui-monospace, monospace",
                    lineNumbers: "on",
                    scrollBeyondLastLine: false,
                    automaticLayout: true,
                    padding: { top: 8 },
                  }}
                />
              </div>
            </section>
          </div>

          {/* Right column */}
          <div className="flex h-[640px] flex-col gap-5 overflow-hidden lg:h-full">
            <section className="frame flex flex-1 flex-col overflow-hidden p-4 text-[13px]">
              <h2 className="mb-2 border-b border-line pb-2 text-[12px] font-bold text-hazard">Pipeline log</h2>
              <div className="flex-1 space-y-1.5 overflow-y-auto pr-1 text-paper" role="log" aria-live="polite">
                {logs.length === 0 && <p className="text-dim">Waiting for a task.</p>}
                {logs.map((log, index) => (
                  <div key={index} className="whitespace-pre-wrap leading-relaxed">
                    {log}
                  </div>
                ))}
                <div ref={terminalEndRef} />
              </div>
            </section>

            <section className="frame flex flex-1 flex-col overflow-hidden p-4 text-[13px]">
              <h2 className="mb-2 border-b border-line pb-2 text-[12px] font-bold text-hazard">
                Sandbox output
              </h2>
              <div className="flex-1 space-y-3 overflow-y-auto border border-line bg-ink p-3">
                <div>
                  <span className="font-bold text-signal">stdout</span>
                  <pre className="mt-1 whitespace-pre-wrap pl-2 text-paper">{sandboxOutput.stdout || "None"}</pre>
                </div>
                <div className="border-t border-line pt-3">
                  <span className="font-bold text-alert">stderr</span>
                  <pre className="mt-1 whitespace-pre-wrap pl-2 text-alert/90">{sandboxOutput.stderr || "None"}</pre>
                </div>
              </div>
            </section>
          </div>
        </div>

        <p className="mt-6 text-[12px] text-dim">
          <Link href="/" className="underline underline-offset-4 hover:text-hazard">
            Home
          </Link>
        </p>
      </div>

      {/* History drawer */}
      {isDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-ink/70">
          <div className="fixed inset-0" onClick={() => setIsDrawerOpen(false)} aria-hidden="true" />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Execution history"
            className="relative z-10 flex h-screen w-full max-w-md flex-col border-l border-hazard bg-ink-2 p-6"
          >
            <div className="mb-4 flex items-start justify-between border-b border-line pb-4">
              <div>
                <h2 className="display text-lg">History</h2>
                <p className="mt-1 text-[12px] text-dim">Saved to your Postgres database</p>
              </div>
              <button onClick={() => setIsDrawerOpen(false)} className="btn btn-ghost !px-3 !py-1.5 !text-[11px]">
                Close
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto pr-1">
              {history.length === 0 ? (
                <p className="mt-10 text-center text-dim">No sessions yet. Run a task and it will appear here.</p>
              ) : (
                history.map((session) => (
                  <div
                    key={session.id}
                    onClick={() => selectHistoricalSession(session)}
                    className="group relative cursor-pointer border border-line bg-ink p-3 transition-colors hover:border-hazard"
                  >
                    <div className="mb-2 flex items-start justify-between gap-2 pr-7">
                      <span
                        className={`px-2 py-0.5 text-[10px] font-bold ${
                          session.is_resolved ? "bg-hazard text-ink" : "border border-alert text-alert"
                        }`}
                      >
                        {session.is_resolved ? "Passed" : "Failed"}
                      </span>
                      <span className="text-[11px] text-dim">{new Date(session.created_at).toLocaleDateString()}</span>
                    </div>

                    <button
                      onClick={(e) => deleteHistorySession(e, session.id)}
                      className="absolute right-2.5 top-2.5 p-1 text-dim opacity-0 transition-opacity hover:text-alert focus-visible:opacity-100 group-hover:opacity-100"
                      title="Delete this session"
                      aria-label={`Delete session ${session.id}`}
                    >
                      <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.5">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>

                    <p className="line-clamp-2 pr-4 text-[13px] font-bold group-hover:text-hazard">
                      {session.task_description}
                    </p>
                    <div className="mt-2 flex justify-between border-t border-line pt-2 text-[11px] text-dim">
                      <span>
                        Cost <span className="text-hazard">${session.metrics.total_cost_usd.toFixed(4)}</span>
                      </span>
                      <span>
                        Tokens <span className="text-signal">{session.metrics.input_tokens + session.metrics.output_tokens}</span>
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
