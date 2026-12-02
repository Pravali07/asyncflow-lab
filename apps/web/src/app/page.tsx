"use client";
import { useCallback, useEffect, useState, useRef } from "react";

const API_URL = process.env.NEXT_PUBLIC_API_URL;

type Job = {
  id: string;
  name: string;
  data: { to: string; subject: string; textBody: string };
  status: string;
  attemptsMade: number;
  createdAt: number;
  processedAt?: number;
  finishedAt?: number;
  failedReason?: string;
};

type JobGroups = {
  waiting: Job[];
  active: Job[];
  completed: Job[];
  failed: Job[];
};

type WorkerEvent = {
  id: string;
  jobId?: string;
  timestamp: string;
  event: string;
  message: string;
  level: "info" | "success" | "warning" | "error";
};

type IdempotencyEvent = WorkerEvent & {
  key?: string;
  fingerprint?: string;
  stage?: "received" | "fingerprint" | "redis" | "bullmq" | "response";
  outcome?: "success" | "duplicate" | "conflict" | "processing" | "error";
};

const idempotencyStages = [
  {
    id: "received",
    label: "Request received",
    detail: "Express receives the HTTP request",
    icon: "⇢",
  },
  {
    id: "fingerprint",
    label: "Fingerprint",
    detail: "SHA-256 request fingerprint calculated",
    icon: "⌁",
  },
  {
    id: "redis",
    label: "Redis check",
    detail: "Atomic idempotency reservation",
    icon: "▤",
  },
  {
    id: "bullmq",
    label: "BullMQ",
    detail: "Create or retrieve the original job",
    icon: "▦",
  },
  {
    id: "response",
    label: "Response",
    detail: "Return the result to the client",
    icon: "✓",
  },
] as const;

function IdempotencyVisualizer({
  events,
  connected,
}: {
  events: IdempotencyEvent[];
  connected: boolean;
}) {
  const [displayedEvent, setDisplayedEvent] = useState<
    IdempotencyEvent | undefined
  >(events[0]);

  const [eventQueue, setEventQueue] = useState<IdempotencyEvent[]>([]);

  const seenEventIds = useRef(new Set(events.map((event) => event.id)));

  // Add incoming backend events to the playback queue.
  useEffect(() => {
    const newEvents = [...events]
      .reverse()
      .filter((event) => !seenEventIds.current.has(event.id));

    if (newEvents.length === 0) return;

    newEvents.forEach((event) => seenEventIds.current.add(event.id));

    setEventQueue((previous) => [...previous, ...newEvents]);
  }, [events]);

  // Display one event every 800 milliseconds.
  useEffect(() => {
    if (eventQueue.length === 0) return;

    const timer = window.setTimeout(() => {
      setDisplayedEvent(eventQueue[0]);
      setEventQueue((previous) => previous.slice(1));
    }, 800);

    return () => window.clearTimeout(timer);
  }, [eventQueue]);

  const latest = displayedEvent;
  const activeStage = latest?.stage ?? latest?.event?.split(".")[1] ?? "";
  const stageIndex = idempotencyStages.findIndex(
    (stage) => stage.id === activeStage,
  );
  const outcome = latest?.outcome;
  const isConflict =
    outcome === "conflict" || Boolean(latest?.event.includes("mismatch"));
  const isDuplicate =
    outcome === "duplicate" || Boolean(latest?.event.includes("duplicate"));
  const terminal =
    outcome === "success" ||
    outcome === "duplicate" ||
    outcome === "conflict" ||
    outcome === "error";

  useEffect(() => {
    if (!latest || eventQueue.length > 0) return;

    const isFinished =
      latest.stage === "response" &&
      ["success", "duplicate", "conflict", "error"].includes(
        latest.outcome ?? "",
      );

    if (!isFinished) return;

    const timer = window.setTimeout(() => {
      setDisplayedEvent(undefined);
    }, 5000);

    return () => window.clearTimeout(timer);
  }, [latest, eventQueue]);

  return (
    <section className="idempotency-lab">
      <style jsx>{`
        .idempotency-lab {
          margin: 28px 0;
          padding: 26px;
          border: 1px solid rgba(148, 163, 184, 0.22);
          border-radius: 22px;
          background: linear-gradient(135deg, #0f172a, #172b49);
          color: #e5eefb;
          overflow: hidden;
        }
        .idem-heading {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          gap: 16px;
          margin-bottom: 22px;
        }
        .idem-heading h2 {
          margin: 5px 0 6px;
          font-size: 22px;
          color: #f8fafc;
        }
        .idem-heading p {
          margin: 0;
          color: #9fb0c7;
          font-size: 13px;
        }
        .idem-live {
          display: flex;
          align-items: center;
          gap: 8px;
          color: #a7f3d0;
          font-size: 12px;
          white-space: nowrap;
        }
        .idem-live i {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: #34d399;
          box-shadow: 0 0 0 5px rgba(52, 211, 153, 0.12);
          animation: idemPulse 1.5s infinite;
        }
        .idem-flow {
          display: grid;
          grid-template-columns: repeat(5, minmax(0, 1fr));
          gap: 12px;
          align-items: stretch;
        }
        .idem-node {
          position: relative;
          min-height: 142px;
          padding: 16px 12px;
          border: 1px solid rgba(148, 163, 184, 0.2);
          border-radius: 15px;
          background: rgba(30, 41, 59, 0.72);
          transition: all 0.35s ease;
        }
        .idem-node.active {
          border-color: #60a5fa;
          background: rgba(30, 64, 115, 0.48);
          box-shadow: 0 0 28px rgba(59, 130, 246, 0.2);
          transform: translateY(-4px);
        }
        .idem-node.done {
          border-color: rgba(52, 211, 153, 0.55);
          background: rgba(6, 78, 59, 0.28);
        }
        .idem-node.failed {
          border-color: rgba(248, 113, 113, 0.7);
          background: rgba(127, 29, 29, 0.25);
        }
        .idem-icon {
          display: grid;
          place-items: center;
          width: 36px;
          height: 36px;
          border-radius: 11px;
          background: rgba(148, 163, 184, 0.12);
          font-size: 20px;
          margin-bottom: 13px;
        }
        .idem-node.active .idem-icon {
          background: rgba(96, 165, 250, 0.2);
          animation: idemGlow 1.3s infinite alternate;
        }
        .idem-node strong {
          display: block;
          font-size: 13px;
          color: #f8fafc;
          margin-bottom: 5px;
        }
        .idem-node small {
          display: block;
          color: #9fb0c7;
          font-size: 11px;
          line-height: 1.45;
        }
        .idem-node-status {
          display: block;
          margin-top: 12px;
          font-size: 10px;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: #94a3b8;
        }
        .idem-node.done .idem-node-status {
          color: #6ee7b7;
        }
        .idem-node.failed .idem-node-status {
          color: #fca5a5;
        }
        .idem-packet {
          position: absolute;
          z-index: 2;
          top: 50%;
          right: -17px;
          width: 22px;
          height: 22px;
          border-radius: 50%;
          background: #60a5fa;
          box-shadow: 0 0 18px #60a5fa;
          transform: translateY(-50%);
          animation: idemTravel 1.1s ease-in-out infinite;
        }
        .idem-meta {
          display: grid;
          grid-template-columns: 1.2fr 1fr 1fr;
          gap: 12px;
          margin-top: 18px;
        }
        .idem-meta-card {
          padding: 13px 15px;
          border-radius: 12px;
          background: rgba(15, 23, 42, 0.72);
          border: 1px solid rgba(148, 163, 184, 0.14);
          min-width: 0;
        }
        .idem-meta-card span {
          display: block;
          color: #94a3b8;
          font-size: 10px;
          text-transform: uppercase;
          letter-spacing: 0.08em;
          margin-bottom: 7px;
        }
        .idem-meta-card strong {
          display: block;
          color: #e2e8f0;
          font-size: 12px;
          overflow-wrap: anywhere;
          font-family: ui-monospace, monospace;
          font-weight: 500;
        }
        .idem-result {
          margin-top: 16px;
          padding: 13px 15px;
          border-radius: 12px;
          background: rgba(148, 163, 184, 0.09);
          border: 1px solid rgba(148, 163, 184, 0.16);
          color: #cbd5e1;
          font-size: 13px;
        }
        .idem-result.success {
          border-color: rgba(52, 211, 153, 0.4);
          color: #a7f3d0;
          background: rgba(6, 78, 59, 0.22);
        }
        .idem-result.conflict {
          border-color: rgba(248, 113, 113, 0.45);
          color: #fecaca;
          background: rgba(127, 29, 29, 0.2);
        }
        .idem-result.duplicate {
          border-color: rgba(251, 191, 36, 0.4);
          color: #fde68a;
          background: rgba(120, 53, 15, 0.2);
        }
        .idem-empty {
          margin-top: 18px;
          padding: 15px;
          border: 1px dashed rgba(148, 163, 184, 0.3);
          border-radius: 12px;
          color: #94a3b8;
          font-size: 12px;
          text-align: center;
        }
        @keyframes idemPulse {
          50% {
            opacity: 0.45;
          }
        }
        @keyframes idemGlow {
          to {
            box-shadow: 0 0 20px rgba(96, 165, 250, 0.45);
          }
        }
        @keyframes idemTravel {
          0%,
          100% {
            transform: translate(0, -50%) scale(0.8);
            opacity: 0.5;
          }
          50% {
            transform: translate(5px, -50%) scale(1.15);
            opacity: 1;
          }
        }
        @media (max-width: 900px) {
          .idem-flow {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
          .idem-packet {
            display: none;
          }
          .idem-meta {
            grid-template-columns: 1fr;
          }
        }
        @media (max-width: 560px) {
          .idempotency-lab {
            padding: 18px;
          }
          .idem-flow {
            grid-template-columns: 1fr;
          }
          .idem-heading {
            flex-direction: column;
          }
        }
      `}</style>
      <div className="idem-heading">
        <div>
          <div className="eyebrow">REQUEST RELIABILITY · LIVE TRACE</div>
          <h2>Idempotency execution</h2>
          <p>
            Watch the request move through Express, Redis and BullMQ as backend
            events arrive.
          </p>
        </div>
        <div className="idem-live">
          <i />
          {connected ? "SSE connected" : "Reconnecting to event stream"}
        </div>
      </div>
      <div className="idem-flow">
        {idempotencyStages.map((stage, index) => {
          const done = stageIndex > index || (terminal && stageIndex === index);
          const active = stageIndex === index && !terminal;
          const failed =
            isConflict && (stage.id === "redis" || stage.id === "response");
          return (
            <div
              className={`idem-node ${done ? "done" : ""} ${active ? "active" : ""} ${failed ? "failed" : ""}`}
              key={stage.id}
            >
              {active && <span className="idem-packet" />}
              <div className="idem-icon">{stage.icon}</div>
              <strong>{stage.label}</strong>
              <small>{stage.detail}</small>
              <span className="idem-node-status">
                {failed
                  ? "Conflict"
                  : done
                    ? "Completed"
                    : active
                      ? "In progress"
                      : "Waiting"}
              </span>
            </div>
          );
        })}
      </div>
      {latest ? (
        <>
          <div className="idem-meta">
            <div className="idem-meta-card">
              <span>Idempotency key</span>
              <strong>{latest.key ?? "Not included in event"}</strong>
            </div>
            <div className="idem-meta-card">
              <span>Request fingerprint</span>
              <strong>
                {latest.fingerprint ?? "Awaiting fingerprint event"}
              </strong>
            </div>
            <div className="idem-meta-card">
              <span>Job ID</span>
              <strong>{latest.jobId ?? "Not created / not supplied"}</strong>
            </div>
          </div>
          <div
            className={`idem-result ${isConflict ? "conflict" : isDuplicate ? "duplicate" : terminal ? "success" : ""}`}
          >
            <strong>
              {isConflict
                ? "Payload conflict"
                : isDuplicate
                  ? "Duplicate request detected"
                  : terminal
                    ? "Request processing finished"
                    : "Live check"}
              :
            </strong>{" "}
            {latest.message}
          </div>
        </>
      ) : (
        <div className="idem-empty">
          Waiting for backend idempotency events. The visualizer will animate
          only when the API emits real execution events.
        </div>
      )}
    </section>
  );
}

const emptyGroups: JobGroups = {
  waiting: [],
  active: [],
  completed: [],
  failed: [],
};

function JobCard({
  job,
  selected,
  onClick,
}: {
  job: Job;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <div className={`job-card-wrapper ${selected ? "expanded" : ""}`}>
      <button
        className={`job-card ${selected ? "job-card-selected" : ""}`}
        onClick={onClick}
        aria-expanded={selected}
      >
        <div className="job-card-top">
          <span className="job-id">#{job.id}</span>
          <span className={`status-pill ${job.status}`}>{job.status}</span>
        </div>
        <h4>{job.name}</h4>
        <p className="job-recipient">{job.data?.to ?? "No recipient"}</p>
        <div className="job-card-bottom">
          <span>Attempt {job.attemptsMade}</span>
          <span>{new Date(job.createdAt).toLocaleTimeString()}</span>
        </div>
        {job.status === "active" && (
          <div className="processing-indicator">
            <span />
            Worker is processing
          </div>
        )}
        {job.failedReason && <p className="job-failure">{job.failedReason}</p>}
        <div className="expand-indicator">
          {selected ? "− Hide details" : "+ View details"}
        </div>
      </button>
      {selected && (
        <div className="job-expanded-details">
          <div className="expanded-detail">
            <span>Job ID</span>
            <strong>#{job.id}</strong>
          </div>
          <div className="expanded-detail">
            <span>Recipient</span>
            <strong>{job.data?.to ?? "—"}</strong>
          </div>
          <div className="expanded-detail">
            <span>Subject</span>
            <strong>{job.data?.subject ?? "—"}</strong>
          </div>
          <div className="expanded-detail">
            <span>Attempts made</span>
            <strong>{job.attemptsMade}</strong>
          </div>
          <div className="expanded-detail">
            <span>Created at</span>
            <strong>{new Date(job.createdAt).toLocaleString("en-IN")}</strong>
          </div>
          <div className="expanded-detail">
            <span>Processed at</span>
            <strong>
              {job.processedAt
                ? new Date(job.processedAt).toLocaleString("en-IN")
                : "Not started"}
            </strong>
          </div>
          {job.failedReason && (
            <div className="expanded-failure">
              <span>Failure reason</span>
              <strong>{job.failedReason}</strong>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function JobColumn({
  title,
  subtitle,
  jobs,
  variant,
  selectedJobId,
  onSelect,
}: {
  title: string;
  subtitle: string;
  jobs: Job[];
  variant: string;
  selectedJobId: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <section className={`job-column ${variant}`}>
      <div className="column-header">
        <div className="column-title">
          <span className="column-indicator" />
          <div>
            <h3>{title}</h3>
            <p>{subtitle}</p>
          </div>
        </div>
        <span className="column-count">{jobs.length}</span>
      </div>
      <div className="column-jobs">
        {jobs.length === 0 ? (
          <div className="empty-column">
            <span>◇</span>
            <p>No jobs here</p>
          </div>
        ) : (
          jobs.map((job) => (
            <JobCard
              key={job.id}
              job={job}
              selected={selectedJobId === job.id}
              onClick={() => onSelect(selectedJobId === job.id ? "" : job.id)}
            />
          ))
        )}
      </div>
    </section>
  );
}

function WorkerTerminal({
  events,
  connected,
}: {
  events: WorkerEvent[];
  connected: boolean;
}) {
  return (
    <section className="terminal-section">
      <div className="panel-heading terminal-panel-heading">
        <div>
          <div className="eyebrow">WORKER OBSERVABILITY</div>
          <h2>Live Worker Terminal</h2>
          <p>Real-time events from the processing pipeline.</p>
        </div>
        <div className={`connection ${connected ? "connected" : ""}`}>
          <span />
          {connected ? "Live" : "Connecting"}
        </div>
      </div>
      <div className="terminal-window">
        <div className="terminal-header">
          <div className="terminal-dots">
            <span />
            <span />
            <span />
          </div>
          <span>asyncflow-worker</span>
          <span className="terminal-header-label">SSE STREAM</span>
        </div>
        <div className="terminal-body">
          {events.length === 0 ? (
            <div className="terminal-empty">
              <span className="terminal-cursor">▍</span>
              <p>Waiting for worker events...</p>
              <small>Events will appear here as jobs are processed.</small>
            </div>
          ) : (
            events.map((event) => (
              <div className="terminal-line" key={event.id}>
                <span className="terminal-time">
                  {new Date(event.timestamp).toLocaleTimeString()}
                </span>
                <span className={`terminal-level ${event.level}`}>
                  {event.level.toUpperCase()}
                </span>
                <span className="terminal-message">
                  <span className="terminal-job-id">
                    [{event.jobId ?? "system"}]
                  </span>{" "}
                  {event.message}
                </span>
              </div>
            ))
          )}
        </div>
        <div className="terminal-footer">
          <span className="terminal-footer-dot" />
          {connected
            ? "Listening for queue events"
            : "Reconnecting to event stream"}
          <span className="terminal-event-count">{events.length} events</span>
        </div>
      </div>
    </section>
  );
}

function Metric({
  label,
  value,
  color,
}: {
  label: string;
  value: number;
  color: string;
}) {
  return (
    <article className="metric-card">
      <span>{label}</span>
      <strong className={`metric-${color}`}>{value}</strong>
    </article>
  );
}

function ArchitectureNode({
  icon,
  title,
  subtitle,
}: {
  icon: string;
  title: string;
  subtitle: string;
}) {
  return (
    <div className="architecture-node">
      <span>{icon}</span>
      <strong>{title}</strong>
      <small>{subtitle}</small>
    </div>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="detail-item">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}
export default function Dashboard() {
  const [groups, setGroups] = useState<JobGroups>(emptyGroups);
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [to, setTo] = useState("");
  const [subject, setSubject] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    crypto.randomUUID(),
  );
  const [textBody, setTextBody] = useState("Please add email body text here.");
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState("");
  const [workerEvents, setWorkerEvents] = useState<WorkerEvent[]>([]);
  const [idempotencyEvents, setIdempotencyEvents] = useState<
    IdempotencyEvent[]
  >([]);
  const [eventsConnected, setEventsConnected] = useState(false);

  const fetchJobs = useCallback(async () => {
    try {
      const response = await fetch(`${API_URL}/jobs`, {
        cache: "no-store",
      });

      if (!response.ok) throw new Error("Unable to retrieve jobs");

      const data: JobGroups = await response.json();

      setGroups(data);
      setConnected(true);
      setError("");
    } catch {
      setConnected(false);
      setError(
        "Unable to connect to the API. Check that the backend is running.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchJobs();

    const interval = setInterval(fetchJobs, 1500);
    return () => clearInterval(interval);
  }, [fetchJobs]);

  useEffect(() => {
    const eventSource = new EventSource(`${API_URL}/events`);

    eventSource.onopen = () => {
      setEventsConnected(true);
    };

    eventSource.onmessage = (event) => {
      try {
        const workerEvent: WorkerEvent = JSON.parse(event.data);

        if (workerEvent.event === "connected") return;
        if (!workerEvent.id) return;

        if (workerEvent.event.startsWith("idempotency.")) {
          setIdempotencyEvents((previousEvents) =>
            [workerEvent as IdempotencyEvent, ...previousEvents].slice(0, 30),
          );
        } else {
          setWorkerEvents((previousEvents) =>
            [...previousEvents, workerEvent].slice(-100),
          );
        }
      } catch {
        console.error("Unable to parse worker event:", event.data);
      }
    };

    eventSource.onerror = () => {
      setEventsConnected(false);
    };

    return () => {
      eventSource.close();
      setEventsConnected(false);
    };
  }, []);

  async function handleCreateJob(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setCreating(true);
    setError("");

    try {
      const response = await fetch(`${API_URL}/jobs/email`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
        },
        body: JSON.stringify({ to, subject, textBody }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Failed to create job");
      }

      setTo("");
      setSubject("");
      setTextBody("");
      setIdempotencyKey(crypto.randomUUID());
      setModalOpen(false);

      await fetchJobs();

      if (result.id) setSelectedJobId(result.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Job creation failed");
    } finally {
      setCreating(false);
      setModalOpen(false);
    }
  }

  const total =
    groups.waiting.length +
    groups.active.length +
    groups.completed.length +
    groups.failed.length;

  return (
    <main className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon">A</div>
          <div>
            <h1>
              AsyncFlow <span>Lab</span>
            </h1>
            <p>Background job observability</p>
          </div>
        </div>

        <div className="topbar-actions">
          <div className={`connection ${connected ? "connected" : ""}`}>
            <span />
            {connected ? "API Connected" : "Disconnected"}
          </div>

          <button
            className="button button-primary"
            onClick={() => setModalOpen(true)}
          >
            + Create job
          </button>
        </div>
      </header>

      <div className="dashboard-content">
        <section className="welcome-section">
          <div>
            <div className="eyebrow">QUEUE MONITORING</div>
            <h2>Background jobs</h2>
            <p>Watch your jobs move through the processing infrastructure.</p>
          </div>

          <button className="button button-secondary" onClick={fetchJobs}>
            ↻ Refresh
          </button>
        </section>

        {error && <div className="error-banner">{error}</div>}

        <section className="metrics-grid">
          <Metric label="Total retrieved" value={total} color="blue" />
          <Metric
            label="Waiting"
            value={groups.waiting.length}
            color="orange"
          />
          <Metric
            label="Processing"
            value={groups.active.length}
            color="purple"
          />
          <Metric
            label="Completed"
            value={groups.completed.length}
            color="green"
          />
          <Metric label="Failed" value={groups.failed.length} color="red" />
        </section>

        <IdempotencyVisualizer
          events={idempotencyEvents}
          connected={eventsConnected}
        />

        {/* Side-by-side monitoring panels */}
        <section className="monitor-grid">
          <section className="flow-section">
            <div className="panel-heading">
              <div>
                <div className="eyebrow">LIVE QUEUE ACTIVITY</div>
                <h2>Job processing flow</h2>
                <p>Jobs grouped by their actual BullMQ state.</p>
              </div>

              <div className="live-label">
                <span />
                Live
              </div>
            </div>

            <div className="flow-columns">
              <JobColumn
                title="Queue"
                subtitle="Waiting"
                jobs={groups.waiting}
                variant="waiting-column"
                selectedJobId={selectedJobId}
                onSelect={setSelectedJobId}
              />

              <JobColumn
                title="Worker"
                subtitle="Processing"
                jobs={groups.active}
                variant="active-column"
                selectedJobId={selectedJobId}
                onSelect={setSelectedJobId}
              />

              <JobColumn
                title="Completed"
                subtitle="Successful"
                jobs={groups.completed}
                variant="completed-column"
                selectedJobId={selectedJobId}
                onSelect={setSelectedJobId}
              />

              <JobColumn
                title="Failed"
                subtitle="Requires attention"
                jobs={groups.failed}
                variant="failed-column"
                selectedJobId={selectedJobId}
                onSelect={setSelectedJobId}
              />
            </div>

            <div className="flow-panel-footer">
              <span className="footer-indicator" />
              Queue state refreshes every 1.5 seconds
            </div>
          </section>

          <WorkerTerminal events={workerEvents} connected={eventsConnected} />
        </section>

        {loading && <p className="loading-message">Loading queue data...</p>}

        <section className="architecture-section">
          <div className="panel-heading">
            <div>
              <div className="eyebrow">INFRASTRUCTURE</div>
              <h2>System architecture</h2>
              <p>How the application components work together.</p>
            </div>
          </div>

          <div className="architecture-flow">
            <ArchitectureNode icon="◫" title="Next.js" subtitle="Dashboard" />

            <div className="architecture-connector">
              <span>HTTP / SSE</span> →
            </div>

            <ArchitectureNode
              icon="⌘"
              title="Express API"
              subtitle="Producer"
            />

            <div className="architecture-connector">
              <span>BullMQ</span> →
            </div>

            <ArchitectureNode icon="▤" title="Redis" subtitle="Queue storage" />

            <div className="architecture-connector">
              <span>BullMQ</span> →
            </div>

            <ArchitectureNode icon="⚙" title="Worker" subtitle="Consumer" />
          </div>

          <p className="architecture-note">
            Next.js communicates with the API, while BullMQ coordinates
            background processing through Redis.
          </p>
        </section>
      </div>

      {modalOpen && (
        <div className="modal-backdrop">
          <form className="create-modal" onSubmit={handleCreateJob}>
            <div className="modal-heading">
              <div>
                <div className="eyebrow">NEW JOB</div>
                <h2>Create email job</h2>
                <p>Submit a new job to the Redis queue.</p>
              </div>

              <button
                type="button"
                className="close-button"
                onClick={() => setModalOpen(false)}
              >
                ×
              </button>
            </div>

            <label>Email address</label>
            <input
              type="email"
              required
              value={to}
              onChange={(e) => setTo(e.target.value)}
              placeholder="user@example.com"
            />

            <label>Subject</label>
            <input
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Welcome to AsyncFlow"
            />

            <label>Email body</label>
            <textarea
              required
              value={textBody}
              onChange={(e) => setTextBody(e.target.value)}
              placeholder="Enter email body text"
            />

            <label>Idempotency key</label>
            <input
              type="text"
              value={idempotencyKey}
              onChange={(e) => setIdempotencyKey(e.target.value)}
              placeholder="Enter idempotency key"
            />

            <div className="modal-actions">
              <button
                type="button"
                className="button button-secondary"
                onClick={() => setModalOpen(false)}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="button button-primary"
                disabled={creating}
              >
                {creating ? "Submitting..." : "Add to queue"}
              </button>
            </div>
          </form>
        </div>
      )}

      <footer className="footer">
        AsyncFlow Lab · Built with BullMQ, Redis and Node.js
      </footer>
    </main>
  );
}
