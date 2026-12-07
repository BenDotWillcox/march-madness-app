import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import { isDeepStrictEqual, parseArgs } from "node:util";
import { createClient } from "@supabase/supabase-js";
import { parseNcaaSheet } from "./lib/ncaa-team-sheet.mjs";

const usage = 'node --env-file=.env.local scripts/import-ncaa-team-sheet.mjs "NCAA Statistics.xlsx" --date YYYY-MM-DD [--apply] [--correct]';

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      date: { type: "string" }, apply: { type: "boolean" },
      correct: { type: "boolean" }, help: { type: "boolean" },
    },
  });
  if (values.help) return console.log(usage);
  if (positionals.length !== 1 || !values.date || (values.correct && !values.apply)) throw new Error(usage);
  const date = values.date;
  const day = new Date(date + "T00:00:00Z");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(day.getTime()) ||
      day.toISOString().slice(0, 10) !== date || day.getTime() > Date.now()) {
    throw new Error("Use the NCAA publication date, YYYY-MM-DD, on or before today.");
  }
  const season = day.getUTCFullYear() + (day.getUTCMonth() >= 6 ? 1 : 0);
  const file = positionals[0];
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("Load the app's server-side Supabase URL and key with --env-file.");
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const snapshots = () => db.from("ncaa_team_sheet_snapshots");
  const forDate = () => snapshots().select("teams,source_sha256,imported_at").eq("season", season).eq("as_of", date).maybeSingle().throwOnError();
  const [buffer, { data: roster }, { data: current }] = await Promise.all([
    readFile(file),
    db.from("teams").select("id,name")
      .or(`first_d1_season.is.null,first_d1_season.lte.${season}`)
      .or(`last_d1_season.is.null,last_d1_season.gte.${season}`).throwOnError(),
    forDate(),
  ]);
  const rows = parseNcaaSheet(buffer, roster);
  const teams = Object.fromEntries(rows.map(({ teamId, ...stats }) => [teamId, stats]));
  const identical = isDeepStrictEqual(current?.teams, teams);
  console.log(`NCAA report ${date} · ${season - 1}–${season} · ${rows.length}/${roster.length} active teams matched on ${new URL(url).hostname}`);
  console.table(rows.slice(0, 5).map(({ teamId, netRank, wabRank, wab }) => ({ teamId, netRank, wabRank, wab })));
  if (identical) return console.log("This publication is already stored with the same figures.");
  if (!values.apply) {
    return console.log(current ? "The stored same-date report differs. Review it before using --apply --correct." : "Validated. Add --apply to save this publication.");
  }
  const payload = {
    source_file: basename(file), source_sha256: createHash("sha256").update(buffer).digest("hex"), teams,
  };
  if (current) {
    if (!values.correct) throw new Error("A different report already exists for this date. Use --correct with --apply for an official correction.");
    const { data } = await snapshots().update({ ...payload, games_through: null, imported_at: new Date().toISOString() })
      .eq("season", season).eq("as_of", date).eq("imported_at", current.imported_at)
      .select("as_of").maybeSingle().throwOnError();
    if (!data) throw new Error("The stored snapshot changed during this import. Run the preview again.");
  } else {
    const { error } = await snapshots().insert({ season, as_of: date, ...payload });
    if (error && error.code !== "23505") throw error;
  }
  const { data: saved } = await forDate();
  if (!isDeepStrictEqual(saved?.teams, teams)) throw new Error("The stored data differs from this workbook. Re-run the preview before applying a correction.");
  console.log(`Verified all ${rows.length} teams against the saved snapshot. The app uses the latest publication for each season.`);
}

main().catch(error => {
  console.error(error.message ?? "Unable to import the NCAA workbook.");
  process.exitCode = 1;
});
