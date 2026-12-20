# Visitor map backend

The homepage draws its own world map. To remember visitors between page loads it
needs a tiny backend, and GitHub Pages cannot run one. `worker.js` is that
backend: a Cloudflare Worker with one KV entry. The free plan is enough.

Until this is deployed, the map only shows each visitor their own location and
nothing is stored.

## Deploy (about five minutes, in the Cloudflare dashboard)

1. **Storage & Databases → KV → Create**. Name it `homepage-visits`.
2. **Workers & Pages → Create → Worker**. Name it `visitor-map`, deploy the
   placeholder, then open **Edit code**, replace everything with the contents of
   `worker.js`, and deploy.
3. In the Worker's **Settings → Bindings**, add a **KV namespace** binding with
   variable name `VISITS` pointing at `homepage-visits`.
4. Copy the Worker URL (`https://visitor-map.<your-subdomain>.workers.dev`) into
   `_config.yml`:

   ```yaml
   visitors:
     endpoint: "https://visitor-map.<your-subdomain>.workers.dev"
   ```

5. Commit and push. The map starts filling in with the next visitor.

If the site moves to another address, add a Worker variable `ALLOWED_ORIGINS`
with the new origin (comma-separated for several), for example
`https://mercury7353.github.io,https://example.com`.

## What is stored

One KV entry holding the visit total and, for each city-level location
(coordinates rounded to 0.1°), a count, a country code and a city name. No IP
addresses, cookies or user agents. Each browser is counted at most once a day,
and each IP at most once an hour.
