# Mendly local preview

Responsive repair-services website with a small Node.js backend. It uses Nodemailer for optional owner email alerts.

## Run locally

From this folder:

    pnpm install
    node server.js

Open http://127.0.0.1:4173 for the website. Open http://127.0.0.1:4173/owner.html for the owner inbox.

Local owner account:

- Email: kakulitiwari@gmail.com
- Password: 12345

This account is local-preview only. New customer accounts need at least eight characters; passwords are hashed before storage.

## Booking preview

Customers enter their details, see a schematic sample map with fictional technician pins, choose one, and see a dummy price in rupees. Pressing Book now saves the request as “Queued,” shows a coin-flip check animation, and places the request in the owner inbox. No real map, technician matching, or payment is connected.

## Owner email alerts

The app sends service requests, contact enquiries, and technician applications to MENDLY_OWNER_EMAIL when Gmail is configured. Copy .env.example to .env, set MENDLY_GMAIL_USER and MENDLY_GMAIL_APP_PASSWORD, and restart the server. Use a Gmail App Password, never your normal account password. The request remains in the owner inbox if the email alert isn’t configured or doesn’t send.

For Gmail, Nodemailer supports App Passwords when 2-Step Verification is enabled. Its guide recommends OAuth 2.0 for new integrations and says Gmail isn’t intended for production workloads. Use a production email provider or OAuth before launch: https://nodemailer.com/guides/using-gmail.

Google sign-in is marked “Coming soon.”

## Photo assets

Add the supplied images to `assets/`. These seven images will replace the illustrated hero and service tiles:

- `hero-technician-home.jpg` — a technician working in a home, landscape, about 3:2.
- `electrical-repair.jpg` — electrician or lighting repair, about 4:3.
- `plumbing-repair.jpg` — sink, tap, or plumbing repair, about 4:3.
- `carpentry-repair.jpg` — furniture or woodwork repair, about 4:3.
- `appliance-repair.jpg` — a technician repairing an appliance, about 4:3.
- `painting-upkeep.jpg` — careful interior painting or wall upkeep, about 4:3.
- `general-home-repair.jpg` — a general household repair, about 4:3.

Photos can be supplied at their original size. The image files will be cropped and optimized for the site when they arrive. JPEG, PNG, WebP, and AVIF files are supported.

## GitHub Pages or Render?

GitHub Pages can host the static marketing page, but it cannot run this app’s Node backend. Accounts, booking requests, and the owner inbox therefore won’t work on GitHub Pages.

To deploy the full app on Render:

1. Create a GitHub repository and upload the app source files to its root. Do not upload `node_modules/`, `.env`, or `data/`: `data/` contains saved inbox entries and password hashes. The included `.gitignore` excludes those private JSON files when using Git.
2. In Render, choose New → Web Service and connect the repository.
3. Set the runtime to Node, the build command to `pnpm install --frozen-lockfile`, and the start command to `node server.js`.
4. Add these environment variables in Render: NODE_ENV=`production`, HOST=`0.0.0.0`, MENDLY_OWNER_EMAIL=`kakulitiwari@gmail.com`, MENDLY_OWNER_PASSWORD=`a unique value with at least 16 characters`, MENDLY_GMAIL_USER=`kakulitiwari@gmail.com`, and MENDLY_GMAIL_APP_PASSWORD=`your Gmail App Password`.
5. To keep accounts and requests across deploys, attach a Render persistent disk mounted at `/var/data` and set MENDLY_DATA_DIR=`/var/data`. Without persistent storage, Render’s filesystem changes are lost on restarts and redeploys. Persistent disks require a paid web service; for a larger launch, move account and booking data to a managed database.
6. Click Deploy. Render will show the public `onrender.com` address when it finishes.

Render web services need to bind to HOST `0.0.0.0` and use the PORT environment variable; this server reads both. Render’s standard deploy flow uses a linked repository plus build and start commands. See https://render.com/docs/web-services and https://render.com/docs/disks.
