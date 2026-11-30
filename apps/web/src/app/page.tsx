"use client";
import { useEffect, useState } from "react";

export default function Dashboard() {
  const [selectedStatus, setSelectedStatus] = useState("All");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [jobList, setJobList] = useState([]);
  const [to, setTo] = useState("");
  const [subject, setSubject] = useState("");

  useEffect(() => {
    async function fetchJobs() {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/jobs`);

      const data = await response.json();
      setJobList(data);
    }

    fetchJobs();
  }, []);

  async function handleCreateJob() {
    if (!to.trim() || !subject.trim()) return;

    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/jobs/email`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ to, subject }),
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Failed to create job");
      }

      // Fetch the latest jobs from the backend
      const jobsResponse = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL}/jobs`,
      );

      if (!jobsResponse.ok) {
        throw new Error("Failed to refresh jobs");
      }

      const jobs = await jobsResponse.json();

      setJobList(jobs);
      setSelectedStatus("All");
      setTo("");
      setSubject("");
      setIsModalOpen(false);
    } catch (error) {
      console.error("Failed to create job:", error);
    }
  }

  const stats = [
    { label: "Total Jobs", value: jobList.length, color: "blue" },
    {
      label: "Waiting",
      value: jobList.filter((job) => job.status === "waiting").length,
      color: "yellow",
    },
    {
      label: "Active",
      value: jobList.filter((job) => job.status === "active").length,
      color: "purple",
    },
    {
      label: "Completed",
      value: jobList.filter((job) => job.status === "completed").length,
      color: "green",
    },
    {
      label: "Failed",
      value: jobList.filter((job) => job.status === "failed").length,
      color: "red",
    },
  ];

  const filteredJobs =
    selectedStatus === "All"
      ? jobList
      : jobList.filter(
          (job) => job.status.toLowerCase() === selectedStatus.toLowerCase(),
        );
  return (
    <main className="dashboard">
      <header className="topbar">
        <div>
          <h1>
            AsyncFlow <span>Lab</span>
          </h1>
          <p>Background job monitoring</p>
        </div>
        <div className="connection">
          <span className="live-dot" />
          System overview
        </div>
      </header>

      <section className="intro">
        <div>
          <h2>Dashboard</h2>
          <p>Monitor and manage your background jobs.</p>
        </div>
        <button className="primary-button" onClick={() => setIsModalOpen(true)}>
          + Create job
        </button>
      </section>

      <section className="stats">
        {stats.map((stat) => (
          <article className="stat-card" key={stat.label}>
            <p>{stat.label}</p>
            <h3 className={stat.color}>{stat.value}</h3>
          </article>
        ))}
      </section>

      <section className="jobs-section">
        <div className="section-heading">
          <div>
            <h2>Recent jobs</h2>
            <p>Latest background processing activity</p>
          </div>
        </div>

        <div className="filters">
          {["All", "Waiting", "Active", "Completed", "Failed"].map((status) => (
            <button
              key={status}
              className={`filter-button ${
                selectedStatus === status ? "selected" : ""
              }`}
              onClick={() => setSelectedStatus(status)}
            >
              {status}
            </button>
          ))}
        </div>

        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Job ID</th>
                <th>Job name</th>
                <th>Status</th>
                <th>Attempts</th>
                <th>Created</th>
              </tr>
            </thead>
            <tbody>
              {filteredJobs.map((job) => (
                <tr key={job.id}>
                  <td className="job-id">{job.id}</td>
                  <td>{job.name}</td>
                  <td>
                    <span className={`status ${job.status.toLowerCase()}`}>
                      {job.status}
                    </span>
                  </td>
                  <td>{job.attemptsMade}</td>
                  <td>{new Date(job.createdAt).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {isModalOpen && (
        <div className="modal-overlay">
          <div className="modal">
            <div className="modal-header">
              <div>
                <h2>Create job</h2>
                <p>Add a new background job to the queue.</p>
              </div>

              <button
                className="close-button"
                onClick={() => setIsModalOpen(false)}
              >
                ×
              </button>
            </div>

            <form
              onSubmit={(event) => {
                event.preventDefault();
                handleCreateJob();
              }}
            >
              <label>Email address</label>
              <input
                type="email"
                value={to}
                onChange={(event) => setTo(event.target.value)}
                placeholder="e.g. user@example.com"
                required
              />

              <label>Subject</label>
              <input
                value={subject}
                onChange={(event) => setSubject(event.target.value)}
                placeholder="e.g. Welcome to AsyncFlow"
                required
              />

              <div className="modal-actions">
                <button
                  type="button"
                  className="cancel-button"
                  onClick={() => setIsModalOpen(false)}
                >
                  Cancel
                </button>

                <button type="submit" className="primary-button">
                  Create job
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
