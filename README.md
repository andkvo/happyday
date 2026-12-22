# Happyday

A daily checklist for recurring habits, with streaks, reminders and private accountability circles.

## Run locally

Install Node.js 20 or newer, then run `npm ci` and `npm start`. Open <http://localhost:3000>. Habits and checkmarks are stored on the device; circle progress and push subscriptions are stored by the server in `data/state.json`. Back up this file: it also contains the push keys. Set `DATA_DIR` to use another persistent directory and `VAPID_SUBJECT` to a contact such as `mailto:you@example.com`.

## Free hosting

The Node server can run on an [Oracle Cloud Always Free compute instance](https://www.oracle.com/cloud/free/) with an Always Free boot volume. Availability and free-tier limits depend on Oracle's terms and region; avoid resources outside the Always Free allowance. A free-tier VM may be reclaimed when idle. A server that sleeps or loses its disk cannot reliably send reminders or retain circles.

1. Create an Always Free Linux VM, open HTTPS (port 443) in its cloud and host firewalls, and point a domain at it.
2. Install Node.js 20+ and a HTTPS reverse proxy such as [Caddy](https://caddyserver.com/docs/install). Copy this repository to the VM and run `npm ci --omit=dev`.
3. Configure Caddy for your domain with `reverse_proxy localhost:3000`. Caddy obtains HTTPS certificates for a public domain; open port 80 too for certificate validation.
4. Run `npm start` under a service manager such as systemd, with `DATA_DIR` on the persistent boot volume and `VAPID_SUBJECT` set to your contact. Configure the service to restart automatically and start on boot. Back up the data directory securely.

The server must remain running for web push reminders. This is a small self-hosted application, not a managed multi-tenant service: protect server access and backups, and do not expose the data directory. Anyone with a circle invite link can see its members' names and shared progress; individual habit names stay on each device. Leaving a circle removes that member's server-side progress.

## iPhone

For the Home Screen web app, visit the HTTPS site in Safari, use **Share → Add to Home Screen**, then open it from the Home Screen. iOS 16.4 or newer is required for web push. Allow notifications when setting a reminder. Reminder times use the device's time zone when saved; resave after changing time zones.

For the native iPhone wrapper, set the repository Actions variable `HAPPYDAY_URL` to the HTTPS site URL. Publishing a GitHub release (or running the workflow manually) builds an unsigned `.app` ZIP as a workflow artifact. The app loads that site and schedules repeating local iOS notifications on the device; it does not use APNs. Signing and distributing it requires your own Apple Developer credentials and provisioning profile. The native app requires a connection to the hosted site.

## Data and reminders

The example habits can be edited or deleted; add habits and choose their recurring days in the program. A streak counts consecutive scheduled days fully checked off, skipping days without scheduled habits. The current streak remains visible until the next scheduled day is missed. Circle progress is refreshed when the app is open. Web push delivery depends on the server, browser, notification permission and operating system; it is not guaranteed.
