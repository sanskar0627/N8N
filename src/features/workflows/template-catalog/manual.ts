import { NodeType } from "@/generated/prisma/enums";
import {
  after,
  ai,
  condition,
  findPlace,
  httpRequest,
  ifNo,
  ifYes,
  manual,
  NEWS_PROMPT,
  PLACE_NAME,
  PLACE_QUERY,
  TOP_STORIES_URL,
  type WorkflowTemplate,
  writeText,
  writeValues,
} from "./steps";

const DOWNLOADS_URL = "https://api.npmjs.org/downloads/point/last-week";
const DOWNLOAD_COUNTS =
  "Downloads last week\n{{names.first}}: {{firstCount.httpResponse.data.downloads}}\n{{names.second}}: {{secondCount.httpResponse.data.downloads}}";
const STATION_MAP =
  "See the spot: https://www.openstreetmap.org/?mlat={{station.httpResponse.data.iss_position.latitude}}&mlon={{station.httpResponse.data.iss_position.longitude}}&zoom=3";
const SECOND_MODEL = "z-ai/glm-5.3:free";

const didFindPlace = () =>
  condition("Did we find it?", "isFound", {
    value: PLACE_NAME,
    operator: "is_not_empty",
    compare: "",
  });

const askForAnotherCity = () =>
  ifNo(
    "isFound",
    writeText(
      "Ask for another city",
      "notFound",
      "We couldn't find {{city.text}}. Check the spelling, or try a bigger city nearby.",
    ),
  );

export const MANUAL_TEMPLATES: readonly WorkflowTemplate[] = [
  {
    id: "exchange-rates",
    name: "Today's exchange rates",
    benefit: "See what a dollar is worth in other currencies.",
    steps: [
      manual(),
      httpRequest(
        "Get the rates",
        "exchangeRates",
        "https://api.frankfurter.dev/v1/latest?base=USD&symbols=EUR,GBP,INR,JPY",
      ),
      writeText(
        "List the rates",
        "rateList",
        "One US dollar is worth:\n{{#each exchangeRates.httpResponse.data.rates}}\n{{@key}}: {{this}}\n{{/each}}",
      ),
    ],
  },
  {
    id: "city-weather",
    name: "Weather in any city",
    benefit: "Type a city and see the next five days.",
    steps: [
      manual(),
      writeText("Type your city", "city", "Lisbon"),
      findPlace("Find it on the map", "{{city.text}}"),
      didFindPlace(),
      ifYes(
        "isFound",
        httpRequest(
          "Get the forecast",
          "forecast",
          `https://api.open-meteo.com/v1/forecast?${PLACE_QUERY}&daily=temperature_2m_min,temperature_2m_max,precipitation_probability_max&forecast_days=5&timezone=auto`,
        ),
      ),
      writeText(
        "List the days",
        "weather",
        `Weather in ${PLACE_NAME}\n{{#each forecast.httpResponse.data.daily.time}}\n{{this}}: {{lookup ../forecast.httpResponse.data.daily.temperature_2m_min @index}} to {{lookup ../forecast.httpResponse.data.daily.temperature_2m_max @index}} °C, chance of rain {{lookup ../forecast.httpResponse.data.daily.precipitation_probability_max @index}}%\n{{/each}}`,
      ),
      askForAnotherCity(),
    ],
  },
  {
    id: "clean-air",
    name: "Is the air clean today?",
    benefit: "Check the air in your city before you go for a run.",
    steps: [
      manual(),
      writeText("Type your city", "city", "Delhi"),
      findPlace("Find it on the map", "{{city.text}}"),
      didFindPlace(),
      ifYes(
        "isFound",
        httpRequest(
          "Measure the air",
          "air",
          `https://air-quality-api.open-meteo.com/v1/air-quality?${PLACE_QUERY}&current=us_aqi,pm2_5`,
        ),
      ),
      condition("Is it clean?", "isClean", {
        value: "{{air.httpResponse.data.current.us_aqi}}",
        operator: "less_than",
        compare: "101",
      }),
      ifYes(
        "isClean",
        writeText(
          "Good to go",
          "goodAir",
          `Go outside. The air in ${PLACE_NAME} is fine.\nAir quality index: {{air.httpResponse.data.current.us_aqi}}`,
        ),
      ),
      ifNo(
        "isClean",
        writeText(
          "Better stay in",
          "badAir",
          `{{#if air.httpResponse.data.current.us_aqi}}Better stay inside. The air in ${PLACE_NAME} is not good.\nAir quality index: {{air.httpResponse.data.current.us_aqi}}{{else}}Nobody measured the air in ${PLACE_NAME} right now. Try a bigger city nearby.{{/if}}`,
        ),
      ),
      askForAnotherCity(),
    ],
  },
  {
    id: "earthquakes",
    name: "Strongest earthquakes this month",
    benefit: "See the five biggest ones in the world and where they hit.",
    steps: [
      manual(),
      httpRequest(
        "Get the earthquakes",
        "quakes",
        "https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&orderby=magnitude&minmagnitude=5&limit=5",
      ),
      writeText(
        "List them",
        "quakeList",
        "Strongest earthquakes in the last 30 days\n{{#each quakes.httpResponse.data.features}}\n{{properties.mag}}: {{properties.place}}\n{{else}}\nNone this month.\n{{/each}}",
      ),
    ],
  },
  {
    id: "space-station",
    name: "Where is the space station?",
    benefit: "Find out if astronauts are above land or sea right now.",
    steps: [
      manual(),
      httpRequest(
        "Find the station",
        "station",
        "http://api.open-notify.org/iss-now.json",
      ),
      httpRequest(
        "Look at the ground",
        "ground",
        "https://api.open-meteo.com/v1/elevation?latitude={{station.httpResponse.data.iss_position.latitude}}&longitude={{station.httpResponse.data.iss_position.longitude}}",
      ),
      condition("Is it over land?", "isOverLand", {
        value: "{{ground.httpResponse.data.elevation.0}}",
        operator: "greater_than",
        compare: "0",
      }),
      ifYes(
        "isOverLand",
        writeText(
          "Above land",
          "overLand",
          `The space station is above land right now.\n${STATION_MAP}`,
        ),
      ),
      ifNo(
        "isOverLand",
        writeText(
          "Above the sea",
          "overSea",
          `The space station is above the sea right now.\n${STATION_MAP}`,
        ),
      ),
    ],
  },
  {
    id: "service-status",
    name: "Is it them or is it me?",
    benefit: "Check if GitHub and Cloudflare have problems right now.",
    steps: [
      manual(),
      after(
        ["start"],
        httpRequest(
          "Ask GitHub",
          "github",
          "https://www.githubstatus.com/api/v2/status.json",
          { keepGoing: true },
        ),
      ),
      after(
        ["start"],
        httpRequest(
          "Ask Cloudflare",
          "cloudflare",
          "https://www.cloudflarestatus.com/api/v2/status.json",
          { keepGoing: true },
        ),
      ),
      after(
        ["github", "cloudflare"],
        writeValues("Compare the answers", "status", {
          GitHub:
            "{{#if github.ok}}{{github.httpResponse.data.status.description}}{{else}}No answer{{/if}}",
          Cloudflare:
            "{{#if cloudflare.ok}}{{cloudflare.httpResponse.data.status.description}}{{else}}No answer{{/if}}",
        }),
      ),
    ],
  },
  {
    id: "package-race",
    name: "Which code package is more popular?",
    benefit: "Compare last week's downloads of two npm packages.",
    steps: [
      manual(),
      writeValues("Name two packages", "names", {
        first: "react",
        second: "vue",
      }),
      after(
        ["names"],
        httpRequest(
          "Count the first",
          "firstCount",
          `${DOWNLOADS_URL}/{{names.first}}`,
        ),
      ),
      after(
        ["names"],
        httpRequest(
          "Count the second",
          "secondCount",
          `${DOWNLOADS_URL}/{{names.second}}`,
        ),
      ),
      after(
        ["firstCount", "secondCount"],
        condition("Does the first win?", "firstWins", {
          value: "{{firstCount.httpResponse.data.downloads}}",
          operator: "greater_than",
          compare: "{{secondCount.httpResponse.data.downloads}}",
        }),
      ),
      ifYes(
        "firstWins",
        writeText(
          "The first wins",
          "firstResult",
          `{{names.first}} is more popular.\n${DOWNLOAD_COUNTS}`,
        ),
      ),
      ifNo(
        "firstWins",
        writeText(
          "The second wins",
          "secondResult",
          `{{names.second}} is at least as popular.\n${DOWNLOAD_COUNTS}`,
        ),
      ),
    ],
  },
  {
    id: "reading-list",
    name: "What developers read today",
    benefit: "Get today's top tech stories as a list of links.",
    steps: [
      manual(),
      httpRequest("Get the stories", "topStories", TOP_STORIES_URL),
      writeText(
        "Make the list",
        "readingList",
        "Today's top stories\n{{#each topStories.httpResponse.data.hits}}\n{{title}}\n{{#if url}}{{url}}{{else}}A discussion without a link{{/if}}\n{{/each}}",
      ),
    ],
  },
  {
    id: "website-check",
    name: "Check a website is up",
    benefit: "Open any page and see whether it answers.",
    steps: [
      manual(),
      httpRequest("Open the page", "websiteCheck", "https://example.com"),
    ],
  },
  {
    id: "news-summary",
    name: "Tech news in five lines",
    benefit: "Fetch today's top stories and let AI sum them up.",
    steps: [
      manual(),
      httpRequest("Top stories", "topStories", TOP_STORIES_URL),
      ai("Sum up the news", NodeType.GEMINI, "newsSummary", {
        userPrompt: NEWS_PROMPT,
      }),
    ],
  },
  {
    id: "free-ai-ideas",
    name: "Ask a free AI model",
    benefit: "One OpenRouter key, no payment. Change the question to yours.",
    steps: [
      manual(),
      ai("Ask for ideas", NodeType.OPENROUTER, "ideas", {
        userPrompt:
          "Give me five small habits that make a workday calmer. One short line each.",
      }),
    ],
  },
  {
    id: "compare-models",
    name: "Compare two AI models",
    benefit: "Ask both the same question and read the answers together.",
    steps: [
      manual(),
      writeText(
        "Write your question",
        "question",
        "Explain in three short sentences why the sky is blue.",
      ),
      after(
        ["question"],
        ai("Ask the first model", NodeType.OPENROUTER, "firstAnswer", {
          userPrompt: "{{question.text}}",
        }),
      ),
      after(
        ["question"],
        ai("Ask the second model", NodeType.OPENROUTER, "secondAnswer", {
          userPrompt: "{{question.text}}",
          model: SECOND_MODEL,
        }),
      ),
      after(
        ["firstAnswer", "secondAnswer"],
        writeValues("Side by side", "comparison", {
          Question: "{{question.text}}",
          "First model": "{{firstAnswer.aiResponse}}",
          "Second model": "{{secondAnswer.aiResponse}}",
        }),
      ),
    ],
  },
  {
    id: "content-repurposing",
    name: "Turn one idea into three posts",
    benefit: "Write a few notes. Get a LinkedIn post, a tweet and an email.",
    steps: [
      manual(),
      writeText(
        "Write your notes",
        "notes",
        "- We launched a new version today\n- It is faster and easier to use\n- Everyone can try it for free",
      ),
      ai("Write the posts", NodeType.GEMINI, "posts", {
        userPrompt:
          'Turn these notes into three posts:\n\n{{notes.text}}\n\nOnly use facts from the notes. Reply with these fields:\n"linkedin": a friendly post of at most 80 words\n"tweet": one post of at most 250 characters\n"email": a short newsletter text with a greeting',
        answerAsJson: true,
      }),
      writeValues("Ready to copy", "ready", {
        LinkedIn: "{{posts.data.linkedin}}",
        Tweet: "{{posts.data.tweet}}",
        Newsletter: "{{posts.data.email}}",
      }),
    ],
  },
  {
    id: "price-finder",
    name: "Pull the price out of any text",
    benefit: "Paste an offer and AI finds the product, price and stock.",
    steps: [
      manual(),
      writeText(
        "Paste the text",
        "offer",
        "Trail Runner 5, our lightest running shoe yet. Now 89.95 EUR instead of 120. Only a few pairs left, order today!",
      ),
      ai("Find the details", NodeType.GEMINI, "details", {
        userPrompt:
          'Read this offer:\n\n{{offer.text}}\n\nReply with these fields:\n"product": the name of the product\n"price": the current price as a number\n"currency": such as EUR\n"inStock": true if it can be bought now, otherwise false',
        answerAsJson: true,
      }),
      condition("Is it in stock?", "isInStock", {
        value: "{{details.data.inStock}}",
        operator: "is_true",
        compare: "",
      }),
      ifYes(
        "isInStock",
        writeText(
          "You can buy it",
          "available",
          "{{details.data.product}} is in stock for {{details.data.price}} {{details.data.currency}}.",
        ),
      ),
      ifNo(
        "isInStock",
        writeText(
          "Sold out",
          "soldOut",
          "{{details.data.product}} is sold out right now.",
        ),
      ),
    ],
  },
];
