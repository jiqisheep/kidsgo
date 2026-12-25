# KidsGo Atlanta

Open [KidsGo](https://jiqisheep.github.io/kidsgo/) and choose **Admin** in the footer to view [event ratings](https://jiqisheep.github.io/kidsgo/admin.html).

## Shared ratings

The public site sends new ratings to the KidsGo Ratings service. Event popups show the shared average and count. The dashboard displays the distribution, mean, all tied modes, range, and population variance across devices. Both refresh every 15 seconds while visible.

Each browser has a separate random editing key for each activity. A change replaces that vote, and **Clear rating** removes it. Repeat dates share an activity. Votes made before sharing was enabled stay on the device until the visitor chooses **Add to totals** or picks a new score.

The public API stores a hashed editing key, an event ID and the score, not names or contact details. Its read endpoint returns only grouped statistics for requested events. The key is not a verified identity: a different browser or cleared site storage can create a separate vote.

GitHub Pages serves the frontend. The deployed service uses the default export in [worker.mjs](server/worker.mjs) and the [ratings schema](server/drizzle/0000_event_ratings.sql) with a D1 binding named `DB`. Changes to the backend need a separate service deployment. Run `node --test server/ratings.test.mjs` to test with a temporary in-memory database.

## Local development

From the repository root, run `node server/server.mjs` with Node.js 24.2 or newer. No dependency installation is needed.

- Use [the local events page](http://127.0.0.1:8128/) to submit ratings.
- Open [the local admin page](http://127.0.0.1:8128/admin.html) and enter the key generated in `server/.local/admin-key.txt` on first start. Keep that file and the SQLite database private.
- Select an event to see its mean, all tied modes, range, population variance and star counts. Each browser can change or clear its rating. Repeat dates of the same activity share a report.

The local server listens on loopback only. Its database and authenticated dashboard are separate from the public statistics. Local testing does not change live ratings.
