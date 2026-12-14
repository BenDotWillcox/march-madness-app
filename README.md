This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## Nightly team statistics

Supabase runs a CollegeBasketballData (CBBD) refresh each day at **10:17 UTC** (4:17 a.m. Central Standard Time or 5:17 a.m. Central Daylight Time). The job saves a daily snapshot of current-season statistics and updates the app’s wins, losses, shooting and possession metrics. Each CBBD team ID maps to an existing app team ID. Unmapped teams are skipped and listed for review. Team notes keep their existing IDs and associations.

When a school joins Division I, give it its own app ID, map its verified CBBD ID in `cbbd.team_ids`, and set `first_d1_season` on its team row. When a school leaves, set `last_d1_season`. Both fields use the inclusive season-ending year. For example, West Florida starts in 2027 and Saint Francis ends in 2026. Their team sheets and notes stay attached to their respective schools.

### Add the API key

Open **Vault** in the March Madness app’s Supabase dashboard and add a secret named exactly `CBBD_API_KEY`. Paste the key from CollegeBasketballData as its secret value and save. The database reads the secret from Vault when it runs the refresh. This is the only place the refresh needs the key. [Supabase Vault](https://supabase.com/docs/guides/database/vault)

### Run and check a refresh

After saving the key, you can run the first refresh immediately in the project’s **SQL Editor**.

```sql
select cbbd.refresh();
```

Review recent runs, team counts, and unmapped provider IDs in the same SQL Editor.

```sql
select * from cbbd.runs order by started_at desc limit 10;
```

For a new database, apply the [Supabase migrations](supabase/migrations/) to the app’s existing schema. They install the database job and seed the mapping from CBBD team IDs to app team IDs. Add that database’s Vault secret to activate its imports.

## Directory rankings and efficiencies

The directory, team sheets and comparisons open in **Classic** by default. Returning browsers start in Classic once after this change. Choose **Committee** to see the workbook rankings. The app remembers new selections in that browser.

The 2026–27 **Committee** view takes NET, KPI, BPI, SOR, KenPom, Torvik and WAB ranks and averages from [Combined Analytics](https://docs.google.com/spreadsheets/d/1rCm8MKYKK-mti-829HBq-iDWZW9lWzWNl_EDS34l1qE/edit?gid=433885341#gid=433885341). A1 gives the games-through date for those teams. The importer also accepts the older full table with headers in row 1.

When the dated table only covers some teams, † marks teams whose KPI, BPI, SOR and KenPom come from undated conference tabs. The app fills their NET and WAB ranks from the NCAA feed and T-Rank from Torvik on each read. The workbook’s NCAA-only tab (currently Sheet71) lacks the four other rankings. For these teams the app calculates the overall average from the six ranks other than NET, résumé from KPI, SOR and WAB, and quality from BPI, KenPom and Torvik. Missing inputs leave the corresponding average blank. The app always adds Torvik ADJOE and ADJDE, the signed NCAA WAB value and NCAA quadrant records.

Vercel requests the production directory daily during the 16:00 UTC hour. Visits can trigger background revalidation once the cached workbook is two hours old. One XLSX request retrieves all tabs. A new export must match the season, columns and active team IDs before replacing cached rankings. If the cache is empty and the source fails, the app uses the bundled, dated snapshot. Expand the workbook status to see the last successful check and how many Combined Analytics NET ranks agree with the NCAA report.

If the last successful check is more than 36 hours old, the app flags the refresh as overdue. Check the Vercel logs for workbook validation errors and compare A1, the column headers and the team names with the latest export. For a new season, update the workbook ID and tab in `src/lib/committee/snapshot.ts`, verify the team aliases against that season’s roster, and capture a validated fallback snapshot. Seasons without a configured workbook use Classic.

### Classic metrics

| Directory columns | Source | Meaning |
| --- | --- | --- |
| NET | [NCAA NET rankings](https://www.ncaa.com/rankings/basketball-men/d1/ncaa-mens-basketball-net-rankings) | NCAA Evaluation Tool rank |
| CBBD | CollegeBasketballData | National rank by adjusted net efficiency |
| T-Rank, ADJOE, ADJDE | [Bart Torvik's season CSV](https://barttorvik.com/2027_team_results.csv) | T-Rank, adjusted points scored per 100 possessions, and adjusted points allowed per 100 possessions |
| WAB Rk, WAB | [NCAA WAB rankings](https://www.ncaa.com/rankings/basketball-men/d1/ncaa-mens-basketball-wab-ranking) | Published national rank and signed wins above bubble |
| Q1–Q4 | NCAA NET rankings | Wins and losses in each quadrant |

Supabase checks CBBD at 10:17 UTC, Torvik at 10:35 UTC and the NCAA at 10:45 UTC each morning. The NCAA job checks again at 16:45 UTC for reports posted after the early run. These external sources update on their own schedules, so each is dated separately. An incomplete or invalid download leaves the last successful report available.

The Torvik refresh selects the CSV for the season-ending year. Team sheets use its published offensive and defensive ranks alongside the efficiencies. A higher ADJOE and a lower ADJDE are better. CBBD continues to supply the overall CBBD rank, pace, records and playing statistics.

The NCAA importer joins its two official rankings pages only when their games-through dates match and they cover the full active roster. Automated snapshots keep the games-through date. The following queries show recent checks in the Supabase SQL Editor.

```sql
select started_at, status, teams, detail from torvik.runs order by id desc limit 10;
select start_time, status, return_message from cron.job_run_details
where jobid = (select jobid from cron.job where jobname = 'ncaa-nightly-team-sheets')
order by start_time desc limit 10;
```

### NCAA NET, WAB and quadrant records

For a manual import or correction, download the men's Division I **Nitty Gritty** Excel export from [NCAA Statistics, NET and Team Sheets](https://www.ncaa.org/championships/march-madness/selections-101/division-i-mens-basketball-championship/). Keep the original workbook. The report date shown by the NCAA matters because the export can omit the date from its cells.

From the app repository, run the command below with the workbook path and its **publication date**. The preview uses the existing server-side Supabase settings in `.env.local`.

```sh
node --env-file=.env.local scripts/import-ncaa-team-sheet.mjs "NCAA Statistics.xlsx" --date 2026-12-07
```

After checking the team count and sample values, repeat the command with `--apply`. The app reads the latest publication for the season. Each subsequent workbook takes effect without a deployment or a CBBD request. Importing the same figures twice has no effect. An official correction for a previously imported date requires `--apply --correct`.

The importer matches every active Division I team to its existing ID and checks the complete file before saving a snapshot. An unfamiliar team name stops the import and identifies the source row. Verify the name against the roster and add its exact alias in `scripts/lib/ncaa-team-sheet.mjs` when needed. The NCAA owns NET Rank, WABRk (national rank), WAB (signed wins above bubble) and Q1–Q4 in this import. CBBD continues to supply the nightly playing statistics and overall record. Team edits, notes and the 2026 archive keep their original data.

## Bracket Data Entry

Bracket game assignments live in `data/brackets/<year>.json`, where the year is the tournament year. Add each new draw in its own file. The bracket page opens the current season and links to the previous year's saved bracket.

- Use `home.teamId` and `away.teamId` to place teams into each game.
- Use `gameInfo.tipoff` for date/time and `gameInfo.location` for venue.
  - If tipoff time is unknown, you can set a date-only value like `2026-03-21`; UI will render it as `Mar 21 (TBD)`.
- Keep `teamId` as `null` for games that are not set yet.
- `sourceLabel` is display/help text and can be updated as needed.

Game id conventions:

- First Four: `first-four-1` through `first-four-4`
- Round of 64: `<region>-r64-<1..8>`
- Round of 32: `<region>-r32-<1..4>`
- Sweet 16: `<region>-s16-<1..2>`
- Elite 8: `<region>-e8-1`
- Final Four: `final-four-1`, `final-four-2`
- Title game: `championship-1`

Valid region keys: `east`, `west`, `south`, `midwest`.
