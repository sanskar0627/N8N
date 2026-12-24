import type { Story } from "./types";

export const stories: Story[] = [
  {
    id: "overview",
    title: "Build it up, piece by piece",
    board: "system",
    steps: [
      {
        title: "It starts with a drawing",
        text: "M9M lets people automate small jobs without code. For example: when an order comes in, send me a message. You draw it: boxes are steps, lines are the order. This is the editor in the browser.",
        why: "A drawing shows the whole flow at a glance. In a long form or in code you would have to imagine it.",
        instead: {
          option: "build the canvas myself",
          reason:
            "Dragging, zooming and connecting boxes well takes months. React Flow already does that, so I could spend my time on what happens after you press Run.",
        },
        question: {
          ask: "Who is it for?",
          answer:
            "Makers and small teams who copy things from one app to another by hand. It is a smaller, simpler take on tools like n8n and Zapier.",
        },
        file: "src/features/editor",
        shown: ["browser"],
        active: ["browser"],
      },
      {
        title: "Add a server",
        text: "The browser can't be trusted to decide who may do what, and it stops when you close the tab. So a server does the real work. Everything goes in through one door called Caddy, which takes care of https.",
        moves: [
          "The browser sends a request over https.",
          "Caddy passes it to the API, which first checks who is asking.",
        ],
        why: "It is one Next.js program for the pages and the API. One thing to build, one thing to run, and both sides share the same types.",
        instead: {
          option: "microservices",
          reason:
            "They help big teams work without waiting for each other. I am one person. I would get network calls, versions and many deploys, and nothing in return.",
        },
        question: {
          ask: "Why your own server and not Vercel?",
          answer:
            "A workflow can run for minutes and a schedule needs something that is always awake. Serverless functions stop after a short time and sleep in between.",
        },
        term: {
          name: "Reverse proxy",
          meaning:
            "A doorman in front of the app. Visitors talk to it, and it passes them on to the right program inside.",
        },
        file: "src/trpc/init.ts",
        hops: [
          { edge: "ask", label: "save this" },
          { edge: "ask-api", label: "save this" },
        ],
        shown: ["browser", "server", "caddy", "api"],
      },
      {
        title: "Add a memory",
        text: "People, workflows, runs and locked keys are kept in Postgres. If the server burns down tomorrow, this is the only part that has to survive.",
        moves: [
          "The API saves the workflow in Postgres, and only for the person who owns it.",
        ],
        why: "The data belongs together, and I need two promises: a save happens completely or not at all, and the same event can never be stored twice. Postgres gives me both.",
        instead: {
          option: "run the database on my own server",
          reason:
            "Then one broken disk takes the app and the data together. Neon hosts it somewhere else and makes backups.",
        },
        question: {
          ask: "Isn't a database in another place slower?",
          answer:
            "Yes, every question takes a small trip. So I ask fewer and bigger questions, for example a whole workflow in one query.",
        },
        file: "prisma/schema.prisma",
        hops: [{ edge: "api-db", label: "workflow" }],
        shown: ["browser", "server", "caddy", "api", "db"],
      },
      {
        title: "Add an engine",
        text: "Now it can run. Pressing Run creates a run. The engine reads the drawing and works out which steps can go now. The steps do the work, up to five at the same time.",
        moves: [
          "The API asks for a new run.",
          "The run is written down first, so it can't get lost.",
          "The engine gets the drawing.",
          "It starts the steps that are ready and looks again each time one finishes.",
        ],
        why: "Deciding what runs next is separate from doing it. So I can add a new kind of step without touching the engine, and test the engine without calling anyone.",
        instead: {
          option: "an existing workflow engine",
          reason:
            "Tools like Temporal are stronger, but they are a whole system to run and learn. My needs fit in a few hundred lines, and I understand every one of them.",
        },
        question: {
          ask: "Why five at the same time?",
          answer:
            "Most steps wait for the internet, so doing several at once saves time. Five keeps it polite to the other services and fair on one small server.",
        },
        file: "src/features/executions/lib/run-steps.ts",
        hops: [
          { edge: "api-start", label: "Run" },
          { edge: "start-db", label: "RUNNING" },
          { edge: "start-engine" },
          { edge: "engine-steps" },
        ],
        lanes: 5,
        shown: [
          "browser",
          "server",
          "caddy",
          "api",
          "db",
          "run-engine",
          "start",
          "engine",
          "steps",
        ],
      },
      {
        title: "Let the steps reach other apps",
        text: "A step can ask an AI model or post to Slack. That needs the person's own key, so keys are locked before they are stored and opened only for the moment a step needs them.",
        moves: [
          "The locked key comes out of Postgres.",
          "It is opened in memory for this one step.",
          "The step makes its call.",
        ],
        why: "These keys belong to other people. If my database leaked, the keys in it should be useless.",
        instead: {
          option: "my own AI key for everybody",
          reason:
            "I would pay for everyone, and one person could use it all up. With their own key they choose the model and see their own costs.",
        },
        question: {
          ask: "How much work is it to add another app?",
          answer:
            "A small function that does the call, a form for its settings and a line in a list. The engine doesn't change.",
        },
        file: "src/features/executions/lib/executor-registry.ts",
        hops: [
          { edge: "lock-db", label: "locked key", back: true },
          { edge: "lock-steps", label: "open key" },
          { edge: "steps-ai", label: "question" },
          { edge: "steps-services", label: "message", together: true },
        ],
        lanes: 2,
        shown: [
          "browser",
          "server",
          "caddy",
          "api",
          "db",
          "run-engine",
          "start",
          "engine",
          "steps",
          "vault",
          "ai",
          "services",
        ],
      },
      {
        title: "Start without a person",
        text: "Pressing Run is only one way. Another app can call M9M when something happens, and a clock can start a workflow at 8 every morning. All three end at the same door: Start a run.",
        moves: [
          "Another app sends an event.",
          "The webhook door checks who sent it.",
          "It asks for a run, and so does the clock when it strikes 8. Both use the same Start a run as the button.",
        ],
        why: "With one door, rules like limits and no duplicates are written once and hold for everybody.",
        instead: {
          option: "a separate path for each way to start",
          reason:
            "I would have three places for the same rules, and sooner or later one of them would be missing something.",
        },
        question: {
          ask: "Why is the scheduler inside the app?",
          answer:
            "It is one less thing to install and watch. The price is that a second server needs a decision about who keeps the time, but the unique id already stops double runs.",
        },
        file: "src/features/executions/lib/start-workflow.ts",
        hops: [
          { edge: "event", label: "new order" },
          { edge: "event-door", label: "new order" },
          { edge: "door-start" },
          { edge: "clock-start", label: "8:00", together: true },
        ],
        shown: [
          "browser",
          "server",
          "caddy",
          "api",
          "db",
          "run-engine",
          "start",
          "engine",
          "steps",
          "vault",
          "ai",
          "services",
          "apps",
          "doors",
          "clock",
        ],
      },
      {
        title: "Show it live",
        text: "People want to see what happens. Each step reports when it starts and when it ends. The status bus passes that on, and a live stream pushes it to the open page, so steps turn green in front of you.",
        moves: [
          "A step tells the status bus: done.",
          "The bus passes it to the live stream.",
          "The stream sends it through Caddy.",
          "The page turns the step green.",
        ],
        why: "The database is the truth. The live view is a bonus: if it drops, nothing is lost.",
        instead: {
          option: "ask the server every second",
          reason:
            "It is easier to build, but slower to watch and mostly wasted, because usually nothing has changed.",
        },
        question: {
          ask: "Why not store every update in the database?",
          answer:
            "They are only interesting for a few seconds. The final result is stored, and that is what people come back to.",
        },
        file: "src/features/executions/lib/status-bus.ts",
        hops: [
          { edge: "steps-bus", label: "done" },
          { edge: "bus-live" },
          { edge: "live-caddy" },
          { edge: "live-browser", label: "green tick" },
        ],
        lanes: 1,
        shown: [
          "browser",
          "server",
          "caddy",
          "api",
          "db",
          "run-engine",
          "start",
          "engine",
          "steps",
          "vault",
          "ai",
          "services",
          "apps",
          "doors",
          "clock",
          "bus",
          "live",
        ],
      },
      {
        title: "Keep it safe",
        text: "Strangers use this server. So web calls go through a check that refuses private addresses, and every person has limits on runs, time and memory.",
        moves: [
          "The limits decide how many runs of one person may work now.",
          "A web call goes to the safety check first.",
          "Only public addresses are called.",
        ],
        why: "Everyone shares one machine. Without this, one person could slow it down for all or use it to look behind my firewall.",
        instead: {
          option: "a separate container for every run",
          reason:
            "It is safer, and I would do it if people could run their own code. They can't, they only fill in settings, so limits and checks are enough.",
        },
        question: {
          ask: "Why is there no code step?",
          answer:
            "Running strangers' code safely is a project of its own. I left it out instead of doing it halfway.",
        },
        file: "src/features/executions/lib/safe-http-url.ts",
        hops: [
          { edge: "limits-engine", label: "10 at a time" },
          { edge: "steps-guard", label: "address" },
          { edge: "guard-web", label: "GET" },
        ],
        lanes: 1,
        shown: [
          "browser",
          "server",
          "caddy",
          "api",
          "db",
          "run-engine",
          "start",
          "engine",
          "steps",
          "vault",
          "ai",
          "services",
          "apps",
          "doors",
          "clock",
          "bus",
          "live",
          "guard",
          "web",
          "limits",
        ],
      },
      {
        title: "The whole picture",
        text: "Last piece: Sentry writes to me when something breaks. Now read it from left to right. On the left are the ways in, in the middle is my one server, on the right are the things it talks to. The next stories follow single trips through this picture.",
        moves: [
          "Errors leave the server for Sentry, and Sentry sends me an email.",
        ],
        why: "It is one program on purpose. That is easy to run, back up and understand, and I only split things when one server is no longer enough.",
        instead: {
          option: "read the logs now and then",
          reason:
            "I would find out from an angry user. Sentry tells me first, with the line of code where it happened.",
        },
        question: {
          ask: "Which part are you most proud of?",
          answer:
            "The engine. It runs steps side by side, follows yes and no paths, joins them again and never waits for something that can't arrive. The story 'Inside the engine' shows it.",
        },
        file: "src/lib/sentry-options.ts",
        hops: [{ edge: "server-sentry", label: "error" }],
        shown: [
          "browser",
          "server",
          "caddy",
          "api",
          "db",
          "run-engine",
          "start",
          "engine",
          "steps",
          "vault",
          "ai",
          "services",
          "apps",
          "doors",
          "clock",
          "bus",
          "live",
          "guard",
          "web",
          "limits",
          "sentry",
        ],
      },
    ],
  },
  {
    id: "run",
    title: "You press Run",
    board: "system",
    steps: [
      {
        title: "The drawing goes to the API",
        text: "The editor sends the steps and lines in one call. The API checks who is signed in, then checks that this workflow is really theirs.",
        moves: [
          "The browser sends the steps and the lines in one request. Caddy receives it over https.",
          "Caddy passes it on to the API inside my server, which checks the session and the owner.",
        ],
        why: "I use tRPC, so the browser and the server share the same types. If I rename a field, the build fails before a user can notice.",
        instead: {
          option: "a REST API",
          reason:
            "REST would work too. But then I write the types twice, once on each side, and they drift apart. Only my own website uses this API, so nobody needs a public REST contract.",
        },
        question: {
          ask: "How do you make sure I can't run someone else's workflow?",
          answer:
            "The query asks for the workflow id and the user id together. If it isn't yours, the answer is 'not found', so you can't even tell that it exists.",
        },
        term: {
          name: "tRPC",
          meaning:
            "A way to call server functions from the browser as if they were normal functions, with the types checked while I write the code.",
        },
        file: "src/features/workflows/server/routers.ts",
        hops: [
          { edge: "ask", label: "steps + lines" },
          { edge: "ask-api", label: "steps + lines" },
        ],
      },
      {
        title: "Save only what changed",
        text: "The server locks the workflow row, compares the stored drawing with the new one, and writes just the difference. It all happens in one transaction.",
        moves: [
          "The API writes only the steps and lines that are new, changed or gone. Everything else stays untouched.",
        ],
        why: "Two saves at the same moment can't mix. One waits for the other, and a failed save changes nothing.",
        instead: {
          option: "delete everything and write it again",
          reason:
            "That is simpler to code, but every save would rewrite all rows. If two saves overlap, one could delete what the other just wrote.",
        },
        question: {
          ask: "What happens if I have the same workflow open in two tabs?",
          answer:
            "The saves wait for each other, so the drawing is never half of one and half of the other. The last save wins.",
        },
        term: {
          name: "Transaction",
          meaning: "A group of database changes that all happen or none do.",
        },
        file: "src/features/workflows/server/save-graph.ts",
        hops: [{ edge: "api-db", label: "the difference" }],
      },
      {
        title: "Write the run down, then answer",
        text: "A run row is created with the status RUNNING, and the browser gets its id straight away. No step has started yet.",
        moves: [
          "The API hands the workflow to Start a run, the one door every run goes through.",
          "It creates a row in Postgres with the status RUNNING.",
          "The API answers with the id of that row.",
          "The browser gets the id and can start watching.",
        ],
        why: "A workflow can take minutes. The click should not. The work continues after the response has been sent.",
        instead: {
          option: "wait until the workflow is finished",
          reason:
            "The browser would hang for as long as the slowest step. If the connection dropped, you wouldn't know whether it ran.",
        },
        question: {
          ask: "What if the server stops right after answering?",
          answer:
            "The row still says RUNNING. After the restart, M9M sees that nobody is working on it and closes it with a clear message. There is a step about this in 'When things go wrong'.",
        },
        file: "src/features/executions/lib/direct-executor.ts",
        hops: [
          { edge: "api-start" },
          { edge: "start-db", label: "RUNNING" },
          { edge: "ask-api", label: "run id", back: true },
          { edge: "ask", label: "run id", back: true },
        ],
      },
      {
        title: "The engine takes over",
        text: "It works out the order from the lines, refuses drawings that go in a circle, and starts every step that has nothing to wait for.",
        moves: [
          "Start a run gives the engine the steps and the lines.",
          "The engine starts every step that is ready, up to five at once.",
        ],
        why: "Checking the order first means a broken drawing is refused with a clear message, before a single message has been sent anywhere.",
        instead: {
          option: "run the steps in the order they were added",
          reason:
            "People draw in any order. The lines say what depends on what, so the lines decide.",
        },
        question: {
          ask: "How do you find a circle in the drawing?",
          answer:
            "I sort the graph so that every step comes after the ones it depends on. That is only possible when there is no circle, so if the sort fails, there is one.",
        },
        term: {
          name: "Topological sort",
          meaning:
            "Putting things in an order where everything comes after what it depends on, like socks before shoes.",
        },
        file: "src/features/executions/lib/workflow-plan.ts",
        hops: [{ edge: "start-engine" }, { edge: "engine-steps" }],
        lanes: 3,
      },
      {
        title: "A step gets its key and goes",
        text: "Just before a step calls Slack or an AI model, its saved key is unlocked for that one call. A step gets 60 seconds, then it is stopped.",
        moves: [
          "The locked key is read from Postgres.",
          "It is unlocked in memory and handed to the one step that needs it.",
          "The step makes its call, here to an AI model and to Slack.",
        ],
        why: "The shorter a key is open, the fewer places it can leak from. The 60 seconds are there because an outside service can hang, and a hanging step would hold up everything after it.",
        instead: {
          option: "load all keys when the run starts",
          reason:
            "Then every key would sit in memory for the whole run, even for steps that never happen because the run took the other path.",
        },
        question: {
          ask: "Do you try again when Slack fails?",
          answer:
            "Not by itself. Slack may have received the message even when the answer got lost, and trying again would send it twice. The run stops, shows the reason, and the person decides.",
        },
        file: "src/features/executions/lib/run-node.ts",
        hops: [
          { edge: "lock-db", label: "locked key", back: true },
          { edge: "lock-steps", label: "open key" },
          { edge: "steps-ai", label: "question" },
          { edge: "steps-services", label: "message", together: true },
        ],
        lanes: 2,
      },
      {
        title: "The board lights up",
        text: "Each step reports loading, done, failed or skipped. The status bus passes it to the live stream, and the page colours that step.",
        moves: [
          "The step tells the status bus that it is done.",
          "The bus passes it to the live stream of everyone watching this workflow.",
          "The stream sends it out through Caddy.",
          "The page colours the step green.",
        ],
        why: "Updates only travel one way, so server-sent events are enough. They are plain http, and the browser reconnects by itself.",
        instead: {
          option: "WebSockets",
          reason:
            "They are made for talking in both directions. Here only the server talks, so I would carry extra connection code for something I don't use.",
        },
        question: {
          ask: "What if I open the page in the middle of a run?",
          answer:
            "The bus remembers the latest runs, so the new page first gets everything that already happened and then the live updates.",
        },
        term: {
          name: "Server-sent events",
          meaning:
            "One http answer that stays open, so the server can keep adding messages to it.",
        },
        file: "src/features/executions/lib/run-stream.ts",
        hops: [
          { edge: "steps-bus", label: "step done" },
          { edge: "bus-live" },
          { edge: "live-caddy" },
          { edge: "live-browser", label: "step done" },
        ],
        lanes: 1,
      },
      {
        title: "Close the run",
        text: "The last step finishes. The run row gets its final status, how long it took and what every step returned, with secrets blacked out.",
        moves: [
          "The engine writes the final status, the time and all results to the run's row.",
        ],
        why: "One write at the end is fast and simple, and the history page needs only that one row.",
        instead: {
          option: "save after every step",
          reason:
            "It would survive a crash better, because finished steps would still be there. But it means many more writes for every run. If I needed runs that continue after a crash, this is what I would change first.",
        },
        question: {
          ask: "So what do I lose if the server crashes halfway?",
          answer:
            "The results of the steps that had finished in that run. The run is marked as interrupted, and you can start it again.",
        },
        file: "src/features/executions/lib/execution-store.ts",
        hops: [{ edge: "steps-db", label: "SUCCESS" }],
      },
    ],
  },
  {
    id: "webhook",
    title: "A shop gets an order",
    board: "system",
    steps: [
      {
        title: "Shopify calls M9M",
        text: "Someone pays. Shopify sends the order to a private address that belongs to one step of one workflow. Anything over 2 MB is refused.",
        moves: [
          "Shopify sends the order as an http request to the address of this one trigger.",
          "Caddy passes it to the webhook door for Shopify.",
        ],
        why: "Every service has its own door because each one signs its messages differently. What they share, like size limits and duplicates, is written once.",
        instead: {
          option: "ask Shopify every minute for new orders",
          reason:
            "You would wait up to a minute, and most of those questions would come back empty. A webhook arrives when it happens.",
        },
        question: {
          ask: "What stops someone from flooding that address?",
          answer:
            "Three things: 2 MB for each event, 300 events a minute for each trigger, and a signature check before anything starts.",
        },
        term: {
          name: "Webhook",
          meaning:
            "A web address that another app calls when something happens. Don't call us, we'll call you.",
        },
        file: "src/app/api/webhooks/shopify/route.ts",
        hops: [
          { edge: "event", label: "order #1042" },
          { edge: "event-door", label: "order #1042" },
        ],
      },
      {
        title: "Prove it is really Shopify",
        text: "Shopify signs each message with a secret only the two of us know. M9M makes the same signature and compares them. If they differ, it answers 401 and nothing runs.",
        why: "The comparison always takes the same time. Otherwise an attacker could guess a signature piece by piece by measuring how long the answer takes.",
        instead: {
          option: "a secret word in the address",
          reason:
            "Addresses end up in logs and browser histories. A signature proves who sent it and that nobody changed the content on the way.",
        },
        question: {
          ask: "Where do you keep the secret?",
          answer: "Encrypted in Postgres, the same way as every other key.",
        },
        term: {
          name: "HMAC",
          meaning:
            "A fingerprint of a message mixed with a secret. Change one letter and the fingerprint is different.",
        },
        file: "src/features/triggers/lib/verify-signature.ts",
        active: ["doors"],
        focus: ["doors", "caddy", "start"],
      },
      {
        title: "Told twice, run once",
        text: "Services repeat an event when they are not sure it arrived. The event's id becomes the run's id, and the database allows each id only once. The second copy finds the first and stops.",
        moves: [
          "The door hands over the event together with an id made from Shopify's own delivery id.",
          "Start a run tries to create the row. If the id is already there, nothing new is created.",
        ],
        why: "A check in code can lose a race between two requests. A unique column in Postgres can't.",
        instead: {
          option: "look first whether the event was already seen",
          reason:
            "Two copies can arrive at the same moment. Both look, both see nothing, and both run. The database has to decide.",
        },
        question: {
          ask: "What if a service sends no id?",
          answer:
            "Then I make one from the content itself. The same content gives the same id.",
        },
        term: {
          name: "Idempotent",
          meaning:
            "Doing something twice has the same result as doing it once.",
        },
        file: "src/features/triggers/lib/event-id.ts",
        hops: [
          { edge: "door-start", label: "order #1042" },
          { edge: "start-db", label: "one per id" },
        ],
      },
      {
        title: "Answer first, work later",
        text: "Shopify gets its 200 as soon as the run is written down. The workflow itself runs after that.",
        moves: [
          "The door answers 200 as soon as the run is in the database.",
          "Shopify gets the answer. At the same moment the engine gets the run.",
          "The engine starts the steps.",
        ],
        why: "Senders give up on slow answers and send the event again. A fast yes keeps them calm.",
        instead: {
          option: "put events in a queue like Kafka",
          reason:
            "A queue is right when events arrive faster than one server can write them down. Here the run row already does that job, without one more system to look after.",
        },
        question: {
          ask: "Can an order get lost?",
          answer:
            "If the row couldn't be saved, Shopify gets an error instead of a 200 and sends it again later. If it was saved, the run exists. The one gap is a crash after that, and then the run shows as interrupted.",
        },
        file: "src/features/triggers/server/trigger-receiver.ts",
        hops: [
          { edge: "event-door", label: "200 OK", back: true },
          { edge: "event", label: "200 OK", back: true },
          { edge: "start-engine", together: true },
          { edge: "engine-steps" },
        ],
        lanes: 2,
      },
      {
        title: "No endless circles",
        text: "What if a workflow calls its own address? Every call between workflows carries a counter. After 5 jumps M9M says stop.",
        moves: [
          "An HTTP step calls an M9M address. The request carries a number that goes up by one each time.",
          "It leaves through the safety check, like any other web call.",
          "At six, the webhook door refuses it.",
        ],
        why: "Without it, one small mistake would start runs for ever. A counter that travels with the request also catches circles through two or three workflows.",
        instead: {
          option: "search the drawing for circles",
          reason:
            "The drawing only shows one workflow, and the address can come from an earlier step. You only see the circle while it is happening.",
        },
        question: {
          ask: "What if the call goes through another service first?",
          answer:
            "Then the counter gets lost. The limits on events per minute and on runs per person still stop it from hurting anyone else.",
        },
        file: "src/features/triggers/lib/loop-guard.ts",
        hops: [
          { edge: "steps-guard", label: "jump 6" },
          { edge: "guard-web", label: "jump 6" },
          { edge: "event-door", label: "stop", back: true },
        ],
      },
    ],
  },
  {
    id: "schedule",
    title: "The clock strikes 8",
    board: "system",
    steps: [
      {
        title: "One timer for everyone",
        text: "When the server starts, it loads every active schedule and works out when each is due next. Then it sleeps until the closest one.",
        moves: [
          "When the server starts, the scheduler reads all active schedules from Postgres and works out which one is next.",
        ],
        why: "Asking the database every second whether something is due would be wasteful. One timer knows.",
        instead: {
          option: "cron on the Linux server",
          reason:
            "Cron doesn't know about people, time zones or free plans. I would have to write a file on the server every time someone moves a slider.",
        },
        question: {
          ask: "How does it notice a new schedule?",
          answer:
            "Saving a workflow tells the scheduler to read again. It also does that every 10 minutes by itself, in case it missed something.",
        },
        term: {
          name: "Cron",
          meaning:
            "The classic way to write down a repeating time, like every day at 8.",
        },
        file: "src/features/triggers/lib/scheduler.ts",
        hops: [{ edge: "db-clock", label: "active schedules" }],
      },
      {
        title: "The time is the ticket",
        text: "At 8:00 the run gets an id made from the step and that exact time. If anything tries to start the 8:00 run again, the id is already taken.",
        moves: [
          "The scheduler starts the run with an id made from the step and the exact time.",
          "The database allows that id once.",
        ],
        why: "It is the same rule that stops a webhook from running twice. One idea protects both.",
        instead: {
          option: "remember the last run in memory",
          reason:
            "Memory is gone after a restart, which is exactly when a double run could happen.",
        },
        question: {
          ask: "What about daylight saving time?",
          answer:
            "The schedule is stored as a time and a time zone, not as a number of hours. So 8:00 stays 8:00 when the clocks change.",
        },
        file: "src/features/triggers/components/schedule-trigger/utils.ts",
        hops: [
          { edge: "clock-start", label: "step + 8:00" },
          { edge: "start-db", label: "one per id" },
        ],
      },
      {
        title: "Never on top of itself",
        text: "If yesterday's run is still going, today's is skipped instead of piling up. At most 10 scheduled runs work at the same moment.",
        moves: [
          "The due run goes to the engine, unless the one before it is still busy.",
          "The engine works on it like on any other run.",
        ],
        why: "If a workflow takes longer than the time between two runs, piling them up would only get worse with every round.",
        instead: {
          option: "let them wait in line",
          reason:
            "The line would never get shorter. For most schedules the newest run is the only one that still matters.",
        },
        question: {
          ask: "What if 200 people pick 8:00?",
          answer:
            "Ten run at the same moment and the rest follow right after. Most take seconds, so nobody notices.",
        },
        file: "src/features/triggers/lib/scheduler.ts",
        hops: [{ edge: "start-engine" }, { edge: "engine-steps" }],
        lanes: 2,
      },
      {
        title: "Asleep at 8:00?",
        text: "If the server was restarting at 8:00, it looks back when it wakes up. A run missed by less than 15 minutes still happens. Anything older is let go.",
        moves: [
          "After a restart the scheduler compares the schedules with the clock.",
          "A run missed by less than 15 minutes starts now.",
        ],
        why: "A morning report at 8:05 is useful. The same report at noon is only confusing.",
        instead: {
          option: "run everything that was missed",
          reason:
            "After a long outage hundreds of old messages would go out at once, and most of them would be useless by then.",
        },
        question: {
          ask: "What if it did run at 8:00 and then the server restarted?",
          answer:
            "The id for 8:00 already exists, so the second try finds it and stops.",
        },
        file: "src/features/triggers/lib/schedule-planner.ts",
        hops: [
          { edge: "db-clock", label: "what did I miss?" },
          { edge: "clock-start", label: "8:00, a bit late" },
        ],
      },
    ],
  },
  {
    id: "engine",
    title: "Inside the engine",
    board: "engine",
    steps: [
      {
        title: "First, a plan",
        text: "The engine starts at the trigger and follows the lines. Steps nothing leads to are left out, and a drawing that loops back on itself is refused before anything runs.",
        moves: [
          "The trigger is done and its data goes into the bag of results.",
          "Everything the trigger leads to becomes the plan. Loose steps are left out.",
        ],
        why: "All mistakes in the drawing are found here, before anything is sent. After this point the engine can trust its plan.",
        instead: {
          option: "follow the lines while running",
          reason:
            "You would find a circle only after going around it, with half of the messages already sent.",
        },
        question: {
          ask: "Can a workflow have two triggers?",
          answer:
            "Yes. The plan starts at the one that fired, and only the steps that it leads to run.",
        },
        term: {
          name: "Graph",
          meaning:
            "Dots with lines between them. Here the dots are steps and the lines say what comes after what.",
        },
        file: "src/features/executions/lib/workflow-plan.ts",
        states: { morning: "done" },
        chips: ["today's date"],
      },
      {
        title: "Start everything that is ready",
        text: "Three steps only need the trigger, so all three start together. Up to 5 can run at once.",
        moves: [
          "The weather, the news and the rates only need the trigger, so all three leave together.",
        ],
        why: "Three calls of one second take one second, not three.",
        instead: {
          option: "start all of them at once",
          reason:
            "A drawing with 100 steps side by side would open 100 calls at once. Most services would block that, and one person would use the whole server.",
        },
        question: {
          ask: "Node.js has one thread. How can it do five things at once?",
          answer:
            "The steps mostly wait for answers from the internet. While one waits, Node works on another. For heavy calculations it would not help.",
        },
        term: {
          name: "Concurrency",
          meaning:
            "Working on several things in the same period, mostly by not standing still while one of them waits.",
        },
        file: "src/features/executions/lib/run-steps.ts",
        hops: [
          { edge: "to-weather" },
          { edge: "to-news", together: true },
          { edge: "to-rates", together: true },
        ],
        states: {
          morning: "done",
          weather: "running",
          news: "running",
          rates: "running",
        },
        chips: ["today's date"],
      },
      {
        title: "Don't wait for the slowest",
        text: "The weather is back, so the question after it runs right away. The news and the rates are still loading, and that is fine.",
        moves: [
          "The weather arrives, so the question about rain can start while the others are still loading.",
        ],
        why: "Running in rounds would be simpler, but then every round is as slow as its slowest step.",
        instead: {
          option: "run in rounds",
          reason:
            "Every round would be as slow as its slowest step. It is simpler, and I would take it if all steps took the same time.",
        },
        question: {
          ask: "How does the engine know that something finished?",
          answer:
            "It waits for whichever running step ends first, saves the result, and looks again for steps that are ready. That loop is the whole engine.",
        },
        file: "src/features/executions/lib/run-steps.ts",
        hops: [{ edge: "to-rain", label: "weather" }],
        states: {
          morning: "done",
          weather: "done",
          news: "running",
          rates: "running",
          rain: "running",
        },
        chips: ["today's date", "weather"],
      },
      {
        title: "Pick one path",
        text: "It will rain, so the yes path runs. The other path is marked as skipped, and so is everything only that path leads to.",
        moves: [
          "The answer is yes, so the umbrella step runs. The walk is marked as skipped.",
        ],
        why: "Skipped has to be a real state. If the other path were simply forgotten, a step after both paths would wait for it for ever.",
        instead: {
          option: "run both and throw one away",
          reason:
            "A step can send a message or create an issue. You can't throw that away afterwards.",
        },
        question: {
          ask: "What is skipped exactly?",
          answer:
            "Every step that can only be reached through the path that wasn't taken. If another path also leads there, it still runs.",
        },
        file: "src/features/executions/lib/branch-tracker.ts",
        hops: [{ edge: "yes", label: "yes" }],
        states: {
          morning: "done",
          weather: "done",
          news: "done",
          rates: "running",
          rain: "done",
          umbrella: "running",
          walk: "skipped",
        },
        chips: ["today's date", "weather", "rain: yes", "news"],
      },
      {
        title: "Wait only for what you need",
        text: "The AI step uses the news and the rates, so it waits for both. The engine reads the step's text too: if it names an earlier result, that counts as something to wait for.",
        moves: [
          "The summary gets the news and the rates, and only then starts.",
        ],
        why: "People often use a result without drawing a line for it. Reading the text of the step makes that work instead of failing with an empty value.",
        instead: {
          option: "wait only for the lines",
          reason:
            "A step could start before the result it mentions exists. The message would go out with a hole in it.",
        },
        question: {
          ask: "Can a step see results from a completely different path?",
          answer:
            "Only if it mentions them. Otherwise it sees what comes before it, so two paths can't mix by accident.",
        },
        file: "src/features/executions/lib/step-dependencies.ts",
        hops: [
          { edge: "news-summary", label: "news" },
          { edge: "rates-summary", label: "rates", together: true },
        ],
        states: {
          morning: "done",
          weather: "done",
          news: "done",
          rates: "done",
          rain: "done",
          umbrella: "done",
          walk: "skipped",
          summary: "running",
        },
        chips: [
          "today's date",
          "weather",
          "rain: yes",
          "news",
          "rates",
          "line",
        ],
      },
      {
        title: "Paths join again",
        text: "The message waits for the summary and the umbrella line. It doesn't wait for the skipped path, or the run would hang forever.",
        moves: [
          "The message waits for the umbrella line and the summary, but not for the skipped walk.",
        ],
        why: "This is the hard part of the engine. Waiting for all lines hangs, and waiting for any line is too early. So it waits for every line that can still arrive.",
        instead: {
          option: "a special 'join' step",
          reason:
            "Some tools make you add one. People forget it. The engine already knows which paths were skipped, so it can work it out.",
        },
        question: {
          ask: "What if both paths before it were skipped?",
          answer:
            "Then nothing can arrive any more, so the message is skipped too.",
        },
        file: "src/features/executions/lib/branch-tracker.ts",
        hops: [
          { edge: "umbrella-send", label: "line" },
          { edge: "summary-send", label: "summary", together: true },
        ],
        states: {
          morning: "done",
          weather: "done",
          news: "done",
          rates: "done",
          rain: "done",
          umbrella: "done",
          walk: "skipped",
          summary: "done",
          send: "running",
        },
        chips: [
          "today's date",
          "weather",
          "rain: yes",
          "news",
          "rates",
          "line",
          "summary",
        ],
      },
      {
        title: "And when a step fails?",
        text: "Nothing new starts, but steps already running may finish. The run is marked as failed, and everything collected so far is kept, so you can see what went wrong.",
        moves: [
          "The summary failed, so the message never starts. Steps that were already running may finish.",
        ],
        why: "Cutting off a step halfway could leave a message half sent. Letting it finish is the safer choice.",
        instead: {
          option: "carry on with the other paths",
          reason:
            "It could be right for some workflows, but it is a surprise as a rule. For web requests there is a switch called Keep going, so the person decides.",
        },
        question: {
          ask: "How would you add automatic retries?",
          answer:
            "For each step type, and only for calls that are safe to repeat, like reading a page. Sending a message twice is worse than showing an error.",
        },
        file: "src/features/executions/lib/run-steps.ts",
        states: {
          morning: "done",
          weather: "done",
          news: "done",
          rates: "done",
          rain: "done",
          umbrella: "done",
          walk: "skipped",
          summary: "failed",
        },
        chips: [
          "today's date",
          "weather",
          "rain: yes",
          "news",
          "rates",
          "line",
        ],
      },
    ],
  },
  {
    id: "secrets",
    title: "Where keys are kept",
    board: "system",
    steps: [
      {
        title: "Locked before it is saved",
        text: "Someone adds their Slack or OpenAI key. It is encrypted with AES-256-GCM first, and only the scrambled text goes to the database.",
        moves: [
          "The key travels to my server over https.",
          "It reaches the API.",
          "The API passes it to the lock, which scrambles it with a key that only the server has.",
          "Only the scrambled text is written to Postgres.",
        ],
        why: "If someone steals the database, the keys in it are useless to them. What opens them is only on the server.",
        instead: {
          option: "hash it, like a password",
          reason:
            "A hash can't be turned back. That is perfect for a password you only compare. But I have to send the real key to Slack, so I need it back.",
        },
        question: {
          ask: "What if someone gets into the server itself?",
          answer:
            "Then they can read the server's key and open the others. No app on one server can fully prevent that. The next step up is a separate key service from a cloud provider.",
        },
        term: {
          name: "AES-256-GCM",
          meaning:
            "A standard way to lock text. The GCM part also notices if someone changed the locked text.",
        },
        file: "src/lib/encryption.ts",
        hops: [
          { edge: "ask", label: "my key" },
          { edge: "ask-api", label: "my key" },
          { edge: "api-lock", label: "my key" },
          { edge: "lock-db", label: "enc:v1:9fQ2…" },
        ],
      },
      {
        title: "It never comes back",
        text: "The browser can ask for the name and the type of a saved key, but never the key itself. You can replace it or delete it. Nobody can read it again, not even the owner.",
        moves: [
          "The API reads the name and the type. The value isn't part of the question.",
          "The answer goes back through Caddy.",
          "The browser shows the name only.",
        ],
        why: "What never leaves the server can't leak from the browser, from a screenshot or from a browser extension.",
        instead: {
          option: "show it with dots and an eye button",
          reason:
            "It looks friendly, but the real key would then be in the page for anyone who gets there.",
        },
        question: {
          ask: "How do people know which key it is?",
          answer:
            "They give it a name, and they can press Test to check that it still works.",
        },
        file: "src/features/credentials/server/routers.ts",
        hops: [
          { edge: "api-db", label: "name + type", back: true },
          { edge: "ask-api", label: "name + type", back: true },
          { edge: "ask", label: "name + type", back: true },
        ],
      },
      {
        title: "Opened at the last moment",
        text: "While a run needs it, the key is looked up by its id and its owner together, opened in memory, and used for one call. Saved results have secrets blacked out.",
        moves: [
          "The step's key is fetched by its id, its owner and its type together.",
          "It is unlocked in memory for this one step.",
          "The step uses it for its call.",
        ],
        why: "Asking for both in one query means someone else's key simply isn't found. There is no separate check to forget.",
        instead: {
          option: "check the owner after loading it",
          reason:
            "It works until someone forgets the check once. If the owner is part of the question, forgetting is much harder.",
        },
        question: {
          ask: "How do you keep keys out of the run history?",
          answer:
            "Before a result is saved, fields with names like token and texts that look like known keys are replaced.",
        },
        file: "src/features/credentials/lib/hydrate-ai-node-data.ts",
        hops: [
          { edge: "lock-db", label: "enc:v1:9fQ2…", back: true },
          { edge: "lock-steps", label: "my key" },
          { edge: "steps-services", label: "message + key" },
        ],
        lanes: 1,
      },
      {
        title: "No sneaking inside",
        text: "People can type any address into an HTTP step. M9M looks up where it leads and refuses private ones, like the server itself or its cloud settings. Then it connects to exactly the address it checked.",
        moves: [
          "The step hands the address to the safety check, which looks up where it really leads.",
          "If it is public, the call goes to exactly that checked address.",
        ],
        why: "An attacker could change where a name points between the check and the call. Pinning the checked address closes that gap, and every redirect is checked again.",
        instead: {
          option: "a list of forbidden words like 'localhost'",
          reason:
            "There are endless ways to write the same address, and a harmless name can point to a private machine. So I check the final address, not the text.",
        },
        question: {
          ask: "What could someone do without this check?",
          answer:
            "On many clouds there is an internal address that hands out the server's own passwords. An HTTP step could simply ask for them.",
        },
        term: {
          name: "SSRF",
          meaning:
            "Tricking a server into making a request that you could not make yourself.",
        },
        file: "src/features/executions/lib/pinned-fetch.ts",
        hops: [
          { edge: "steps-guard", label: "address" },
          { edge: "guard-web", label: "checked" },
        ],
        lanes: 1,
      },
    ],
  },
  {
    id: "trouble",
    title: "When things go wrong",
    board: "system",
    steps: [
      {
        title: "One person can't take it all",
        text: "Each person gets 10 runs at a time, up to 60 with the ones in line, and 128 MB of data in their running workflows.",
        moves: [
          "The limits tell the engine how many runs of this person may work now. The rest wait in line.",
        ],
        why: "Everyone shares one server. Without a cap, one bad loop would slow it down for all.",
        instead: {
          option: "one limit for the whole server",
          reason:
            "Then one busy person fills it and everybody else waits. A limit for each person keeps it fair.",
        },
        question: {
          ask: "Where did you get the number 10?",
          answer:
            "It is a careful guess for one small server, not a measured number. I would adjust it with real use.",
        },
        file: "src/features/executions/lib/run-slots.ts",
        hops: [{ edge: "limits-engine", label: "10 at a time" }],
        focus: ["limits", "engine", "steps", "start"],
      },
      {
        title: "Nothing runs forever",
        text: "A step is stopped after 60 seconds and a whole run after 30 minutes. A website that answers with a huge file is cut off at 1 MB.",
        why: "Everything that waits for the outside world needs an end. Otherwise a few dead services slowly fill the server with things that wait.",
        instead: {
          option: "trust the other service to answer",
          reason:
            "Most do. But some accept the connection and then say nothing, and without a limit that is a wait for ever.",
        },
        question: {
          ask: "Is the file loaded first and then measured?",
          answer:
            "No. It is counted while it arrives and cut off at the limit, so a huge file never fits into memory in the first place.",
        },
        file: "src/features/executions/lib/limited-response.ts",
        active: ["steps", "engine", "guard", "limits"],
        lanes: 1,
      },
      {
        title: "The server dies halfway",
        text: "A run was going when the power went out. After the restart, M9M finds rows that still say RUNNING but nobody is working on, and closes them with an honest message.",
        moves: [
          "After the restart, rows that still say RUNNING but have nobody working on them are closed as interrupted.",
        ],
        why: "A run that says running for ever is worse than one that says it failed. I don't restart it by itself, because it may already have sent a message or created an issue.",
        instead: {
          option: "continue where it stopped",
          reason:
            "That needs every step saved as it finishes and every step safe to repeat. Tools like Temporal or Inngest do that. It is the right next step if runs become long or expensive.",
        },
        question: {
          ask: "How do you know that nobody is working on it?",
          answer:
            "The server keeps a list of the runs it is working on. A row that says RUNNING, started before this server did and isn't on the list belongs to nobody.",
        },
        file: "src/features/executions/lib/execution-store.ts",
        hops: [{ edge: "steps-db", label: "interrupted" }],
      },
      {
        title: "Somebody gets told",
        text: "A failed run can start another workflow, for example one that writes to you on Telegram. Errors in M9M itself go to Sentry, and Sentry emails me.",
        moves: [
          "A failure starts the workflow that watches for failures. Errors in M9M itself go to Sentry at the same time.",
        ],
        why: "They are two kinds of problems. A wrong Slack key is for the person who built the workflow. A bug in M9M is for me.",
        instead: {
          option: "send an email for every failure",
          reason:
            "People would switch it off within a week. This way they choose the channel and the workflows that matter.",
        },
        question: {
          ask: "Can a failure alert fail and start itself again?",
          answer:
            "No. Runs that were started by a failure don't raise another alert.",
        },
        file: "src/features/triggers/server/failure-alerts.ts",
        hops: [
          { edge: "steps-services", label: "it failed" },
          { edge: "server-sentry", label: "error", together: true },
        ],
      },
      {
        title: "What I would change for 100 times more",
        text: "The status bus, the line of waiting runs and the timer live in this one server's memory. To add a second server I would move the bus and the queue to Redis and run the engine as separate workers.",
        why: "I left this out on purpose. The parts are already separate in the code, and starting a run already has a switch for an outside queue, so it is a change and not a rewrite.",
        instead: {
          option: "build it for a million people now",
          reason:
            "It would cost weeks and more servers for people who aren't there yet. I would rather know exactly what breaks first.",
        },
        question: {
          ask: "What breaks first?",
          answer:
            "Two servers would each run their own scheduler. The unique id still prevents double runs, but live updates would only reach people on the same server. So the bus goes first.",
        },
        file: "src/inngest/utils.ts",
        active: ["bus", "limits", "clock", "engine", "steps", "start"],
      },
    ],
  },
  {
    id: "data",
    title: "What the database holds",
    board: "data",
    steps: [
      {
        title: "Everything has one owner",
        text: "A user has workflows and keys. When the app looks for a row, it asks for the row and the owner together. Delete the user and all of it goes too.",
        moves: [
          "Sessions, sign-in accounts, workflows and saved keys all point to one user.",
        ],
        why: "The rule is in the database, not only in my code. Even a bug can't leave a key behind when its owner is deleted.",
        instead: {
          option: "sessions as signed tokens (JWT)",
          reason:
            "They need no database lookup, but you can't take one back before it expires. With rows, signing out a lost phone works at once.",
        },
        question: {
          ask: "Why Postgres and not MongoDB?",
          answer:
            "Users, workflows, steps and lines belong together, and I need transactions and unique rules. Where I do want freedom, Postgres stores JSON too.",
        },
        term: {
          name: "Foreign key",
          meaning:
            "A column that points to a row in another table. The database makes sure that row exists.",
        },
        file: "prisma/schema.prisma",
        hops: [
          { edge: "user-session" },
          { edge: "user-account", together: true },
          { edge: "user-workflow", together: true },
          { edge: "user-credential", together: true },
        ],
      },
      {
        title: "A drawing is a graph",
        text: "Steps are rows in Node and lines are rows in Connection. A line has a from and a to, and remembers which side of a yes or no it left from.",
        moves: [
          "A workflow has many steps and many lines.",
          "Each line points to two steps.",
        ],
        why: "One big JSON blob would be quicker to build. With rows, the scheduler can find every active clock in one query, and a save can touch only what changed.",
        instead: {
          option: "a graph database",
          reason:
            "I never ask deep questions like 'who is four jumps away'. I load one whole workflow and work with it in memory, and Postgres does that in one query.",
        },
        question: {
          ask: "What happens to the lines when a step is deleted?",
          answer:
            "They go with it. The database does that by itself, so no line can point to nothing.",
        },
        file: "prisma/schema.prisma",
        hops: [
          { edge: "workflow-node" },
          { edge: "workflow-connection", together: true },
          { edge: "node-connection" },
        ],
      },
      {
        title: "But settings are JSON",
        text: "A Slack step has a message. A clock has a time zone. There are over 30 step types, so what differs between them is JSON, and each type checks its own.",
        why: "A column for every setting of every step would mean a database change for each new step I add.",
        instead: {
          option: "a table for each step type",
          reason:
            "That would be more than 30 tables, and loading one workflow would have to look into all of them.",
        },
        question: {
          ask: "JSON has no rules. How do you keep it clean?",
          answer:
            "Each step type has its own check in code. It runs while you fill in the form, and again right before the step runs.",
        },
        file: "src/features/editor/lib/node-definitions.ts",
        active: ["Node"],
        focus: ["Node", "Workflow", "Connection"],
      },
      {
        title: "A run is a receipt",
        text: "It holds the status, the times, the result and the event id. That id is unique, and it is the one rule that keeps the same order from running twice.",
        moves: ["Each workflow has many runs, one row for each."],
        why: "Everything about one run is in one place. The history page, the webhook and the scheduler all use the same row and the same unique id.",
        instead: {
          option: "a separate row for every step result",
          reason:
            "It would allow questions like 'which step fails most often'. I don't need that yet, and it would mean ten times more rows.",
        },
        question: {
          ask: "Doesn't this table grow for ever?",
          answer:
            "No. Runs are deleted after 30 days on the free plan and after 90 on Pro, in small batches so the database stays quick.",
        },
        file: "prisma/schema.prisma",
        hops: [{ edge: "workflow-execution", label: "one row per run" }],
      },
    ],
  },
  {
    id: "delivery",
    title: "From my laptop to live",
    board: "delivery",
    steps: [
      {
        title: "Push, then prove it",
        text: "I push to main. GitHub checks the types and the style, and runs every test against a real Postgres. If one is red, it stops here.",
        moves: ["My push starts a job on GitHub that runs every check."],
        why: "I work alone, so nobody looks over my shoulder. The tests are my second pair of eyes.",
        instead: {
          option: "test with a fake database",
          reason:
            "It is faster, but the unique ids and locks that everything depends on only exist in a real one. So GitHub starts a Postgres for every push.",
        },
        question: {
          ask: "What do you test?",
          answer:
            "Mostly the parts where a mistake is expensive: the engine, duplicates, signatures, limits, and that nobody can see someone else's data.",
        },
        term: {
          name: "CI/CD",
          meaning:
            "Checking every change automatically, and then bringing it live automatically.",
        },
        file: ".github/workflows/deploy.yml",
        hops: [{ edge: "push", label: "new code" }],
      },
      {
        title: "A key that opens one door",
        text: "GitHub builds the new version and tells the server which one to use. Its key can start one script and nothing else, and the script only starts versions that GitHub built.",
        moves: [
          "GitHub sends the id of the new version. Its key can only start the deploy script.",
        ],
        why: "Keys can leak. If this one does, the worst anyone can do is start a version of M9M that already exists.",
        instead: {
          option: "give GitHub a normal login",
          reason:
            "If that key leaked, someone could do anything on my server, and other projects of mine run there too.",
        },
        question: {
          ask: "Why build on GitHub and not on the server?",
          answer:
            "Building takes a lot of memory. My server is small and busy serving people, and GitHub's machines are free for this.",
        },
        term: {
          name: "Docker image",
          meaning:
            "The app with everything it needs in one package. It runs the same everywhere.",
        },
        file: "scripts/deploy.sh",
        hops: [{ edge: "release", label: "version id" }],
      },
      {
        title: "Copy first, change after",
        text: "The server downloads the new version while the old one keeps working. Then the database is backed up, and only then is its structure updated.",
        moves: [
          "The deploy script makes a backup.",
          "The backup is a full copy of the database.",
        ],
        why: "I can go back to old code in seconds. I can't go back to old data without a copy.",
        instead: {
          option: "rely on the backups of the database host",
          reason:
            "They exist too. But this one is from the minute before the change, and it is in a second place.",
        },
        question: {
          ask: "What if the new structure would delete data?",
          answer:
            "The tool that updates the structure refuses changes that lose data. Then the update stops and the old version keeps running.",
        },
        file: "scripts/deploy.sh",
        hops: [{ edge: "save" }, { edge: "copy", label: "full copy" }],
      },
      {
        title: "Healthy or back to the old one",
        text: "The new version has two minutes to answer and reach the database. If it can't, the old version is started again and I get an email from GitHub.",
        moves: [
          "The new version starts and has to answer a health check that also asks the database.",
          "If it stays silent, the old container is started again.",
        ],
        why: "I can't watch every update. So the update has to prove itself, and going back must not depend on me being awake.",
        instead: {
          option: "run both and switch over (blue-green)",
          reason:
            "It would avoid the few seconds of pause. But for a moment two schedulers would run, and for a side project those seconds are fine.",
        },
        question: {
          ask: "So the site is down during an update?",
          answer:
            "Yes, for some seconds. It can take up to a minute when workflows are still finishing, because I let them finish.",
        },
        file: "scripts/deploy.sh",
        hops: [
          { edge: "launch", label: "are you well?" },
          { edge: "undo", label: "if not, go back" },
        ],
      },
      {
        title: "Someone keeps knocking",
        text: "About every 10 minutes a small check opens the site from outside. If it fails three times in a row, I get an email.",
        moves: [
          "A job on GitHub opens the site.",
          "If nobody answers, it tells Sentry, and Sentry writes to me.",
        ],
        why: "A server that is down can't report that it is down. Somebody else has to look.",
        instead: {
          option: "a check that runs on the same server",
          reason: "It would go down together with the site and stay silent.",
        },
        question: {
          ask: "What exactly does it check?",
          answer:
            "A health page that also asks the database. A site that opens but can't read its data counts as down.",
        },
        file: "scripts/check-site.sh",
        hops: [
          { edge: "visit", label: "still there?" },
          { edge: "alarm", label: "no answer" },
        ],
      },
    ],
  },
];

export const REPOSITORY = "https://github.com/sanskar0627/N8N";

export const getCodeLink = (file: string) =>
  `${REPOSITORY}/${/\.[a-z]+$/.test(file) ? "blob" : "tree"}/main/${file}`;
