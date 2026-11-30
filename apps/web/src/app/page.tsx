"use client";
import { useEffect, useState } from "react";

export default function Dashboard() {
  const [selectedStatus, setSelectedStatus] = useState("All");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [jobList, setJobList] = useState([]);
  const [jobType, setJobType] = useState("send_email");
  const [orderId, setOrderId] = useState("");

  useEffect(() => {
    async function fetchJobs() {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/jobs`);

      const data = await response.json();
      setJobList(data);
    }

    fetchJobs();
  }, []);

  function handleCreateJob() {
    if (!orderId.trim()) return;

    const newJob = {
      id: `job_${Date.now()}`,
      name:
        jobType === "send_email"
          ? "Send order confirmation"
          : "Generate invoice",
      status: "Waiting",
      attempts: 0,
      created: "Just now",
    };

    setJobList((previousJobs) => [newJob, ...previousJobs]);
    setSelectedStatus("All");
    setOrderId("");
    setIsModalOpen(false);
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
              <label>Job type</label>

              <select
                value={jobType}
                onChange={(event) => setJobType(event.target.value)}
              >
                <option value="send_email">Send order confirmation</option>
                <option value="generate_invoice">Generate invoice</option>
              </select>

              <label>Order ID</label>

              <input
                value={orderId}
                onChange={(event) => setOrderId(event.target.value)}
                placeholder="e.g. ORD-1005"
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
