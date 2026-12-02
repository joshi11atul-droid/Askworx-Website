# AskWorx website (one site: public pages + customer portal + admin panel)

Static site, no build step. Everything uses one Supabase backend (project **ASKWORX**, `yihunhyxgrfaqbzelxmo`).

| Address | What it is | Who can open it |
|---|---|---|
| `/` (index.html) | Home + About, process, six pillars, market insights, testimonials, **Ask for a Demo** form | Everyone |
| `/services.html` | Sectors, project stages, who we serve, customer details provided | Everyone |
| `/plans.html` | State, Multi State and India plans (6 Month / 1 Year / 2 Year) + comparison table | Everyone |
| `/contact.html` | Phone, email, address, Google map, contact form | Everyone |
| `/login.html` | **Public login** (customers) and **Admin login**, Forgot password (email only), set new password | Everyone |
| `/portal/` | Customer project leads (only projects assigned to that customer) | Signed-in customers |
| `/admin/` | Admin panel: Dashboard, Users, Projects, Create User, Credentials, **Demo requests**, **Contact messages**, **Plans**, **Website content**, Reports, Settings, CRM | Signed-in administrators only (others are sent to `/login.html`) |

## How the parts stay in sync
- Demo and contact forms write to the Supabase tables `demo_requests` and `contact_messages`. Admins see them in **Demo requests** / **Contact messages** (status, internal note, CSV export).
- **Plans** and **Website content** in the admin write to `plans` and `site_content`. The public pages read them on every load (headline, contact details, map, market figures, testimonials, plan prices).
- Customers created in the admin are Supabase logins; the portal reads only their assigned projects.
- Row Level Security: visitors can only *insert* form rows and *read* plans/content; customers read only their own data; only accounts with `app_metadata.role = "admin"` can read enquiries or change plans/content. Only the public (publishable) key is in the browser.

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
- `portal/index.html` – customer portal; `admin/` – admin panel
- `supabase/` – database migrations and notes
