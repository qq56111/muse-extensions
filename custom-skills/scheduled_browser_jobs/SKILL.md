# Scheduled browser jobs

## Confirm the login session

- Check whether a connector or API can do the job before you schedule a browser task. Use `muse.connector_search` to look for one and read its doc when you find a match.

- Open the target site in the same browser the job will use and confirm the account is signed in. Read a harmless page that only a signed in account can see.

- Treat a login page, a block page or a challenge on that check as a stop signal. Do not schedule the job until the session works in that browser.

## Bind the job to the right route

- Record which browser holds the session and pass that exact browser to the job. Do not let the job open a different browser and assume the login follows it.

- Name the account and the site in the job instructions so the worker can confirm it reached the right account before it acts.

- Keep the exact text, files and times the job needs in the instructions. Tell the worker to use only that approved version.

## Set a checkpoint and stop rule

- Give the job a first checkpoint that must report back within a few minutes. Tell it to stop and report when it meets a login page, a block page or a challenge instead of trying passwords or waiting.

- Set a total time limit for the job and a rule for what counts as progress. When the job passes the limit without a post, a file or a confirmed state, treat it as stuck and report that.

- Tell the worker to report each finished step as it goes. A job that cannot name its last confirmed step is not making progress.

## Report what the job used

- Report the route you used, the account you confirmed and the first checkpoint result. Name the fallback you will use next, such as a connector route, a phone session or manual posting by the user.

- Report a blocked job as blocked with the page it stopped on. Do not report it as done, scheduled or waiting when no post or file exists.

## Available connectors

- Use `muse.connector_search` to find other connectors and `muse.skill_search` to find related skills.

- If nothing here fits, look on the web for a maintained API or MCP server and set it up with [Custom Connectors and MCPs](/opt/muse/skills/custom-connector-setup/SKILL.md), or build a custom connector.

## Alternatives for better results

- Prefer a connector or API route over a browser route when it can do the same job. It avoids login sessions and block pages.

- Run the first attempt in the main conversation when the user can watch. Move it to a scheduled job only after the route is proven.
