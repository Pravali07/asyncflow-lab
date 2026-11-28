const stats = [
  { label: "Total Jobs", value: "1,284", color: "blue" },
  { label: "Waiting", value: "42", color: "yellow" },
  { label: "Active", value: "12", color: "purple" },
  { label: "Completed", value: "1,190", color: "green" },
  { label: "Failed", value: "40", color: "red" },
];

const jobs = [
  {
    id: "job_1001",
    name: "Send order confirmation",
    status: "Completed",
    attempts: 1,
    created: "10:42 AM",
  },
  {
    id: "job_1002",
    name: "Generate invoice",
    status: "Active",
    attempts: 2,
    created: "10:43 AM",
  },
  {
    id: "job_1003",
    name: "Update inventory",
    status: "Waiting",
    attempts: 0,
    created: "10:44 AM",
  },
  {
    id: "job_1004",
    name: "Send shipping notification",
    status: "Failed",
    attempts: 3,
    created: "10:45 AM",
  },
];

export default function Dashboard() {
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
        <button className="primary-button">+ Create job</button>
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
          <span className="sample-label">SAMPLE DATA</span>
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
              {jobs.map((job) => (
                <tr key={job.id}>
                  <td className="job-id">{job.id}</td>
                  <td>{job.name}</td>
                  <td>
                    <span className={`status ${job.status.toLowerCase()}`}>
                      {job.status}
                    </span>
                  </td>
                  <td>{job.attempts}</td>
                  <td>{job.created}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
