import { z } from "zod";
import { currentBasketballSeason } from "@/lib/metrics/team-season";

export const teamNoteInputSchema = z.object({
  teamId: z.string().min(1),
  author: z.string().min(1),
  content: z.string().min(1),
});

export const teamNoteUpdateSchema = teamNoteInputSchema.pick({
  author: true,
  content: true,
});

export const teamNoteSchema = teamNoteInputSchema.extend({
  id: z.string().min(1),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  season: z.number().int().optional(),
}).transform((note) => ({
  ...note,
  // JSON exports and databases predating the season column only have timestamps.
  season: note.season ?? currentBasketballSeason(new Date(note.createdAt)),
}));

export const notesFileSchema = z.array(teamNoteSchema);

export type TeamNote = z.infer<typeof teamNoteSchema>;
export type TeamNoteInput = z.infer<typeof teamNoteInputSchema>;
