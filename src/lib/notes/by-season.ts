import type { TeamNote } from "@/lib/schema/note";

export function prependTeamNote(notes: TeamNote[], added: TeamNote) {
  return [added, ...notes.filter((note) => note.id !== added.id)];
}

export function groupTeamNotes(notes: TeamNote[], currentSeason: number) {
  const current: TeamNote[] = [];
  const previous = new Map<number, TeamNote[]>();

  for (const note of notes) {
    if (note.season === currentSeason) {
      current.push(note);
    } else if (note.season < currentSeason) {
      const group = previous.get(note.season);
      if (group) group.push(note);
      else previous.set(note.season, [note]);
    }
  }

  // Notes arrive newest edit first. Preserve that order within each season.
  return { current, previous: [...previous.entries()].sort(([a], [b]) => b - a) };
}
