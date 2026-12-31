import fs from "node:fs/promises";

const USER = "mehrshd";
const OUTPUT = "assets/aloki-engineering-dashboard.svg";

const GITHUB_API = "https://api.github.com";

const GITHUB_HEADERS = {
  Accept: "application/vnd.github+json",
  "User-Agent": "ALOKI-Engineering-Dashboard",
  ...(process.env.GITHUB_TOKEN && {
    Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
  }),
};

const NPM_PACKAGES = [
  {
    name: "messenger-kit",
    label: "MESSENGER KIT",
  },
  {
    name: "@micro-bots/core",
    label: "MICRO-BOTS / CORE",
  },
];

const COLORS = {
  background: "#000000",
  primary: "#eeeeee",
  secondary: "#999999",
  muted: "#666666",
  divider: "#292929",
};

async function fetchJSON(url, headers = {}) {
  const response = await fetch(url, { headers });

  if (!response.ok) {
    throw new Error(
      `Request failed (${response.status}): ${url}`
    );
  }

  return response.json();
}

function escapeXML(value = "") {
  return String(value ?? "").replace(/[<>&'"]/g, (char) => ({
    "<": "&lt;",
    ">": "&gt;",
    "&": "&amp;",
    "'": "&apos;",
    '"': "&quot;",
  })[char]);
}

function formatDate(date) {
  if (!date) return "Unknown";

  const parsed = new Date(date);

  if (!Number.isFinite(parsed.getTime())) {
    return "Unknown";
  }

  return parsed.toISOString().slice(0, 10);
}

function formatNumber(value) {
  return new Intl.NumberFormat("en-US").format(value || 0);
}

function truncate(value, maxLength = 32) {
  const text = String(value || "");

  return text.length > maxLength
    ? `${text.slice(0, maxLength - 1)}…`
    : text;
}

/* ---------------------------------- */
/* GitHub data                         */
/* ---------------------------------- */

async function getGitHubData() {
  const [repositories, events] = await Promise.all([
    fetchJSON(
      `${GITHUB_API}/users/${USER}/repos?per_page=100&sort=updated`,
      GITHUB_HEADERS
    ),
    fetchJSON(
      `${GITHUB_API}/users/${USER}/events/public?per_page=100`,
      GITHUB_HEADERS
    ),
  ]);

  if (!Array.isArray(repositories) || !Array.isArray(events)) {
    throw new Error("Unexpected GitHub API response.");
  }

  const publicRepositories = repositories.filter(
    (repository) => !repository.fork
  );

  const now = Date.now();
  const thirtyDays = 30 * 24 * 60 * 60 * 1000;

  const recentEvents = events.filter((event) => {
    const eventTime = new Date(event.created_at).getTime();

    return (
      Number.isFinite(eventTime) &&
      now - eventTime >= 0 &&
      now - eventTime <= thirtyDays
    );
  });

  const commits = recentEvents
    .filter((event) => event.type === "PushEvent")
    .reduce(
      (total, event) =>
        total + (event.payload?.commits?.length || 0),
      0
    );

  const pullRequests = recentEvents.filter(
    (event) => event.type === "PullRequestEvent"
  ).length;

  const issues = recentEvents.filter(
    (event) => event.type === "IssuesEvent"
  ).length;

  const stars = publicRepositories.reduce(
    (total, repository) =>
      total + (repository.stargazers_count || 0),
    0
  );

  const recentRepositories = [...publicRepositories]
    .sort(
      (a, b) =>
        new Date(b.pushed_at || 0) -
        new Date(a.pushed_at || 0)
    )
    .slice(0, 3);

  return {
    repositories: publicRepositories.length,
    stars,
    commits,
    pullRequests,
    issues,
    recentEventsCount: recentEvents.length,
    recentRepositories,
  };
}

/* ---------------------------------- */
/* npm data                            */
/* ---------------------------------- */

async function getNpmPackageData() {
  return Promise.all(
    NPM_PACKAGES.map(async (pkg) => {
      const encodedName = encodeURIComponent(pkg.name)
        .replace("%2F", "%2f");

      const [metadata, downloads] = await Promise.all([
        fetchJSON(
          `https://registry.npmjs.org/${encodedName}`
        ),
        fetchJSON(
          `https://api.npmjs.org/downloads/point/last-month/${encodedName}`
        ).catch(() => null),
      ]);

      const latestVersion = metadata["dist-tags"]?.latest;

      return {
        name: pkg.name,
        label: pkg.label,
        version: latestVersion || "Unknown",
        downloads: downloads?.downloads ?? null,
        url: `https://www.npmjs.com/package/${pkg.name}`,
      };
    })
  );
}

/* ---------------------------------- */
/* SVG rendering                       */
/* ---------------------------------- */

function renderMetric(x, label, value, detail) {
  return `
    <g>
      <text
        x="${x}"
        y="124"
        fill="${COLORS.secondary}"
        font-size="10"
        font-family="monospace"
        letter-spacing="1.2"
      >${escapeXML(label)}</text>

      <text
        x="${x}"
        y="169"
        fill="${COLORS.primary}"
        font-size="34"
        font-family="monospace"
        font-weight="500"
      >${escapeXML(value)}</text>

      <text
        x="${x}"
        y="190"
        fill="${COLORS.muted}"
        font-size="9"
        font-family="monospace"
      >${escapeXML(detail)}</text>
    </g>
  `;
}

function renderNpmSection(packages) {
  const totalDownloads = packages.reduce(
    (total, pkg) => total + (pkg.downloads ?? 0),
    0
  );

  const rows = packages.map((pkg, index) => {
    const y = 306 + index * 38;

    return `
      <g>
        <text
          x="48"
          y="${y}"
          fill="${COLORS.primary}"
          font-size="12"
          font-family="monospace"
        >${escapeXML(pkg.label)}</text>

        <text
          x="450"
          y="${y}"
          fill="${COLORS.secondary}"
          font-size="11"
          font-family="monospace"
        >v${escapeXML(pkg.version)}</text>

        <text
          x="850"
          y="${y}"
          fill="${COLORS.secondary}"
          font-size="10"
          text-anchor="end"
          font-family="monospace"
        >${pkg.downloads === null
          ? "DOWNLOADS N/A"
          : `${formatNumber(pkg.downloads)} DOWNLOADS / MONTH`}</text>
      </g>
    `;
  }).join(`
    <path
      d="M 48 322 H 850"
      stroke="${COLORS.divider}"
      stroke-width="1"
    />
  `);

  return `
    <text
      x="48"
      y="263"
      fill="${COLORS.primary}"
      font-size="12"
      font-family="monospace"
      letter-spacing="1.5"
    >NPM PACKAGES</text>

    <text
      x="850"
      y="263"
      fill="${COLORS.secondary}"
      font-size="10"
      text-anchor="end"
      font-family="monospace"
    >${formatNumber(totalDownloads)} TOTAL DOWNLOADS / MONTH</text>

    <path
      d="M 48 278 H 850"
      stroke="${COLORS.divider}"
      stroke-width="1"
    />

    ${rows}
  `;
}

function renderRecentProjects(repositories) {
  const rows = repositories.map((repository, index) => {
    const y = 432 + index * 28;

    return `
      <g>
        <text
          x="48"
          y="${y}"
          fill="${COLORS.primary}"
          font-size="12"
          font-family="monospace"
        >${escapeXML(truncate(repository.name, 42))}</text>

        <text
          x="680"
          y="${y}"
          fill="${COLORS.muted}"
          font-size="10"
          text-anchor="end"
          font-family="monospace"
        >${escapeXML(truncate(repository.language || "—", 16))}</text>

        <text
          x="850"
          y="${y}"
          fill="${COLORS.secondary}"
          font-size="10"
          text-anchor="end"
          font-family="monospace"
        >${formatNumber(repository.stargazers_count || 0)} STARS</text>
      </g>
    `;
  }).join("");

  return `
    <text
      x="48"
      y="395"
      fill="${COLORS.primary}"
      font-size="12"
      font-family="monospace"
      letter-spacing="1.5"
    >RECENT PROJECTS</text>

    <path
      d="M 48 412 H 850"
      stroke="${COLORS.divider}"
      stroke-width="1"
    />

    ${rows || `
      <text
        x="48"
        y="440"
        fill="${COLORS.muted}"
        font-size="11"
        font-family="monospace"
      >No public repositories found.</text>
    `}
  `;
}

function renderDashboard(data) {
  const totalDownloads = data.npmPackages.reduce(
    (total, pkg) => total + (pkg.downloads ?? 0),
    0
  );

  return `
<svg
  xmlns="http://www.w3.org/2000/svg"
  width="900"
  height="550"
  viewBox="0 0 900 550"
  role="img"
  aria-labelledby="dashboard-title dashboard-description"
>
  <title id="dashboard-title">ALOKI Engineering Dashboard</title>

  <desc id="dashboard-description">
    Minimal black engineering dashboard displaying GitHub statistics,
    npm package metrics and recently active repositories.
  </desc>

  <rect
    width="900"
    height="550"
    fill="${COLORS.background}"
  />

  <!-- Header -->

  <text
    x="48"
    y="49"
    fill="${COLORS.primary}"
    font-size="22"
    font-family="monospace"
    font-weight="600"
    letter-spacing="2"
  >ALOKI / ENGINEERING</text>

  <text
    x="48"
    y="72"
    fill="${COLORS.muted}"
    font-size="10"
    font-family="monospace"
    letter-spacing="1"
  >ALWAYS LISTEN · OBSERVE · KEEP INDEPENDENT</text>

  <text
    x="850"
    y="49"
    fill="${COLORS.secondary}"
    font-size="10"
    text-anchor="end"
    font-family="monospace"
  >PUBLIC DATA</text>

  <path
    d="M 48 91 H 850"
    stroke="${COLORS.divider}"
    stroke-width="1"
  />

  <!-- Main metrics -->

  ${renderMetric(
    48,
    "PUBLIC REPOSITORIES",
    formatNumber(data.repositories),
    "NON-FORK REPOSITORIES"
  )}

  ${renderMetric(
    262,
    "TOTAL STARS",
    formatNumber(data.stars),
    "ACROSS PUBLIC REPOSITORIES"
  )}

  ${renderMetric(
    476,
    "PUSH COMMITS",
    formatNumber(data.commits),
    "LAST 30 DAYS"
  )}

  ${renderMetric(
    690,
    "NPM DOWNLOADS",
    formatNumber(totalDownloads),
    "LAST MONTH"
  )}

  <path
    d="M 238 108 V 195 M 452 108 V 195 M 666 108 V 195"
    stroke="${COLORS.divider}"
    stroke-width="1"
  />

  <!-- Activity summary -->

  <text
    x="48"
    y="222"
    fill="${COLORS.secondary}"
    font-size="10"
    font-family="monospace"
  >LAST 30 DAYS</text>

  <text
    x="180"
    y="222"
    fill="${COLORS.muted}"
    font-size="10"
    font-family="monospace"
  >${formatNumber(data.recentEventsCount)} OBSERVED EVENTS</text>

  <text
    x="440"
    y="222"
    fill="${COLORS.muted}"
    font-size="10"
    font-family="monospace"
  >${formatNumber(data.pullRequests)} PULL REQUESTS</text>

  <text
    x="670"
    y="222"
    fill="${COLORS.muted}"
    font-size="10"
    font-family="monospace"
  >${formatNumber(data.issues)} ISSUES</text>

  <path
    d="M 48 240 H 850"
    stroke="${COLORS.divider}"
    stroke-width="1"
  />

  <!-- npm packages -->

  ${renderNpmSection(data.npmPackages)}

  <path
    d="M 48 374 H 850"
    stroke="${COLORS.divider}"
    stroke-width="1"
  />

  <!-- Recent projects -->

  ${renderRecentProjects(data.recentRepositories)}

  <!-- Footer -->

  <path
    d="M 48 510 H 850"
    stroke="${COLORS.divider}"
    stroke-width="1"
  />

  <text
    x="48"
    y="531"
    fill="${COLORS.muted}"
    font-size="9"
    font-family="monospace"
  >GENERATED ${formatDate(data.generatedAt)}</text>

  <text
    x="850"
    y="531"
    fill="${COLORS.muted}"
    font-size="9"
    text-anchor="end"
    font-family="monospace"
  >ALOKI / 01</text>
</svg>
`;
}

/* ---------------------------------- */
/* Main                                */
/* ---------------------------------- */

async function main() {
  console.log("Fetching GitHub data...");
  const github = await getGitHubData();

  console.log("Fetching npm package data...");
  const npmPackages = await getNpmPackageData();

  const data = {
    ...github,
    npmPackages,
    generatedAt: new Date().toISOString(),
  };

  const svg = renderDashboard(data);

  await fs.mkdir("assets", { recursive: true });

  await fs.writeFile(
    OUTPUT,
    svg.trim() + "\n",
    "utf8"
  );

  console.log("\nDashboard generated successfully.");
  console.log(`Output: ${OUTPUT}`);

  console.log("\nNPM packages:");

  for (const pkg of npmPackages) {
    console.log(
      `${pkg.name}: v${pkg.version} | ${pkg.downloads ?? "N/A"} downloads/month`
    );
  }

  console.log(
    `\nObserved public events: ${data.recentEventsCount}`
  );
}

main().catch((error) => {
  console.error("Dashboard generation failed:", error);
  process.exitCode = 1;
});
