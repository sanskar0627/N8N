import { NodeType } from "@/generated/prisma/enums";
import {
  after,
  ai,
  condition,
  email,
  findPlace,
  httpRequest,
  ifNo,
  ifYes,
  message,
  NEWS_PROMPT,
  PLACE_NAME,
  PLACE_QUERY,
  schedule,
  TOP_STORIES_URL,
  telegram,
  type WorkflowTemplate,
  wait,
  writeText,
} from "./steps";

export const SCHEDULE_TEMPLATES: readonly WorkflowTemplate[] = [
  {
    id: "website-down",
    name: "Get told when a website is down",
    benefit: "Checks every hour, tries twice, then alerts you on Telegram.",
    steps: [
      schedule("Every hour", { mode: "hourly", minute: 0 }),
      httpRequest("Open the page", "website", "https://example.com", {
        keepGoing: true,
      }),
      condition("Is it up?", "isUp", {
        value: "{{website.ok}}",
        operator: "is_true",
        compare: "",
      }),
      ifNo("isUp", wait("Wait a moment", "pause", 30)),
      httpRequest("Try once more", "secondTry", "https://example.com", {
        keepGoing: true,
      }),
      condition("Is it still down?", "isStillDown", {
        value: "{{secondTry.ok}}",
        operator: "is_false",
        compare: "",
      }),
      ifYes(
        "isStillDown",
        telegram(
          "Tell me it is down",
          "alert",
          "Your website is not answering.\n{{secondTry.error}}",
        ),
      ),
    ],
  },
  {
    id: "rain-alert",
    name: "Know when to take an umbrella",
    benefit:
      "Checks the weather and tells you on Telegram only if it will rain.",
    steps: [
      schedule("Every morning", { mode: "daily", time: "07:30" }),
      writeText("Type your city", "city", "London"),
      findPlace("Find it on the map", "{{city.text}}"),
      httpRequest(
        "Get today's forecast",
        "forecast",
        `https://api.open-meteo.com/v1/forecast?${PLACE_QUERY}&daily=precipitation_probability_max,temperature_2m_max&forecast_days=1&timezone=auto`,
      ),
      condition("Will it rain?", "willRain", {
        value:
          "{{forecast.httpResponse.data.daily.precipitation_probability_max.0}}",
        operator: "greater_than",
        compare: "50",
      }),
      ifYes(
        "willRain",
        telegram(
          "Tell me to take one",
          "umbrella",
          `Take an umbrella! The chance of rain in ${PLACE_NAME} is {{forecast.httpResponse.data.daily.precipitation_probability_max.0}}% today, with up to {{forecast.httpResponse.data.daily.temperature_2m_max.0}} °C.`,
        ),
      ),
    ],
  },
  {
    id: "currency-alert",
    name: "Watch a currency for me",
    benefit: "Get a Telegram message when a rate goes above your number.",
    steps: [
      schedule("Every day", { mode: "daily", time: "17:30" }),
      httpRequest(
        "Get the rate",
        "rate",
        "https://api.frankfurter.dev/v1/latest?base=USD&symbols=INR",
      ),
      condition("Is it above my number?", "isHigh", {
        value: "{{rate.httpResponse.data.rates.INR}}",
        operator: "greater_than",
        compare: "90",
      }),
      ifYes(
        "isHigh",
        telegram(
          "Tell me the rate",
          "rateAlert",
          "One US dollar is now worth {{rate.httpResponse.data.rates.INR}} Indian rupees.",
        ),
      ),
    ],
  },
  {
    id: "daily-news",
    name: "Morning tech news on your phone",
    benefit: "AI picks five stories a day and sends them on Telegram.",
    steps: [
      schedule("Every morning", { mode: "daily", time: "08:00" }),
      httpRequest("Top stories", "topStories", TOP_STORIES_URL),
      ai("Sum up the news", NodeType.GEMINI, "newsSummary", {
        userPrompt: NEWS_PROMPT,
      }),
      telegram(
        "Send the news",
        "newsMessage",
        "{{newsSummary.geminiResponse}}",
      ),
    ],
  },
  {
    id: "standup-reminder",
    name: "Remind the team about standup",
    benefit: "Asks three short questions on Slack every workday.",
    steps: [
      schedule("Every workday", { mode: "weekdays", time: "09:45" }),
      message(
        "Ask the team",
        NodeType.SLACK,
        "reminder",
        "Good morning! Standup time. Reply here with:\n1. What did you finish yesterday?\n2. What will you do today?\n3. Is anything in your way?",
      ),
    ],
  },
  {
    id: "weekly-digest",
    name: "Weekly digest by email",
    benefit: "Start Monday with top stories and exchange rates in one email.",
    steps: [
      schedule("Every Monday", { mode: "weekly", days: [1], time: "08:00" }),
      after(
        ["start"],
        httpRequest("Top stories", "topStories", TOP_STORIES_URL, {
          keepGoing: true,
        }),
      ),
      after(
        ["start"],
        httpRequest(
          "Exchange rates",
          "exchangeRates",
          "https://api.frankfurter.dev/v1/latest?base=USD&symbols=EUR,GBP,INR,JPY",
          { keepGoing: true },
        ),
      ),
      after(
        ["topStories", "exchangeRates"],
        email("Email the digest", "digest", {
          subject: "Your weekly digest",
          content:
            "Good morning!\n\nTop stories\n{{#each topStories.httpResponse.data.hits}}\n- {{title}} {{url}}\n{{else}}\nNo stories today.\n{{/each}}\n\nOne US dollar is worth\n{{#each exchangeRates.httpResponse.data.rates}}\n- {{this}} {{@key}}\n{{else}}\nNo rates today.\n{{/each}}",
        }),
      ),
    ],
  },
];
