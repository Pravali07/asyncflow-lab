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

const emptyGroups: JobGroups = {
  waiting: [],
  active: [],
  completed: [],
  failed: [],
};

function formatDate(timestamp: number) {
  return new Date(timestamp).toLocaleString("en-IN");
}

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
    <button
      className={`job-card ${selected ? "job-card-selected" : ""}`}
      onClick={onClick}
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
    </button>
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
              onClick={() => onSelect(job.id)}
            />
          ))
        )}
      </div>
    </section>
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

  const allJobs = [
    ...groups.waiting,
    ...groups.active,
    ...groups.completed,
    ...groups.failed,
  ];

  const selectedJob = allJobs.find((job) => job.id === selectedJobId);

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

      <main className="dashboard-content">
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

        <section className="flow-section">
          <div className="section-heading">
            <div>
              <div className="eyebrow">LIVE QUEUE ACTIVITY</div>
              <h2>Job processing flow</h2>
              <p>Jobs are grouped by their actual BullMQ state.</p>
            </div>
            <div className="live-label">
              <span />
              Refreshing every 1.5 seconds
            </div>
          </div>

          <div className="flow-columns">
            <JobColumn
              title="Queue"
              subtitle="Waiting for a worker"
              jobs={groups.waiting}
              variant="waiting-column"
              selectedJobId={selectedJobId}
              onSelect={setSelectedJobId}
            />

            <JobColumn
              title="Worker"
              subtitle="Currently processing"
              jobs={groups.active}
              variant="active-column"
              selectedJobId={selectedJobId}
              onSelect={setSelectedJobId}
            />

            <JobColumn
              title="Completed"
              subtitle="Successfully processed"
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
        </section>

        <section className="architecture-section">
          <div className="section-heading">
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
            Component topology is shown here. Live component health and event
            streaming will be connected in the backend reliability milestones.
          </p>
        </section>

        {selectedJob && (
          <section className="details-panel">
            <div className="section-heading">
              <div>
                <div className="eyebrow">JOB INSPECTOR</div>
                <h2>Job #{selectedJob.id}</h2>
                <p>Details retrieved from BullMQ.</p>
              </div>
              <span className={`status-pill ${selectedJob.status}`}>
                {selectedJob.status}
              </span>
            </div>

            <div className="details-grid">
              <Detail label="Job name" value={selectedJob.name} />
              <Detail label="Recipient" value={selectedJob.data?.to ?? "—"} />
              <Detail
                label="Subject"
                value={selectedJob.data?.subject ?? "—"}
              />
              <Detail
                label="Attempts"
                value={String(selectedJob.attemptsMade)}
              />
              <Detail
                label="Created"
                value={new Date(selectedJob.createdAt).toLocaleString("en-IN")}
              />
              <Detail
                label="Processed"
                value={
                  selectedJob.processedAt
                    ? new Date(selectedJob.processedAt).toLocaleString("en-IN")
                    : "Not started"
                }
              />
            </div>

            {selectedJob.failedReason && (
              <div className="failure-reason">
                <strong>Failure reason</strong>
                <p>{selectedJob.failedReason}</p>
              </div>
            )}
          </section>
        )}

        {loading && <p className="loading-message">Loading queue data...</p>}
      </main>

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
