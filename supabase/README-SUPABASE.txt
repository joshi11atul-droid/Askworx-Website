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
Not in Supabase yet: CRM records (kept in the browser until the original CRM code is supplied).

WEBSITE TABLES (migration 002_website.sql, applied)
- demo_requests, contact_messages: visitors can only insert; admins read/update/delete.
- plans, site_content: everyone reads (active plans only); admins edit from the admin panel.
