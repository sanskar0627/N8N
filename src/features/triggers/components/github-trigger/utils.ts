import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { asRecord } from "@/features/executions/lib/record";

export const verifyGithubSignature = (
  body: Uint8Array,
  header: string | null,
  secret: string,
) => {
  const match = header?.match(/^sha256=([0-9a-f]{64})$/i);
  const expected = createHmac("sha256", secret || "unset")
    .update(body)
    .digest();
  const provided = match ? Buffer.from(match[1], "hex") : Buffer.alloc(32);
  const isEqual = timingSafeEqual(provided, expected);
  return Boolean(match) && Boolean(secret) && isEqual;
};

export const parseGithubBody = (
  body: Uint8Array,
  contentType: string | null,
): Record<string, unknown> | null => {
  const text = new TextDecoder().decode(body);
  const json = /^application\/x-www-form-urlencoded/i.test(contentType ?? "")
    ? new URLSearchParams(text).get("payload")
    : text;
  try {
    const value = JSON.parse(json ?? "");
    return value && typeof value === "object" && !Array.isArray(value)
      ? value
      : null;
  } catch {
    return null;
  }
};

export const getGithubEventId = (
  workflowId: string,
  nodeId: string,
  delivery: string | null,
  body: Uint8Array,
) => {
  const id =
    delivery?.slice(0, 200) ?? createHash("sha256").update(body).digest("hex");
  return `github-${createHash("sha256")
    .update(JSON.stringify([workflowId, nodeId, id]))
    .digest("hex")}`;
};

const text = (value: unknown) =>
  typeof value === "string" || typeof value === "number" ? String(value) : "";

const firstLine = (value: string) => value.split("\n", 1)[0].trim();

const describeEvent = (event: string, payload: Record<string, unknown>) => {
  const repo = asRecord(payload.repository);
  const issue = asRecord(payload.issue);
  const pullRequest = asRecord(payload.pull_request);
  const comment = asRecord(payload.comment);
  const pullRequestBranch = text(asRecord(pullRequest.head).ref);

  switch (event) {
    case "push": {
      const branch = text(payload.ref).replace(/^refs\/(heads|tags)\//, "");
      const message = text(asRecord(payload.head_commit).message);
      const fallback = `${payload.deleted ? "Deleted" : "Updated"} ${branch}`;
      return {
        title: firstLine(message) || fallback,
        message: message || fallback,
        url: text(payload.compare),
        branch,
      };
    }
    case "pull_request":
      return {
        title: text(pullRequest.title),
        message: text(pullRequest.body),
        url: text(pullRequest.html_url),
        branch: pullRequestBranch,
        number: text(pullRequest.number),
      };
    case "issues":
      return {
        title: text(issue.title),
        message: text(issue.body),
        url: text(issue.html_url),
        number: text(issue.number),
      };
    case "release": {
      const release = asRecord(payload.release);
      return {
        title: text(release.name) || text(release.tag_name),
        message: text(release.body),
        url: text(release.html_url),
        branch: text(release.target_commitish),
      };
    }
    case "star": {
      const verb = payload.action === "deleted" ? "unstarred" : "starred";
      const title = `${text(asRecord(payload.sender).login)} ${verb} ${text(repo.full_name)}`;
      return { title, message: title, url: text(repo.html_url) };
    }
    case "issue_comment":
    case "pull_request_review_comment":
    case "commit_comment": {
      const subject = event === "issue_comment" ? issue : pullRequest;
      return {
        title:
          text(subject.title) ||
          `Comment on ${text(comment.commit_id).slice(0, 7)}`,
        message: text(comment.body),
        url: text(comment.html_url),
        branch: pullRequestBranch,
        number: text(subject.number),
      };
    }
    default:
      return {};
  }
};

export const buildGithubData = (
  event: string,
  payload: Record<string, unknown>,
) => {
  const repo = asRecord(payload.repository);
  return {
    github: {
      event,
      action: text(payload.action) || (event === "push" ? "pushed" : ""),
      repo: text(repo.full_name),
      sender: text(asRecord(payload.sender).login),
      title: "",
      message: "",
      url: text(repo.html_url),
      branch: "",
      number: "",
      ...describeEvent(event, payload),
      raw: payload,
    },
  };
};
