import { asRecord } from "@/features/executions/lib/record";

const text = (value: unknown) =>
  typeof value === "string" || typeof value === "number" ? String(value) : "";

const firstLine = (value: string) => value.split("\n", 1)[0].trim();

const describePush = (payload: Record<string, unknown>) => {
  const project = asRecord(payload.project);
  const isTag = payload.object_kind === "tag_push";
  const branch = text(payload.ref).replace(/^refs\/(heads|tags)\//, "");
  const commits = Array.isArray(payload.commits) ? payload.commits : [];
  const latest = asRecord(
    commits.find((commit) => asRecord(commit).id === payload.checkout_sha) ??
      commits.at(-1),
  );
  const isDeleted = /^0+$/.test(text(payload.after));
  const fallback = `${isDeleted ? "Deleted" : isTag ? "Tagged" : "Updated"} ${branch}`;
  const message = (isTag && text(payload.message)) || text(latest.message);
  const webUrl = text(project.web_url);
  return {
    title: isTag ? fallback : firstLine(message) || fallback,
    message: message || fallback,
    url: isTag
      ? `${webUrl}/-/tags/${encodeURIComponent(branch)}`
      : text(latest.url) || webUrl,
    branch,
  };
};

const describeComment = (payload: Record<string, unknown>) => {
  const attributes = asRecord(payload.object_attributes);
  const subject = asRecord(
    payload.issue ?? payload.merge_request ?? payload.snippet,
  );
  const commit = asRecord(payload.commit);
  return {
    title:
      text(subject.title) ||
      firstLine(text(commit.message)) ||
      "Comment on a commit",
    message: text(attributes.note),
    url: text(attributes.url),
    branch: text(asRecord(payload.merge_request).source_branch),
    number: text(subject.iid),
    action: text(attributes.action),
  };
};

const describeEvent = (payload: Record<string, unknown>) => {
  const attributes = asRecord(payload.object_attributes);
  const project = asRecord(payload.project);
  switch (payload.object_kind) {
    case "push":
    case "tag_push":
      return describePush(payload);
    case "note":
      return describeComment(payload);
    case "pipeline": {
      const status = text(attributes.status);
      const branch = text(attributes.ref);
      const title = `Pipeline ${status === "success" ? "passed" : status} on ${branch}`;
      return {
        title,
        message: firstLine(text(asRecord(payload.commit).message)) || title,
        url:
          text(attributes.url) ||
          `${text(project.web_url)}/-/pipelines/${text(attributes.id)}`,
        branch,
        number: text(attributes.iid) || text(attributes.id),
        status,
      };
    }
    default:
      return {
        title: text(attributes.title),
        message: text(attributes.description),
        url: text(attributes.url),
        branch: text(attributes.source_branch),
        number: text(attributes.iid),
        action: text(attributes.action),
      };
  }
};

const EMPTY_DETAILS: Record<string, string> = {
  title: "",
  message: "",
  url: "",
  branch: "",
  number: "",
  action: "",
  status: "",
};

export const buildGitlabData = (payload: Record<string, unknown>) => {
  const user = asRecord(payload.user);
  return {
    gitlab: {
      event: text(payload.object_kind),
      ...EMPTY_DETAILS,
      ...describeEvent(payload),
      sender:
        text(user.username) ||
        text(payload.user_username) ||
        text(user.name) ||
        text(payload.user_name),
      project: text(asRecord(payload.project).path_with_namespace),
      raw: payload,
    },
  };
};

export const getGitlabDelivery = (headers: Headers) =>
  headers.get("webhook-id") ??
  headers.get("idempotency-key") ??
  headers.get("x-gitlab-event-uuid");
