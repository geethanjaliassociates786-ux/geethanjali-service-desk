# Geethanjali service desk

Service CRM for Geethanjali Associates, Coimbatore: customers and service history, spares stock (with spares given to technicians), service reminders with WhatsApp, expenses, per-call technician pay and a daily profit report.

It is a plain website (no build step), uploaded to the menneer.in Hostinger site in a folder named login, so it opens at menneer.in/login. Data is stored in Supabase and only signed-in staff listed in `sd_staff` can see it. This repository holds code only, never customer data or secret keys.

## Setup
1. Supabase: create a free project. In SQL Editor, run `schema.sql`.
2. Authentication > Users > Add user: your email and a password. Then in SQL Editor run
   `insert into public.sd_staff (email) values ('your email');`
3. Project Settings > API: put the Project URL and the anon (publishable) key in `config.js`.
4. Hostinger File Manager: in public_html, upload the `login` folder (index.html, config.js, sd-db.js) and the `customer` folder (index.html). Staff use menneer.in/login, customers use menneer.in/customer (book a service and track its status with their mobile number and booking ID).
