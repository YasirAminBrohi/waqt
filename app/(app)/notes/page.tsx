"use client";

import * as React from "react";
import {
  FileText,
  Plus,
  Pin,
  Star,
  Folder,
  Search,
  Trash2,
  Paperclip,
} from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

interface NoteRecord {
  id: string;
  title: string;
  content: string;
  tags: string[];
  isPinned: boolean;
  isFavorite: boolean;
  folderId: string | null;
  updatedAt: string;
  attachments: Array<{ id: string; fileName: string }>;
}

interface FolderRecord {
  id: string;
  name: string;
}

export default function NotesPage() {
  const [folders, setFolders] = React.useState<FolderRecord[]>([]);
  const [notes, setNotes] = React.useState<NoteRecord[]>([]);
  const [activeFolderId, setActiveFolderId] = React.useState<string>("");
  const [selectedNote, setSelectedNote] = React.useState<NoteRecord | null>(null);
  const [search, setSearch] = React.useState("");
  const [newFolderName, setNewFolderName] = React.useState("");

  // Editor state
  const [title, setTitle] = React.useState("");
  const [content, setContent] = React.useState("");
  const [tagsText, setTagsText] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const load = React.useCallback(async () => {
    const params = new URLSearchParams();
    if (search.trim()) params.set("q", search.trim());
    if (activeFolderId) params.set("folderId", activeFolderId);
    const res = await fetch(`/api/notes?${params.toString()}`);
    if (res.ok) {
      const json = await res.json();
      setFolders(json.folders ?? []);
      setNotes(json.notes ?? []);
    }
  }, [search, activeFolderId]);

  React.useEffect(() => {
    void Promise.resolve().then(() => load());
  }, [load]);

  function selectNote(n: NoteRecord) {
    setSelectedNote(n);
    setTitle(n.title);
    setContent(n.content);
    setTagsText(n.tags.join(", "));
  }

  async function createNote() {
    const res = await fetch("/api/notes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "Untitled Note",
        content: "",
        folderId: activeFolderId || null,
      }),
    });
    if (res.ok) {
      const json = await res.json();
      await load();
      selectNote(json.note);
    }
  }

  async function saveActiveNote() {
    if (!selectedNote) return;
    setSaving(true);
    try {
      const tags = tagsText
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      const res = await fetch(`/api/notes/${selectedNote.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, content, tags }),
      });
      if (res.ok) {
        const json = await res.json();
        setSelectedNote(json.note);
        await load();
      }
    } finally {
      setSaving(false);
    }
  }

  async function toggleFlag(note: NoteRecord, field: "isPinned" | "isFavorite") {
    await fetch(`/api/notes/${note.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ [field]: !note[field] }),
    });
    await load();
  }

  async function uploadNoteAttachment(file: File) {
    if (!selectedNote) return;
    const fd = new FormData();
    fd.append("file", file);
    fd.append("noteId", selectedNote.id);
    const res = await fetch("/api/files", { method: "POST", body: fd });
    if (res.ok) {
      await load();
      const updatedRes = await fetch("/api/notes");
      if (updatedRes.ok) {
        const data = await updatedRes.json();
        const found = (data.notes ?? []).find((n: NoteRecord) => n.id === selectedNote.id);
        if (found) selectNote(found);
      }
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight flex items-center gap-2">
            <FileText className="h-5 w-5 text-[var(--accent)]" />
            Notes & Knowledge
          </h1>
          <p className="text-xs text-[var(--text-muted)]">
            Structured notes, checklists, folders, attachments, and tags.
          </p>
        </div>

        <Button size="sm" onClick={createNote}>
          <Plus className="h-3.5 w-3.5" />
          New Note
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Folders & Note List */}
        <Card className="lg:col-span-4">
          <CardHeader className="py-3">
            <div className="relative w-full">
              <Search className="h-3.5 w-3.5 absolute left-2.5 top-2.5 text-[var(--text-muted)]" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search notes..."
                className="pl-8"
              />
            </div>
          </CardHeader>
          <CardContent className="p-3 space-y-3">
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setActiveFolderId("")}
                className={`rounded-md px-2 py-1 text-[11px] font-medium cursor-pointer ${
                  !activeFolderId
                    ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                    : "bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
                }`}
              >
                All Notes
              </button>
              {folders.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setActiveFolderId(f.id)}
                  className={`flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium cursor-pointer ${
                    activeFolderId === f.id
                      ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                      : "bg-[var(--bg-subtle)] text-[var(--text-secondary)]"
                  }`}
                >
                  <Folder className="h-3 w-3" />
                  {f.name}
                </button>
              ))}
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newFolderName.trim()) return;
                await fetch("/api/notes", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ kind: "folder", name: newFolderName.trim() }),
                });
                setNewFolderName("");
                await load();
              }}
              className="flex gap-1.5"
            >
              <Input
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="New folder..."
                className="h-8 text-xs"
              />
              <Button type="submit" size="sm" variant="secondary">
                Add
              </Button>
            </form>

            <div className="space-y-1.5 max-h-[420px] overflow-y-auto pt-1">
              {notes.length === 0 ? (
                <p className="py-8 text-center text-xs text-[var(--text-muted)]">
                  No notes found.
                </p>
              ) : (
                notes.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => selectNote(n)}
                    className={`w-full rounded-lg border p-2.5 text-left transition-colors cursor-pointer ${
                      selectedNote?.id === n.id
                        ? "border-[var(--accent)] bg-[var(--accent-soft)]"
                        : "border-[var(--border-subtle)] hover:bg-[var(--bg-subtle)]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium truncate">{n.title}</span>
                      <div className="flex items-center gap-1 shrink-0">
                        {n.isPinned && <Pin className="h-3 w-3 text-[var(--accent)]" />}
                        {n.isFavorite && <Star className="h-3 w-3 text-amber-500" />}
                      </div>
                    </div>
                    <p className="text-[11px] text-[var(--text-muted)] line-clamp-1 mt-0.5">
                      {n.content || "Empty note"}
                    </p>
                  </button>
                ))
              )}
            </div>
          </CardContent>
        </Card>

        {/* Note Editor */}
        <Card className="lg:col-span-8">
          {selectedNote ? (
            <CardContent className="p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <Input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="text-base font-semibold border-0 px-0 focus-visible:ring-0"
                />
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => toggleFlag(selectedNote, "isPinned")}
                    title="Pin"
                  >
                    <Pin
                      className={`h-4 w-4 ${
                        selectedNote.isPinned ? "text-[var(--accent)]" : ""
                      }`}
                    />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => toggleFlag(selectedNote, "isFavorite")}
                    title="Favorite"
                  >
                    <Star
                      className={`h-4 w-4 ${
                        selectedNote.isFavorite ? "text-amber-500 fill-amber-400" : ""
                      }`}
                    />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={async () => {
                      await fetch(`/api/notes/${selectedNote.id}`, {
                        method: "DELETE",
                      });
                      setSelectedNote(null);
                      await load();
                    }}
                    title="Delete"
                  >
                    <Trash2 className="h-4 w-4 text-red-500" />
                  </Button>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setContent((c) => `${c}\n## Heading\n`)}
                >
                  H2
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setContent((c) => `${c}\n- [ ] Action item`)}
                >
                  Checklist
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setContent((c) => `${c}\n- Bullet item`)}
                >
                  List
                </Button>
              </div>

              <Textarea
                value={content}
                onChange={(e) => setContent(e.target.value)}
                rows={12}
                placeholder="Write markdown, checklists, links, or structured notes..."
                className="font-mono text-xs leading-relaxed"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <div>
                  <label className="text-[11px] text-[var(--text-muted)] block mb-1">
                    Tags (comma-separated)
                  </label>
                  <Input
                    value={tagsText}
                    onChange={(e) => setTagsText(e.target.value)}
                    placeholder="algorithms, research, personal"
                  />
                </div>
                <div className="flex items-center justify-end gap-2">
                  <label className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-xs cursor-pointer hover:bg-[var(--bg-subtle)]">
                    <Paperclip className="h-3.5 w-3.5" />
                    Attach File
                    <input
                      type="file"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) uploadNoteAttachment(f);
                      }}
                    />
                  </label>
                  <Button onClick={saveActiveNote} disabled={saving}>
                    {saving ? "Saving..." : "Save Note"}
                  </Button>
                </div>
              </div>

              {selectedNote.attachments.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-2 border-t border-[var(--border-subtle)]">
                  {selectedNote.attachments.map((att) => (
                    <a
                      key={att.id}
                      href={`/api/files/${att.id}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <Badge variant="outline">{att.fileName}</Badge>
                    </a>
                  ))}
                </div>
              )}
            </CardContent>
          ) : (
            <CardContent className="py-20 text-center text-xs text-[var(--text-muted)]">
              Select a note on the left or click &ldquo;New Note&rdquo; to start writing.
            </CardContent>
          )}
        </Card>
      </div>
    </div>
  );
}
