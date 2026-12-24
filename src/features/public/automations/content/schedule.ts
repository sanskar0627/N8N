import type { AutomationLibrary } from "../types";

export const SCHEDULE_AUTOMATIONS: AutomationLibrary = {
  "website-down": {
    slug: "website-down-alert-telegram",
    title: "Get a Telegram alert when your website is down",
    description:
      "Check your website every hour and get a Telegram message when it does not answer twice in a row. Steps, settings and a free workflow file.",
    answer:
      "This automation opens your website every hour. If the page does not answer, it waits 30 seconds, tries again, and sends you a Telegram message only when the second try fails too.",
    whenToUse: [
      "You run a small site or shop and want to know about an outage before your visitors write to you.",
      "You want fewer false alarms. One slow answer is not enough to wake you up.",
      "An hourly check is enough. If you need checks every few seconds from many countries, use a dedicated uptime service.",
    ],
    stepNotes: {
      start: "Starts the check once an hour, on the hour.",
      website:
        "Asks for the page, just as a visitor would. Keep going is on, so a failed request does not stop the workflow. The next step can then look at the result.",
      isUp: "Looks at the ok value of the request. It is true when the page answered without an error. When the answer is Yes, nothing else happens.",
      pause:
        "Gives the site half a minute to recover. Many short problems are over by then.",
      secondTry: "Opens the same page a second time, with the same settings.",
      isStillDown: "Goes on only when the second try failed too.",
      alert:
        "Sends the alert to your phone. The second line holds the reason, such as a timeout or an error code.",
    },
    personalize:
      'Change https://example.com to your own address in both request steps, "Open the page" and "Try once more".',
    tryIt:
      "Put an address that does not exist in both request steps and press Run workflow. After about half a minute the message arrives in Telegram. Then put your real address back.",
    changes: [
      {
        title: "Check more often",
        text: "Open the first step and choose Every 5 minutes. That is the shortest time between two runs.",
      },
      {
        title: "Tell the whole team",
        text: "Replace the Telegram step with a Slack or Discord step and keep the same message.",
      },
    ],
    goodToKnow: [
      "While the site stays down you get one message each hour, because every check is a new run.",
      "The check runs from the M9M server. A problem in only one country may not show up.",
    ],
    related: ["workflow-failed-telegram", "webhook-to-telegram", "rain-alert"],
  },
  "rain-alert": {
    slug: "rain-alert-telegram",
    title: "Get a Telegram message when it will rain today",
    description:
      "Check the forecast for your city every morning and get a Telegram message only on days when rain is likely. No weather API key needed.",
    answer:
      "Every morning this automation reads today's forecast for your city. When the chance of rain is above 50%, your Telegram bot tells you to take an umbrella. On dry days it stays silent.",
    whenToUse: [
      "You never open a weather app before you leave the house.",
      "You plan outdoor work, deliveries or sport and want a warning only when it matters.",
      "You want a first schedule to learn from. The weather data is free and needs no key.",
    ],
    stepNotes: {
      start:
        "Runs once a day at 7:30 in the morning, in the time zone you choose.",
      city: "Holds the name of your city. The other steps read it from here, so you change it in one place.",
      place:
        "Asks the Open-Meteo place search where the city is. It returns the latitude and longitude that the forecast needs.",
      forecast:
        "Gets one day of forecast for that spot: the highest chance of rain and the highest temperature.",
      willRain:
        "Compares today's chance of rain with 50. Anything above goes on, anything else ends the run.",
      umbrella:
        "Writes the message with the name of the place, the chance of rain and the temperature.",
    },
    personalize: 'Open "Type your city" and replace London with your own city.',
    tryIt:
      'Set the number in "Will it rain?" to 0 and press Run workflow. Unless the chance of rain is exactly zero, you get the message right away. Put 50 back when it works.',
    changes: [
      {
        title: "Warn earlier or later",
        text: "Lower the number in the condition to 30 if you prefer to be warned too often rather than too late.",
      },
      {
        title: "Watch for heat instead",
        text: "The forecast step already gets the highest temperature. Let the condition check temperature_2m_max and change the message.",
      },
    ],
    goodToKnow: [
      "If two places share a name, the search takes the first one. If the forecast looks wrong, write the coordinates of your city into the forecast request.",
      "Open-Meteo asks for a paid plan when you use its data for business.",
    ],
    related: ["currency-alert", "daily-news", "website-down"],
  },
  "currency-alert": {
    slug: "exchange-rate-alert-telegram",
    title: "Get an exchange rate alert on Telegram",
    description:
      "Watch one currency pair every day and get a Telegram message when the rate goes above your number. Uses free reference rates, no key needed.",
    answer:
      "This automation reads the exchange rate once a day and compares it with a number you choose. When the rate is higher, you get a Telegram message with the exact value.",
    whenToUse: [
      "You are paid in one currency, live with another, and want to change money on a good day.",
      "You pay suppliers abroad and want to notice when a rate crosses your limit.",
      "You need a daily look, not live trading data.",
    ],
    stepNotes: {
      start: "Runs every day at 5:30 in the afternoon, in your time zone.",
      rate: "Asks the free Frankfurter service for the latest US dollar to Indian rupee rate. It uses the daily reference rates of the European Central Bank.",
      isHigh:
        "Compares the rate with your number, 90 in this example. The run ends here when the rate is lower.",
      rateAlert: "Sends the exact rate to your phone.",
    },
    personalize:
      'In "Get the rate", change base=USD and symbols=INR to your two currencies. Then replace INR with your currency code in the condition and in the message.',
    tryIt:
      "Set the number in the condition far below today's rate and press Run workflow. The message should arrive with the current rate. Then set the number you really want.",
    changes: [
      {
        title: "Get told when it falls",
        text: 'Change "is greater than" to "is less than" in the condition. This is useful when you want to buy the other currency.',
      },
      {
        title: "Keep a list",
        text: "Add an Airtable or Notion step after the request to save the rate each day.",
      },
    ],
    goodToKnow: [
      "Reference rates change on working days only. Your bank's own rate will be a little different.",
      "You get a message every day while the rate stays above your number.",
    ],
    related: ["weekly-digest", "rain-alert", "price-finder"],
  },
  "daily-news": {
    slug: "daily-ai-tech-news-telegram",
    title: "Send a daily AI news summary to Telegram",
    description:
      "Every morning AI picks five tech stories from Hacker News, writes one short line for each and sends the list with links to your Telegram.",
    answer:
      "Each morning this automation gets the stories on the front page of Hacker News, lets Gemini choose the five most interesting ones, and sends you one short line and a link for each on Telegram.",
    whenToUse: [
      "You want to follow tech news in one minute instead of half an hour of scrolling.",
      "You run a Telegram group or channel for your team and want a small daily post.",
      "You want to see how a schedule, a web request and an AI step work together.",
    ],
    stepNotes: {
      start: "Runs every day at 8:00 in the morning, in your time zone.",
      topStories:
        "Gets 15 front page stories with their title, link and points from the public Hacker News search. No key is needed.",
      newsSummary:
        "Gives the list to Gemini and asks for five short lines in plain words, each with its link. The model sees titles and links, not the full articles.",
      newsMessage: "Sends the text from the AI step to your chat.",
    },
    tryIt:
      "Press Run workflow. You do not have to wait until morning. The summary should reach Telegram after a few seconds.",
    changes: [
      {
        title: "Follow your own subject",
        text: "In the request address, change search to search_by_date and tags=front_page to tags=story, and add query=postgres or any word you care about. You then get the newest stories on that subject.",
      },
      {
        title: "Write in another language",
        text: 'Add a sentence such as "Answer in Spanish" to the prompt.',
      },
    ],
    goodToKnow: [
      "The summary is based on titles only, so open the link before you repeat a claim.",
      "A Telegram message holds up to 4,096 characters. Five short lines fit easily.",
    ],
    related: ["feed-to-discord", "weekly-digest", "telegram-chatbot"],
  },
  "standup-reminder": {
    slug: "daily-standup-reminder-slack",
    title: "Send a daily standup reminder to Slack",
    description:
      "Post the three standup questions in a Slack channel every workday at a set time. Two steps, no Slack bot to code, free workflow file.",
    answer:
      "This automation posts three standup questions in your Slack channel from Monday to Friday at 9:45. People answer in a thread under the message, so nobody has to remember to start it.",
    whenToUse: [
      "Your team works in different places and writes its standup instead of meeting.",
      "The person who usually asks is on holiday and the habit stops.",
      "You want a simple message at a fixed time, without paying for a standup tool.",
    ],
    stepNotes: {
      start:
        "Runs at 9:45 in the morning from Monday to Friday. The time zone is part of the setting, so summer time is handled for you.",
      reminder:
        "Posts the greeting and the three questions. The text is yours to change. It uses a Slack webhook that belongs to one channel.",
    },
    personalize:
      "Write the questions the way your team talks, and set the time a few minutes before you want the answers.",
    tryIt:
      "Press Run workflow. The message shows up in the channel at once, even at the weekend.",
    changes: [
      {
        title: "Make it weekly",
        text: "Choose Weekly in the schedule and pick Friday to ask for a short review of the week.",
      },
      {
        title: "Use Discord",
        text: "Replace the Slack step with a Discord step. The same text works.",
      },
    ],
    goodToKnow: [
      "M9M posts the question but does not read the answers. It cannot tell you who did not reply.",
      "Public holidays are not skipped. Turn the schedule off for that day if the message would bother people.",
    ],
    related: ["weekly-digest", "github-issue-to-slack", "form-reply"],
  },
  "weekly-digest": {
    slug: "weekly-email-digest",
    title: "Send a weekly email digest automatically",
    description:
      "Collect data from two web services every Monday and send one plain email with top tech stories and exchange rates. A base for your own digest.",
    answer:
      "Every Monday at 8:00 this automation gets the top tech stories and the latest exchange rates at the same time, puts both into one email and sends it to you.",
    whenToUse: [
      "You read the same few websites every Monday and would like them in one email.",
      "You need a pattern for a report that joins several sources.",
      "You want the email to arrive even when one of the sources has a problem.",
    ],
    stepNotes: {
      start: "Runs every Monday at 8:00 in the morning, in your time zone.",
      topStories:
        "Gets the Hacker News front page. Keep going is on, so the email is still sent when this source is down.",
      exchangeRates:
        "Gets the value of one US dollar in four currencies. It runs at the same time as the step above, because neither needs the other.",
      digest:
        'Waits for both answers and writes the email. If a list is empty, the text says "No stories today." or "No rates today." instead of leaving a gap.',
    },
    tryIt:
      "Press Run workflow and look in your inbox. Check the spam folder too when you use the Resend test sender.",
    changes: [
      {
        title: "Add your own numbers",
        text: "Add a third request step after the schedule, connect it to the email step, and write its values into the message.",
      },
      {
        title: "Let AI write the opening",
        text: "Put a Gemini step before the email and ask for two sentences about the stories.",
      },
    ],
    goodToKnow: [
      "Without your own domain in Resend, you can only send to the address you signed up with.",
      "Emails are plain text. M9M does not design newsletters with pictures and buttons.",
    ],
    related: ["daily-news", "feed-to-notion", "currency-alert"],
  },
};
