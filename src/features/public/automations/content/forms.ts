import type { AutomationLibrary } from "../types";

export const FORM_AUTOMATIONS: AutomationLibrary = {
  "form-reply": {
    slug: "ai-reply-google-forms-slack",
    title: "Draft AI replies to Google Forms questions in Slack",
    description:
      "When someone fills in your Google Form, AI drafts a short reply and posts it in Slack. A person checks it before anything is sent.",
    answer:
      "Each new answer to your Google Form goes to Gemini, which writes a friendly reply of at most five sentences. The draft lands in a Slack channel, where a person can check it, change it and send it.",
    whenToUse: [
      "You collect support questions or contact requests with a Google Form.",
      "You answer similar questions often and want a first draft instead of an empty page.",
      "You want a person to read every reply before a customer sees it.",
    ],
    stepNotes: {
      start:
        "Starts as soon as the form is submitted. A small script in your form sends the answers to M9M.",
      replyDraft:
        "Sends the form title and all answers to Gemini. The prompt limits the length and tells the model not to promise anything the answers do not mention.",
      slackMessage:
        "Posts the name of the form and the suggested reply in your channel.",
    },
    personalize:
      "Add two or three facts about your business to the prompt, such as your opening hours or refund rule. The model knows only what you write there.",
    tryIt:
      "Fill in your own form with a real question. The draft should appear in Slack within a few seconds.",
    changes: [
      {
        title: "Show the question too",
        text: "Add {{json googleForm.responses}} to the Slack message, so your team sees what was asked next to the draft.",
      },
      {
        title: "Send the draft to yourself by email",
        text: "Replace the Slack step with an Email step when you work alone.",
      },
    ],
    goodToKnow: [
      "This automation does not write to the customer. That is on purpose, because AI can be wrong.",
      "The answers are sent to Google Gemini. Tell people in your form if they may contain personal data.",
    ],
    related: ["form-sorting", "form-to-github", "telegram-chatbot"],
  },
  "form-sorting": {
    slug: "sort-google-forms-feedback-ai",
    title: "Sort Google Forms feedback with AI",
    description:
      "Let AI read each Google Forms answer and decide if it is good or bad. Praise goes to email, problems go to Slack so your team can act.",
    answer:
      "Gemini reads each new answer to your Google Form and replies with one word, GOOD or BAD. Good feedback is sent to you by email. Everything else goes to Slack, so problems are seen quickly.",
    whenToUse: [
      "You ask customers or guests for feedback and unhappy answers get lost in a sheet.",
      "You want praise in one place and problems in another.",
      "You get enough answers that reading each one first takes real time.",
    ],
    stepNotes: {
      start: "Starts when someone submits your form.",
      mood: "Asks Gemini for one word only. A short, fixed answer is easy for the next step to check.",
      isGood:
        "Checks whether the reply starts with GOOD. Upper and lower case make no difference.",
      praise:
        "On the Yes path, emails you every question and answer from the form.",
      problem:
        "On the No path, posts the same answers in Slack. An unclear reply from the model comes here too, so nothing is hidden.",
    },
    tryIt:
      "Send two test answers, one happy and one angry. One should reach your inbox and the other your Slack channel.",
    changes: [
      {
        title: "Add a third group",
        text: "Allow the word IDEA in the prompt, then add a second condition on the No path that checks for it.",
      },
      {
        title: "Skip AI when the form has a score",
        text: "If your form asks for a number, let the condition check that answer directly. It is faster and always the same.",
      },
    ],
    goodToKnow: [
      "Mixed feedback has no perfect group. Read the Slack messages with that in mind.",
      "You need three connections here: Gemini, Slack and Resend.",
    ],
    related: ["typeform-leads", "form-reply", "form-to-notion"],
  },
  "typeform-leads": {
    slug: "score-typeform-leads-ai-slack",
    title: "Score Typeform leads with AI and alert Slack",
    description:
      "AI gives each Typeform answer a score from 1 to 10. Leads above 6 reach your sales channel in Slack with the reason and the next step.",
    answer:
      "When someone finishes your Typeform, Gemini scores the lead from 1 to 10 and explains why. Leads that score 7 or more are posted in Slack with their email, the reason and a suggested next step.",
    whenToUse: [
      "You use a Typeform to let people ask for a demo or a quote.",
      "Your sales team should call the strongest leads first.",
      "You want to see the reason for a score, not only a number.",
    ],
    stepNotes: {
      start: "Starts when someone finishes your Typeform.",
      lead: "Asks Gemini for three named fields: score, reason and nextStep. The answer comes back as data, so later steps can use each field alone.",
      isStrong:
        "Lets a score above 6 through. Weaker leads end here, but you can still find them under Runs.",
      salesMessage:
        "Posts the score, the reason and the next step. The email line is added only when the form asked for an email.",
    },
    personalize:
      "Describe your best customer in the prompt, for example company size, budget or country. Without that, the score is only a general guess.",
    tryIt:
      "Fill in your Typeform as a perfect customer. The Slack message should follow. Then fill it in as a poor match and check under Runs that the workflow stopped at the condition.",
    changes: [
      {
        title: "Keep every lead",
        text: "Add an Airtable step on the No path, so weaker leads are saved instead of only skipped.",
      },
      {
        title: "Change the limit",
        text: "Raise the number in the condition to 8 when too many messages arrive.",
      },
    ],
    goodToKnow: [
      "The same answers can get a slightly different score on another day. Treat it as a way to sort, not as a fact.",
      "Do not use an AI score to decide on jobs, loans or housing.",
    ],
    related: ["webhook-to-airtable", "form-sorting", "shopify-orders"],
  },
  "form-to-discord": {
    slug: "google-forms-to-discord",
    title: "Send Google Forms responses to Discord",
    description:
      "Post every new Google Forms response in a Discord channel, with each question in bold and the answer under it. Setup steps and free file.",
    answer:
      "This automation posts each new Google Forms response in a Discord channel. Every question is shown in bold with its answer below, and the message is there seconds after the form is submitted.",
    whenToUse: [
      "You run a community, class or game server and use a form for applications or sign-ups.",
      "Your team talks on Discord and nobody opens the results sheet.",
      "You want the answers as they are, without AI in between.",
    ],
    stepNotes: {
      start:
        "Starts when someone submits the form. The answers arrive with their question titles.",
      discordMessage:
        "Goes through all answers and writes one block for each. New questions show up by themselves, because the step does not name them one by one.",
    },
    tryIt:
      "Submit your form once. The message should appear in the channel, with every question you asked.",
    changes: [
      {
        title: "Show one answer only",
        text: 'Use {{lookup googleForm.responses "Your name"}} with the exact title of the question.',
      },
      {
        title: "Post in Slack",
        text: "Swap the Discord step for a Slack step, and change **bold** to *bold*, which is how Slack writes it.",
      },
    ],
    goodToKnow: [
      "Discord allows 2,000 characters in a message. Longer answers are cut.",
      "Everyone in the channel sees the answers. Use a private channel for personal data.",
    ],
    related: ["form-to-notion", "form-to-github", "feed-to-discord"],
  },
  "form-to-github": {
    slug: "google-forms-to-github-issues",
    title: "Create GitHub issues from Google Forms",
    description:
      "Turn bug reports from a Google Form into GitHub issues. AI writes a clear title, a label and a summary, and keeps the original answers.",
    answer:
      "When someone reports a problem in your Google Form, Gemini writes a short title, picks a label and sums up what happens. M9M then creates a GitHub issue with that summary and all original answers.",
    whenToUse: [
      "Your users or colleagues do not have a GitHub account.",
      'Reports arrive with titles like "it is broken" and someone has to rewrite them.',
      "You want all reports in one list, with the full original text.",
    ],
    stepNotes: {
      start: "Starts when a report is submitted in your form.",
      report:
        "Asks Gemini for three fields: a title of at most ten words, one of three labels, and a short summary.",
      issue:
        "Creates the issue in the repository you choose. The text starts with the summary, followed by every question and answer.",
    },
    personalize:
      "Use label names that exist in your repository. The prompt offers bug, enhancement and question, which GitHub adds to new repositories.",
    tryIt:
      "Send a messy bug report through the form. Open the issue and compare the title with what you wrote.",
    changes: [
      {
        title: "Tell the developers",
        text: "Add a Slack step after the issue and use {{issue.issueUrl}} to share the link.",
      },
      {
        title: "Work without AI",
        text: "Remove the AI step and use one form answer as the title. You then need only a GitHub token.",
      },
    ],
    goodToKnow: [
      "In a public repository everyone can read the issue. Do not ask for private data in the form.",
      "M9M does not search for duplicates, so two people can report the same bug.",
    ],
    related: ["github-issue-to-slack", "form-reply", "gitlab-alerts"],
  },
  "form-to-notion": {
    slug: "google-forms-to-notion",
    title: "Save Google Forms responses to Notion",
    description:
      "Add each Google Forms response to a Notion database as its own page, with all questions and answers inside. Setup steps and a free file.",
    answer:
      "Each new Google Forms response becomes a page in your Notion database. The page gets a title and holds every question with its answer, so you can sort, comment on and assign responses in Notion.",
    whenToUse: [
      "You already plan your work in Notion and copy form answers there by hand.",
      "You want to give each response an owner or a status.",
      "You collect applications, requests or interview notes with a form.",
    ],
    stepNotes: {
      start: "Starts when someone submits your form.",
      notionPage:
        "Adds one page to the database. The title names the form, and the page text lists all questions and answers.",
    },
    personalize:
      "Your database may have more columns, such as Email or Status. After you choose the database, M9M shows them and you can fill each with a form answer.",
    tryIt:
      "Submit the form and open the database. The new page should be there a few seconds later.",
    changes: [
      {
        title: "Use a better title",
        text: 'Put {{lookup googleForm.responses "Your name"}} in the title, with the exact name of your question.',
      },
      {
        title: "Tell someone about it",
        text: "Add a Slack step and share {{notionPage.pageUrl}}, the link to the new page.",
      },
    ],
    goodToKnow: [
      "M9M adds pages. It does not change or delete existing ones.",
      "Notion shows a database to M9M only after you add your connection to it.",
    ],
    related: ["feed-to-notion", "webhook-to-airtable", "form-to-discord"],
  },
};
