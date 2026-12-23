# FV Gifts (FootyGifts Vault)

A football collectibles trading app, as a Telegram Mini App. Collect club scarves, national team emblems, trophies and match balls, each with a limited supply and its own serial number. Complete sets for profile badges, catch limited-time drops, and trade with other players.

Bot: [t.me/giftVaultTG_bot](https://t.me/giftVaultTG_bot)

## Status

Working test version. Balances, claims, trades, sales, upgrades and user submissions are stored on a real backend (Supabase), tied to your Telegram account. Payments use **Telegram Stars** (see "Payments").

Opened in a normal browser (outside Telegram), the app only shows a link to the bot.

## How it works

```
Telegram app
  -> loads the site from Cloudflare (HTML, CSS, JS, images)
  -> script.js calls the Supabase Edge Function "smart-action"
  -> the function verifies Telegram's signed login (initData) with the bot token
  -> it calls database functions (get_state, buy_gift, sell_gift, upgrade_gift, submit_gift)
  -> the database updates balance and ownership and returns the new state
  -> script.js redraws the screen
```

Money and ownership can only be changed by the server, never by the browser.

## Features

- Market tabs: **Scarves, Flags, Trophies, Jerseys, Special** (match balls and clothing badges), **Community** and Favorites, with search, price sort and a daily "Featured" gift
- Football look: pitch green, white and gold, with the FV Gifts football logo
- Tap a card for a detail popup with rarity, price and owner status (buy or sell from there)
- Every gift has a base rarity (Common, Rare, Epic, Legendary), worked out from its price
- Inventory, Upgrade and Profile tabs. An upgrade costs 25 Stars and always raises a gift by exactly one rarity (its value grows by 25), with no luck involved
- **Create tab:** upload your own football artwork (PNG or WebP, transparent background), set a name and price, and submit it for review. Only football-related items are accepted
- **Review before going live:** submitted items are `pending` until approved; creators see the status in "My creations"
- **Player-to-player market:** list any gift you own at your own price (2-10000 Stars, whole numbers), change the price or cancel any time. Other players see it on the Market with a "Resale" tag. When it sells you get the price minus the 5% fee, and the gift moves to the buyer with its rarity and upgrade
- A listed gift is locked: it can't be upgraded or quick-sold until the listing is cancelled
- If a seller changes the price while a buyer is looking, the purchase stops with "the price changed"
- **Quick sell:** official gifts can also be sold to FV Gifts right away for their value minus 5%. Community gifts can only be sold to players
- When a community gift sells for the first time, its creator is paid the price minus the 5% fee (as in-app balance)
- Confetti on buy and sell, haptic feedback, Telegram popups

### Collectibles: scarves, national emblems, trophies, match balls and jerseys

All categories use the same system (one data file each, the same supply, serial, tier, set, drop, showcase and trading rules):

- **Scarves:** 1834 clubs from 41 countries: each country's top clubs plus about 30 more per league (lower divisions, historic and cult clubs), in their home-kit colours with their club logo, plus limited drops. The app groups them by country, each a header you tap to open. Searching a league name still finds its clubs (`data/clubs.json`)
- **Flags:** every FIFA nation, shown by its football emblem and grouped by confederation; World Cup winners are Legendary. The country flag only shows if an emblem picture is missing (`data/nations.json`)
- **Trophies (26 + the UCL Final 2027 drop):** World Cup, Women's World Cup, Euro, Copa América, Africa Cup of Nations, Asian Cup, Nations League; Champions League, Europa League, Super Cup, Copa Libertadores, AFC Champions League, Club World Cup; the top 5 league titles; domestic cups (FA Cup, EFL Cup, Community Shield, DFB-Pokal, Scottish Cup, Taça de Portugal); and the Ballon d'Or and Golden Shoe awards (`data/trophies.json`)
- **Match balls** (in the Special tab, 61): World Cup balls from 1930 to 2026, Euro balls from 2000 to 2020, every men's Champions League final ball from 2001 to 2026 and four Women's Champions League final balls, each showing its year and host. Legendary balls slowly spin (`data/balls.json`)
- **Jerseys (50):** legends in their prime, from Di Stéfano (1957) to Benzema (2022), with player, club or national team, season and shirt number. The app never draws a real kit: until a picture is saved as `assets/jerseys/<id>.png`, it shows a plain shirt in the team's two colours with the name and number on the back. Grouped by decade (`data/jerseys.json`)
- **Limited supply:** every item has a maximum number of copies, and each copy gets a serial number (`#12 / 500`). The database hands out serials in a single step, so two people claiming at the same moment can never push it over the maximum (tested with 60 simultaneous claims on 50 copies: exactly 50 succeeded)
- **Badges** (in the Special tab): Stone Island, C.P. Company and Lacoste clothing badges (`data/patches.json`; the code calls them patches, because "badge" already means a set reward). Free, swap only
- **Rarity and supply (one config file: `data/rarity.json`):** the rarer the tier, the fewer copies: **Legendary 50, Epic 250, Rare 1000, Common 5000**. Nobody types a tier by hand for scarves, trophies, balls or jerseys: the sync tool works it out from scores (0-10) stored in the data files, and a score at or above a cut-off gets that tier:
  - Scarves: `success` (trophies won) + `cult` (strong fan culture and identity, fan ownership, strict signing policies like Athletic Club's, cult eras). Legendary 16+, Epic 12+, Rare 8+. So a cult club with few trophies (St. Pauli, Union Berlin, Queen's Park) can be as rare as a big winner
  - Trophies: `prestige`, from World Cup and Champions League at the top, down through Euro and Copa América, continental club cups and top league titles to domestic cups. Legendary 9+, Epic 7+, Rare 6+
  - Balls: the tournament's total `goals` (scaled 0-10 within its group: World Cup, Euro, Champions League or Women's Champions League) and its age (`year`, scaled 0-10 across all balls), averaged. Legendary 5.9+, Epic 4.7+, Rare 3.6+
  - Jerseys: the player's `greatness` + how `iconic` that season was. Legendary 18+, Epic 15+, Rare 11+
  - Flags and clothing badges keep a hand-picked tier
- **All collectibles are free** and can only be swapped, never sold, because they show the logos and names of clubs, federations, brands and players. Rare cards have a coloured edge, Epic cards shimmer, Legendary cards get gold trim
- **One copy per person per item.** No quick sell for collectibles
- **Sets:** all clubs of a country (40; Monaco's single club has no set), a continent of nations, World Champions, World Cup, Euro, Champions League and Women's Champions League balls, eight jersey sets (Full Jersey Collection, Ballon d'Or Winners, Brazil Legends, Argentina Legends, African Icons, Women's Game Legends, The Number 10s, Golden Age), European Trophies, International Glory, Club Competitions, Top 5 League Titles, Domestic Cups, Golden Awards and the Full Trophy Cabinet. Completing one earns a profile badge (68 sets, see `data/sets.json`; the profile lists started sets first). Limited-drop items only join a set when it lists them by id, so every set stays completable after a drop ends
- **Limited-time drops:** an item with a `drop` window can only be claimed between its start and end date (the card shows a countdown). Current drops: Boxing Day 2026 scarf (open now, until 29 Dec), Champions League Final 2027 trophy (late May 2027; adjust the dates in `data/trophies.json` once the final is fixed)
- **Showcase:** pin up to 6 collectibles from any category to your profile
- **Images are never drawn by the app.** Club logos go in `assets/crests/<club-id>.webp`, national emblems in `assets/emblems/<code>.webp`, trophies in `assets/trophies/<id>.webp`, balls in `assets/balls/<id>.webp`, jerseys in `assets/jerseys/<id>.png` (trophies and balls are cut-outs of freely licensed Wikimedia Commons pictures or photos; the logos are trademarks of their owners; credits in `assets/CREDITS.txt`, linked from the Profile tab). Until a file is there the app shows a neutral placeholder (club colours and initials, a plain cup outline, a plain ball with its year, or a plain shirt with name and number)

### Payments (Telegram Stars)

- Tap the balance and pick a pack (50 to 2500). `smart-action` (`topup`) asks Telegram for a payment page; when it's paid, Telegram tells the `bot` function, which adds the Stars to the player's balance (`credit_stars`). The app itself can never add Stars
- Each Telegram receipt id counts once (`star_payments`), and if saving fails the bot returns an error so Telegram sends the payment again
- 1 Star = 1 in the balance. Everything is paid from the balance, and sellers are paid into it. It can't be cashed out; only the bot's owner can withdraw the Stars, through Telegram
- `/terms` and `/paysupport` (forwarded to the owner) work in the bot. The owner refunds with `/refund <receipt>`, if the player still has the Stars
- The pack list is in three places that must match: `script.js`, `smart-action` and `bot`

### Trading

- **Swap offers:** pick a player (type their @username on your Profile, or tap "Offer a trade" on one of their listings), choose up to 6 of your items and up to 6 of theirs, and send the offer. They accept or decline; you can cancel while it's open. Both players get a message from the bot
- **All or nothing:** accepting runs as one database transaction. It re-checks that both players still own everything and that nobody would end up with two copies of the same item, then swaps everything at once. If anything fails, nothing changes, even if the server crashes halfway (Postgres undoes an unfinished transaction). Offers that can no longer happen are marked expired
- **History:** every offer is kept (accepted, declined, cancelled, expired) and the last 30 show on your Profile

### Daily streaks and the leaderboard (Profile tab)

- **Streak:** do one real thing a day (claim, buy, list for sale, send or accept a trade, upgrade, create) and your 🔥 streak grows by one. Days end at midnight UTC for everyone. The server counts the days (`record_activity` in the database), so changing the phone's clock does nothing. A second action on the same day doesn't count twice
- **Freezes:** everyone gets one free freeze each Monday and can save up to two. A missed day uses one automatically, so the streak survives
- **Rewards:** badges at 3, 7, 30 and 100 days, and at 7, 30 and 100 days an FV-made medal (Matchday Regular, Season Ticket, Ever Present) lands in your inventory. Medals can only be earned this way: they can't be claimed, sold or traded, and the serial shows how early you got there. Their look is in `data/streaks.json`; their database rows come from the streaks migration, not the sync tool
- **Leaderboard:** ranked by collection score: Common 1, Rare 3, Epic 10, Legendary 40 points per item, plus 10 per finished set. It shows the top 50 and your own place. Other players only see a first name, score and streak, never a Telegram id, and "Hide me from the leaderboard" takes you off it

## Files

- `index.html` - page structure (header, tabs, popups, bottom nav)
- `styles.css` - all styling and animations
- `script.js` - rendering, tab logic, create flow, server calls, payments, Telegram SDK
- `collectibles.js` - scarves, flags, trophies, balls and jerseys: market, claim, listings, showcase, sets and badges
- `trades.js` - swap offers: builder, incoming and outgoing offers, history
- `data/clubs.json`, `data/nations.json`, `data/trophies.json`, `data/balls.json`, `data/patches.json`, `data/jerseys.json`, `data/sets.json` - the collectible and set lists (edit these, then sync, see below)
- `data/streaks.json` - how the three streak medals look (metal, ribbon colours, days)
- `data/rarity.json` - the one place for rarity rules: copies per tier, score weights and cut-offs
- `tools/sync_collectibles.py` - checks the data files, works out every tier and writes the SQL that loads them into the database
- `assets/flags/` - flag images (from flag-icons, MIT licence), the stand-in for `assets/emblems/`; `assets/crests/`, `assets/trophies/`, `assets/balls/`, `assets/jerseys/` - images you add yourself
- `logo.svg` - the FV Gifts football mark (also the browser icon); the "FV Gifts" wordmark is text in `index.html`
- `bot/welcome.png`, `bot/avatar.png` - the bot's welcome banner and profile picture
- `prepare_gifts.py` - removes backgrounds from raw images and writes `gifts/*.webp` (needs `rembg`, `pillow` and `numpy`); upload the result to the `gift-art` storage bucket

Official gift images live in the Supabase storage bucket `gift-art` (`<name>.webp`), not in the repo.

Not in the repo (kept local): `gifts_raw/` (original images), `gifts/` (prepared images, uploaded to storage), `supabase/` (database SQL changes, in order; keep a copy of every change there), `.venv/`, prompt files.

## Backend (Supabase)

Tables:

- `profiles` - one row per player (`telegram_id`, `username`, `first_name`, `balance`)
- `gifts` - every gift: official ones and user submissions (`status`: `pending`, `approved`, `rejected`; `creator_id`; `img_url`; `tier`; `category`)
- `user_gifts` - who owns what; each gift can have only one owner. `price` is the gift's value for quick sell (never set from a listing price), `listed_price` is set while it's listed for sale
- `star_payments` - every Stars payment and refund
- `sales` - every sale (first sales and resales), for price history and a "recently sold" feed later
- `collectibles` - every scarf, flag, trophy and ball (`kind`): tier, price, `max_supply`, `minted` (copies handed out so far; a check makes sure it never goes over the maximum), optional drop window
- `collectible_copies` - who owns which copy and its serial (one copy per person per item, checked at the end of each transaction so swaps work; each serial used once), plus `listed_price` while it's for sale
- `collectible_sets`, `user_badges`, `collectible_sales` - sets, earned badges and sales history; `profiles.showcase` holds up to 6 pinned copies
- `trade_offers`, `trade_offer_items` - swap offers and their items (with the item and serial copied in, so the history stays readable), status `pending`, `accepted`, `declined`, `cancelled` or `expired`

Row Level Security is on for every table. Only approved rows of `gifts` are readable from the browser. Everything else is changed through the Edge Function using the service role.

Database functions (callable only by the service role): `get_state`, `buy_gift`, `sell_gift` (quick sell), `list_gift`, `unlist_gift`, `upgrade_gift`, `submit_gift`, `get_creator`, `credit_stars`, `refund_stars`, for collectibles `collection_state`, `claim_collectible`, `list_copy`, `unlist_copy`, `buy_copy`, `set_showcase`, `award_badges`, and for trades `trade_partner`, `create_trade_offer`, `accept_trade_offer`, `decline_trade_offer`, `cancel_trade_offer`, `trade_problem`, `trade_offer_json`.

Storage: public bucket `gift-art` holds uploaded images (PNG or WebP, size-limited and type-checked on the server).

Edge Function: `smart-action` (JWT verification is off; it authenticates players by verifying Telegram's `initData` signature instead). Actions: `load`, `topup`, `buy`, `sell`, `list`, `unlist`, `upgrade`, `submit`, `creator`, for collectibles `claim`, `clist`, `cunlist`, `cbuy`, `showcase`, and for trades `partner`, `offer`, `oaccept`, `odecline`, `ocancel`.

Submission rules enforced by the server: name 2-24 characters, price 2-1000 (whole Stars), at most 3 submissions per day and 5 pending items per creator.

Secrets (set in Supabase, never in this repo):

- `BOT_TOKEN` - the Telegram bot token

## Telegram bot

The bot replies through the Supabase Edge Function `bot` (a webhook, set up once):

- `/start` - welcome picture (`bot/welcome.png`), intro text and an **Open FV Gifts** button, plus "How it works" and "Create your own" buttons
- `/help` - how claiming, trading, sets and drops work
- trade messages - the bot tells a player when they get an offer, and the sender when it's accepted or declined
- `/create` - how to make a gift, with a button that opens the app on the Create tab (`?view=create`)
- any other message - a short reply with the Open button

The webhook only accepts updates carrying Telegram's secret header (derived from `BOT_TOKEN`), so nobody else can make the bot send messages. The webhook's health page (connected, pending updates, last error) needs the same header, so opening the function's URL in a browser only shows `unauthorized`.

The bot's name ("FV Gifts"), description, short description, commands and the menu button ("Open FV Gifts") are set through the Bot API. The @username (`giftVaultTG_bot`) can't be changed there; see "Bot username" below. The profile picture can only be set in @BotFather (`/setuserpic`); use `bot/avatar.png`.

## Review a submission

1. Open Supabase, then Table Editor, then `gifts`.
2. Find the row with `status = pending` (ids from 1000 up) and check the image and name.
3. Set `status` to `approved` (or `rejected`). Approved items appear in the Community tab right away.

Check each item for stolen art, real brands, real people and adult content before approving. To take something down later, set its `status` to `rejected`.

## Add an official gift

1. Generate the image and save it in `gifts_raw/` with a lowercase name (`lion.jpg`).
2. Run `prepare_gifts.py` to create `gifts/lion.webp`, then upload it to the `gift-art` storage bucket.
3. Add a row to the `gifts` table (id, img, img_url, name, price, serial, color, category, tier).
4. Commit and sync.

The `img` value must match the file name in storage exactly (case-sensitive). The same goes for every file the page loads from Cloudflare, such as `styles.css`.

## Add or change collectibles and sets

1. Edit the files in `data/`. Scarves need `success` and `cult`, trophies `prestige`, balls `goals` and `year`, jerseys `greatness` and `iconic` (all 0-10, except goals and year): the tier comes from these, so don't add a `tier` or `max_supply` to them (the sync tool stops with an error if you do). Flags and clothing badges still take a `tier`. To change how many copies a tier has, or where the cut-offs are, edit `data/rarity.json`. For a limited drop add `"drop": {"from": "...", "until": "..."}` (UTC dates).
2. Run `python tools/sync_collectibles.py`. It checks the files, prints how many items landed in each tier and writes `supabase/seed_collectibles.sql`.
3. Run that SQL in the Supabase SQL editor. Items you removed are hidden, not deleted, so nobody loses a copy they own.
4. Commit and sync (the app reads colours, crests, emblems and images from the data files).

Images: save crests as `assets/crests/<club-id>.webp`, emblems as `assets/emblems/<code>.webp`, trophies as `assets/trophies/<id>.webp` (for example `trophy-world-cup.webp`) and balls as `assets/balls/<id>.webp` (for example `ball-1970-telstar.webp`), square with a transparent background. Jersey pictures go in `assets/jerseys/<id>.png` (for example `jersey-pele-brazil-1970.png`); use only pictures you have the rights to (your own drawings or licensed photos), not copied kit designs. Only use images you have the rights to, and update `assets/CREDITS.txt` when you replace one.

## Bot username

Telegram doesn't let a bot change its @username through the API. Options: keep `@giftVaultTG_bot` (the name people see is already "FV Gifts"), or create a new bot in @BotFather with a username like `FVGiftsBot`, then put its token in the `BOT_TOKEN` secret in Supabase and point its webhook and menu button at the same URLs. Players' data is tied to their Telegram account, not the bot, so it carries over.

## Run locally

Serve the folder with a local web server (for example `python -m http.server`) and open it in a browser; opening `index.html` directly can't load the `data/` files. Outside Telegram it only shows a link to the bot, so test inside Telegram. Nothing but favorites is stored on the device: balance and gifts always come from the server.

## Deploy

Hosted on Cloudflare (https://g1ftvaults-tlgrm.amarsljivo7.workers.dev/) with GitHub auto-deploy: push to `main` and the site updates. The address is set as `APP_URL` in both Edge Functions; after changing it, deploy them and open the `bot` function's URL once, which updates the bot's menu button and Telegram settings.

## Roadmap

- [x] Card grid, search, favorites, filter sheet
- [x] Hosted and connected to the bot
- [x] Tabs: Market, Inventory, Upgrade, Create, Profile
- [x] Telegram SDK (user name, haptics, popups)
- [x] Special gifts collection (original designs)
- [x] Style passes (glass cards), then the FV Gifts football look (pitch green, white, gold)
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
- [x] Rebrand to FV Gifts, animals removed
- [x] Trophies and World Cup balls, new sets and drops
- [x] Swap offers between players (all-or-nothing, with history and bot messages)
- [x] Real trophy and ball pictures
- [x] Club logos and national team emblems
- [ ] Save favorites on the server
- [x] Real payments with Telegram Stars, demo mode removed
- [x] 1834 clubs, rarity from success + cult scores (one config file), Champions League final balls, 50 legend jerseys
- [x] Swinging jerseys, knitted scarves, matte collectible cards
- [x] Daily streaks with freezes, streak-only medals, collection leaderboard
- [ ] Final style pass

## Security notes

- Never commit the bot token, the Supabase `service_role` key, or any other secret to this repo.
- Only the public project URL is used in `script.js`. No Supabase keys are needed in the client.
- Uploads are re-checked on the server (size, file signature) and never trusted from the client.
- If a token is ever exposed, revoke it in @BotFather (`/revoke`) and update the `BOT_TOKEN` secret in Supabase.