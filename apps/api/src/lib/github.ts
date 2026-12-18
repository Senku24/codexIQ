/**
 * Parse and normalize public GitHub repository URLs.
 * Accepts: https://github.com/owner/repo, git@github.com:owner/repo.git, owner/repo
 */
export function parseGithubUrl(input: string): {
  owner: string;
  repo: string;
  cloneUrl: string;
  name: string;
  githubUrl: string;
} {
  const trimmed = input.trim().replace(/\/$/, "");

  let owner: string;
  let repo: string;

  const httpsMatch = trimmed.match(
    /^(?:https?:\/\/)?(?:www\.)?github\.com\/([^/]+)\/([^/]+?)(?:\.git)?$/i,
  );
  const sshMatch = trimmed.match(
    /^git@github\.com:([^/]+)\/([^/]+?)(?:\.git)?$/i,
  );
  const shortMatch = trimmed.match(/^([^/\s]+)\/([^/\s]+)$/);

  if (httpsMatch) {
    owner = httpsMatch[1];
    repo = httpsMatch[2].replace(/\.git$/, "");
  } else if (sshMatch) {
    owner = sshMatch[1];
    repo = sshMatch[2].replace(/\.git$/, "");
  } else if (shortMatch && !trimmed.includes("://")) {
    owner = shortMatch[1];
    repo = shortMatch[2].replace(/\.git$/, "");
  } else {
    throw new Error(
      "Invalid GitHub URL. Use https://github.com/owner/repo or owner/repo",
    );
  }

  if (
    !/^[a-z0-9][a-z0-9-]{0,38}$/i.test(owner) ||
    !/^[a-z0-9_.-]{1,100}$/i.test(repo) ||
    repo === "." ||
    repo === ".."
  ) {
    throw new Error("Could not parse owner/repo from URL");
  }

  return {
    owner,
    repo,
    name: repo,
    cloneUrl: `https://github.com/${owner}/${repo}.git`,
    githubUrl: `https://github.com/${owner}/${repo}`,
  };
}
