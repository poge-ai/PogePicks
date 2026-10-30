# Private PogePicks on your iPhone

The v1.17.1 update adds password-protected hosting. Render runs the Node server, provides HTTPS, and keeps it available while your computer is off. You use Safari to open it. This is a personal, single-owner installation: everyone with its website password shares its API connections and server-side research settings.

Hosting has instance and persistent-disk charges. Review the current price shown in Render before creating the service; no service has been created or billed by this update. A custom domain is optional.

## 1. Choose the hosting update

The update is on GitHub branch `codex/pogepicks-v1.17.1-private-hosting`. Choose that branch during setup, or merge this branch into `main` first. The selected branch must contain `render.yaml` and `lib/site-access.mjs`. Earlier local-only releases cannot be deployed unchanged.

No ZIP or Node installation is needed on your iPhone. Safari's **Request Desktop Website** can make the GitHub/Render setup screens easier to use. A computer is more comfortable for the initial setup, but the resulting site works on the phone.

## 2. Connect Render to GitHub

1. Open [Render](https://render.com/) and create or sign into your own account.
2. In its dashboard choose **New → Blueprint**. Connect GitHub when prompted.
3. Grant access to your private `poge-ai/PogePicks` repository, then select it. If it is missing, update the Render GitHub installation to include that repository.
4. Choose the hosting-update branch above, or `main` if the update has been merged. Use `render.yaml` as the blueprint file.
5. Review the proposed **Web Service**, instance plan and 1 GB persistent disk. This template uses a paid `starter` instance because the app writes private configuration/history to disk. It is a Web Service with application password protection; Render's separate Private Service product does not give Safari a public website address.

Render dashboard labels and pricing can change. [Blueprint documentation](https://render.com/docs/infrastructure-as-code) describes the provider's current setup flow.

## 3. Set your private website password

The blueprint asks for `POGEPICKS_PASSWORD`. Enter your own unique password of **at least 20 characters**, and save it in your password manager. This password is for the website; it is separate from your sports API keys. The username defaults to **`owner`**.

The template configures these settings for you:

| Setting | Value |
| --- | --- |
| Runtime | Node.js 24 |
| Start command | `npm start` |
| Hosted access | `POGEPICKS_HOSTED=1` |
| Username | `POGEPICKS_USERNAME=owner` |
| Saved keys/settings/sports cache | `POGEPICKS_CONFIG_DIR=/var/data/pogepicks/config` |
| Observed quote history | `POGEPICKS_HISTORY_DIR=/var/data/pogepicks/history` |
| Persistent disk mount | `/var/data` |
| Health check | `/healthz` |

Render supplies the service's `RENDER_EXTERNAL_URL`. PogePicks uses that exact HTTPS origin for allowed Host and write requests. You do not need to type a guessed URL in advance. For a custom domain, set `POGEPICKS_PUBLIC_ORIGIN` to the exact HTTPS address you will use, such as `https://picks.example.com`, and use that address afterward.

Use Render's private environment settings for the password. Do not put its actual value in `render.yaml`, GitHub, a screenshot or this chat. This app deliberately refuses to start hosted mode without its password, HTTPS origin and explicit private storage directories.

## 4. Deploy and open it

1. Confirm the cost and create/deploy the blueprint in Render.
2. Open the service page and wait until the deployment is live. If it fails, inspect the deployment log for a missing configuration value; error messages name the setting without revealing passwords.
3. Open the service's **HTTPS website address** in Safari. It will resemble `https://your-service-name.onrender.com`; use the address Render actually assigns.
4. Safari displays a standard website sign-in prompt. Enter **owner** and the website password you set.
5. Confirm **v1.17.1** in PogePicks. Open **Line shopping → Odds API connection & key** and save/verify your provider key if you use current prices. The optional Realtime Sports key is separate.

The hosted server has its own storage. Keys saved on your Windows computer are not automatically copied to Render; enter them once on the hosted site. Supported public statistics still work without an odds key where their providers return usable data. Hosting does not expand an odds subscription, guarantee provider availability or establish forecast accuracy.

## 5. Save it to the iPhone Home Screen

In Safari, tap **Share → Add to Home Screen → Add**. This saves a shortcut to your hosted dashboard; the server runs on Render. Safari or the Home Screen shortcut may ask you to sign in again.

Appearance, saved board cards, soccer snapshots and combos remain local to that browser. API keys, Research Tools and server sports/quote history use the hosted persistent disk. Download/export any browser-only research you want to keep when switching devices or addresses.

## Updates, backups and password changes

- Automatic deployment is disabled in the template. After merging a future update into the service's selected branch, use Render's **Manual Deploy** to deploy its latest commit. If you initially chose the release branch, switch the service's deployment branch to `main` after merging so later updates can reach it.
- Keep the persistent disk attached and both private directory settings unchanged. A disk is persistent storage, not an independent backup; export Research Tools backups and retain your own copies before important changes.
- To rotate the website password, change `POGEPICKS_PASSWORD` in the service's environment settings and redeploy. Old credentials stop working after the restart. This is a shared owner login, with no separate user accounts or browser logout button.
- Keep one app instance using the disk. Multiple people with the same login can consume the same API quota and change shared settings.
- A private GitHub repository controls source-code access; deployed-site privacy comes from PogePicks authentication. Every app page, asset, API and write action requires authentication in hosted mode. Only `/healthz` is public, returning `{"status":"ok"}` with no keys, settings or provider data.

## Other Node hosts

Use the same variables plus an explicit `POGEPICKS_PUBLIC_ORIGIN=https://YOUR-ACTUAL-HOSTNAME`, persistent writable storage and `npm start`. Set `PORT` as required by the provider. Hosted mode listens on `0.0.0.0`; the default desktop mode stays on `127.0.0.1`. A trusted HTTPS reverse proxy must terminate TLS and keep the backend port private. Forward the original public Host header. Arbitrary forwarded-host/IP headers do not grant access.

This release includes local HTTP/proxy-contract tests and the existing browser regression checks. No live Render deployment, provider region compatibility or iPhone password prompt has been certified from this workspace.

For v1.18.0, deploy branch `codex/pogepicks-v1.18.0-daily-results-data` or `main` after merging it. If Render still tracks the older setup branch, change its deployment branch before using Manual Deploy. Keep the existing disk, password and private directory settings.
