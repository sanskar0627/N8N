import type { AutomationLibrary } from "../types";

export const APP_AUTOMATIONS: AutomationLibrary = {
  "telegram-chatbot": {
    slug: "telegram-ai-chatbot-gemini",
    title: "Build a Telegram AI chatbot without code",
    description:
      "Connect a Telegram bot to Google Gemini and let it answer messages by itself. Five steps, no code, no server of your own. Free workflow file.",
    answer:
      "This automation turns a Telegram bot into an AI chatbot. When someone writes to the bot, Gemini writes a short answer in the same language and the bot sends it back. If they send a photo or a voice message, the bot asks for text.",
    whenToUse: [
      "You want a small helper for a club, a class or your family.",
      "You want to test an idea for a support bot before you pay for a big tool.",
      "Each question can be answered alone. The bot does not remember earlier messages.",
    ],
    stepNotes: {
      start:
        "Starts each time your bot gets a message. You connect the bot with one button and there is no address to copy.",
      hasText:
        "Checks that the message has text. Photos without a caption, stickers and voice messages take the No path.",
      answer:
        "Gives the name and the question to Gemini. The instructions ask for at most five short sentences and an honest reply when the model does not know.",
      reply:
        "Sends the answer to the chat the question came from. That is what the chat ID from the first step is for.",
      textOnly: "On the No path, tells the person to write their question.",
    },
    personalize:
      "Give the bot a job. Add who it is for and what it should know to the instructions in the AI step.",
    tryIt:
      "Open your bot in Telegram, press Start and ask it something. Then send a sticker to see the other path.",
    changes: [
      {
        title: "Answer commands yourself",
        text: 'Add a Condition that checks whether {{telegram.command}} is "help", and send a fixed text for it.',
      },
      {
        title: "Use a free model",
        text: "Swap Gemini for an OpenRouter step and choose a model marked as free. Remember to change the text in the reply step to the new result.",
      },
    ],
    goodToKnow: [
      "Anyone who finds the bot can use it, and each answer uses your AI key. Set a spending limit with your AI provider.",
      "One bot can start one workflow only. Make a second bot for a second workflow.",
    ],
    related: ["webhook-to-telegram", "daily-news", "form-reply"],
  },
  "feed-to-discord": {
    slug: "rss-to-discord-ai-summary",
    title: "Post AI summaries of new RSS items to Discord",
    description:
      "Watch an RSS feed, let AI sum up each new post in three points and share it in Discord with the link. Setup steps and free workflow file.",
    answer:
      "This automation watches an RSS feed and reacts to each new post. Gemini writes three short points about it, and the title, the points and the link are posted in your Discord channel.",
    whenToUse: [
      "You follow a blog or news site for a community and want to share more than a bare link.",
      "Your team should know what changed in a product you depend on.",
      "The site has a feed. Most blogs, news sites and podcasts do.",
    ],
    stepNotes: {
      start:
        "Checks the feed and runs once for each new item. Posts that were there before you turned it on are left out.",
      summary:
        "Gives the title and the text of the post to Gemini, and asks it to use only what is written there.",
      discordMessage:
        "Posts the title in bold, then the three points, then the link.",
    },
    tryIt:
      "Enter a feed that posts often, such as a news site, and save. The step shows you the latest items first, so you know it reads the right feed. Then wait for the next new post.",
    changes: [
      {
        title: "Filter by subject",
        text: "Add a Condition after the feed and go on only when {{rss.title}} contains a word you care about.",
      },
      {
        title: "Post without AI",
        text: "Remove the AI step and use {{rss.summary}} in the message. You then need no AI key.",
      },
    ],
    goodToKnow: [
      "Feeds are checked every 15, 30 or 60 minutes, so a post can arrive a little later.",
      "Some feeds hold only the first lines of a post. The summary is then based on those lines.",
    ],
    related: ["feed-to-notion", "daily-news", "github-pull-request-explained"],
  },
  "feed-to-notion": {
    slug: "rss-to-notion",
    title: "Save new RSS feed items to Notion",
    description:
      "Build a reading list by itself: every new post in an RSS feed becomes a page in your Notion database, with its title, link and summary.",
    answer:
      "Each new item in an RSS feed becomes a page in your Notion database. The page has the title of the post, its link and a short summary, so your reading list fills itself.",
    whenToUse: [
      "You save articles by hand and forget most of them.",
      "You collect posts from competitors or a trade magazine for later research.",
      "You want to add tags and notes in Notion after reading.",
    ],
    stepNotes: {
      start:
        "Looks for new items in the feed and runs once for each. You can enter a normal website address, and M9M tries to find its feed.",
      savedPost:
        "Adds a page to the database you choose. The title goes into the title column, the link and the summary go on the page.",
    },
    personalize:
      "If your database has a column for links or dates, fill it with {{rss.link}} or {{rss.date}} after you choose the database.",
    tryIt:
      "Save the feed and wait for its next post, or start with a busy news feed so you do not wait long. Then look in your database.",
    changes: [
      {
        title: "Keep only what matters",
        text: "Add a Condition and save an item only when its title contains one of your words.",
      },
      {
        title: "Add a summary by AI",
        text: "Put an AI step in between and write its answer on the page instead of the text from the feed.",
      },
    ],
    goodToKnow: [
      "One feed step watches one feed. On the free plan, feeds and schedules share the same limit.",
      "Up to 10 new items are handled per check. The rest follow at the next check.",
    ],
    related: ["feed-to-discord", "form-to-notion", "weekly-digest"],
  },
  "workflow-failed-telegram": {
    slug: "workflow-failure-alert-telegram",
    title: "Get a Telegram alert when a workflow fails",
    description:
      "One small workflow watches all your others in M9M and sends you the name, the reason and a link to the failed run on Telegram.",
    answer:
      "This workflow watches all your other M9M workflows. When one of them fails, you get a Telegram message with its name, what went wrong, which step stopped and a link to the run.",
    whenToUse: [
      "You have workflows on a schedule and would not notice when one stops working.",
      "Other people depend on a workflow, for example a report every Monday.",
      "Set this up first. It then also covers workflows you add later.",
    ],
    stepNotes: {
      start:
        "Starts when another workflow in your account fails. By default it watches all of them, including new ones.",
      failureMessage:
        "Sends the name, the reason and the link. The line with the step is left out when the run failed before any step started.",
    },
    tryIt:
      "Make a second workflow with a request to an address that does not exist, and press Run workflow. It fails, and the alert arrives.",
    changes: [
      {
        title: "Send an email instead",
        text: "Replace the Telegram step with an Email step. Use {{failure.workflowName}} failed as the subject.",
      },
      {
        title: "Watch only the important ones",
        text: "Turn off Watch all my workflows in the first step and pick the ones you care about.",
      },
    ],
    goodToKnow: [
      "A failure of this workflow itself never starts it again, so it cannot run in circles.",
      "It counts as one of your workflows on the free plan.",
    ],
    related: ["website-down", "webhook-to-telegram", "gitlab-alerts"],
  },
  "webhook-to-telegram": {
    slug: "webhook-to-telegram",
    title: "Send a webhook to Telegram as a message",
    description:
      "Get a private link that turns any webhook or web request into a Telegram message. Works with forms, scripts and apps. Free workflow file.",
    answer:
      "This automation gives you a private link. Whatever an app, a form or a script sends to that link arrives as a message in your Telegram chat a moment later.",
    whenToUse: [
      "An app can call a webhook but has no Telegram option.",
      "You want a message when a long script or a backup has finished.",
      "You want to see what an app really sends before you build something larger.",
    ],
    stepNotes: {
      start:
        "Waits for a request to your link. It takes JSON, form data or plain text.",
      telegramMessage:
        "Sends everything that arrived, written as JSON. It is not pretty, but nothing is missing.",
    },
    personalize:
      "Once you know what your app sends, replace the JSON with single values, such as {{webhook.body.name}}.",
    tryIt:
      "Open the first step and press Send a test request to see the example data. That test does not run the workflow. Then call the link from your app, and the message arrives.",
    changes: [
      {
        title: "Send only some of them",
        text: "Add a Condition that checks one value, for example that {{webhook.body.status}} is failed.",
      },
      {
        title: "Send to a group",
        text: "Add the bot to a Telegram group, write /start there and choose the group with Find my chat.",
      },
    ],
    goodToKnow: [
      "Treat the link like a password. Anyone who has it can send you messages. You can replace it at any time.",
      "A link takes up to 120 requests a minute and 256 KB for each. Long messages are cut at 4,096 characters.",
    ],
    related: ["webhook-to-airtable", "website-down", "telegram-chatbot"],
  },
  "webhook-to-airtable": {
    slug: "webhook-to-airtable",
    title: "Add webhook data to Airtable as a new record",
    description:
      "Send contacts from your website form or any app to a private link and add each one as an Airtable record with name, email and notes.",
    answer:
      "This automation takes the data that your website or app sends to a private link and adds it to an Airtable table. Each request becomes one record with a name, an email and a note.",
    whenToUse: [
      "Your website has its own contact form and you want the entries in a table.",
      "You move data from an app that has webhooks but no Airtable connection.",
      "You want one simple list that several people can sort and filter.",
    ],
    stepNotes: {
      start:
        "Waits for a request to your link. This example expects three values: name, email and message.",
      contactRow:
        "Adds one record. The values go into the columns Name, Email and Notes.",
    },
    personalize:
      "Create a table with the columns Name, Email and Notes, or choose your own table and match each column with a value from the request.",
    tryIt:
      "Fill in the form on your website, or copy the terminal command from the webhook step and take &m9m_test=1 out of the link. A new record should show up in Airtable.",
    changes: [
      {
        title: "Refuse empty entries",
        text: "Add a Condition that goes on only when {{webhook.body.email}} is not empty.",
      },
      {
        title: "Say hello to new contacts",
        text: "Add a Telegram or Slack step after the record, so someone answers quickly.",
      },
    ],
    goodToKnow: [
      "A form on a public page shows the link to every visitor. Use it only for forms that anyone may send.",
      "If your app may send the same entry twice, add an Idempotency-Key header. A repeat with the same key runs once.",
    ],
    related: ["webhook-to-telegram", "typeform-leads", "form-to-notion"],
  },
  "github-issue-to-slack": {
    slug: "github-issues-to-slack",
    title: "Send new GitHub issues to Slack",
    description:
      "Post a Slack message with the title, author and link each time someone opens an issue in your GitHub repository. Free workflow file.",
    answer:
      "This automation posts a Slack message each time someone opens an issue in your GitHub repository. The message names the repository and the author, and has the title and the link.",
    whenToUse: [
      "You maintain a project and want to answer new issues on the same day.",
      "Support and product people are in Slack but not on GitHub.",
      "You want your own wording, or a filter, and not every GitHub event in the channel.",
    ],
    stepNotes: {
      start:
        "Starts on new issues only. Edits, labels and closed issues are skipped by default.",
      slackMessage:
        "Posts four facts: the repository, who opened the issue, its title and its link.",
    },
    tryIt:
      "Open a test issue in your repository. The Slack message should follow within seconds. Close the issue afterwards. That does not send another message.",
    changes: [
      {
        title: "Only bugs",
        text: "Add a Condition that goes on when {{github.title}} contains the word bug.",
      },
      {
        title: "Follow releases too",
        text: "Tick Release in the first step. Title and link exist for both, but change the words New issue in the message to something that fits releases too.",
      },
    ],
    goodToKnow: [
      "You need admin rights on the repository to add a webhook.",
      "GitHub also has its own Slack app. It is a good choice when you want every event and no changes to the text.",
    ],
    related: [
      "github-pull-request-explained",
      "form-to-github",
      "gitlab-alerts",
    ],
  },
  "github-pull-request-explained": {
    slug: "explain-github-pull-requests-ai-discord",
    title: "Explain GitHub pull requests with AI in Discord",
    description:
      "AI reads the title and description of each new pull request and explains it in plain words in Discord, for people who do not code.",
    answer:
      "When a pull request is opened on GitHub, Gemini explains in up to three short sentences what it changes and why it matters. The explanation is posted in Discord with the title, the author and the link.",
    whenToUse: [
      "Designers, support or managers want to follow the work but do not read code.",
      "You run an open source project with a Discord server and want to show progress.",
      "Your team writes useful pull request descriptions. The AI step works from those.",
    ],
    stepNotes: {
      start:
        "Starts when a pull request is opened. Later pushes, merges and closes are skipped by default.",
      explanation:
        "Gives the repository, the title and the description to Gemini, and asks for words that someone who does not code can follow.",
      discordMessage:
        "Posts the title in bold, the author, the explanation and the link.",
    },
    tryIt:
      "Open a small pull request with one or two sentences as the description. The explanation should appear in Discord soon after.",
    changes: [
      {
        title: "Skip bots",
        text: "Add a Condition that goes on only when {{github.sender}} does not contain bot. Update tools often have it in their name.",
      },
      {
        title: "Collect them for release notes",
        text: "Send the explanation to Notion as well, one page for each pull request.",
      },
    ],
    goodToKnow: [
      "The AI does not see the code itself. An empty description gives a vague explanation.",
      "The title and description are sent to Google Gemini. Check that this is fine for a private repository.",
    ],
    related: ["github-issue-to-slack", "gitlab-alerts", "feed-to-discord"],
  },
  "gitlab-alerts": {
    slug: "gitlab-pipeline-merge-request-alerts-slack",
    title: "Send GitLab pipeline failures to Slack",
    description:
      "Get a Slack message when a GitLab pipeline fails or a new merge request is opened. Pipelines that pass stay silent. Free workflow file.",
    answer:
      "This automation sends two kinds of GitLab events to Slack: pipelines that failed and new merge requests. Pipelines that pass or are canceled send nothing, so each message is worth reading.",
    whenToUse: [
      "A broken main branch stays unnoticed because nobody opens GitLab.",
      "The normal notifications are too many, and your team ignores them.",
      "You want failures and merge requests in one channel, each with its own text.",
    ],
    stepNotes: {
      start:
        "Starts on merge requests and on pipelines that have finished. Everything else is ignored.",
      isPipeline:
        "Splits the two kinds of events. Pipelines take the Yes path, merge requests take the No path.",
      hasFailed: "Lets only failed pipelines through.",
      pipelineAlert:
        "Posts the project, the branch, the commit title and the link to the failed pipeline.",
      mergeRequest:
        "Posts the project, the author, the title and the link of the new merge request.",
    },
    tryIt:
      "Open a merge request in a test project for the first message. For the second one, push a commit that makes a job fail.",
    changes: [
      {
        title: "Watch only the main branch",
        text: 'Add a second check to "Did it fail?": {{gitlab.branch}} is main.',
      },
      {
        title: "Explain the merge request",
        text: "Put an AI step before the merge request message and let it sum up {{gitlab.message}}.",
      },
    ],
    goodToKnow: [
      "You need the Maintainer or Owner role in the GitLab project to add a webhook.",
      "GitLab must be able to reach M9M over the internet.",
    ],
    related: [
      "github-issue-to-slack",
      "github-pull-request-explained",
      "workflow-failed-telegram",
    ],
  },
};
