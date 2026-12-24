import type { AutomationLibrary } from "../types";

export const MANUAL_AUTOMATIONS: AutomationLibrary = {
  "compare-models": {
    slug: "compare-two-ai-models",
    title: "Compare two AI models with the same prompt",
    description:
      "Ask two AI models the same question at the same time and read both answers next to each other. One OpenRouter key, free models to start.",
    answer:
      "Write one question and this workflow sends it to two AI models at the same time. When both are done, you see the question and the two answers together in one result.",
    whenToUse: [
      "You have to choose a model for a task and want to test it with your own text.",
      "You want to know if a free or small model is good enough before you pay for a large one.",
      "You change a prompt and want to see its effect on two models.",
    ],
    stepNotes: {
      start: "You start this one yourself with the Run workflow button.",
      question:
        "Holds your question. Both AI steps read it from here, so they always get the same text.",
      firstAnswer: "Sends the question to the first model through OpenRouter.",
      secondAnswer:
        "Sends the same question to another model. Both requests run at the same time.",
      comparison:
        "Waits for both and puts the question and the answers into three named values.",
    },
    personalize:
      "Use a real question from your work. A general question makes most models look alike.",
    tryIt:
      "Press Run workflow and open the result of the last step. Run it two or three times, because models do not always answer the same way.",
    changes: [
      {
        title: "Add a judge",
        text: "Add a third AI step at the end. Give it both answers and ask which one is more correct and why.",
      },
      {
        title: "Compare other providers",
        text: "Replace one step with Gemini, Anthropic or Mistral and use your own key for it. Then choose the new answer in the last step.",
      },
    ],
    goodToKnow: [
      "Free models on OpenRouter have daily limits and are sometimes busy. Try again later or choose another one.",
      "One question is not a benchmark. Use at least five or ten before you decide.",
    ],
    related: ["content-repurposing", "price-finder", "telegram-chatbot"],
  },
  "content-repurposing": {
    slug: "turn-notes-into-social-posts-ai",
    title: "Turn notes into LinkedIn, X and email posts with AI",
    description:
      "Write a few notes once and let AI make a LinkedIn post, a short post for X and a newsletter text, using only the facts in your notes.",
    answer:
      "Write a few short notes and this workflow turns them into three texts: a LinkedIn post, a short post for X and a newsletter. The AI is told to use only the facts in your notes.",
    whenToUse: [
      "You announce something small, such as a release or an event, in more than one place.",
      "You know what to say but the different lengths and styles take time.",
      "You want to read and edit each text before you post it.",
    ],
    stepNotes: {
      start: "You start this one yourself with the Run workflow button.",
      notes:
        "Holds your notes. Short points are enough. The better the facts, the better the posts.",
      posts:
        "Asks Gemini for three fields with a length limit for each: 80 words for LinkedIn, 250 characters for X, and a newsletter text with a greeting.",
      ready: "Gives each text its own name, so you can copy one at a time.",
    },
    personalize:
      "Replace the example notes with your own. Add one line about your tone to the prompt, such as calm, funny or formal.",
    tryIt:
      "Press Run workflow with the example notes first. Open the last step to see the three texts.",
    changes: [
      {
        title: "Send the newsletter to yourself",
        text: "Add an Email step at the end and use {{ready.Newsletter}} as the message.",
      },
      {
        title: "Start from a blog post",
        text: "Replace the first two steps with an RSS trigger, and use {{rss.content}} instead of {{notes.text}} in the prompt. New posts on your site then create the texts by themselves.",
      },
    ],
    goodToKnow: [
      "M9M does not post to LinkedIn or X. You copy the text and post it yourself.",
      "AI can still add a claim you did not make. Read each text before it goes out.",
    ],
    related: ["compare-models", "feed-to-discord", "price-finder"],
  },
  "price-finder": {
    slug: "extract-price-from-text-ai",
    title: "Extract the price from any text with AI",
    description:
      "Paste an offer or product text and AI returns the product, price, currency and stock as separate values that the next step can use.",
    answer:
      "Paste a product text or an offer and Gemini returns four values: product, price, currency and whether it is in stock. The next step can then act on them, for example compare the price with a limit.",
    whenToUse: [
      "You get offers as free text, in emails or chats, and type the numbers into a table.",
      "Each text looks different, so a fixed search pattern does not work.",
      "You want a small example of how to get clean data out of an AI step.",
    ],
    stepNotes: {
      start: "You start this one yourself with the Run workflow button.",
      offer:
        "Holds the text you want to read. The example has an old and a new price on purpose, to show that the model takes the current one.",
      details:
        "Asks for four named fields and returns them as data. The price is a number, so other steps can compare it.",
      isInStock: "Checks whether the product can be bought now.",
      available: "On the Yes path, writes one sentence with the price.",
      soldOut: "On the No path, says that the product is sold out.",
    },
    personalize:
      "Paste one of your own texts and change the field names in the prompt to what you need, such as an invoice number or a delivery date.",
    tryIt:
      "Run it with the example. You should see Trail Runner 5 for 89.95 EUR. Then change the text to say that it is sold out and run it again.",
    changes: [
      {
        title: "Save the values",
        text: "Add an Airtable step and put {{details.data.product}} and {{details.data.price}} into two columns.",
      },
      {
        title: "Read texts as they arrive",
        text: "Replace the first two steps with a Webhook and send the text to its link from another app. In the prompt, use {{webhook.body}} instead of {{offer.text}}.",
      },
    ],
    goodToKnow: [
      "This reads text that you give it. It does not visit shops and does not read pictures or PDF files.",
      "Check the result before you pay or order anything based on it.",
    ],
    related: ["compare-models", "webhook-to-airtable", "currency-alert"],
  },
};
