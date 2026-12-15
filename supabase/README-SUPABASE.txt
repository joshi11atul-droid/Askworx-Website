ASKWORX - SUPABASE (live on project "ASKWORX", ap-southeast-2)

ALREADY DONE
- Tables customers, projects, assignments, customer_credentials with Row Level Security (customers read only their own assigned, unexpired projects; credentials are admin-only).
- Edge Function "admin-customers" (admins only): creates/updates/deletes customer logins using the server-side service-role key. The key is never in the website.
- Administrator login created: admin@askworx.com  (initial password was given to you in chat - change it).

WEBSITE
- Admins sign in on login.html (Admin login); admin/ sends anyone else back to the login page. Customers created there become real Supabase logins; Credentials page shows email + password; "Email reset link" sends a password-reset email.
- Customers sign in on login.html (Public login) and land on portal/; "Forgot password?" emails a reset link and lets the customer set a new password.

DO IN THE SUPABASE DASHBOARD (cannot be set from code)
1. Authentication > URL Configuration: Site URL = https://askworx.com ; Redirect URLs add https://askworx.com/** (and your Hostinger test URL).
2. Authentication > SMTP Settings: add your own SMTP (e.g. Hostinger mailbox). The built-in sender allows only a few emails per hour.
3. Authentication > Email Templates: edit the "Reset password" wording.
4. Authentication > Password security: enable leaked-password protection (plan permitting).
5. Change the admin password: Authentication > Users > admin@askworx.com.

WEBSITE TABLES (migration 002_website.sql, applied)
- demo_requests (trial requests from the Home and Contact pages): visitors can only insert; admins read/update/delete.
- contact_messages: no longer written to or shown (the contact-message form and its admin inbox were removed); existing rows are kept.
- plans, site_content: everyone reads (active plans only); admins edit from the admin panel.

CRM TABLES (migration 003_crm.sql, applied)
- crm_leads, crm_conversations, crm_meetings, crm_stage_log, crm_custom_fields, crm_settings, crm_meta: administrators only (RLS + grants); customers and visitors have no access.
- Every demo_requests insert fires trigger demo_requests_to_crm, which creates a CRM lead (or adds a note to the lead with the same phone/email) and stores its id in demo_requests.crm_lead_id.
- crm_upsert_enquiry(): used by the admin "Add to CRM" button on a trial request.
- crm_meta.v is bumped on every CRM change; open CRM pages poll it so changes made on another device appear within ~20 seconds.


ONLINE SUBSCRIPTION AND 3-DAY TRIAL (migration 005_checkout.sql, applied; edge function "public-checkout")
- Subscribe pop-up (Home hero and every plan card): details, plan, state(s), category, duration, start date; pays with Razorpay; after the payment is verified on the server a customer login is created, projects are assigned, a CRM lead is marked Won and the order is saved (Admin > Orders).
- Ask for a Trial (Home and Contact): same pop-up without payment; creates a Trial login valid for 3 days, a Trial requests row (status Converted) and a CRM lead in stage Demo. One trial per email and phone; 5 per hour per network.
- Prices come from the plans table on the server. Passwords are shown once on screen and stay visible to admins on the Credentials page.
- TO SWITCH PAYMENTS ON: add secrets RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET (Supabase > Edge Functions > Secrets), use Razorpay TEST keys first. Optional but recommended: Razorpay webhook (see supabase/functions/public-checkout/NOTE.txt) so accounts are also created if the customer closes the browser after paying.

PHONE OTP (optional, switches on by itself)
Add these three function secrets (Twilio Verify service): TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_VERIFY_SID.
Once they exist, the free trial and Subscribe pop-ups ask every customer to verify their phone number with an SMS OTP
before continuing, and the server refuses requests without a valid OTP token. Without them the OTP step is skipped.

FAST PORTAL LIST (migration 006_portal_query.sql - already applied to the live project)
The customer portal no longer downloads every project. It calls the database function portal_query(), which filters,
sorts and returns 100 projects at a time (plus filter counts). New helper columns s_state, s_city, s_status, s_upd,
s_cost, s_cats, s_hay on `projects` are generated automatically from the JSON - the admin panel needs no change.

FAST ADMIN DASHBOARD (migration 007_admin_stats.sql, already applied)
The admin panel now opens the Overview page from a small server-side summary (function admin_stats).
The full project list and customer access lists download in the background; the Projects, Create User and
Reports pages show a short "Loading projects" message until they are ready.

PORTAL FILTERS (migration 006 updated)
State, City and Project Status counts ignore blank and "-" values. The portal always offers Upcoming, Planning,
Under Construction and Completed, plus any other status found in the data.

MANAGER LOGIN (migration 008_manager.sql, applied; edge function "admin-customers" updated)
- Admin > Settings > "Manager login and access": create ONE manager login (name, email, password), tick the pages he may open
  (Dashboard, CRM, Create User, Trial Request, Orders), change his password or access any time, or remove the login.
- The manager signs in on Login > Admin login with his own email and password. He sees only the ticked pages
  (no Users, Projects, Credentials, Plans, Website, Reports or Settings).
- Access is enforced in the database too (table manager_access, functions is_manager() / mgr_can()), so un-ticking a page
  takes effect at once, even for a manager who is already signed in. The password is shown once after saving; it is not stored in readable form.

CRM CREATOR (migration 009_crm_creator.sql, applied)
- Create New Customer has a Creator drop-down (required once names exist). Names are managed in CRM > Settings > Creators.
- Creator shows as a column in All Leads / every stage list (Columns can hide it), in customer details, in Reports, and on the CRM Dashboard ("Leads by creator").
- A Creator drop-down next to Filter shows only one creator's leads; "Not assigned" shows website/imported leads. Excel import accepts a "Creator" column.

CRM CREATE CUSTOMER POP-UP / IMPORT
- Create / Edit Customer is one compact pop-up of Askworx-coloured tiles (no scrolling on a normal screen). The "Add field" row was removed.
- Excel import columns: Company Name*, Industry, Person Name, Designation, Primary Phone*, Secondary Phone, Email ID, City, Business Area, Creator. Only Company Name and Primary Phone are required; new Creator names are added to the Creator list automatically.
