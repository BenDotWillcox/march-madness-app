"use client";

export default function HistoryError() {
  return (
    <section className="py-12">
      <h1 className="court-title">Cooper History</h1>
      <p className="court-deck">The ratings archive couldn’t load. Please try again.</p>
      <button className="mt-4 cursor-pointer rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
        type="button" onClick={() => window.location.reload()}>
        Reload archive
      </button>
    </section>
  );
}
