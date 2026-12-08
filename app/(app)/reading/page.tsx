"use client";

import * as React from "react";
import { BookOpen, Plus, Quote, Clock } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";

interface BookItem {
  id: string;
  title: string;
  author: string | null;
  mediaType: string;
  status: string;
  totalPages: number | null;
  currentPage: number;
  highlights: Array<{ id: string; content: string; pageRef: string | null }>;
  sessions: Array<{ id: string; durationMinutes: number; pagesRead: number }>;
}

export default function ReadingPage() {
  const [books, setBooks] = React.useState<BookItem[]>([]);
  const [selected, setSelected] = React.useState<BookItem | null>(null);

  const [title, setTitle] = React.useState("");
  const [author, setAuthor] = React.useState("");
  const [mediaType, setMediaType] = React.useState("BOOK");
  const [totalPages, setTotalPages] = React.useState("");

  const [pagesRead, setPagesRead] = React.useState("15");
  const [sessionMin, setSessionMin] = React.useState("25");
  const [highlightText, setHighlightText] = React.useState("");

  const load = React.useCallback(async () => {
    const res = await fetch("/api/reading");
    if (res.ok) {
      const json = await res.json();
      const list = (json.books ?? []) as BookItem[];
      setBooks(list);
      if (selected) {
        const found = list.find((b) => b.id === selected.id);
        if (found) setSelected(found);
      }
    }
  }, [selected]);

  React.useEffect(() => {
    void Promise.resolve().then(() => load());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function addBook(e: React.FormEvent) {
    e.preventDefault();
    await fetch("/api/reading", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "book",
        title,
        author: author || undefined,
        mediaType,
        totalPages: totalPages ? Number(totalPages) : undefined,
      }),
    });
    setTitle("");
    setAuthor("");
    setTotalPages("");
    await load();
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold tracking-tight flex items-center gap-2">
          <BookOpen className="h-5 w-5 text-[var(--accent)]" />
          Reading Library
        </h1>
        <p className="text-xs text-[var(--text-muted)]">
          Track books, articles, reading sessions, page progress, and personal highlights.
        </p>
      </div>

      <Card>
        <CardContent className="p-3">
          <form onSubmit={addBook} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Book or article title..."
              className="sm:col-span-5"
              required
            />
            <Input
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              placeholder="Author"
              className="sm:col-span-3"
            />
            <Select
              value={mediaType}
              onChange={(e) => setMediaType(e.target.value)}
              className="sm:col-span-2"
            >
              <option value="BOOK">Book</option>
              <option value="ARTICLE">Article</option>
            </Select>
            <Input
              type="number"
              value={totalPages}
              onChange={(e) => setTotalPages(e.target.value)}
              placeholder="Pages"
              className="sm:col-span-1"
            />
            <Button type="submit" className="sm:col-span-1">
              <Plus className="h-4 w-4" />
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 space-y-2">
          {books.map((b) => {
            const pct = b.totalPages
              ? Math.min(100, Math.round((b.currentPage / b.totalPages) * 100))
              : 0;
            return (
              <Card
                key={b.id}
                onClick={() => setSelected(b)}
                className={`cursor-pointer ${
                  selected?.id === b.id ? "border-[var(--accent)]" : ""
                }`}
              >
                <CardContent className="p-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold">{b.title}</p>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        {b.author || "Unknown author"} · {b.mediaType}
                      </p>
                    </div>
                    <Badge>{b.status}</Badge>
                  </div>
                  {b.totalPages && (
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px] text-[var(--text-muted)] tabular-nums">
                        <span>
                          {b.currentPage}/{b.totalPages} pages
                        </span>
                        <span>{pct}%</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                        <div
                          className="h-full bg-[var(--accent)]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>

        <Card className="lg:col-span-7">
          {selected ? (
            <CardContent className="p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold">{selected.title}</h2>
                  <p className="text-xs text-[var(--text-muted)]">{selected.author}</p>
                </div>
                <Select
                  value={selected.status}
                  onChange={async (e) => {
                    await fetch("/api/reading", {
                      method: "PATCH",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ id: selected.id, status: e.target.value }),
                    });
                    await load();
                  }}
                  className="w-36"
                >
                  <option value="TO_READ">To Read</option>
                  <option value="READING">Reading</option>
                  <option value="COMPLETED">Completed</option>
                  <option value="DROPPED">Dropped</option>
                </Select>
              </div>

              <div className="rounded-lg border border-[var(--border-subtle)] p-3 space-y-2">
                <p className="text-xs font-medium flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-[var(--accent)]" />
                  Log Reading Session
                </p>
                <div className="flex gap-2">
                  <Input
                    type="number"
                    value={sessionMin}
                    onChange={(e) => setSessionMin(e.target.value)}
                    placeholder="Minutes"
                  />
                  <Input
                    type="number"
                    value={pagesRead}
                    onChange={(e) => setPagesRead(e.target.value)}
                    placeholder="Pages read"
                  />
                  <Button
                    size="sm"
                    onClick={async () => {
                      await fetch("/api/reading", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          kind: "session",
                          bookId: selected.id,
                          durationMinutes: Number(sessionMin) || 20,
                          pagesRead: Number(pagesRead) || 0,
                        }),
                      });
                      await load();
                    }}
                  >
                    Log
                  </Button>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-medium flex items-center gap-1.5">
                  <Quote className="h-3.5 w-3.5 text-[var(--accent)]" />
                  Highlights ({selected.highlights.length})
                </p>
                <div className="flex gap-2">
                  <Input
                    value={highlightText}
                    onChange={(e) => setHighlightText(e.target.value)}
                    placeholder="Save a memorable quote or takeaway..."
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={async () => {
                      if (!highlightText.trim()) return;
                      await fetch("/api/reading", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                          kind: "highlight",
                          bookId: selected.id,
                          content: highlightText.trim(),
                        }),
                      });
                      setHighlightText("");
                      await load();
                    }}
                  >
                    Save
                  </Button>
                </div>
                {selected.highlights.map((h) => (
                  <blockquote
                    key={h.id}
                    className="rounded-lg border-l-2 border-[var(--accent)] bg-[var(--bg-subtle)] px-3 py-2 text-xs italic"
                  >
                    {h.content}
                  </blockquote>
                ))}
              </div>
            </CardContent>
          ) : (
            <CardContent className="py-16 text-center text-xs text-[var(--text-muted)]">
              Select a book or article to log reading sessions and highlights.
            </CardContent>
          )}
        </Card>
      </div>
    </div>
  );
}
