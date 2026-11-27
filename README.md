# GiftVault

A gift marketplace Telegram Mini App. Collect 1-of-1 cartoon animal gifts, buy and sell them, favorite them, and upgrade them for a random rarity.

Bot: [t.me/giftVaultTG_bot](https://t.me/giftVaultTG_bot)

## Status

Working test version. Balances, purchases, sales and upgrades are stored on a real backend (Supabase), tied to your Telegram account. All TON in the app is **fake** (test money). No real payments or wallet yet.

Opened in a normal browser (outside Telegram), the app falls back to a local demo mode so the design can be tested quickly.

## How it works

```
Telegram app
  -> loads the site from Netlify (HTML, CSS, JS, images)
  -> script.js calls the Supabase Edge Function "smart-action"
  -> the function verifies Telegram's signed login (initData) with the bot token
  -> it calls database functions (get_state, buy_gift, sell_gift, upgrade_gift)
  -> the database updates balance and ownership and returns the new state
  -> script.js redraws the screen
```

Money and ownership can only be changed by the server, never by the browser.

## Features

- Market with search, favorites, price sort and a daily "Featured drop"
- Tap a card for a detail popup (buy or sell from there)
- Inventory, Upgrade (25 TON, random rarity) and Profile tabs
- Rarities: Common, Rare, Epic, Legendary, with glowing card looks and a reveal animation
- 32 animal characters (transparent cutouts) floating in their cards
- Locked "Fruits" and "Cali Chill" collections (coming soon)
- Confetti on buy and sell, haptic feedback, Telegram popups
- Lean / Miami drip style with a custom graffiti logo

## Files

- `index.html` - page structure (header, 4 tabs, popups, bottom nav)
- `styles.css` - all styling and animations
- `script.js` - rendering, tab logic, server calls, demo mode, Telegram SDK
- `logo.svg` - the GiftVault logo
- `gifts/` - transparent WebP cutouts of the animals (`<name>.webp`)
- `prepare_gifts.py` - removes backgrounds from raw images and writes `gifts/*.webp` (needs `rembg` and `pillow`)

Not in the repo (kept local): `gifts_raw/` (original images), `.venv/`, prompt files.

## Backend (Supabase)

Tables:

- `profiles` - one row per player (`telegram_id`, `username`, `first_name`, `balance`)
- `gifts` - the catalog of all gifts (public read)
- `user_gifts` - who owns what; each gift can have only one owner

Row Level Security is on for every table. Only `gifts` is readable from the browser. Everything else is changed through the Edge Function using the service role.

Database functions (callable only by the service role): `get_state`, `buy_gift`, `sell_gift`, `upgrade_gift`.

Edge Function: `smart-action` (JWT verification is off; it authenticates players by verifying Telegram's `initData` signature instead).

Secrets (set in Supabase, never in this repo):

- `BOT_TOKEN` - the Telegram bot token

## Add a new gift

1. Generate the image and save it in `gifts_raw/` with a lowercase name (`lion.jpg`).
2. Run `prepare_gifts.py` to create `gifts/lion.webp`.
3. Add a row to the `gifts` table (id, img, name, price, serial, color, category).
4. Commit and sync.

The `img` value must match the file name exactly (case-sensitive on Netlify).

## Run locally

Open `index.html` in a browser. It runs in demo mode (local fake data). To test the real backend, open the bot inside Telegram.

## Deploy

Hosted on Netlify with GitHub auto-deploy: commit and sync in VS Code and the site updates. The bot's menu button (set via @BotFather) points to the Netlify URL.

## Roadmap

- [x] Card grid, search, favorites, filter sheet
- [x] Hosted and connected to the bot
- [x] Tabs: Market, Inventory, Upgrade, Profile
- [x] Telegram SDK (user name, haptics, popups)
- [x] Animal collection with floating characters
- [x] Style passes (glass cards, graffiti logo, lean/Miami background)
- [x] Backend and database (Supabase)
- [x] Verify Telegram `initData` server-side
- [ ] Special gifts collection (original designs)
- [ ] Fruits and Cali Chill collections
- [ ] Save favorites on the server
- [ ] Final style pass and remove demo mode
- [ ] Wallet (TON Connect) and real payments

## Security notes

- Never commit the bot token, the Supabase `service_role` key, or any other secret to this repo.
- Only the public project URL is used in `script.js`. No Supabase keys are needed in the client.
- If a token is ever exposed, revoke it in @BotFather (`/revoke`) and update the `BOT_TOKEN` secret in Supabase.