import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const configPath = path.join(__dirname, 'config.json');
const outDir = path.join(__dirname, 'data');
const outPath = path.join(outDir, 'github.json');

const config = JSON.parse(await fs.readFile(configPath, 'utf8'));
const token = process.env.GITHUB_TOKEN?.trim();

if (!token) {
  console.log('GITHUB_TOKEN is not set — skipping GitHub GraphQL fetch. Cards will render with sample data.');
  process.exit(0);
}

const username = config.username;

const query = `
query($login: String!) {
  user(login: $login) {
    login
    name
    followers { totalCount }
    repositories(ownerAffiliations: OWNER, isFork: false, privacy: PUBLIC, first: 100, orderBy: { field: UPDATED_AT, direction: DESC }) {
      totalCount
      nodes {
        name
        stargazerCount
        languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
          edges {
            size
            node {
              name
              color
            }
          }
        }
      }
    }
    pullRequests { totalCount }
    issues { totalCount }
    contributionsCollection {
      totalCommitContributions
      restrictedContributionsCount
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays {
            date
            contributionCount
            contributionLevel
          }
        }
      }
    }
  }
}
`;

const res = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
    'User-Agent': `${username}-profile-cards`,
  },
  body: JSON.stringify({ query, variables: { login: username } }),
});

if (!res.ok) {
  const errText = await res.text();
  throw new Error(`GitHub GraphQL error ${res.status}: ${errText}`);
}

const json = await res.json();
if (json.errors?.length) {
  throw new Error(`GitHub GraphQL errors: ${JSON.stringify(json.errors)}`);
}

const u = json.data?.user;
if (!u) {
  throw new Error(`GitHub user "${username}" not found.`);
}

let totalStars = 0;
const langMap = new Map();

for (const repo of u.repositories?.nodes || []) {
  totalStars += repo.stargazerCount || 0;
  for (const edge of repo.languages?.edges || []) {
    const name = edge.node?.name;
    if (!name) continue;
    const prev = langMap.get(name) || { name, color: edge.node?.color || '#E1141A', size: 0 };
    prev.size += edge.size || 0;
    langMap.set(name, prev);
  }
}

const languages = Array.from(langMap.values()).sort((a, b) => b.size - a.size);
const calendar = u.contributionsCollection?.contributionCalendar || { totalContributions: 0, weeks: [] };

const payload = {
  fetchedAt: new Date().toISOString(),
  username: u.login,
  stats: {
    commits:
      (u.contributionsCollection?.totalCommitContributions || 0) +
      (u.contributionsCollection?.restrictedContributionsCount || 0),
    prs: u.pullRequests?.totalCount || 0,
    issues: u.issues?.totalCount || 0,
    stars: totalStars,
    repos: u.repositories?.totalCount || 0,
    followers: u.followers?.totalCount || 0,
  },
  languages,
  calendar,
};

await fs.mkdir(outDir, { recursive: true });
await fs.writeFile(outPath, JSON.stringify(payload, null, 2) + '\n', 'utf8');
console.log(`Saved GitHub data for @${u.login} to profile/data/github.json (${calendar.totalContributions} contributions, ${payload.stats.repos} repos, ${languages.length} languages).`);
