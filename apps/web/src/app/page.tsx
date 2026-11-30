"use client";

import { useCallback, useEffect, useState } from "react";

const API_URL = process.env.NEXT_PUBLIC_API_URL;

type Job = {
  id: string;
  name: string;
  data: { to: string; subject: string };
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
  jobId: string;
  timestamp: string;
  event: string;
  message: string;
  level: "info" | "success" | "warning" | "error";
};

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
                  <span className="terminal-job-id">[{event.jobId}]</span>{" "}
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
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState("");
  const [workerEvents, setWorkerEvents] = useState<WorkerEvent[]>([]);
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

        setWorkerEvents((previousEvents) =>
          [...previousEvents, workerEvent].slice(-100),
        );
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
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to, subject }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Failed to create job");
      }

      setTo("");
      setSubject("");
      setModalOpen(false);

      await fetchJobs();

      if (result.id) setSelectedJobId(result.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Job creation failed");
    } finally {
      setCreating(false);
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
