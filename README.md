# Grocery Personality Test Server

Finds a date that works for everyone. React app in `src/`, API in `api/index.php`.

## How it runs

Plain PHP inside Apache. There is no Node server, port or pm2 process.

- Apache settings: `apache.conf`. After changing it, copy it to `/etc/apache2/php-apps/scheduler.conf` on the server and reload Apache.
- Settings in `.env` (not in git): none
- Deploy: push to `main`.
- Errors: `/var/log/apache2/` on the server.
- Try it locally: `npm run dev`, with `php -S localhost:3129 api/index.php` running for the API.

Everything is in `data/data.sqlite`, which is not in git.
