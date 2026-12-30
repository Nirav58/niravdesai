# Hologram card

Live: https://nirav58.github.io/niravdesai/

- Edit: open the live link with `#edit` at the end, change your card and save it in the browser.
- Show it to everyone: tap the share button, download `card.json`, and upload it here next to `index.html`.

## Put the full version on your own hosting

Works like SolarKayo and 360 GetSold: every push to `main` updates the website. The full version has a password, and "Save and publish" goes live at once. No database is needed.

1. In DirectAdmin, add the subdomain `card.360websitedemo.com`, turn on SSL for it, and use PHP 8.1 or newer.
2. Create a Login Key that allows `CMD_FILE_MANAGER` and `CMD_API_FILE_MANAGER`.
3. In this repository, open Settings, Secrets and variables, Actions, and add:

| Secret | Value |
| --- | --- |
| `DEPLOY_HOST` | Server name of the DirectAdmin panel |
| `DEPLOY_USER` | DirectAdmin username |
| `DA_LOGIN_KEY` | The login key |
| `SETUP_CODE` | A code you choose, 8 characters or more. Needed once to create a card |

4. Actions, Deploy card, Run workflow.

For another address, add a variable `APP_URL`, starting with `https://`. Cards, photos and passwords stay on the server and are never touched by a deploy.

Licences of the included libraries and 3D people are in `LICENSES.txt`.
