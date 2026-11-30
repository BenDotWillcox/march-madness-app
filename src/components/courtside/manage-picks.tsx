"use client";

import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { MAX_BETTOR_LENGTH, MAX_PICK_LENGTH, MAX_PICKS, type BoardTeam, type CourtsidePick } from "./types";
import styles from "./manage-picks.module.css";

type Props = {
  picks: CourtsidePick[];
  teams: BoardTeam[];
  onChange: (picks: CourtsidePick[]) => void;
  onClose: () => void;
};

type Ticket = Omit<CourtsidePick, "id">;

function PickForm({ teams, editing, onSave, onCancel }: {
  teams: BoardTeam[];
  editing?: CourtsidePick;
  onSave: (ticket: Ticket) => void;
  onCancel: () => void;
}) {
  const id = useId();
  const firstInput = useRef<HTMLInputElement>(null);
  const teamNames = useMemo(() => new Map(teams.map((team) => [team.name.toLowerCase(), team.id])), [teams]);
  const [error, setError] = useState<{ field: string; message: string } | null>(null);
  const editingId = editing?.id;

  useEffect(() => {
    if (editingId) firstInput.current?.focus();
  }, [editingId]);

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const value = (key: string) => String(data.get(key) ?? "").trim();
    const teamA = teamNames.get(value("teamA").toLowerCase());
    const teamB = teamNames.get(value("teamB").toLowerCase());
    const pick = value("pick");

    function invalid(field: string, message: string) {
      setError({ field, message });
      const input = form.elements.namedItem(field);
      if (input instanceof HTMLInputElement) input.focus();
    }

    if (!teamA) return invalid("teamA", "Choose the first team from the list.");
    if (!teamB) return invalid("teamB", "Choose the second team from the list.");
    if (teamA === teamB) return invalid("teamB", "Choose two different teams for the matchup.");
    if (!pick) return invalid("pick", "Enter the pick as it appears on your ticket.");

    onSave({ teamA, teamB, pick, bettor: value("bettor") });
    if (!editing) {
      form.reset();
      firstInput.current?.focus();
    }
  }

  return (
    <form aria-label={editing ? "Edit pick" : "New pick"} className={styles.form} onSubmit={save}
      onInput={() => { if (error) setError(null); }}>
      {editing && <h3 className={styles.subheading}>Edit pick</h3>}
      <div className={styles.fields}>
        {(["teamA", "teamB"] as const).map((field) => (
          <label key={field} className={styles.field}>
            {field === "teamA" ? "First team" : "Second team"}
            <Input
              ref={field === "teamA" ? firstInput : undefined}
              name={field} list={`${id}-teams`} autoComplete="off" placeholder="Search teams" required
              defaultValue={editing ? teams.find((team) => team.id === editing[field])?.name : ""}
              aria-invalid={error?.field === field || undefined}
              aria-describedby={error?.field === field ? `${id}-error` : undefined}
            />
          </label>
        ))}
        <datalist id={`${id}-teams`}>
          {teams.map(({ id: teamId, name }) => <option key={teamId} value={name} />)}
        </datalist>
        <label className={styles.field}>
          Pick
          <Input name="pick" placeholder="Kansas −3.5" required maxLength={MAX_PICK_LENGTH}
            defaultValue={editing?.pick} aria-invalid={error?.field === "pick" || undefined}
            aria-describedby={error?.field === "pick" ? `${id}-error` : undefined} />
        </label>
        <label className={styles.field}>
          <span>Bettor <span className={styles.optional}>(optional)</span></span>
          <Input name="bettor" placeholder="Name" maxLength={MAX_BETTOR_LENGTH} defaultValue={editing?.bettor} />
        </label>
      </div>
      {error && <p id={`${id}-error`} className={styles.error} role="alert">{error.message}</p>}
      <div className={styles.actions}>
        <Button type="submit">
          {!editing && <Plus aria-hidden="true" />}{editing ? "Save changes" : "Add pick"}
        </Button>
        {editing && <Button variant="outline" type="button" onClick={onCancel}>Cancel edit</Button>}
      </div>
    </form>
  );
}

export function ManagePicks({ picks, teams, onChange, onClose }: Props) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const opener = useRef<HTMLElement | null>(null);
  const sortedTeams = useMemo(() => [...teams].sort((a, b) => a.name.localeCompare(b.name)), [teams]);
  const names = useMemo(() => new Map(teams.map(({ id, name }) => [id, name])), [teams]);
  const editing = picks.find((pick) => pick.id === editingId);

  function save(ticket: Ticket) {
    if (editing) {
      onChange(picks.map((item) => item.id === editing.id ? { ...item, ...ticket } : item));
      setEditingId(null);
      setNotice(`Updated ${ticket.pick}.`);
    } else if (picks.length < MAX_PICKS) {
      onChange([...picks, { ...ticket, id: crypto.getRandomValues(new Uint32Array(4)).join("-") }]);
      setNotice(`Added ${ticket.pick}.`);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="flex max-h-[calc(100dvh-1rem)] flex-col gap-0 overflow-hidden bg-popover p-0 sm:max-w-xl" showCloseButton={false}
        aria-describedby={undefined}
        onOpenAutoFocus={() => { opener.current = document.activeElement as HTMLElement | null; }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          const target = opener.current;
          if (target?.isConnected && target !== document.body) target.focus();
          else document.getElementById("courtside-manage-button")?.focus();
        }}>
        <header className={styles.header}>
          <DialogTitle className={styles.title}>Manage picks</DialogTitle>
          <span className={styles.count} aria-label={`${picks.length} of ${MAX_PICKS} picks`}>{picks.length} / {MAX_PICKS}</span>
        </header>
        <div className={styles.body}>
          {(editing || picks.length < MAX_PICKS) && (
            <PickForm key={editing?.id ?? "new"} editing={editing} teams={sortedTeams}
              onSave={save} onCancel={() => setEditingId(null)} />
          )}
          {picks.length > 0 && (
            <section className={styles.list}>
              <h3 className={styles.subheading}>On the board</h3>
              <ol aria-label="Board picks">
                {picks.map((item, index) => (
                  <li key={item.id} className={styles.row}>
                    <div className={styles.ticket}>
                      <strong>{item.pick}</strong>
                      <span>{names.get(item.teamA) ?? item.teamA} vs {names.get(item.teamB) ?? item.teamB}
                        {item.bettor && ` · ${item.bettor}`}</span>
                    </div>
                    <Button type="button" variant="outline" size="icon" aria-label={`Edit pick ${index + 1}`}
                      onClick={() => setEditingId(item.id)}><Pencil aria-hidden="true" /></Button>
                    <Button type="button" variant="ghost" size="icon" className={styles.remove} aria-label={`Remove pick ${index + 1}`}
                      onClick={() => {
                        onChange(picks.filter((pick) => pick.id !== item.id));
                        if (item.id === editingId) setEditingId(null);
                        setNotice(`Removed ${item.pick}.`);
                      }}><Trash2 aria-hidden="true" /></Button>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>
        <p className="sr-only" role="status">{notice}</p>
        <footer className={styles.footer}>
          <DialogClose asChild><Button type="button" variant="outline">Done</Button></DialogClose>
        </footer>
      </DialogContent>
    </Dialog>
  );
}
