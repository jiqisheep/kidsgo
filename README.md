# KidsGo Atlanta

Open [KidsGo](https://jiqisheep.github.io/kidsgo/) and choose **Admin** in the footer to view [event ratings](https://jiqisheep.github.io/kidsgo/admin.html).

GitHub Pages is static. That view shows only the current browser’s ratings. It never asks for an admin key or sends votes to GitHub. With a single rating, the mean and mode equal that rating, and the range and population variance are zero.

## Shared ratings

From the repository root, run `node server/server.mjs` with Node.js 24.2 or newer. No dependency installation is needed.

- Use [the local events page](http://127.0.0.1:8128/) to submit ratings.
- Open [the local admin page](http://127.0.0.1:8128/admin.html) and enter the key generated in `server/.local/admin-key.txt` on first start. Keep that file and the SQLite database private.
- Select an event to see its mean, all tied modes, range, population variance and star counts. Each browser can change or clear its rating. Repeat dates of the same activity share a report.

The local server listens on loopback only. It counts votes submitted to that server, not votes saved on the public GitHub Pages site. For a shared deployment, serve the site and its authenticated ratings API together on the same origin.
