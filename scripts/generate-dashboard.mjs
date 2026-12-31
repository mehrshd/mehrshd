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

async function fetchJSON(url, headers = {}) {
  const response = await fetch(url, { headers });

  if (!response.ok) {
    throw new Error(`Request failed (${response.status}): ${url}`);
  }

  return response.json();
}

function escapeXML(value = "") {
  return String(value).replace(/[<>&'"]/g, (char) => ({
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

function panel(x, y, width, height, title, content) {
  return `
    <g>
      <rect
        x="${x}" y="${y}"
        width="${width}" height="${height}"
        rx="14"
        fill="url(#glass)"
        stroke="#ffffff"
        stroke-opacity=".24"
        stroke-width="1"
      />

      <rect
        x="${x + 1}" y="${y + 1}"
        width="${width - 2}" height="${height - 2}"
        rx="13"
        fill="url(#glass-reflection)"
        opacity=".7"
      />

      <path
        d="M ${x + 18} ${y + 1} H ${x + width - 18}"
        stroke="#ffffff"
        stroke-opacity=".42"
        stroke-width="1"
      />

      <path
        d="M ${x + 2} ${y + 18} V ${y + height - 18}"
        stroke="#ffffff"
        stroke-opacity=".10"
      />

      <text
        x="${x + 20}" y="${y + 27}"
        fill="#c4c4c4"
        font-size="11"
        font-family="monospace"
        letter-spacing="2"
      >${escapeXML(title)}</text>

      ${content}
    </g>
  `;
}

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
    .slice(0, 4);

  // Daily distribution of the public events returned by GitHub.
  const timeline = Array.from({ length: 30 }, (_, index) => {
    const date = new Date(now - (29 - index) * 86400000);
    return {
      date: date.toISOString().slice(0, 10),
      count: 0,
    };
  });

  const timelineMap = new Map(
    timeline.map((day, index) => [day.date, index])
  );

  for (const event of recentEvents) {
    const date = event.created_at.slice(0, 10);
    const index = timelineMap.get(date);

    if (index !== undefined) {
      timeline[index].count += 1;
    }
  }

  return {
    repositories: publicRepositories.length,
    stars,
    commits,
    pullRequests,
    issues,
    recentEventsCount: recentEvents.length,
    timeline,
    recentRepositories,
  };
}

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
      const latestPublished = latestVersion
        ? metadata.time?.[latestVersion]
        : null;

      return {
        name: pkg.name,
        label: pkg.label,
        version: latestVersion || "Unknown",
        license:
          metadata.license ||
          metadata.versions?.[latestVersion]?.license ||
          "Unknown",
        downloads: downloads?.downloads ?? null,
        publishedAt: latestPublished || null,
        url: `https://www.npmjs.com/package/${pkg.name}`,
      };
    })
  );
}

function renderBackground() {
  return `
    <rect width="900" height="900" fill="#08090b"/>

    <g filter="url(#background-blur)">
      <ellipse
        cx="180" cy="160" rx="190" ry="125"
        fill="url(#light-one)"
      />

      <ellipse
        cx="700" cy="380" rx="240" ry="160"
        fill="url(#light-two)"
      />

      <ellipse
        cx="450" cy="760" rx="280" ry="100"
        fill="url(#light-one)"
      />

      <ellipse
        cx="440" cy="80" rx="260" ry="65"
        fill="url(#light-two)"
      />
    </g>

    <rect width="900" height="900" fill="url(#grid)"/>

    <g
      fill="none"
      stroke="#ffffff"
      stroke-opacity=".075"
      stroke-width="1"
    >
      <path d="M 0 180 L 270 0"/>
      <path d="M 620 900 L 900 630"/>
      <path d="M 0 730 L 300 900"/>
      <path d="M 500 0 L 900 400"/>

      <circle cx="760" cy="100" r="90"/>
      <circle cx="760" cy="100" r="125"/>
      <circle cx="120" cy="780" r="75"/>
    </g>

    <path
      d="M 0 0 L 300 0 L 0 260 Z"
      fill="url(#light-sweep)"
      opacity=".35"
    />

    <g fill="#ffffff" opacity=".25">
      <circle cx="45" cy="105" r="1.5"/>
      <circle cx="855" cy="230" r="1.5"/>
      <circle cx="450" cy="850" r="1.5"/>
      <circle cx="830" cy="825" r="1.5"/>
    </g>
  `;
}

function renderNpmPanel(packages) {
  const totalDownloads = packages.reduce(
    (total, pkg) => total + (pkg.downloads ?? 0),
    0
  );

  const columns = packages.map((pkg, index) => {
    const x = index === 0 ? 65 : 475;

    return `
      <text
        x="${x}" y="438"
        fill="#eeeeee"
        font-size="12"
        font-family="monospace"
      >${escapeXML(pkg.label)}</text>

      <text
        x="${x}" y="466"
        fill="#ffffff"
        font-size="23"
        font-family="monospace"
      >v${escapeXML(pkg.version)}</text>

      <text
        x="${x}" y="489"
        fill="#999999"
        font-size="10"
        font-family="monospace"
      >${pkg.downloads === null
        ? "DOWNLOADS UNAVAILABLE"
        : `${formatNumber(pkg.downloads)} DOWNLOADS / MONTH`}</text>

      <text
        x="${x}" y="507"
        fill="#777777"
        font-size="9"
        font-family="monospace"
      >PUBLISHED ${escapeXML(formatDate(pkg.publishedAt))}</text>
    `;
  }).join("");

  return panel(40, 375, 820, 145, "NPM PACKAGE ECOSYSTEM", `
    ${columns}

    <path
      d="M 450 410 V 505"
      stroke="#ffffff"
      stroke-opacity=".12"
    />

    <text
      x="835" y="402"
      fill="#888888"
      font-size="9"
      text-anchor="end"
      font-family="monospace"
    >COMBINED MONTHLY DOWNLOADS: ${formatNumber(totalDownloads)}</text>
  `);
}

function renderTimeline(timeline) {
  const chartX = 65;
  const chartY = 570;
  const chartHeight = 66;
  const barWidth = 14;
  const gap = 11;

  const maxCount = Math.max(
    1,
    ...timeline.map((day) => day.count)
  );

  const bars = timeline.map((day, index) => {
    const height = day.count === 0
      ? 2
      : Math.max(4, (day.count / maxCount) * chartHeight);

    const x = chartX + index * (barWidth + gap);
    const y = chartY + chartHeight - height;

    return `
      <rect
        x="${x}" y="${y}"
        width="${barWidth}" height="${height}"
        rx="2"
        fill="#dce2e9"
        fill-opacity="${day.count === 0 ? ".18" : ".72"}"
      >
        <title>${escapeXML(day.date)}: ${day.count} public events</title>
      </rect>
    `;
  }).join("");

  const totalEvents = timeline.reduce(
    (total, day) => total + day.count,
    0
  );

  const activeDays = timeline.filter(
    (day) => day.count > 0
  ).length;

  return panel(40, 535, 820, 150, "DEVELOPMENT TIMELINE / LAST 30 DAYS", `
    <text
      x="835" y="560"
      fill="#999999"
      font-size="9"
      text-anchor="end"
      font-family="monospace"
    >${totalEvents} OBSERVED EVENTS · ${activeDays} ACTIVE DAYS</text>

    <path
      d="M 65 636 H 835"
      stroke="#ffffff"
      stroke-opacity=".18"
    />

    ${bars}

    <text
      x="65" y="660"
      fill="#888888"
      font-size="9"
      font-family="monospace"
    >${escapeXML(timeline[0]?.date || "")}</text>

    <text
      x="835" y="660"
      fill="#888888"
      font-size="9"
      text-anchor="end"
      font-family="monospace"
    >${escapeXML(timeline.at(-1)?.date || "")}</text>
  `);
}

function renderDashboard(data) {
  const repositoryRows = data.recentRepositories
    .map((repository, index) => {
      const y = 755 + index * 27;

      return `
        <text
          x="65" y="${y}"
          fill="#eeeeee"
          font-size="12"
          font-family="monospace"
        >${escapeXML(repository.name)}</text>

        <text
          x="690" y="${y}"
          fill="#888888"
          font-size="11"
          text-anchor="end"
          font-family="monospace"
        >${escapeXML(repository.language || "—")}</text>

        <text
          x="835" y="${y}"
          fill="#bbbbbb"
          font-size="11"
          text-anchor="end"
          font-family="monospace"
        >${repository.stargazers_count} stars</text>
      `;
    })
    .join("");

  return `
<svg
  xmlns="http://www.w3.org/2000/svg"
  width="900"
  height="900"
  viewBox="0 0 900 900"
  role="img"
  aria-labelledby="dashboard-title dashboard-description"
>
  <title id="dashboard-title">ALOKI Engineering Dashboard</title>

  <desc id="dashboard-description">
    A monochrome smoked-glass engineering dashboard
    showing public GitHub activity, npm package statistics,
    development timeline and recent repositories.
  </desc>

  <defs>
    <linearGradient id="glass" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#ffffff" stop-opacity=".14"/>
      <stop offset="35%" stop-color="#c4cbd4" stop-opacity=".045"/>
      <stop offset="70%" stop-color="#ffffff" stop-opacity=".065"/>
      <stop offset="100%" stop-color="#ffffff" stop-opacity=".11"/>
    </linearGradient>

    <linearGradient id="glass-reflection" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#ffffff" stop-opacity=".14"/>
      <stop offset="30%" stop-color="#ffffff" stop-opacity="0"/>
      <stop offset="65%" stop-color="#ffffff" stop-opacity=".015"/>
      <stop offset="100%" stop-color="#ffffff" stop-opacity=".09"/>
    </linearGradient>

    <radialGradient id="light-one">
      <stop offset="0%" stop-color="#e5e9ef" stop-opacity=".24"/>
      <stop offset="100%" stop-color="#e5e9ef" stop-opacity="0"/>
    </radialGradient>

    <radialGradient id="light-two">
      <stop offset="0%" stop-color="#929eae" stop-opacity=".18"/>
      <stop offset="100%" stop-color="#929eae" stop-opacity="0"/>
    </radialGradient>

    <filter
      id="background-blur"
      x="-50%" y="-50%"
      width="200%" height="200%"
    >
      <feGaussianBlur stdDeviation="25"/>
    </filter>

    <pattern
      id="grid"
      width="35" height="35"
      patternUnits="userSpaceOnUse"
    >
      <path
        d="M 35 0 L 0 0 0 35"
        fill="none"
        stroke="#ffffff"
        stroke-opacity=".045"
        stroke-width=".7"
      />
    </pattern>

    <linearGradient id="light-sweep" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0"/>
      <stop offset="50%" stop-color="#ffffff" stop-opacity=".12"/>
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
    </linearGradient>
  </defs>

  ${renderBackground()}

  <rect
    x="1" y="1"
    width="898" height="898"
    rx="16"
    fill="none"
    stroke="#ffffff"
    stroke-opacity=".16"
  />

  <text
    x="45" y="55"
    fill="#ffffff"
    font-size="22"
    font-family="monospace"
    font-weight="600"
    letter-spacing="3"
  >ALOKI / ENGINEERING</text>

  <text
    x="45" y="80"
    fill="#888888"
    font-size="11"
    font-family="monospace"
    letter-spacing="2"
  >ALWAYS LISTEN · OBSERVE · KEEP INDEPENDENT</text>

  <text
    x="855" y="55"
    text-anchor="end"
    fill="#aaaaaa"
    font-size="10"
    font-family="monospace"
    letter-spacing="1"
  >PUBLIC DATA</text>

  ${panel(40, 110, 390, 110, "PUBLIC REPOSITORIES", `
    <text x="65" y="175" fill="#ffffff" font-size="35" font-family="monospace">${data.repositories}</text>
    <text x="65" y="198" fill="#999999" font-size="11" font-family="monospace">Non-fork repositories</text>
  `)}

  ${panel(450, 110, 410, 110, "TOTAL STARS", `
    <text x="475" y="175" fill="#ffffff" font-size="35" font-family="monospace">${data.stars}</text>
    <text x="475" y="198" fill="#999999" font-size="11" font-family="monospace">Across public repositories</text>
  `)}

  ${panel(40, 240, 820, 115, "PUBLIC ACTIVITY / LAST 30 DAYS", `
    <text x="65" y="305" fill="#ffffff" font-size="30" font-family="monospace">${data.commits}</text>
    <text x="65" y="330" fill="#999999" font-size="10" font-family="monospace">PUSH COMMITS</text>

    <text x="330" y="305" fill="#ffffff" font-size="30" font-family="monospace">${data.pullRequests}</text>
    <text x="330" y="330" fill="#999999" font-size="10" font-family="monospace">PR EVENTS</text>

    <text x="590" y="305" fill="#ffffff" font-size="30" font-family="monospace">${data.issues}</text>
    <text x="590" y="330" fill="#999999" font-size="10" font-family="monospace">ISSUE EVENTS</text>

    <text x="835" y="342" fill="#777777" font-size="8" text-anchor="end" font-family="monospace">BASED ON RECENT PUBLIC EVENTS (MAX 100)</text>
  `)}

  ${renderNpmPanel(data.npmPackages)}

  ${renderTimeline(data.timeline)}

  ${panel(40, 700, 820, 155, "RECENTLY ACTIVE PROJECTS", `
    ${repositoryRows || `
      <text x="65" y="755" fill="#999999" font-size="12" font-family="monospace">
        No public repositories found.
      </text>
    `}
  `)}

  <text
    x="45" y="878"
    fill="#777777"
    font-size="10"
    font-family="monospace"
  >GENERATED ${formatDate(data.generatedAt)}</text>

  <text
    x="855" y="878"
    fill="#777777"
    font-size="10"
    text-anchor="end"
    font-family="monospace"
  >ALOKI / 01</text>

</svg>
`;
}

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
  await fs.writeFile(OUTPUT, svg.trim() + "\n", "utf8");

  console.log("Dashboard generated successfully.");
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
