# GiftVault

A marketplace Telegram Mini App for digital gifts. Collect 1-of-1 cartoon characters, buy and sell them, favorite them, upgrade them for a random rarity, and create and sell your own.

Bot: [t.me/giftVaultTG_bot](https://t.me/giftVaultTG_bot)

## Status

Working test version. Balances, purchases, sales, upgrades and user submissions are stored on a real backend (Supabase), tied to your Telegram account. All TON in the app is **fake** (test money). No real payments or wallet yet.

Opened in a normal browser (outside Telegram), the app falls back to a local demo mode so the design can be tested quickly. Creating gifts only works inside Telegram.

## How it works

```
Telegram app
  -> loads the site from Netlify (HTML, CSS, JS, images)
  -> script.js calls the Supabase Edge Function "smart-action"
  -> the function verifies Telegram's signed login (initData) with the bot token
  -> it calls database functions (get_state, buy_gift, sell_gift, upgrade_gift, submit_gift)
  -> the database updates balance and ownership and returns the new state
  -> script.js redraws the screen
```

Money and ownership can only be changed by the server, never by the browser.

## Features

- Market with search, favorites, price sort and a daily "Featured drop"
- Categories: Animals, Special, Community, Scarves, Flags (more coming: Fruits, Cali Chill)
- Tap a card for a detail popup with rarity, price and owner status (buy or sell from there)
- Every gift has a base rarity (Common, Rare, Epic, Legendary), worked out from its price
- Inventory, Upgrade (25 TON, random rarity with a reveal animation) and Profile tabs. The upgrade odds come from the server (`upgrade_odds()`), so the app always shows what the server rolls
- **Create tab:** upload your own artwork (PNG or WebP, transparent background), set a name and price, and submit it for review
- **Review before going live:** submitted items are `pending` until approved; creators see the status in "My creations"
- **Player-to-player market:** list any gift you own at your own price (1-10000 TON), change the price or cancel any time. Other players see it on the Market with a "Resale" tag. When it sells you get the price minus the 5% fee, and the gift moves to the buyer with its rarity and upgrade
- A listed gift is locked: it can't be upgraded or quick-sold until the listing is cancelled
- If a seller changes the price while a buyer is looking, the purchase stops with "the price changed"
- **Quick sell:** official gifts can also be sold to GiftVault right away for their value minus 5%. Community gifts can only be sold to players
- When a community gift sells for the first time, its creator is paid the price minus the 5% fee (fake TON)
- Transparent characters floating in their cards, sparkles, gold glow for Special gifts
- Confetti on buy and sell, haptic feedback, Telegram popups
- Lean / Miami drip style with a custom graffiti logo

### Scarves & flags (collectibles)

- **62 club scarves** in their real colours, grouped by league or region, and **211 national flags** (every FIFA nation), grouped by confederation
- **Limited supply:** every item has a maximum number of copies, and each copy gets a serial number (`#12 / 500`). The database hands out serials in a single step, so two people claiming at the same moment can never push it over the maximum (tested with 60 simultaneous claims on 50 copies: exactly 50 succeeded)
- **Tiers and prices:** Common 20 TON (1000 copies), Rare 50 (500), Epic 120 (200), Legendary 300 (50). Big clubs and World Cup winners are rarer. Rare cards have a coloured edge, Epic cards shimmer, Legendary cards get gold trim and Legendary flags wave
- **One copy per person per item.** Copies can be traded: list one at your own price and other players can buy it (5% fee, the seller gets the rest). There is no quick sell for scarves and flags
- **Sets:** collect a full league or a full continent to earn a profile badge (18 sets, see `data/sets.json`)
- **Limited-time drops:** an item with a `drop` window can only be claimed between its start and end date (the card shows a countdown)
- **Showcase:** pin up to 6 scarves or flags to your profile
- **Crests are never drawn by the app.** Put each club's crest in `assets/crests/<club-id>.png`; until a file is there, the scarf shows a neutral badge with the club's colours and initials

## Files

- `index.html` - page structure (header, tabs, popups, bottom nav)
- `styles.css` - all styling and animations
- `script.js` - rendering, tab logic, create flow, server calls, demo mode, Telegram SDK
- `collectibles.js` - scarves and flags: market, claim, trading, showcase, sets and badges
- `data/clubs.json`, `data/nations.json`, `data/sets.json` - the scarf, flag and set lists (edit these, then sync, see below)
- `tools/sync_collectibles.py` - checks the data files and writes the SQL that loads them into the database
- `assets/flags/` - flag images (from flag-icons, MIT licence), `assets/crests/` - club crests you add yourself
- `logo.svg` - the GiftVault logo
- `prepare_gifts.py` - removes backgrounds from raw images and writes `gifts/*.webp` (needs `rembg`, `pillow` and `numpy`); upload the result to the `gift-art` storage bucket

Official gift images live in the Supabase storage bucket `gift-art` (`<name>.webp`), not in the repo.

Not in the repo (kept local): `gifts_raw/` (original images), `gifts/` (prepared images, uploaded to storage), `supabase/` (database SQL changes, in order; keep a copy of every change there), `.venv/`, prompt files.

## Backend (Supabase)

Tables:

- `profiles` - one row per player (`telegram_id`, `username`, `first_name`, `balance`)
- `gifts` - every gift: official ones and user submissions (`status`: `pending`, `approved`, `rejected`; `creator_id`; `img_url`; `tier`; `category`)
- `user_gifts` - who owns what; each gift can have only one owner. `price` is the gift's value for quick sell (never set from a listing price), `listed_price` is set while it's listed for sale
- `sales` - every sale (first sales and resales), for price history and a "recently sold" feed later
- `collectibles` - every scarf and flag: tier, price, `max_supply`, `minted` (copies handed out so far; a check makes sure it never goes over the maximum), optional drop window
- `collectible_copies` - who owns which copy and its serial (one copy per person per item, each serial used once), plus `listed_price` while it's for sale
- `collectible_sets`, `user_badges`, `collectible_sales` - sets, earned badges and trade history; `profiles.showcase` holds up to 6 pinned copies

Row Level Security is on for every table. Only approved rows of `gifts` are readable from the browser. Everything else is changed through the Edge Function using the service role.

Database functions (callable only by the service role): `get_state`, `buy_gift`, `sell_gift` (quick sell), `list_gift`, `unlist_gift`, `upgrade_gift`, `submit_gift`, `get_creator`, `upgrade_odds`, and for scarves and flags `collection_state`, `claim_collectible`, `list_copy`, `unlist_copy`, `buy_copy`, `set_showcase`, `award_badges`.

Storage: public bucket `gift-art` holds uploaded images (PNG or WebP, size-limited and type-checked on the server).

Edge Function: `smart-action` (JWT verification is off; it authenticates players by verifying Telegram's `initData` signature instead). Actions: `load`, `buy`, `sell`, `list`, `unlist`, `upgrade`, `submit`, `creator`, and for scarves and flags `claim`, `clist`, `cunlist`, `cbuy`, `showcase`.

Submission rules enforced by the server: name 2-24 characters, price 1-1000, at most 3 submissions per day and 5 pending items per creator.

Secrets (set in Supabase, never in this repo):

- `BOT_TOKEN` - the Telegram bot token

## Telegram bot

The bot replies through the Supabase Edge Function `bot` (a webhook, set up once):

- `/start` - welcome picture (`bot/welcome.png`), intro text and an **Open GiftVault** button, plus "How it works" and "Create your own" buttons
- `/help` - how buying, selling, upgrading and creating work
- `/create` - how to make a gift, with a button that opens the app on the Create tab (`?view=create`)
- any other message - a short reply with the Open button

The webhook only accepts updates carrying Telegram's secret header (derived from `BOT_TOKEN`), so nobody else can make the bot send messages. Opening the function's URL in a browser shows the webhook's health (connected, pending updates, last error).

Description, short description, commands and the menu button ("Open GiftVault") are set through the Bot API. The profile picture can only be set in @BotFather (`/setuserpic`); use `bot/avatar.png`.

## Review a submission

1. Open Supabase, then Table Editor, then `gifts`.
2. Find the row with `status = pending` (ids from 1000 up) and check the image and name.
3. Set `status` to `approved` (or `rejected`). Approved items appear in the Community tab right away.

Check each item for stolen art, real brands, real people and adult content before approving. To take something down later, set its `status` to `rejected`.

## Add an official gift

1. Generate the image and save it in `gifts_raw/` with a lowercase name (`lion.jpg`).
2. Run `prepare_gifts.py` to create `gifts/lion.webp`, then upload it to the `gift-art` storage bucket.
3. Add a row to the `gifts` table (id, img, img_url, name, price, serial, color, category, tier).
4. Add the matching line to `CATALOG` in `script.js` (used by demo mode) and bump `SAVE_KEY`.
5. Commit and sync.

The `img` value must match the file name in storage exactly (case-sensitive). The same goes for every file the page loads from Netlify, such as `styles.css`.

## Add or change scarves, flags and sets

1. Edit `data/clubs.json`, `data/nations.json` or `data/sets.json`. Leave out `max_supply` and `price` to use the tier defaults. For a limited drop add `"drop": {"from": "...", "until": "..."}` (UTC dates).
2. Run `python tools/sync_collectibles.py`. It checks the files and writes `supabase/seed_collectibles.sql`.
3. Run that SQL in the Supabase SQL editor. Items you removed are hidden, not deleted, so nobody loses a copy they own.
4. Commit and sync (the app reads the colours, crests and flags from the data files).

Club crests: save each one as `assets/crests/<club-id>.png` (for example `assets/crests/fk-sarajevo.png`), square with a transparent background. Only use crests you have the rights to.

## Run locally

Serve the folder with a local web server (for example `python -m http.server`) and open it in a browser; opening `index.html` directly can't load the `data/` files. It runs in demo mode (local fake data, saved on the device). To test the real backend, open the bot inside Telegram. Inside Telegram nothing but favorites is stored on the device: balance and gifts always come from the server.

## Deploy

Hosted on Netlify with GitHub auto-deploy: commit and sync in VS Code and the site updates. The bot's menu button (set via @BotFather) points to the Netlify URL.

## Roadmap

- [x] Card grid, search, favorites, filter sheet
- [x] Hosted and connected to the bot
- [x] Tabs: Market, Inventory, Upgrade, Create, Profile
- [x] Telegram SDK (user name, haptics, popups)
- [x] Animal collection with floating characters
- [x] Special gifts collection (original designs)
- [x] Style passes (glass cards, graffiti logo, lean/Miami background)
- [x] Backend and database (Supabase)
- [x] Verify Telegram `initData` server-side
- [x] Base rarity on every gift
- [x] User submissions with review, and creator payouts (fake TON)
- [ ] "Added by" creator on every gift, and creator pages showing all their items
- [x] Move official gift images out of the repo into storage
- [x] Economy fixes: no TON from nothing via upgrades or creator payouts
- [x] Player-to-player listings (sellers set a price, buyers pay the seller)
- [ ] Report button, rules screen and an in-app admin screen
- [x] Better bot: welcome message with picture and Open button, description, commands
- [x] Scarves and flags: limited supply with serials, tiers, sets and badges, limited drops, trading, profile showcase
- [ ] Club crest images in `assets/crests/`
- [ ] Fruits and Cali Chill collections
- [ ] Save favorites on the server
- [ ] Final style pass and remove demo mode
- [ ] Wallet (TON Connect) and real payments

## Security notes

- Never commit the bot token, the Supabase `service_role` key, or any other secret to this repo.
- Only the public project URL is used in `script.js`. No Supabase keys are needed in the client.
- Uploads are re-checked on the server (size, file signature) and never trusted from the client.
- If a token is ever exposed, revoke it in @BotFather (`/revoke`) and update the `BOT_TOKEN` secret in Supabase.