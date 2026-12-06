# Magna Eco Bites — Storefront

A modern, responsive e-commerce storefront for Magna Eco Bites - traditional South Indian food products made with natural ingredients.

## Tech Stack
- **Next.js 14** (App Router)
- **Tailwind CSS** for styling
- **Supabase** for authentication
- **TypeScript** for type safety

## Features
- 🎨 **Beautiful UI** - Warm ivory / forest green / burnt orange design with smooth animations
- 📱 **Fully Responsive** - Optimized for all devices (mobile, tablet, desktop)
- ⚡ **Lazy Loading** - Components and pages load dynamically for better performance
- 🔄 **Smooth Scrolling** - Seamless navigation between sections
- 🎠 **Feature Carousel** - Infinite scrolling marquee showcasing product features
- 👥 **User Authentication** - Sign up, sign in, and account management via Supabase
- 🛒 **Shopping Cart** - Persistent cart with localStorage
- 📦 **Product Catalog** - Dynamic product pages with images and details
- 📧 **Contact Form** - Easy way for customers to reach out

## Quick Start

```bash
# Install dependencies
npm install

# Run development server
npm run dev      # http://localhost:3000

# Build for production
npm run build && npm start
```

## Performance & caching

The storefront is built to stay fast on a phone on a slow connection:

- **Static pages, refreshed in the background.** Public pages are prerendered as HTML and revalidated every 60 seconds (`app/layout.tsx` → `export const revalidate = 60`). Products, reviews and page visibility are cached with tags, and the admin panel calls `revalidateTag(...)` on save, so an edit shows up on the next visit instead of waiting for the timer.
- **Small first load.** `@supabase/supabase-js` (`lib/supabase.ts`), the cart/search/checkout dialogs (`components/layout/SiteOverlays.tsx`) and the review form load on demand instead of on every page.
- **One catalogue read per minute.** The browser copy of the catalogue (`context/ProductsContext.tsx`) is refreshed at most once a minute, and it only re-renders when the catalogue actually changed.
- **Stable frames.** The sticky header checks its scrolled state once per animation frame, the hero carousel crossfades instead of blanking while the next photo loads, and scroll-reveal effects release their compositor layers once they have played.
- **Cached catalogue API.** `GET /api/products` is prerendered and served with `s-maxage=60`, so the storefront can poll it cheaply.

> Data changed outside the admin panel (e.g. in the Supabase SQL editor) appears on the public pages after the next 60-second revalidation, or immediately after a redeploy.

## Project Structure
```
├── app/                      # Next.js App Router
│   ├── page.tsx             # Home page
│   ├── shop/                # Shop page
│   ├── products/[slug]/     # Product detail pages
│   ├── account/             # User account page
│   ├── orders/              # My orders (customer)
│   ├── invoice/[number]/    # Public, token-signed invoice page
│   ├── admin/               # Admin console (screens, panels)
│   ├── api/                 # Route handlers: checkout, admin, cron, enquiries…
│   └── globals.css          # Global styles
├── components/
│   ├── layout/              # Header, Footer, SiteShell
│   ├── home/                # Hero, FeaturedProducts, About, Contact, etc.
│   ├── product/             # ProductCard, ProductImage, AddToCartButton
│   ├── cart/                # CartDrawer
│   ├── search/              # SearchDialog
│   ├── auth/                # AuthDialog
│   └── ui/                  # Reusable UI components
├── context/                 # React Context providers
│   ├── CartContext.tsx      # Shopping cart state
│   ├── AuthContext.tsx      # Authentication state
│   └── UIContext.tsx        # UI state (modals, panels)
├── data/
│   ├── products.ts          # Product catalog (set prices, images here)
│   └── site.ts              # Navigation and site content
├── services/
│   ├── auth.ts              # Authentication service
│   ├── checkout.ts          # Checkout integration
│   └── cartStorage.ts       # Cart storage utilities
├── hooks/                   # Custom React hooks
├── lib/                     # Utility libraries
├── types/                   # TypeScript type definitions
└── public/images/           # Static images
```

## Configuration

### Environment Variables
Copy `.env.example` to `.env.local` and add your Supabase credentials:

```env
NEXT_PUBLIC_SUPABASE_URL=your-supabase-url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key   # server only
NEXT_PUBLIC_SITE_URL=https://your-domain.com      # invoice + email links
```

Optional, server-only:

| Variable | Why |
| --- | --- |
| `CRON_SECRET` | `Authorization: Bearer …` for `/api/cron/*` (see [Email automation](#email-automation-admin--settings--emails)) |
| `INVOICE_TOKEN_SECRET` | Signs the public `/invoice/<number>?t=…` links. Falls back to the service-role key |
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` / `RAZORPAY_WEBHOOK_SECRET` | Fallback only — keys saved in Admin → Settings → Payments win |
| `PAYMENT_PROVIDER=razorpay` | Forces real payments on, whatever the admin switch says |

EmailJS keys are **not** environment variables — they live in Admin → Settings → Emails (below).

### Supabase Setup

1. **Create a Supabase project** at https://supabase.com/dashboard

2. **Run the migration**:
   - Go to Dashboard → SQL Editor
   - Paste and run `supabase/migrations/20261020000000_profiles.sql`
   - This creates the `profiles` table with RLS and auto-create trigger

3. **Add environment variables**:
   - Dashboard → Settings → API
   - Copy Project URL and anon/publishable key to `.env.local`
   - Restart `npm run dev`

4. **Configure authentication**:
   - Dashboard → Authentication → URL Configuration
   - Set **Site URL** to your domain
   - Add redirect URLs: `<your-domain>/account` and `<your-domain>/auth/reset`
   - Also add localhost equivalents for development

5. **Email confirmation** (optional):
   - Dashboard → Authentication → Providers → Email
   - Toggle "Confirm email" OFF for automatic login
   - Keep ON for email verification (recommended for production)
   - For production email volume, configure custom SMTP

## Product Management

Edit `data/products.ts` to add/update products:

```typescript
{
  id: "product-id",
  slug: "product-slug",
  name: "Product Name",
  tag: "Bestseller",
  description: "Short description",
  longDescription: "Detailed description",
  packSize: "200g",
  priceInr: 299,
  image: "/images/products/product.jpg",
  imageAlt: "Alt text for image",
  featured: true,
}
```

## Navigation

Edit `data/site.ts` to update navigation links:

```typescript
nav: [
  { href: "/", label: "Home" },
  { href: "/shop", label: "Shop for Home" },
  { href: "/#business", label: "For Business" },
  { href: "/#distributors", label: "Distributors" },
  { href: "/#export", label: "Export" },
]
```

## Integrations

### Current
- ✅ Authentication (Supabase)
- ✅ Cart management (localStorage, with server-side snapshots for abandoned-cart emails)
- ✅ Contact form (email)
- ✅ Product catalog
- ✅ Lazy loading
- ✅ Responsive design
- ✅ Online checkout — Razorpay or the labelled test gateway
- ✅ Order management backend + admin panel
- ✅ Live stock from the database
- ✅ Email automation (EmailJS, admin-editable templates)
- ✅ Public, signed invoice pages

### To Be Added
- ⏳ Courier API for automatic tracking
- ⏳ WhatsApp Business notifications

## Deployment

This project can be deployed to:
- **Vercel** (recommended for Next.js)
- **Netlify**
- **Any Node.js hosting**

For Vercel:
1. Push code to GitHub
2. Import project in Vercel
3. Add environment variables
4. Deploy

## License

© 2026 Magna Eco Bites. All rights reserved.

## Admin console (`/admin`)

Six screens — Dashboard, Orders, Products & Stock, Customers, Payments & Refunds,
Settings — all read from and write to Supabase through the server routes in `app/api/admin/*`.
The storefront's **Our Shop**, `/shop` and product pages read the same `products` table, so anything saved
in Products & Stock appears on the site (hidden products disappear from it).

### One-time setup

1. **Database** — Supabase → SQL Editor → run, in order:
   `supabase/migrations/20261020000000_profiles.sql` then `supabase/migrations/20261025000000_admin_catalog.sql`.
   This creates the tables, row-level-security policies, invitation functions, the `admin-assets`
   storage bucket and the three existing products.
2. **Owner account** — copy the `service_role` key (Project Settings → API) and run (PowerShell):

   ```powershell
   $env:SUPABASE_SERVICE_ROLE_KEY="<service_role key>"
   $env:ADMIN_EMAIL="<owner email>"; $env:ADMIN_PASSWORD="<owner password>"; $env:ADMIN_NAME="Magesh"
   node --env-file=.env scripts/create-admin.mjs
   ```

   The password is stored by Supabase Auth as a bcrypt hash; nothing is written to the repo.
   Never put the service-role key in a `NEXT_PUBLIC_` variable. Use the real values — not the `<...>` placeholders.
   To **change the owner's email later**, run the same command with the new `ADMIN_EMAIL` and `$env:ALLOW_OWNER_EMAIL_CHANGE="1"`.
3. Restart `npm run dev` (the image domain in `next.config.js` is read at start-up).

### How access works

- Sign in from the site's login dialog. The server checks the session and `public.admin_members`;
  admins are sent straight to `/admin`. Anyone else who opens `/admin` is sent to sign in or shown
  "No admin access", and every admin API returns 401/403 for them. RLS enforces the same rules in the
  database itself.
- **Invitations** (Settings → Team & access, owner only) create a single-use link valid for 7 days.
  Only a SHA-256 hash of the token is stored. The link works only for an account signed in with the
  invited, confirmed email; accepting it grants admin access. The owner can revoke invites, create a
  **New link** for a pending invite, and remove admins. No email is sent — copy the link and send it yourself.
- Set `NEXT_PUBLIC_SITE_URL=https://your-domain` in the environment so invitation links point at the live
  site instead of `localhost`. In Supabase → Authentication → URL Configuration, add your site (and
  `http://localhost:3000/**` for development) to **Redirect URLs** so confirmation emails can return
  new invitees to the invite page.
- **Customers** lists every site account (synced from sign-ups by the database) plus anyone who ordered.

### Online checkout, order emails and delivery

Flow: cart → **Place order** → sign in → name, account email (auto-filled), mobile and delivery
location → **payment step** → the order, items and stock deduction are saved in one database
transaction (`finalize_checkout`) → confirmation email to the customer + new-order email to the
store/owner. New orders appear in **Admin → Orders** automatically (the panel refreshes every 30 s and
announces new orders). **Packed → Dispatched → Delivered** each email the customer automatically (see
[Email automation](#email-automation-admin--settings--emails)), and the Orders panel can re-send any of
those emails by hand with **Email customer**.

**Payment step — test mode (current default).** With *Take real payments with Razorpay* switched off,
checkout shows a clearly labelled simulated payment screen (UPI / card / netbanking, plus "Simulate a
failed payment"). Paying creates a real order and sends the real emails, but no money moves. Test orders
show "Test payment" in the admin panel, invoices and emails.

**Real payments.** Admin → Settings → **Payments** has a *Take real payments with Razorpay* switch plus
Key ID / Key secret / Webhook secret. Turn it on and paste the keys from Razorpay → Account & Settings →
API Keys — no redeploy. The secret never leaves the server: it signs each payment, so a customer can't
edit the amount. (Env vars `RAZORPAY_*` still work as a fallback, and `PAYMENT_PROVIDER=razorpay` forces
the gateway on.) Add the webhook (`https://your-site/api/checkout/webhook`, events `payment.captured` and
`order.paid`, secret pasted in the same card) so orders are recorded even if a customer closes the tab
after paying. Save the keys *before* flipping the switch — with the switch on and keys missing, checkout
refuses with a 503 rather than giving away free orders.

**Cash on delivery.** Settings → **Payments** also has a *Cash on delivery* switch (off by default). When
it is on, the payment step offers **Pay now** or **Cash on delivery** — and COD still works when Razorpay
hasn't been set up yet, so a shop can take orders before the gateway is live. A COD order is saved
immediately as **"cash on delivery · payment pending"**: nothing is charged online, and the confirmation
email, invoice and admin panel all show the amount still to collect. When you have the cash, open the
order in **Admin → Orders → Edit** and set *Payment* to **Fully paid** — that records the money and
switches the order to Paid (no gateway fee and no payout wait is shown for cash orders).

**Refunds.** **Admin → Payments → Issue refund** (full or partial) sends the money back through
Razorpay (`POST /payments/{id}/refund`) and then records it, updates the order's payment status and
emails the customer. Money that never reached Razorpay — cash on delivery, an order added by hand, or a
test-mode payment — can't be refunded at the gateway, so the panel records it and tells you to hand the
money back yourself. If Razorpay refuses a refund (for example because it was already issued in the
Razorpay dashboard), nothing is saved and the gateway's reason is shown instead.

Setup:
1. Run `supabase/migrations/20261026000000_checkout.sql` and
   `20261204000000_email_automation_and_carts.sql` in the Supabase SQL editor. Cash on delivery and
   refunds need no further migration.
2. Copy `.env.example` to `.env.local` and fill in `SUPABASE_SERVICE_ROLE_KEY` (required — orders are
   saved on the server); restart the dev server.
3. Sign in to `/admin` → **Settings** and fill in **Emails** (EmailJS) and **Payments** (Razorpay).

Notes: prices and stock are always taken from the database, never from the browser. Delivery is free
(the shipping amount is 0). Admin → Settings → Notifications switches the customer emails and the
new-order email on/off. Without EmailJS keys, orders still work and the emails are skipped (logged).

### Email automation (Admin → Settings → Emails)

Everything email-related is edited in the admin panel — no redeploy, no environment variables.

**1. Connect EmailJS.** Create a free account at [emailjs.com](https://www.emailjs.com), add an email
service, then open **Account → Security** and tick *Allow API for non-browser applications* (the server
sends the mail, so this is required). Paste into Admin → Settings → Emails:

| Field | Where it comes from |
| --- | --- |
| Service ID | Email services → your service (`service_…`) |
| Template ID | Email templates → any template (`template_…`). Its body is replaced by ours, so a blank one is fine |
| Public key | Account → General (`user_id`) |
| Private key | Account → Security → *Access Token* — kept on the server, never sent to the browser |
| Sender name | What the recipient sees as `{{from_name}}` |

Then press **Send a test email**. It goes through the same code path as a real order email, even while
automation is switched off — so you can prove the keys work before customers see anything. Turning the
master switch **On** is what lets the shop email people automatically.

**2. Write the copy.** Each email is a row in `lib/admin/emailTemplates.ts` with a default subject and a
default message written as **plain text** — there is no HTML to edit anywhere in the panel. Pick a
template in Admin → Settings → Emails, type the subject and the message the way you would write an
email, then press **Save changes**; the copy is stored in `app_settings.data.email.templates`. A blank
line starts a new paragraph, single line breaks are kept and web addresses become links. The message is
wrapped in the store's branded layout (header with the store name, the message, the address footer) when
it is sent, so every email looks like a normal letter. **Reset to default** brings the original wording
back.

Adding another email later is a two-line change: add the key to `EmailTemplateKey` in
`lib/admin/types.ts` and a matching row to `EMAIL_TEMPLATE_DEFS`. The editor, the save/load validation
(`parseSettings` / `mergeSettings`) and the renderer all read that list, so the new template appears in
Settings and can be sent with `sendTemplate(settings, { key, … })` — nothing else is hard-coded.

| Template | Goes out when | Main variables |
| --- | --- | --- |
| Welcome | A new account is created (or the first sign-in after confirming the address) | `customer_name`, `shop_url` |
| Order confirmed | A paid/COD order is saved | `order_number`, `items_table`, `invoice_url`, `payment_line` |
| Invoice for an order | Admin presses **Email invoice** | `invoice_number`, `items_table`, `invoice_url` |
| Order updated | Admin saves a change to an order (items, prices, address, delivery charge, note) | `order_number`, `items_table`, `order_total` |
| New order (store alert) | Same moment as Order confirmed, to the store inbox | `order_number`, `order_total`, `customer_contact`, `admin_url` |
| Order packed | Admin marks it Packed | `order_number`, `order_items_plain` |
| Order dispatched | Admin marks it Dispatched | `tracking_line`, `delivery_address` |
| Order delivered | Admin marks it Delivered | `items_table`, `invoice_url`, `review_url` |
| Order cancelled | Admin cancels an order | `cancel_reason`, `order_number` |
| Refund processed | Admin records a refund in Payments & Refunds | `refund_amount`, `refund_reason`, `refund_total`, `invoice_url` |
| Enquiry received | The Business/Distributor/Export form is submitted | `enquiry_products`, `enquiry_message_block` |
| New enquiry (store alert) | Same moment, to the store inbox | `customer_contact`, `admin_url` |
| Quote sent | Admin presses **Send quote** on an enquiry | `enquiry_products`, `quote_block`, `items_table`, `invoice_url` |
| Review reminder | Daily cron, `reviewReminderDays` after delivery | `order_number`, `review_url` |
| Low stock (store alert) | A sale drops a product to 10 or fewer | `low_stock_table` |
| Abandoned cart | Hourly cron, `abandonedCartHours` after the last cart change | `cart_items_table`, `resume_cart_url` |

Placeholders use `{{name}}` and are filled in when the email is sent. The ones that hold a ready-made
block (the invoice table, the cart table, a quoted reply) are dropped in as a formatted block; the rest
are inserted as text. Unknown placeholders render as an empty string, so a half-edited template never
breaks a send. The full list sits in `EMAIL_VARIABLES` in `lib/admin/emailTemplates.ts` and as
one-click **Insert order or customer details** buttons under the message box. The two reminder timings
live in the same card (review reminder 1–90 days, abandoned cart 1–720 hours).

The money in every order email is the same arithmetic the Admin Panel invoice uses — items, shipping,
delivery charge, discount and the final total (`itemsTable` mirrors `orderTotal`), and `tax_line` prints
the store's GST line when a GSTIN is saved — so an emailed invoice always matches the printed one.

**3. Send by hand.** Admin → Orders → *Email customer* re-sends any of the order emails to the address
on screen; **Email invoice** sends the invoice template on its own and logs *Invoice emailed* on the
order's timeline; an enquiry's **Send quote** emails the quoted products, your typed reply and the full
order details, and adds a *Quote sent* entry to its timeline. Manual sends are never de-duplicated —
pressing the button twice sends twice, deliberately.

**4. Invoices in email.** The Order confirmed, Invoice, Order updated, Delivered, Refund and Quote sent
emails link to `/invoice/<number>?t=<token>`. That page needs no login: the token is an HMAC of the
order number (`INVOICE_TOKEN_SECRET`, or the service-role key when unset), so a guessed order number
alone shows nothing. It is `noindex`, renders the same HTML the admin **Invoice PDF** button prints, and
the browser's own print dialog is what produces a PDF.

**5. The two cron jobs.** Every automated email is written to `email_log` with a unique index on
`(kind, ref, recipient) where status = 'sent'`, so a retried webhook, a re-run cron or a double-click can
never email the same person twice.

**6. Failures are visible and retryable.** Admin → Settings → **Email activity** lists the latest sends
with their status and error (for example an EmailJS 401 or a full inbox). Pressing **Retry** rebuilds
that same template from the current order/cart and sends it again to the recorded address — the retry is
logged too, and a second click on the same entry is de-duplicated. Alerts that are a snapshot of a moment
(low stock) can't be replayed; they are sent again after the next sale.


| Endpoint | Suggested schedule | What it does |
| --- | --- | --- |
| `GET /api/cron/abandoned-carts` | hourly | Reminds signed-in customers whose cart has been idle for `abandonedCartHours` (one reminder per cart; placing the order deletes the snapshot) |
| `GET /api/cron/review-reminders` | daily | Reminds customers about orders delivered `reviewReminderDays` days ago |

Both take `Authorization: Bearer $CRON_SECRET` (or an `x-cron-secret` header). **Without
`CRON_SECRET` they only accept an admin session**, so the owner can still run them by hand. Schedule them
with Vercel Cron, GitHub Actions, cron-job.org or any scheduler:

```json
// vercel.json (Pro plan for sub-daily schedules)
{ "crons": [
  { "path": "/api/cron/abandoned-carts", "schedule": "0 * * * *" },
  { "path": "/api/cron/review-reminders", "schedule": "0 4 * * *" }
] }
```

Vercel Cron sends the secret automatically when `CRON_SECRET` is set. Elsewhere, call
`curl -H "Authorization: Bearer $CRON_SECRET" https://your-site/api/cron/abandoned-carts`. Both endpoints
are safe to re-run: nothing is emailed twice.


- Customers see their own orders at **/orders** (account menu → My orders; hidden for admin accounts).
- After an order is **delivered**, every product in it that has no rating yet shows a **Rate your product**
  button on My orders (1–5 stars each, optional message). The home page shows the same list to the signed-in
  customer only, as a **Rate the products you bought** section; **Not now** hides that band for the session.
  A product bought in two orders can be rated once in each; the reviewer's name and account come from the
  database, so they can't be faked. A product joins the list once the admin marks the order **Delivered**.
- As soon as a customer rates, the product drops off both lists and the review appears in **Admin → Reviews**
  (customer, stars, message, order, product) with rating filters, search, CSV export and Remove. New reviews
  start hidden from the website — switch **Live on website** on for the ones that should be public.
- Each review keeps the product name it was written about: the database copies it onto the review
  (`reviews.product_name`), so renaming a product or deleting it later still shows the original name in
  Admin → Reviews and on the reviews wall — never "Unknown product".
- Setup: run `supabase/migrations/20261028000000_reviews.sql` after the checkout migration, then
  `supabase/migrations/20261108000000_product_level_reviews.sql` (one review per product per order,
  delivered orders only, `product_id` required), then
  `supabase/migrations/20261203000000_review_product_name.sql` (freezes the reviewed product's name and
  backfills existing reviews).
- **Live on website:** each review in Admin → Reviews has a switch (off by default). While at least one is on,
  the home page shows a **Customer reviews** section with those reviews only; with none on, the section isn't
  shown. The website shows first name + last initial ("Asha K."), stars, message, products and month — never
  the full name, account or order number. Setup: run `supabase/migrations/20261030000000_review_publishing.sql`.
- The home section stays compact however many reviews are live: a rating summary (average + per-star bars) beside
  a swipeable row of the 8 newest reviews, and **See all reviews** → **/reviews** (star filter, 12 per page,
  Load more). Long messages are collapsed with "Read more". For exact totals and paging past 50 reviews, run
  `supabase/migrations/20261031000000_review_listing.sql`; until then the site uses the newest 50.

### Adding and editing orders (Admin → Orders)

- **+ Add** (next to Export CSV) opens the Add order popup:
  - **Normal order:** one customer at shop prices. Payment: already paid (UPI / cash / card / bank), cash on
    delivery, or payment pending.
  - **Bulk order:** business name, contact person, optional GST number, and a bulk rate per product. Payment:
    fully paid, advance received (shows the balance due) or not paid yet.
- New orders appear as **New** (bulk ones with a **BULK** tag), reduce stock, and reuse the customer with the same
  email (or same name + phone), otherwise they add a new customer.
- **Edit** on every row (and in the order panel) changes any order: customer details, address, products,
  quantities, prices, payment and the packing note. Stock moves by the difference. Website payments are never
  changed (refunds stay in Payments & Refunds). Each save is noted on the order's timeline, and when the save
  changes something the customer can see (items, prices, totals, address, note, delivery charge) they are
  emailed the *Order updated* template with the amended invoice — an unchanged save sends nothing.
- **Cancel order** in the order panel cancels a **New** or **Packed** order: its stock goes back to the shop
  (noted under Recent stock changes) and the customer sees **Cancelled** on My orders, with the date under
  the delivery details. The confirmation box takes an **optional reason** (type it or leave it blank); a typed
  reason is saved on the order and shown to the customer as **Reason: …** right under “This order was
  cancelled.” in the order card.
  A delivered order can't be cancelled; money already paid is refunded separately from
  Payments & Refunds. The **Cancelled** filter chip lists these orders.
- A **Packed** order's panel has a **Track delivery** button that opens Professional Courier tracking
  (`https://theprofessionalcouriertracking.com/`); when a bulk order has its own tracking link, that link is
  opened instead.
- **Packed → Dispatched → Delivered:** a packed order is marked **Dispatched** first; **Mark delivered** stays
  disabled until then. The customer sees the same four steps on My orders. Setup:
  run `supabase/migrations/20261130010000_order_dispatch.sql`.
- Normal orders also take a **shipping** charge and a **discount** (edited in the order summary). Bulk orders
  take **freight**, **boxes / parcels**, **total weight** and a **manual tracking** box: transporter, tracking /
  LR number, dispatch date, status and an optional tracking link. The customer sees the tracking on My orders.
- Setup: run `supabase/migrations/20261101000000_manual_orders.sql`, then
  `supabase/migrations/20261102000000_order_delivery.sql`, then `supabase/migrations/20261103000000_order_customer_sync.sql`
  (editing an order then also updates that customer on the Customers page), then
  `supabase/migrations/20261120020000_order_cancel.sql` for **Cancel order**, then
  `supabase/migrations/20261120030000_order_cancel_reason.sql` for the optional cancellation reason
  (it replaces the cancel function with a version that also saves the reason), then
  `supabase/migrations/20261121000000_enquiries.sql` for website enquiries.

### Invoice delivery charge (Distributor / Export orders)

- Open a **Distributor** or **Export** order in Admin → Orders. The panel now has a **Delivery on the invoice**
  card: choose **Free delivery** or **Delivery charge**, enter the amount, and choose whether the charge is
  **shown** on the invoice.
- **Shown:** the invoice prints a Delivery line and the totals read **Subtotal + Delivery = Total**.
- **Hidden:** the invoice total still includes the charge, but the Delivery line is left off the document.
- **Free:** the invoice reads **Delivery — Free**. Ecommerce (shop) invoices keep their existing style.
- The choice is saved on the order (`delivery_charge` + `show_delivery_charge`), so the Invoice PDF always
  follows it. Changing the amount in the Orders table's Delivery Charge column keeps the show/hide choice.
- Setup: run `supabase/migrations/20261129010000_order_show_delivery_charge.sql`.

### Website enquiries (Business / Distributors / Export)

- The forms on **/business**, **/distributors** and **/export** post to `POST /api/enquiries` (public,
  honeypot-protected). Each enquiry is saved as an order with `source = 'enquiry'`, `kind = 'bulk'`,
  one row per requested product (product, pack size, quantity — ₹0) and the contact/destination on the
  order itself (`ship_name`, `ship_phone`, `email`, `business_name`, `ship_country`, `ship_state`,
  `ship_city`, `ship_pincode`) — so it appears in **Admin → Orders** with an **ENQUIRY** tag.
- Distributors and Export forms collect the full destination: Country (an all-country type-ahead fed by
  `GET /api/locations/countries`), State / Province and City (both type-ahead), and PIN / postal code.
  Entering a PIN fills the city and state through `GET /api/locations/pincode` (India Post for India,
  zippopotam.us for other countries). Countries, states and cities come from the bundled
  [`country-state-city`](https://www.npmjs.com/package/country-state-city) dataset served by
  `GET /api/locations/states` and `GET /api/locations/cities` — complete, consistently spelled lists
  that work without an outside service. Every field accepts free text, so a lookup miss never blocks
  the form. Company, contact person, contact number and email are required on every form, and a missing
  product / pack size / quantity is outlined in red before the form is sent.
- Setup: run `supabase/migrations/20261128000000_order_ship_country.sql` so the country is stored on the
  order and shown in Admin → Orders, the orders CSV and invoices. Until then the enquiry still saves
  (without the country).
- Enquiries take no payment and reserve no stock. They don't count in Dashboard sales or Payments &
  Refunds. The details panel shows the enquiry text instead of packing notes, and offers **Send quote**,
  which emails the requested products plus your typed reply (template *Quote sent*) and logs a *Quote sent*
  entry on the enquiry's timeline. The customer also gets an **Enquiry received** email immediately, and
  the store inbox gets a **New enquiry** alert.
- The customer is reused when the email (or name + phone) already exists, same rule as admin orders.
- Signed-in customers see their enquiry on **My orders** as an *Enquiry* (no payment or stock), so they
  can follow the shop's reply. Enquiries sent while signed out stay email-only and show up in Admin →
  Orders only.
- Without `SUPABASE_SERVICE_ROLE_KEY` the endpoint returns 503 and the form shows an error.

### Live stock

- Every purchase lowers each product's stock by the quantity bought, in the same database transaction that creates
  the order (and logs it under Products & Stock → Recent stock changes).
- The admin panel re-reads stock every 20 seconds and on tab focus. **Products & Stock** shows "Live · updated
  <time>"; the sidebar link shows a badge with the number of products at 10 units or fewer (red when one is sold out).
- While the panel is open, a notice pops up when a sale lowers stock, and a warning when a product drops to 10 or
  fewer, or sells out.
- With Settings → "Low-stock alerts" on, the store email and the owner get a **Low stock** email when a purchase
  leaves a product at 10 units or fewer (needs EmailJS set up — see
  [Email automation](#email-automation-admin--settings--emails)).

### Which pages a product appears on (Admin → Products & Stock)

- Every product has three independent page switches — **Ecommerce** (the shop), **Distributors**
  (/distributors) and **Export** (/export). Tick one, two or all three in the product form under
  **Show on these pages**; each storefront page only lists the products ticked for it.
- The **Pages** column in the product table has a quick **Shop / Dist. / Export** button per product, so a
  product can be hidden from one page without opening the form or changing the other pages.
- **Visible on website** is the master switch: off hides the product from every page (and from the header
  search and cart). The page switches stay as set for when it is switched back on.
- Products not sold online (Export-only or Distributor-only) carry no shop stock alerts, never enter the
  cart, and show enquiry actions on their cards.
- **Page-wide disable / enable:** above each catalogue list there is a **Disable all products** button
  (and **Enable all products** once hidden). It hides every product on that page in one click without
  changing any product's own page choices, so switching it back on restores exactly what was there.
  The switch is stored in `app_settings.data.pages` and the storefront pages read it through
  `public_page_visibility()`.
- Setup: run `supabase/migrations/20261128010000_product_page_flags.sql`, then
  `supabase/migrations/20261129000000_page_visibility.sql` for the public page-wide read. Without the
  second migration the switch still works when `SUPABASE_SERVICE_ROLE_KEY` is configured (the server
  reads the settings row directly); otherwise the storefront keeps showing everything.

### Prices and cart quantity

- **Admin → Products & Stock** has two price fields: **Original price** (optional, e.g. MRP) and
  **Actual price (selling)**. Customers always pay the selling price. When the original price is higher, the shop
  shows it struck through next to the selling price, with a "% off" badge.
- Setup: run `supabase/migrations/20261029000000_original_price.sql`. Until then the shop keeps working and shows
  selling prices only.
- On every product card and product page, **Add** turns into a **[−] qty [+]** stepper once the product is in
  the cart (capped at the stock left and 20 per order). Going below 1 removes it.

### Know your pack (product page)

- Under **Description** in Admin → Products & Stock there is an optional **Know your pack** block. Switch
  **Know your pack** on and fill **Ingredients**, **Benefits**, **Who can eat** and **Who should be careful**.
  The last two take one point per line and become tick / cross bullets on the product page.
- The product page shows the block under the description as **Ingredients & Benefits**: the three white cards
  (Ingredients · Benefits · Who can eat) and the full-width **Who should be careful** panel. Every box is
  optional — only the boxes with text appear, so you can publish just ingredients, or just one bullet list.
- Products that haven't been saved yet show the built-in guide from `data/dietary.ts`; the admin form starts from
  that copy the first time you open it. The first save makes the form and the page show exactly what you saved:
  clearing a box removes that card, clearing every box hides the section, and switching the block off hides it
  regardless. The form no longer resets while the panel refreshes in the background, so the block stays open
  until you close it.
- Saving a product shows a short confirmation such as “Saved — ‘Idli Podi’ is up to date.” or
  “‘Masala Podi’ is now live in the shop.” instead of a technical message.
- Setup: run `supabase/migrations/20261120000000_product_pack_info.sql` and
  `supabase/migrations/20261120010000_product_pack_customized.sql`. Until then the website keeps working and
  saving the block returns a message asking for the migrations.

### Exports (Admin)

- **Export Excel** is on **Products & Stock** (per catalogue tab: ecommerce / distributors / export). It
  downloads a real `.xlsx` workbook — not a renamed CSV — so Excel, Google Sheets and LibreOffice open it with
  a frozen bold header row, auto-fitted columns, wrapped descriptions and header filters.
- **Export CSV** stays on **Orders**, **Customers**, **Payments & Refunds** and **Reviews**.
- Each export writes exactly what the page is showing — the active search and status / channel / rating / stock
  filters apply, so the file matches the table on screen. The button is disabled when there is nothing to export.
- **Products & Stock** writes one row per pack size (200 g and 500 g are separate rows), with that pack's
  selling price, original price, stock, plus the product's total stock.
- Excel files are date-stamped (`products-ecommerce-2026-12-03.xlsx`). CSV files are UTF-8 with a BOM (so Excel
  opens ₹ and Indian names correctly), date-stamped (`orders-2026-11-29.csv`), and use `YYYY-MM-DD HH:mm` dates
  so a column sorts correctly in any spreadsheet.
- Orders carry the full money breakdown: items total, shipping, delivery charge, discount, total, paid,
  balance due, gateway status and refunded amount. Customers carry area / state / channels / notes, and
  payments carry fee, net and payout date (a pending payment shows no fee).
- CSV text that starts with `=`, `+`, `-` or `@` is written with a leading apostrophe, so a name or review can’t
  run as a formula in Excel / Google Sheets (CSV injection). Plain numbers and phone numbers are untouched.
  The Products & Stock Excel export stores every cell as literal text, so it can’t run as a formula either.

### Admin login

Opening **/admin** (or any admin page) while signed out shows the admin sign-in screen. The panel opens
only after the server confirms the account is in `admin_members`; other accounts see "No admin access"
with an option to switch accounts. Use **Sign out** at the bottom of the admin sidebar.

You can sign in with **either** identifier:

- the admin **email address**, or
- the **store phone number** saved in **Admin → Settings → Store profile** (any format — `+91 98765
  43210`, `9876543210`, …) together with the password of an admin account.

How the phone sign-in works (`app/api/auth/admin-phone-signin/route.ts`):

- The route reads `app_settings.store.phone` with the service role and compares it to what was typed
  (`lib/phone.ts` ignores spaces, brackets and the country code). No saved number = phone sign-in off.
- The password is then verified against Supabase Auth for each account in `admin_members` (owner first,
  then invited admins), which is why the same number works for every admin with their own password.
- Wrong number and wrong password return the same "Incorrect phone number or password.", so the screen
  never says which half was wrong. Knowing the number grants nothing — it is a public store detail and
  the account must still be an admin.
- The browser only ever receives a finished session; it never sees the mapping between the number and
  the accounts.
- **Forgot password?** still needs the email address, because the reset link goes to the inbox.

### Changing admin email and password

**To change your password:**
1. Go to **Admin → Settings**
2. Scroll to the **"Team & access"** section
3. Click the **"Change password"** button
4. Enter your current password, new password (minimum 8 characters), and confirm
5. Click "Update password"

**To change your email:**
Run the same script used during setup with the new email address. Copy the `service_role` key from Supabase (Project Settings → API) and run (PowerShell):

```powershell
$env:SUPABASE_SERVICE_ROLE_KEY="<service_role key>"
$env:ADMIN_EMAIL="<new email>"; $env:ADMIN_PASSWORD="<current password>"; $env:ADMIN_NAME="Magesh"; $env:ALLOW_OWNER_EMAIL_CHANGE="1"
node --env-file=.env scripts/create-admin.mjs
```

This will update the owner's email while keeping the existing password. You'll need to verify the new email in Supabase.

**To reset a forgotten password:**
1. Go to **/admin** while signed out
2. Enter your email and click **"Forgot password?"**
3. If an admin account exists for that email, a password reset link will be sent
4. Follow the link in the email to set a new password

### Notes

- Product photos are compressed in the browser, validated on the server (JPG/PNG/WebP, ≤ 1.5 MB) and
  stored in Supabase Storage. A product can have up to **5 photos** plus **1 video clip** (MP4 / WebM / Ogg /
  QuickTime, ≤ 25 MB); the first photo is used on catalogue cards, and all photos + the video appear in the
  slider on the product page. Photos and the video can be reordered in **Media order** so 1st, 2nd, 3rd…
  match the storefront exactly. Setup for video and ordering: run
  `supabase/migrations/20261130000000_product_video.sql`, then
  `supabase/migrations/20261130020000_product_media_order.sql`.
- If the database can't be reached, the storefront falls back to `data/products.ts` so it never goes blank.
- Razorpay is **not** called: refunds are recorded in the database only, and the customer is emailed the
  *Refund processed* template with the amount and the running total. Customers who pay online create
  orders automatically (see above).
- `scripts/` and the SQL migration are the only places that touch the service role or schema.
