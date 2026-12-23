import { NodeType } from "@/generated/prisma/enums";
import {
  ai,
  condition,
  email,
  githubIssue,
  ifNo,
  ifYes,
  message,
  notionPage,
  trigger,
  type WorkflowTemplate,
} from "./steps";

const formAnswer = () =>
  trigger("New form answer", NodeType.GOOGLE_FORM_TRIGGER);

export const FORM_TEMPLATES: readonly WorkflowTemplate[] = [
  {
    id: "form-reply",
    name: "Draft replies to support questions",
    benefit: "AI writes a reply to each form answer and sends it to Slack.",
    steps: [
      formAnswer(),
      ai("Draft a reply", NodeType.GEMINI, "replyDraft", {
        userPrompt:
          "Someone filled in our form \"{{googleForm.formTitle}}\". Their answers:\n\n{{json googleForm.responses}}\n\nWrite a warm, helpful reply of at most five sentences. Don't promise anything the answers don't mention.",
      }),
      message(
        "Share the draft",
        NodeType.SLACK,
        "slackMessage",
        "New answer to {{googleForm.formTitle}}\n\nSuggested reply:\n{{replyDraft.geminiResponse}}",
      ),
    ],
  },
  {
    id: "form-sorting",
    name: "Sort good and bad feedback",
    benefit: "AI reads each answer. Praise is emailed, problems go to Slack.",
    steps: [
      formAnswer(),
      ai("Read the mood", NodeType.GEMINI, "mood", {
        userPrompt:
          "Someone filled in our form. Their answers:\n\n{{json googleForm.responses}}\n\nIs this good or bad feedback? Reply with one word only: GOOD or BAD.",
      }),
      condition("Is it good feedback?", "isGood", {
        value: "{{mood.geminiResponse}}",
        operator: "starts_with",
        compare: "GOOD",
      }),
      ifYes(
        "isGood",
        email("Share the praise", "praise", {
          subject: "Good feedback on {{googleForm.formTitle}}",
          content:
            "Someone left good feedback:\n{{#each googleForm.responses}}\n{{@key}}\n{{this}}\n{{/each}}",
        }),
      ),
      ifNo(
        "isGood",
        message(
          "Report the problem",
          NodeType.SLACK,
          "problem",
          "Someone is not happy. Their answers to {{googleForm.formTitle}}:\n{{#each googleForm.responses}}\n*{{@key}}*\n{{this}}\n{{/each}}",
        ),
      ),
    ],
  },
  {
    id: "typeform-leads",
    name: "Spot your best leads",
    benefit: "AI scores each Typeform answer. The strong ones reach Slack.",
    steps: [
      trigger("New Typeform answer", NodeType.TYPEFORM_TRIGGER),
      ai("Score the lead", NodeType.GEMINI, "lead", {
        userPrompt:
          'Someone interested in our product filled in our form. Their answers:\n\n{{json typeform.answers}}\n\nHow likely are they to become a customer? Reply with these fields:\n"score": a number from 1 to 10\n"reason": one short sentence\n"nextStep": what we should do first, in one short sentence',
        answerAsJson: true,
      }),
      condition("Is it a strong lead?", "isStrong", {
        value: "{{lead.data.score}}",
        operator: "greater_than",
        compare: "6",
      }),
      ifYes(
        "isStrong",
        message(
          "Tell the sales team",
          NodeType.SLACK,
          "salesMessage",
          "Strong lead: {{lead.data.score}} out of 10\n{{#if typeform.email}}{{typeform.email}}\n{{/if}}{{lead.data.reason}}\nNext step: {{lead.data.nextStep}}",
        ),
      ),
    ],
  },
  {
    id: "form-to-discord",
    name: "Post form answers to Discord",
    benefit: "Your team sees every new answer right away.",
    steps: [
      formAnswer(),
      message(
        "Post the answer",
        NodeType.DISCORD,
        "discordMessage",
        "New answer to {{googleForm.formTitle}}\n{{#each googleForm.responses}}\n**{{@key}}**\n{{this}}\n{{/each}}",
      ),
    ],
  },
  {
    id: "form-to-github",
    name: "Turn bug reports into GitHub issues",
    benefit: "AI gives each report a clear title, a label and a summary.",
    steps: [
      formAnswer(),
      ai("Sort the report", NodeType.GEMINI, "report", {
        userPrompt:
          'Someone reported a problem with our software. Their answers:\n\n{{json googleForm.responses}}\n\nReply with these fields:\n"title": a clear title of at most ten words\n"label": bug, enhancement or question\n"summary": what happens, in at most three short sentences',
        answerAsJson: true,
      }),
      githubIssue("Create the issue", "issue", {
        title: "{{report.data.title}}",
        labels: "{{report.data.label}}",
        content:
          "{{report.data.summary}}\n\n{{#each googleForm.responses}}**{{@key}}**\n{{this}}\n\n{{/each}}",
      }),
    ],
  },
  {
    id: "form-to-notion",
    name: "Collect form answers in Notion",
    benefit: "Every answer becomes a page in your database.",
    steps: [
      formAnswer(),
      notionPage("Add the answer", "notionPage", {
        title: "New answer to {{googleForm.formTitle}}",
        content:
          "{{#each googleForm.responses}}{{@key}}\n{{this}}\n\n{{/each}}",
      }),
    ],
  },
];
