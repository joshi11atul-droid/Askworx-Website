# AskWorx website (one site: public pages + customer portal + admin panel)

Static site, no build step. Everything uses one Supabase backend (project **ASKWORX**, `yihunhyxgrfaqbzelxmo`).

| Address | What it is | Who can open it |
|---|---|---|
| `/` (index.html) | Home + About, process, six pillars, market insights, testimonials, **Ask for a Trial** form | Everyone |
| `/services.html` | Sectors, project stages, who we serve, customer details provided | Everyone |
| `/plans.html` | State, Multi State and India plans (6 Month / 1 Year / 2 Year) + comparison table | Everyone |
| `/contact.html` | Phone, email, address, Google map, **Ask for a Trial** form | Everyone |
| `/login.html` | **Public login** (customers) and **Admin login**, Forgot password (email only), set new password | Everyone |
| `/portal/` | Customer project leads (only projects assigned to that customer) | Signed-in customers |
| `/admin/` | Admin panel: Dashboard, Users, Projects, Create User, Credentials, **Trial requests**, **Plans**, **Website content**, Reports, Settings, **CRM** | Signed-in administrators only (others are sent to `/login.html`) |

## How the parts stay in sync
- The **Ask for a Trial** form (Home and Contact pages) writes to the Supabase table `demo_requests`. Admins see every request in **Trial requests** (status, internal note, CSV export). The separate contact-message form and its admin inbox were removed; the old `contact_messages` table stays in the database with the messages received so far.
- **Plans** and **Website content** in the admin write to `plans` and `site_content`. The public pages read them on every load (headline, contact details, map, market figures, testimonials, plan prices).
- Customers created in the admin are Supabase logins; the portal reads only their assigned projects.
- Row Level Security: visitors can only *insert* form rows and *read* plans/content; customers read only their own data; only accounts with `app_metadata.role = "admin"` can read enquiries or change plans/content. Only the public (publishable) key is in the browser.

- Long lists are paged: the customer portal, the admin **Projects** page, **Settings → Project data**, **Customers** and **Credentials** show **10, 25 or 50** per page with numbered pages. Filters, search and sorting always return to page 1; Export to Excel still exports everything that matches the filters, not just the page on screen.

## CRM (admin only)
The Askworx telesales CRM lives in `admin/crm/` and opens inside the admin panel (**CRM** in the left menu; it also works full-screen at `/admin/crm/`). It saves to Supabase (`crm_leads`, `crm_conversations`, `crm_meetings`, `crm_stage_log`, `crm_custom_fields`, `crm_settings`), so everything is the same on every device. Row Level Security gives access to administrators only; customers and visitors cannot read or change it.
- **Website to CRM:** every trial request becomes a CRM lead automatically (a database trigger; a repeat enquiry with the same phone/email adds a note to the existing lead). Each request also has an **Add to CRM** button if the automatic link ever fails.
- **CRM to customer:** open a lead and choose **Create customer account**. The Create User form opens pre-filled; once the account is created the lead is linked to it and moved to **Won**.
- **Admin panel:** the dashboard, follow-up list, search, notification bell, reports and each customer profile read the CRM data.
- Features: dashboard tiles, stage pages (Leads, Demo, Prospect, Follow-up, Won, Lost), create/edit/delete, duplicate warning, several phone numbers, conversations with meetings, reminders (while the CRM page is open), filter/sort/search/pagination, Excel/CSV import with sample file, column reorder/remove/custom fields, reports, JSON export.
- Excel import reads `.xlsx` and `.csv` (save an old `.xls` as `.xlsx` first). Shared helper: `assets/xlsx-lite.js`.

## Deploy
**Netlify:** connect the GitHub repo, branch `main`, build command empty, publish directory `.` (`netlify.toml` already says this).
**Hostinger:** upload the ZIP to `public_html` and extract so `public_html/index.html` exists. Enable SSL.

## Finish in the Supabase dashboard (cannot be done from code)
1. **Authentication → URL Configuration**: Site URL = your live address (e.g. `https://askworx.com`); add `https://askworx.com/**` and your Netlify address `https://YOUR-SITE.netlify.app/**` to Redirect URLs. Password-reset links only work for listed addresses.
2. **Authentication → SMTP Settings**: add your own mailbox (e.g. Hostinger email). Supabase's built-in sender only allows a few emails per hour.
3. **Authentication → Email Templates → Reset password**: adjust wording if you like.
4. **Authentication → Password security**: enable leaked-password protection.
5. Change the administrator password (Authentication → Users → admin@askworx.com).
6. Optional – email alerts for new enquiries: forms are stored in the database and shown in the admin panel. To also receive an email for each one, add a Database Webhook (Database → Webhooks) on `demo_requests` / `contact_messages` that calls an email service (needs that service's API key, which must stay server-side).

## Test locally
Run `start-local.bat` (Windows) or `start-local.command` (Mac) and open http://localhost:8000/. Add `http://localhost:8000/**` to Supabase Redirect URLs to test password reset locally.

## Files
- `assets/site.css`, `assets/site.js` – public pages (navigation, motion, pop-up tips, forms, live content)
- `assets/login.js` – login, forgot password, new password
- `assets/sb.js` – tiny Supabase client (public key only)
- `portal/index.html` – customer portal; `admin/` – admin panel; `admin/crm/` – CRM; `assets/xlsx-lite.js` – small Excel reader/writer
- `supabase/` – database migrations and notes
