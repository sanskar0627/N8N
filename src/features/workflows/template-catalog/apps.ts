import { NodeType } from "@/generated/prisma/enums";
import {
  ai,
  airtableRecord,
  condition,
  email,
  ifNo,
  ifYes,
  message,
  notionPage,
  telegram,
  trigger,
  type WorkflowTemplate,
} from "./steps";

const FAILURE_DETAILS =
  "{{failure.error}}\n{{#if failure.step}}Step: {{failure.step}}\n{{/if}}{{failure.runUrl}}";

export const APP_TEMPLATES: readonly WorkflowTemplate[] = [
  {
    id: "telegram-chatbot",
    name: "AI chatbot on Telegram",
    benefit: "People write to your bot and AI answers right away.",
    steps: [
      trigger("New message", NodeType.TELEGRAM_TRIGGER),
      condition("Did they write text?", "hasText", {
        value: "{{telegram.text}}",
        operator: "is_not_empty",
        compare: "",
      }),
      ifYes(
        "hasText",
        ai("Think of an answer", NodeType.GEMINI, "answer", {
          systemPrompt:
            "You are a friendly helper in a chat. Answer in the language of the question, in at most five short sentences, without headings or tables. If you don't know something, say so.",
          userPrompt: "{{telegram.from}} writes:\n\n{{telegram.text}}",
        }),
      ),
      telegram(
        "Send the answer",
        "reply",
        "{{answer.geminiResponse}}",
        "{{telegram.chatId}}",
      ),
      ifNo(
        "hasText",
        telegram(
          "Ask for text",
          "textOnly",
          "I can only read text for now. Please write your question.",
          "{{telegram.chatId}}",
        ),
      ),
    ],
  },
  {
    id: "feed-to-discord",
    name: "Sum up new blog posts",
    benefit: "AI reads each new post and shares the key points on Discord.",
    steps: [
      trigger("New post in the feed", NodeType.RSS_TRIGGER),
      ai("Find the key points", NodeType.GEMINI, "summary", {
        userPrompt:
          "Sum up this post in three short bullet points. Use plain words and only what is written here.\n\nTitle: {{rss.title}}\n\n{{rss.content}}",
      }),
      message(
        "Share the summary",
        NodeType.DISCORD,
        "discordMessage",
        "**{{rss.title}}**\n{{summary.geminiResponse}}\n{{rss.link}}",
      ),
    ],
  },
  {
    id: "feed-to-notion",
    name: "Build a reading list in Notion",
    benefit: "New posts from any website are saved for later.",
    steps: [
      trigger("New post in the feed", NodeType.RSS_TRIGGER),
      notionPage("Save it for later", "savedPost", {
        title: "{{rss.title}}",
        content: "{{rss.link}}\n\n{{rss.summary}}",
      }),
    ],
  },
  {
    id: "workflow-failed-telegram",
    name: "Tell me when any workflow fails",
    benefit: "Get the reason and a link on Telegram, so you can fix it fast.",
    steps: [
      trigger("A workflow failed", NodeType.WORKFLOW_FAILED_TRIGGER),
      telegram(
        "Tell me on Telegram",
        "failureMessage",
        `"{{failure.workflowName}}" failed.\n${FAILURE_DETAILS}`,
      ),
    ],
  },
  {
    id: "workflow-failed-email",
    name: "Email me when any workflow fails",
    benefit: "The reason and a link to the run, straight to your inbox.",
    steps: [
      trigger("A workflow failed", NodeType.WORKFLOW_FAILED_TRIGGER),
      email("Email the details", "failureEmail", {
        subject: "{{failure.workflowName}} failed",
        content: FAILURE_DETAILS,
      }),
    ],
  },
  {
    id: "webhook-to-telegram",
    name: "Send anything to Telegram",
    benefit: "Other apps call your link and you get a message.",
    steps: [
      trigger("Something was sent", NodeType.WEBHOOK_TRIGGER),
      telegram(
        "Pass it on",
        "telegramMessage",
        "New message:\n{{json webhook.body}}",
      ),
    ],
  },
  {
    id: "webhook-to-airtable",
    name: "Collect contacts in Airtable",
    benefit: "Your website sends them in and each one becomes a row.",
    steps: [
      trigger("New contact", NodeType.WEBHOOK_TRIGGER),
      airtableRecord("Add a row", "contactRow", {
        Name: "{{webhook.body.name}}",
        Email: "{{webhook.body.email}}",
        Notes: "{{webhook.body.message}}",
      }),
    ],
  },
  {
    id: "github-issue-to-slack",
    name: "Share new GitHub issues on Slack",
    benefit: "Your team hears about each one right away.",
    steps: [
      trigger("New issue", NodeType.GITHUB_TRIGGER, { events: ["issues"] }),
      message(
        "Tell the team",
        NodeType.SLACK,
        "slackMessage",
        "New issue in {{github.repo}} by {{github.sender}}\n{{github.title}}\n{{github.url}}",
      ),
    ],
  },
  {
    id: "github-pull-request-explained",
    name: "Explain new pull requests in plain words",
    benefit: "AI tells everyone on Discord what a change is about.",
    steps: [
      trigger("New pull request", NodeType.GITHUB_TRIGGER, {
        events: ["pull_request"],
      }),
      ai("Explain the change", NodeType.GEMINI, "explanation", {
        userPrompt:
          "A pull request was opened in {{github.repo}}.\n\nTitle: {{github.title}}\nDescription:\n{{github.message}}\n\nExplain in at most three short sentences what it changes and why it matters. Write for someone who doesn't code, and only use what is written above.",
      }),
      message(
        "Post the explanation",
        NodeType.DISCORD,
        "discordMessage",
        "**{{github.title}}** (by {{github.sender}})\n{{explanation.geminiResponse}}\n{{github.url}}",
      ),
    ],
  },
  {
    id: "gitlab-alerts",
    name: "GitLab alerts on Slack",
    benefit: "Hear about new merge requests and broken pipelines.",
    steps: [
      trigger("Something in GitLab", NodeType.GITLAB_TRIGGER, {
        events: ["merge_request", "pipeline"],
      }),
      condition("Is it a pipeline?", "isPipeline", {
        value: "{{gitlab.event}}",
        operator: "is",
        compare: "pipeline",
      }),
      ifYes(
        "isPipeline",
        condition("Did it fail?", "hasFailed", {
          value: "{{gitlab.status}}",
          operator: "is",
          compare: "failed",
        }),
      ),
      ifYes(
        "hasFailed",
        message(
          "Report the failure",
          NodeType.SLACK,
          "pipelineAlert",
          "A pipeline failed in {{gitlab.project}} on {{gitlab.branch}}\n{{gitlab.title}}\n{{gitlab.url}}",
        ),
      ),
      ifNo(
        "isPipeline",
        message(
          "Share the merge request",
          NodeType.SLACK,
          "mergeRequest",
          "New merge request in {{gitlab.project}} by {{gitlab.sender}}\n{{gitlab.title}}\n{{gitlab.url}}",
        ),
      ),
    ],
  },
];
