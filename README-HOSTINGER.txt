ASKWORX WEBSITE + ADMIN PANEL  (static site, no build step)
=========================================================

WHAT IS INSIDE
  index.html                         Customer page: login, then the projects assigned to that customer
  assets/logo.png                    Askworx logo
  admin/                             Admin panel (index.html, admin.css, admin.js)
  admin/projects-import-example.xlsx Example Excel for Projects > Import
  admin/seed-leads.js                Sample projects used only to fill a brand-new admin
  data/customers.js                  Encrypted customer data exported from the admin (empty until you export)
  data/states.js                     28 states + 8 union territories (editable)
  start-local.bat / start-local.command / serve.ps1   One-click local test servers

TEST ON YOUR OWN COMPUTER FIRST (localhost)
  Unzip the folder first (do not run it from inside the ZIP). Then:
  - Windows : double-click start-local.bat   (if Windows warns, choose "More info" > "Run anyway")
  - Mac     : right-click start-local.command > Open  (needs Python 3, preinstalled on most Macs)
  Keep the black window open. Customer page: http://localhost:8000/   Admin panel: http://localhost:8000/admin/

DAILY WORKFLOW
  1. Admin > Projects > Import. Download the example Excel, fill it, upload it. Rows with an existing Code are
     updated, other rows are added. Tick "Replace all existing projects" the first time to remove the sample data.
  2. Admin > Create User. Fill the company details, choose Duration (6 Months, 1 Year, 2 Years), coverage, and the
     projects this customer may view. A Login ID and password are generated; copy them and send them to the customer.
  3. Admin > Projects > Export for website. A file customers.js is downloaded.
  4. Upload customers.js to public_html/data/ (replace the old file). Do this every time you add or change a customer,
     a password, a duration or a project.
  5. The customer opens your website, clicks Login, enters the Login ID and password, and sees ONLY the projects
     selected for them. "Export to Excel" downloads the list they are looking at.

UPLOAD TO HOSTINGER
  1. hPanel > Websites > Manage > File Manager > public_html. Upload askworx-website.zip and Extract it so that
     public_html/index.html and public_html/admin/index.html exist. Delete the zip.
  2. Use https:// (enable the free SSL in hPanel). Login and export need a secure page.
  3. PASSWORD-PROTECT THE ADMIN FOLDER: hPanel > "Password Protect Directories" > public_html/admin. The admin panel
     has no login of its own and shows customer passwords.

HOW CUSTOMER ACCESS IS PROTECTED
  Project data for each customer is encrypted (AES-GCM) with a key derived from that customer's password.
  data/customers.js contains only encrypted blobs; Login IDs are stored as hashes. Without the password nothing
  can be read. The generated 8-character passwords are reasonably strong, but a static site cannot limit guesses:
  use a real backend (for example Supabase) if you need lockouts, per-login logging or instant revocation.
  Suspending a customer or changing a password takes effect only after you export and upload customers.js again.

BACKUPS
  Admin > Settings > Data export and import > "Export full backup (JSON)". Admin data lives in the browser you use,
  and it includes customer passwords, so keep backups private.

WHAT TO KNOW
  - Customers, projects and passwords in the admin are SAMPLE data until you replace them.
  - Admin data is not shared between browsers or people. For several admins use a backend; all data access goes
    through the small API object near the top of admin/admin.js.
  - Import reads the first sheet of an .xlsx file and matches column headings (see the example file).


UPDATE (email login)
- Customers now log in with their primary email and the generated password (no separate Login ID).
- Admin > Credentials lists every customer's login email and password.
- The Askworx logo now appears on the customer page and every admin page (not in popups).
- Supabase is now connected (customers, projects, login, password-reset emails). See supabase/README-SUPABASE.txt for the 5 dashboard settings to finish.
