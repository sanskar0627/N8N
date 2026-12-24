import { FREE_SCHEDULE_LIMIT } from "@/config/constants";
import { EMAIL_CONFIG } from "@/features/executions/components/email/config";
import { TELEGRAM_CONFIG } from "@/features/executions/components/telegram/config";
import { WEBHOOK_MESSAGE_CONFIG } from "@/features/executions/components/webhook-message/config";
import { MAX_ITEMS_PER_CHECK } from "@/features/triggers/components/rss-trigger/config";
import { CredentialType, NodeType } from "@/generated/prisma/enums";
import type { IntegrationContent } from "./types";

const count = (value: number) => value.toLocaleString("en-US");

export const APP_INTEGRATIONS: IntegrationContent[] = [
  {
    slug: "slack",
    kind: "apps",
    name: "Slack",
    title: "Send automated Slack messages",
    description:
      "Post Slack messages from forms, payments, code events and schedules. What the step can do, how to get the webhook URL, and its limits.",
    answer:
      "The Slack step in M9M posts a message to one Slack channel whenever your workflow reaches it. You write the text once and fill it with data from earlier steps, such as an order number or an answer from AI.",
    types: [NodeType.SLACK],
    credential: CredentialType.SLACK,
    ideas: [
      "Post new orders, payments or leads in a sales channel.",
      "Ask the team the same questions every workday.",
      "Share a draft from AI, so a person can check it first.",
    ],
    goodToKnow: [
      "Each webhook URL belongs to one channel. Add one credential for each channel you want to write to.",
      "Slack uses its own marks: *bold* and _italic_.",
      `A message can have up to ${count(WEBHOOK_MESSAGE_CONFIG.SLACK.contentMax)} characters. Longer text is cut.`,
    ],
    limits: [
      "It cannot read messages or react to them, so Slack cannot start a workflow in M9M.",
      "It cannot send files or buttons, or pick the channel during a run.",
    ],
    related: ["discord", "telegram", "email"],
  },
  {
    slug: "discord",
    kind: "apps",
    name: "Discord",
    title: "Send automated Discord messages",
    description:
      "Post to a Discord channel from a workflow: RSS items, form answers, payments or AI text. Setup in Discord, settings and limits.",
    answer:
      "The Discord step in M9M posts a message to a Discord channel through a channel webhook. You do not have to host a bot, and you can choose the name that is shown with each message.",
    types: [NodeType.DISCORD],
    credential: CredentialType.DISCORD,
    ideas: [
      "Share new blog posts with a short AI summary in your community.",
      "Post applications or sign-ups from a form in a private channel.",
      "Tell the team when a payment fails.",
    ],
    goodToKnow: [
      "You need the Manage Webhooks permission in the Discord server.",
      `Discord allows ${count(WEBHOOK_MESSAGE_CONFIG.DISCORD.contentMax)} characters in a message. M9M cuts longer text.`,
      "Use **bold** for bold text.",
    ],
    limits: [
      "It only writes. It cannot read messages, give roles or answer slash commands.",
      "One webhook belongs to one channel. Add a credential for each channel.",
    ],
    related: ["slack", "telegram", "rss"],
  },
  {
    slug: "telegram",
    kind: "apps",
    name: "Telegram",
    title: "Automate Telegram with your own bot",
    description:
      "Start workflows from Telegram messages and send messages to people, groups and channels. How to make a bot, connect it and find a chat.",
    answer:
      "M9M can do both sides of Telegram. A message to your bot can start a workflow, and a workflow can send a message to a person, a group or a channel. One bot token from @BotFather is enough for both.",
    types: [NodeType.TELEGRAM_TRIGGER, NodeType.TELEGRAM],
    credential: CredentialType.TELEGRAM,
    ideas: [
      "Build a chatbot that answers with Gemini or another model.",
      "Get alerts on your phone when a website or a workflow fails.",
      "Send yourself a morning summary or a rain warning.",
    ],
    goodToKnow: [
      "A bot cannot write to a person first. Open the bot, press Start and send it a message. After that, Find my chat shows the chat in M9M.",
      "Commands such as /help arrive as their own value, so a Condition can react to them.",
      `Messages can have up to ${count(TELEGRAM_CONFIG.contentMax)} characters.`,
    ],
    limits: [
      "One bot can start only one workflow. Make a second bot for a second one.",
      "Photos, voice messages and files are recognized, but M9M does not open them. The sending step sends text.",
    ],
    related: ["slack", "discord", "gemini"],
  },
  {
    slug: "email",
    kind: "apps",
    name: "Email with Resend",
    keyOwner: "Resend",
    title: "Send automated emails with Resend",
    description:
      "Send plain text emails from a workflow with your own Resend key. How to set it up, who you can write to, and what the step cannot do.",
    answer:
      "The Email step in M9M sends an email through your own Resend account. You set the receiver, the subject and the text, and each of them can hold data from earlier steps.",
    types: [NodeType.EMAIL],
    credential: CredentialType.RESEND,
    ideas: [
      "Send yourself a weekly digest from several sources.",
      "Pass on good feedback from a form.",
      "Get an email when one of your workflows fails.",
    ],
    goodToKnow: [
      `You can start without a domain. M9M then sends from ${EMAIL_CONFIG.defaultFrom}, and only to the address you used for your Resend account.`,
      "To write to other people, verify your domain in Resend and enter an address on it under From.",
      `One email can go to up to ${EMAIL_CONFIG.maxRecipients} addresses. Set Reply to if answers should go somewhere else.`,
    ],
    limits: [
      "Emails are plain text, without attachments or designed templates.",
      "It cannot read an inbox, so a new email cannot start a workflow.",
      "It is not made for mass mailing. There is no unsubscribe link or contact list.",
    ],
    related: ["slack", "schedule", "google-forms"],
  },
  {
    slug: "notion",
    kind: "apps",
    name: "Notion",
    title: "Add pages to Notion automatically",
    description:
      "Create Notion database pages from forms, RSS feeds and webhooks. How to make the connection, share the database and fill its columns.",
    answer:
      "The Notion step in M9M adds a page to a Notion database you choose. M9M reads the columns of that database and lets you fill them, and the page text, with data from earlier steps.",
    types: [NodeType.NOTION],
    credential: CredentialType.NOTION,
    ideas: [
      "Save each form answer as a page with an owner and a status.",
      "Build a reading list from an RSS feed.",
      "Keep a log of pull requests or releases for later notes.",
    ],
    goodToKnow: [
      "One part is easy to forget: open the database in Notion, press the ••• menu, then Connections, and add yours. Without this, M9M cannot see it.",
      "You have to be an owner of the Notion workspace to create the connection.",
      "A database you have just shared can take a minute to show up.",
      "The link to the new page is available to the next steps as pageUrl.",
    ],
    limits: [
      "It adds pages. It does not change, search or delete existing ones.",
      "A change in Notion cannot start a workflow.",
    ],
    related: ["airtable", "google-forms", "rss"],
  },
  {
    slug: "airtable",
    kind: "apps",
    name: "Airtable",
    title: "Add records to Airtable automatically",
    description:
      "Turn form answers, webhooks and AI results into Airtable records. Which token scopes you need, how to choose a table, and the limits.",
    answer:
      "The Airtable step in M9M adds one record to a table. You choose the base and the table from a list, and fill the columns with text or with data from earlier steps.",
    types: [NodeType.AIRTABLE],
    credential: CredentialType.AIRTABLE,
    ideas: [
      "Collect contacts from your own website form.",
      "Save prices, scores or labels that an AI step found in a text.",
      "Keep a daily list of values, such as an exchange rate.",
    ],
    goodToKnow: [
      "The scope data.records:write lets M9M add records. The scope schema.bases:read lets it show your tables.",
      "If you do not want to give the second scope, you can type the table and the column names yourself.",
      "The link to the new record is available to the next steps as recordUrl.",
    ],
    limits: [
      "It adds records. It does not update, find or delete them, so it cannot check for duplicates.",
      "One step adds one record. A list of ten items does not become ten records.",
    ],
    related: ["notion", "webhook", "typeform"],
  },
  {
    slug: "github",
    kind: "apps",
    name: "GitHub",
    title: "Automate GitHub issues, pull requests and releases",
    description:
      "Start a workflow on GitHub pushes, issues, pull requests, releases, stars and comments, or create issues from other apps.",
    answer:
      "M9M works with GitHub in two ways. An event in your repository can start a workflow, for example a new issue or a release. A workflow can also create an issue in a repository you choose.",
    types: [NodeType.GITHUB_TRIGGER, NodeType.GITHUB_ISSUE],
    credential: CredentialType.GITHUB,
    ideas: [
      "Tell Slack about new issues in your own words.",
      "Let AI explain pull requests to people who do not code.",
      "Turn bug reports from a form into issues with clear titles.",
    ],
    goodToKnow: [
      "The trigger needs no token, only a webhook in the settings of the repository. The step that creates issues needs a fine-grained token.",
      "By default only new things start a run. Edits, merges and closes are skipped until you turn off Only new ones.",
      "M9M checks the signature of each event, so other people cannot send fake ones.",
    ],
    limits: [
      "It cannot run code, merge a pull request or replace GitHub Actions.",
      "You need admin rights on the repository to add the webhook.",
    ],
    related: ["gitlab", "slack", "discord"],
  },
  {
    slug: "gitlab",
    kind: "apps",
    name: "GitLab",
    title: "Automate GitLab pipeline and merge request alerts",
    description:
      "Start a workflow on GitLab pushes, merge requests, issues, pipelines, tags or comments, and send the useful ones to Slack or Telegram.",
    answer:
      "The GitLab trigger in M9M starts a workflow when something happens in your project, such as a new merge request or a pipeline that failed. You can then filter it and send it where your team will see it.",
    types: [NodeType.GITLAB_TRIGGER],
    ideas: [
      "Send only failed pipelines to Slack and leave out the rest.",
      "Announce new tags in Discord.",
      "Let AI sum up the description of a merge request.",
    ],
    goodToKnow: [
      "Pipelines start a run only when they have finished: success, failed or canceled. You can check which one with a Condition.",
      "One trigger listens to one project, with a webhook in the project settings.",
      "If GitLab offers a separate signing token, leave it empty. M9M uses the secret token.",
    ],
    limits: [
      "M9M listens to GitLab but does not change anything there. There is no step that creates an issue or starts a pipeline.",
      "A GitLab server inside a private network must be able to reach M9M.",
    ],
    related: ["github", "slack", "telegram"],
  },
  {
    slug: "google-forms",
    kind: "apps",
    name: "Google Forms",
    title: "Automate Google Forms responses",
    description:
      "Start a workflow each time someone submits your Google Form. Send answers to Slack, Discord, Notion or GitHub, with or without AI.",
    answer:
      "The Google Forms trigger in M9M starts a workflow each time someone submits your form. All answers are available to the next steps, by the title of the question.",
    types: [NodeType.GOOGLE_FORM_TRIGGER],
    ideas: [
      "Post answers in Discord or save them in Notion.",
      "Let AI draft a reply to a support question.",
      "Turn bug reports into GitHub issues.",
    ],
    goodToKnow: [
      "It works with a small script that you paste into the form once. M9M writes the script for you, with your link and secret already inside.",
      "If M9M cannot be reached for a moment, the script tries again, up to three times in total.",
      "The email of the person is included only when your form collects it.",
    ],
    limits: [
      "Only new answers start a workflow. Old answers are not sent.",
      "Some work and school accounts do not allow scripts. Ask your administrator if Google refuses.",
      "M9M does not have a step for Google Sheets.",
    ],
    related: ["typeform", "notion", "slack"],
  },
  {
    slug: "typeform",
    kind: "apps",
    name: "Typeform",
    title: "Automate Typeform responses",
    description:
      "Start a workflow when someone finishes your Typeform. Use answers, scores and hidden fields to sort leads, save data or ask AI.",
    answer:
      "The Typeform trigger in M9M starts a workflow when someone finishes your form. Answers are available by question title, together with the score and hidden fields if your form has them.",
    types: [NodeType.TYPEFORM_TRIGGER],
    ideas: [
      "Score leads with AI and show the strong ones to your sales team.",
      "Use the score of a quiz to send different messages.",
      "Pass a campaign name along in a hidden field and save it in Airtable.",
    ],
    goodToKnow: [
      "You add a webhook in Typeform under Connect. Remember to turn it on with the switch next to it.",
      "Send test request in Typeform is enough to see that the connection works.",
      "Answers with several choices arrive as one text, separated by commas.",
    ],
    limits: [
      "Files arrive as links. M9M does not download them.",
      "Only finished forms start a workflow, not half-filled ones.",
    ],
    related: ["google-forms", "slack", "airtable"],
  },
  {
    slug: "stripe",
    kind: "apps",
    name: "Stripe",
    title: "Automate Stripe payment events",
    description:
      "Start a workflow on Stripe events such as a completed checkout, a failed payment or a paid invoice, and tell your team right away.",
    answer:
      "The Stripe trigger in M9M starts a workflow when Stripe sends an event, such as a completed checkout or a failed payment. The amount is ready to use as a price, and the whole event is available too.",
    types: [NodeType.STRIPE_TRIGGER],
    ideas: [
      "Post each sale in Slack.",
      "See the reason for a failed payment in Discord.",
      "React only to payments above an amount you choose.",
    ],
    goodToKnow: [
      "You list the event types you want, one on each line. An empty list means every event.",
      "Each webhook endpoint has its own signing secret. Set up the webhook again when you move from testing to live payments.",
      "stripe.price is text such as 25.00 USD. Use stripe.total when you compare numbers.",
    ],
    limits: [
      "M9M reads events. It has no step that makes a refund, a charge or an invoice.",
      "It does not need your Stripe API key, only the signing secret of the webhook.",
    ],
    related: ["shopify", "slack", "discord"],
  },
  {
    slug: "shopify",
    kind: "apps",
    name: "Shopify",
    title: "Automate Shopify orders and customers",
    description:
      "Start a workflow on new, paid, fulfilled or canceled Shopify orders, refunds, customers and products. Setup with a webhook, no app needed.",
    answer:
      "The Shopify trigger in M9M starts a workflow when something happens in your shop, such as a new order or a refund. The order number, the price, the items and the customer are ready to use in the next steps.",
    types: [NodeType.SHOPIFY_TRIGGER],
    ideas: [
      "Show new orders in Slack and mark the large ones.",
      "Tell the team when an order is canceled.",
      "Save new customers in Airtable or Notion.",
    ],
    goodToKnow: [
      "You use the webhooks in your Shopify settings. You do not install an app or give M9M a password.",
      "Shopify wants one webhook for each event, and all of them can use the same link.",
      "All webhooks of a shop share one signing code, which you paste once.",
    ],
    limits: [
      "M9M reads events. It does not change orders, stock or products.",
      "Orders from before the setup are not sent.",
    ],
    related: ["stripe", "slack", "airtable"],
  },
  {
    slug: "rss",
    kind: "apps",
    name: "RSS",
    title: "Automate RSS feeds",
    description:
      "Start a workflow for each new item in an RSS or Atom feed. Send posts to Discord or Notion, filter them by word, or let AI sum them up.",
    answer:
      "The RSS trigger in M9M checks a feed and starts a workflow once for each new item. You get the title, the link, the summary and, if the feed has it, the full text.",
    types: [NodeType.RSS_TRIGGER],
    ideas: [
      "Post new articles with an AI summary in Discord.",
      "Save posts from a blog in a Notion database.",
      "Get a message only when a title contains your product name.",
    ],
    goodToKnow: [
      "You can enter the address of a website. M9M looks for its feed and shows you the latest items before you save.",
      `It checks every 15, 30 or 60 minutes and handles up to ${MAX_ITEMS_PER_CHECK} new items each time. The rest follow at the next check.`,
      `On the free plan, up to ${FREE_SCHEDULE_LIMIT} feeds and schedules together can be on.`,
    ],
    limits: [
      "Sites without a feed do not work here. M9M does not watch normal web pages for changes.",
      "Items that were in the feed before you turned it on are left out.",
    ],
    related: ["discord", "notion", "schedule"],
  },
];
