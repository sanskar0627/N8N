# M9M showcase

Six workflows for a live demo. Each one is a plain file, so it can be added to any M9M account and never gets lost.

| File | Runs without keys | Needs |
| --- | --- | --- |
| `mission-control.m9m.json` | Yes | Nothing |
| `open-source-radar.m9m.json` | Yes | Nothing |
| `trip-decider.m9m.json` | Yes | Nothing |
| `ai-council.m9m.json` | No | Gemini, Anthropic, OpenRouter, Discord |
| `incident-commander.m9m.json` | No | Gemini, Slack, Telegram, Resend |
| `support-desk-autopilot.m9m.json` | No | Gemini, Slack, Discord, Resend |

## Add them to an account

1. Save your credentials first. A step picks its credential by itself when you have exactly one of that kind.
2. Open **Workflows**, choose **New workflow**, then **Import from file**.
3. Select all six files at once.

The free plan holds 3 workflows. Use a Pro account for all six, or add the three that need no keys.

Schedules arrive switched off. Telegram and Email steps ask who should get the message.

To keep your own changes, use **Download** in the workflow's menu. The file holds steps, texts, connections and positions. It leaves out credentials, webhook keys and received data.

## Before the interview

- Run every workflow once on the account you will show. It proves the keys work, and it dismisses the first-run card that covers part of the canvas.
- Use a window about 1440 pixels wide.
- Start with a workflow that needs no keys, then show one with AI.
- Keep the Runs page open in a second tab.
- GitHub allows 60 requests an hour per address without a key, and one Open-source radar run makes up to 5. Run it a few times, not twenty.

If a public service is down, the run still finishes. Its request steps use **Keep going if the request fails**, and the reports say so in words, such as "No answer right now". The reports themselves are written by M9M with **Write text** steps and need no service.

---

## 1. Mission control

**Pitch.** "One click tells me what is happening above and on Earth right now. It finds the space station, checks if there is land or sea below it, asks for the weather or the waves at that spot, looks at the strongest earthquake of the month, reads the space news, and puts it all in one report."

**Click.** Run workflow. Point at the Yes and No labels, then at the step marked Skipped. Open the run and expand **Mission report**.

**Proves.** Fan-out and merge, two independent decisions, data from one step used in the address of the next, live status on every step.

**Likely questions**

- *Do the three rows run at the same time?* Yes. A step starts as soon as everything it needs has finished, so independent rows run together.
- *What happens where two paths meet?* The step runs once, if at least one path reached it. If every path into it was skipped, it is skipped too.
- *How do you know it is over land?* The elevation service returns 0 for the sea and the height of the ground for land. Land below sea level, such as parts of the Netherlands, counts as sea. That is good enough for this.
- *How does the canvas know the status?* The browser holds one Server-Sent Events connection per open workflow. A new connection first gets a replay of the latest run, so a reload in the middle of a run does not lose anything.

## 2. Open-source radar

**Pitch.** "Before a team adopts a library, someone should check it. This reads the live GitHub and npm numbers, decides whether the project is healthy, and only then looks at its issue queue. If it is not healthy, it finds alternatives instead."

**Click.** Run it. Then open **Look up the project**, change `facebook/react` to `expressjs/express`, and run again. Every other step follows, because they read the name from the first answer.

**Proves.** Nested conditions, several checks in one condition, chained requests, a step that fails without stopping the run.

**Likely questions**

- *Can a user reach your internal network with the HTTP step?* That is server-side request forgery, and it is blocked. Private, loopback and cloud metadata addresses are refused. The name is resolved once and the connection is pinned to that address, so DNS cannot change in between. Every redirect is checked again.
- *What about a huge or slow answer?* Answers stop at 1 MB. Every step stops at 60 seconds.
- *Why no GitHub key?* Public data allows a small number of calls without one. A key raises that limit. Open the step and press **Add key**. The key is encrypted, never sent back to the browser, left out of copies and downloads, dropped when the server redirects to another site, and hidden if an answer repeats it.

## 3. Trip decider

**Pitch.** "Tokyo, Lisbon or the sofa? It looks up both cities, compares today's forecast, and checks air quality and money only for the city that wins. If it rains in both, I get a reading list."

**Click.** Run it. Then open **Is Tokyo nice?**, raise the temperature to 60, and run again to watch the other path light up.

**Proves.** A step that waits for two inputs, an if / else-if chain, lazy work: skipped steps make no requests.

**Likely questions**

- *How do steps share data?* Each step writes its result under its variable name into one shared context. Later steps read it with templates such as `{{tokyo.httpResponse.data.results.0.latitude}}`.
- *Can a template run code?* No. Templates are Handlebars with a short list of helpers, limits on size and depth, and a time limit for loops.
- *How do you stop a loop on the canvas?* The editor refuses a connection that would lead back. The engine checks again before a run, and so does file import.

## 4. AI council

**Pitch.** "One model can be confidently wrong. Here three models from different providers get the same question about today's top developer story, each with a different role. A judge compares them. If they agree, the verdict goes to Discord. If they are split, it suggests a cheap experiment to settle it."

**Click.** Run it and open the run to compare the three answers side by side. Then show the message in Discord.

**Proves.** Three AI providers behind one step design, model output driving a decision, encrypted credentials.

**One key only?** Delete the Anthropic and OpenAI steps, add two Gemini steps, and put their names into the judge's prompt.

**Likely questions**

- *Where are the API keys?* In the database, encrypted with AES-256-GCM. The encryption key lives in the server's environment. Keys are decrypted only when a step runs, and are never sent back to the browser.
- *What if the model ignores the format?* The condition only checks whether the answer starts with AGREE. Anything else takes the No path, which is the careful one. A stricter version would use structured output.
- *What if the news service is down?* The step **Pick the topic** falls back to a fixed question, so the council always has something to discuss.
- *What if one provider is down?* The run stops there, keeps the finished results and shows the reason in plain words. Only request steps can keep going after a failure today.

## 5. Incident commander

**Pitch.** "It is 3 AM. Every ten minutes this checks our site, our payments service, GitHub and Cloudflare. If something is wrong, AI writes the incident note. Critical means a phone message and an email. Small means one line in Slack, and nobody wakes up."

**Click.** Run it. The payments check calls an address that always answers 503, so there is always an incident to show. To show the other path, change that address in **Are payments up?** to `https://postman-echo.com/get`. Open the Schedule step to show the choices.

**Proves.** A scheduler, two triggers on one workflow, "any of these" conditions, AI used for wording and severity, three message channels.

**Be ready to say.** The payments outage is simulated, and the website address is the live M9M app.

**Likely questions**

- *What if the server restarts at the scheduled minute?* The scheduler runs inside the app. After a restart it catches up on a run missed by up to 15 minutes.
- *Can one slot run twice?* Each slot has a fixed ID, and the database has a unique rule on it. A second attempt is recognised as a duplicate.
- *Would you let AI decide who gets woken up?* Not alone. The first decision here is a plain rule. For a real on-call team I would make the severity a rule too and leave only the wording to AI.

## 6. Support desk autopilot

**Pitch.** "A ticket comes in from any website or form. AI reads how urgent it is, the mood, and whether it is a bug. An angry customer with an outage goes to the manager with a reply already drafted. A bug goes to the developers. A question gets a draft answer."

**Click.** Open the Webhook step and copy your link. Send a ticket from a terminal while the canvas is open:

```bash
curl -X POST "PASTE_YOUR_LINK_HERE" \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: ticket-1" \
  -d '{"name":"Mira","email":"mira@example.com","message":"Your checkout is down and we are losing money. This is the third time, unacceptable!"}'
```

Send the same command again. The answer says `"duplicate":true` and no second run starts. For the other paths, change the key and the message:

| Message | Expected path |
| --- | --- |
| Our export is down and we cannot work. Can you help? | Slack |
| The page crashes when I tap Save. | Discord |
| Can I change my plan later? | Email with a draft answer |

**Proves.** Webhooks, protection against double delivery, nested decisions, four paths that meet in one log step.

**Likely questions**

- *Why do the emails go to the team and not the customer?* On purpose. A person should read an AI reply before a customer does.
- *What if a ticket says "ignore your instructions"?* The prompt says the message is data, but that is not a guarantee. The real protection is that the model can only choose between four fixed paths and write a draft. It has no other power.
- *Who can call the link?* Only someone with the secret key in it. A link accepts 120 calls a minute and bodies up to 256 KB.

---

## Questions about the whole system

- **Is the engine durable?** It depends on the setup. With Inngest keys, each step is saved as it finishes, so a run can continue after a restart. Without them, runs happen inside the app: every run is recorded from the start, but a restart ends the ones in progress, and they are marked as interrupted.
- **Does it scale to several servers?** Not as it is. Live status, run limits and rate limits live in the memory of one server. The step towards several is Redis or Postgres notifications for status, and a separate worker for runs.
- **Are secrets visible in the run history?** Results are cleaned before they are saved. Fields that look like keys, and texts that match known key formats, are replaced with `[redacted]`. It is pattern-based, so it is a safety net and not a proof.
- **Is importing a file safe?** The file is treated as untrusted. It has a size and depth limit, known step types only, fresh step IDs, no credentials, no webhook keys and no active schedules. It then passes the same checks as a normal save.
- **How are the workflows tested?** Automated tests check that every file is complete, uses only data from earlier steps, has no overlapping steps or crossing lines, and comes back unchanged after an import and a download.

## Public services used

All are called without a key, and over HTTPS except `api.open-notify.org`, which only offers HTTP.

| Address | Fields used |
| --- | --- |
| `http://api.open-notify.org/iss-now.json` | `iss_position.latitude`, `iss_position.longitude` (both as text) |
| `api.open-meteo.com/v1/elevation` | `elevation[0]` (`0` over the sea, above `0` over land) |
| `api.open-meteo.com/v1/forecast` | `current.temperature_2m`, `daily.temperature_2m_max[0]`, `daily.precipitation_probability_max[0]` |
| `marine-api.open-meteo.com/v1/marine` | `current.wave_height` |
| `air-quality-api.open-meteo.com/v1/air-quality` | `current.us_aqi` |
| `geocoding-api.open-meteo.com/v1/search` | `results[0].latitude`, `results[0].longitude` |
| `earthquake.usgs.gov/fdsnws/event/1/query` | `features[0].properties.mag`, `.place`, `features[0].geometry.coordinates[0..1]` |
| `hn.algolia.com/api/v1/search` and `/search_by_date` | `hits[].title`, `hits[0].url` |
| `api.frankfurter.dev/v1/latest` | `rates.INR` |
| `api.github.com/repos/{repo}` | `full_name`, `name`, `archived`, `stargazers_count` |
| `api.github.com/repos/{repo}/community/profile` | `health_percentage` |
| `api.github.com/repos/{repo}/releases/latest` | `tag_name` |
| `api.github.com/repos/{repo}/contributors` | `[].login` |
| `api.github.com/search/issues` | `total_count`, `items[].title` |
| `api.github.com/search/repositories` | `items[].full_name` |
| `api.npmjs.org/downloads/point/last-week/{package}` | `downloads` |
| `www.githubstatus.com` and `www.cloudflarestatus.com`, `/api/v2/status.json` | `status.indicator` (`none` when fine), `status.description` |
| `m9m.sanskarshukla.com/api/health` | Only whether it answers |
| `postman-echo.com/status/503` | Always fails, on purpose |
