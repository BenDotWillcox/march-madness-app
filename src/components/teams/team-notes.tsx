"use client";

import { startTransition, useId, useOptimistic, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { MessageSquarePlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import type { TeamNote } from "@/lib/schema/note";
import { currentBasketballSeason } from "@/lib/metrics/team-season";
import { groupTeamNotes, prependTeamNote } from "@/lib/notes/by-season";
import { cn } from "@/lib/utils";

type TeamNotesProps = {
  teamId: string;
  initialNotes: TeamNote[];
  editable?: boolean;
  allowQuickComment?: boolean;
  quickCommentTarget?: HTMLElement | null;
  onNoteAdded?: (note: TeamNote) => void;
  notesListClassName?: string;
  className?: string;
};

export function TeamNotes({
  teamId,
  initialNotes,
  editable = true,
  allowQuickComment = false,
  quickCommentTarget,
  onNoteAdded,
  notesListClassName = "space-y-3",
  className,
}: TeamNotesProps) {
  const router = useRouter();
  const [author, setAuthor] = useState("");
  const [content, setContent] = useState("");
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editAuthor, setEditAuthor] = useState("");
  const [editContent, setEditContent] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPrevious, setShowPrevious] = useState(false);
  const [composing, setComposing] = useState(false);
  const commentButton = useRef<HTMLButtonElement>(null);
  const composerId = useId();
  const previousNotesId = useId();
  const season = currentBasketballSeason();
  const [visibleNotes, showAddedNote] = useOptimistic(initialNotes, prependTeamNote);
  const { current, previous } = groupTeamNotes(visibleNotes, season);

  function toggleComposer() {
    setStatus("");
    if (composing) {
      setAuthor("");
      setContent("");
    }
    setComposing(!composing);
  }

  async function addNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!author.trim() || !content.trim()) {
      setStatus("Author and note content are required.");
      return;
    }

    setLoading(true);
    setStatus("Saving note...");

    try {
      const response = await fetch("/api/notes", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          teamId,
          author: author.trim(),
          content: content.trim(),
        }),
      });

      if (!response.ok) {
        setStatus("Failed to save note.");
        return;
      }

      const { note } = await response.json() as { note: TeamNote };
      setAuthor("");
      setContent("");
      setStatus("Comment added.");
      setComposing(false);
      if (!editable) {
        requestAnimationFrame(() => {
          if (document.activeElement === document.body) commentButton.current?.focus({ preventScroll: true });
        });
      }
      if (onNoteAdded) {
        onNoteAdded(note);
      } else {
        startTransition(() => {
          showAddedNote(note);
          router.refresh();
        });
      }
    } catch {
      setStatus("Failed to save note.");
    } finally {
      setLoading(false);
    }
  }

  async function deleteNote(noteId: string) {
    setLoading(true);
    setStatus("Deleting note...");

    try {
      const response = await fetch(`/api/notes/${noteId}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        setStatus("Failed to delete note.");
        return;
      }

      setStatus("Note deleted.");
      router.refresh();
    } catch {
      setStatus("Failed to delete note.");
    } finally {
      setLoading(false);
    }
  }

  function startEditing(note: TeamNote) {
    setEditingNoteId(note.id);
    setEditAuthor(note.author);
    setEditContent(note.content);
    setStatus("");
  }

  function cancelEditing() {
    setEditingNoteId(null);
    setEditAuthor("");
    setEditContent("");
    setStatus("");
  }

  async function updateNote(noteId: string) {
    if (!editAuthor.trim() || !editContent.trim()) {
      setStatus("Author and note content are required.");
      return;
    }

    setLoading(true);
    setStatus("Updating note...");

    try {
      const response = await fetch(`/api/notes/${noteId}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          author: editAuthor,
          content: editContent,
        }),
      });

      if (!response.ok) {
        setStatus("Failed to update note.");
        return;
      }

      cancelEditing();
      setStatus("Note updated.");
      router.refresh();
    } catch {
      setStatus("Failed to update note.");
    } finally {
      setLoading(false);
    }
  }

  function renderNote(note: TeamNote) {
    const editingThisNote = editable && editingNoteId === note.id;
    return (
      <div key={note.id} className="rounded-md border bg-card p-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="text-sm font-medium">
            {editingThisNote ? "Editing note" : note.author}
          </p>
          {editable ? (
            <div className="flex items-center gap-2">
              {editingThisNote ? (
                <>
                  <Button type="button" variant="secondary" size="sm" onClick={cancelEditing} disabled={loading}>
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => updateNote(note.id)}
                    disabled={loading}
                  >
                    Save
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => startEditing(note)}
                    disabled={loading}
                  >
                    Edit
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => deleteNote(note.id)}
                    disabled={loading}
                  >
                    Delete
                  </Button>
                </>
              )}
            </div>
          ) : null}
        </div>
        {editingThisNote ? (
          <div className="space-y-2">
            <Input
              value={editAuthor}
              onChange={(event) => setEditAuthor(event.target.value)}
              placeholder="Author"
              disabled={loading}
            />
            <Textarea
              value={editContent}
              onChange={(event) => setEditContent(event.target.value)}
              placeholder="Write note..."
              disabled={loading}
            />
          </div>
        ) : (
          <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">{note.content}</p>
        )}
        <p className="mt-2 text-xs text-muted-foreground">
          Updated {new Date(note.updatedAt).toLocaleString()}
        </p>
      </div>
    );
  }

  const placeAtTop = !editable && allowQuickComment && quickCommentTarget;
  const trigger = allowQuickComment && !editable && (
    <Button ref={commentButton} type="button" variant="outline" size="sm" className={placeAtTop ? "h-10" : undefined}
      aria-expanded={composing} aria-controls={composing ? composerId : undefined} onClick={toggleComposer} disabled={loading}>
      {!composing && <MessageSquarePlus aria-hidden="true" />}
      {composing ? "Cancel" : "Add comment"}
    </Button>
  );
  const form = (editable || (allowQuickComment && composing)) && (
    <form id={composerId} aria-label="New comment" className="col-span-full space-y-2" onSubmit={addNote}>
      <Input
        value={author}
        onChange={(event) => setAuthor(event.target.value)}
        placeholder="Author"
        aria-label="Author"
        autoFocus={!editable}
        required
        disabled={loading}
      />
      <Textarea
        value={content}
        onChange={(event) => setContent(event.target.value)}
        placeholder="Write a comment…"
        aria-label="Comment"
        required
        disabled={loading}
      />
      <Button type="submit" disabled={loading}>
        Post comment
      </Button>
    </form>
  );
  const feedback = status ? <p role="status" className="col-span-full text-sm text-muted-foreground">{status}</p> : null;

  return (
    <div className={cn("space-y-4 rounded-xl border bg-card p-4 text-card-foreground sm:p-5", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-bold tracking-tight">Notes · {season - 1}–{String(season).slice(-2)}</h3>
        {!placeAtTop && trigger}
      </div>
      {placeAtTop
        ? createPortal(<>{trigger}{form}{feedback}</>, placeAtTop)
        : <>{form}{feedback}</>}

      <Separator />

      <div data-current-notes={current.length ? "populated" : "empty"} className={notesListClassName}>
        {current.length ? current.map(renderNote) : (
          <p className="text-sm text-muted-foreground">No notes this season yet.</p>
        )}
      </div>
      {previous.length > 0 && (
        <div data-note-history="" className="space-y-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-expanded={showPrevious}
            aria-controls={previousNotesId}
            onClick={() => setShowPrevious(!showPrevious)}
          >
            {showPrevious ? "Hide previous years’ notes" : "Show previous years’ notes"}
          </Button>
          <div id={previousNotesId} hidden={!showPrevious} className={notesListClassName}>
            {showPrevious && previous.map(([year, notes]) => (
              <section key={year} className="space-y-3">
                <h4 className="text-sm font-semibold">{year - 1}–{String(year).slice(-2)}</h4>
                {notes.map(renderNote)}
              </section>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
