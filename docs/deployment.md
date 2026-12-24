# Deploy M9M

[Back to the README](../README.md)

```bash
docker build -t m9m .
docker run --env-file .env -p 3000:3000 m9m
```

`docker run --env-file` keeps quotes as part of the value, so leave them out of `.env`.

- Every push to `main` runs the tests. If they pass, GitHub builds the image, stores it on ghcr.io and tells the server to start it (`.github/workflows/deploy.yml`). The server only runs `scripts/deploy.sh`, installed as `/usr/local/bin/m9m-deploy`: it downloads the image, backs up the database, updates its structure, starts the new version and goes back to the old one if the new one is not healthy.
- The key that GitHub uses can only start that script. Its settings are `DEPLOY_KEY`, `DEPLOY_HOST` and `DEPLOY_KNOWN_HOSTS` in the `production` environment. Pause updates with `gh variable set AUTO_DEPLOY --body off`. After changing `scripts/deploy.sh`, copy it to the server again.
- After an update GitHub sends the addresses in `/sitemap.xml` to [IndexNow](https://www.indexnow.org), which Bing and other search engines read. It only does this for the live site, and a problem there never stops an update.
- `node scripts/check-pages.mjs http://localhost:3000` checks every public page of a running copy: status, title, description, canonical address and share image.
- `.github/workflows/check-site.yml` opens the live site about every ten minutes and reports an outage to Sentry. Every sign-in is reported there too, tagged `account_event`.
- Apply schema changes with `npx prisma db push` before starting a new version.
- `GET /api/health` answers while the server is up. `GET /api/health?db=1` also checks the database and returns 503 when it cannot be reached.
- The Telegram trigger registers itself with Telegram at `BETTER_AUTH_URL`, so that has to be a public https address.
- Behind a reverse proxy, forward `X-Forwarded-For` so sign-in attempts are limited per visitor. If the proxy has a public address, such as a CDN, add its ranges to `TRUSTED_PROXIES`.
- For real payments set `POLAR_SERVER=production` and `POLAR_PRO_PRODUCT_ID`.
