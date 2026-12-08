"use client";

import * as React from "react";
import {
  Plane,
  Plus,
  CheckSquare,
  Square,
  MapPin,
  Ticket,
  Calendar,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { formatMoney } from "@/lib/utils/money";

interface TripRecord {
  id: string;
  name: string;
  destination: string;
  startDate: string;
  endDate: string;
  budget: string | null;
  currency: string;
  itineraryItems: Array<{
    id: string;
    dayNumber: number;
    time: string | null;
    title: string;
    location: string | null;
  }>;
  bookings: Array<{
    id: string;
    type: string;
    title: string;
    provider: string | null;
    referenceCode: string | null;
  }>;
  packingItems: Array<{
    id: string;
    name: string;
    category: string;
    quantity: number;
    isPacked: boolean;
  }>;
}

export default function TravelPage() {
  const [trips, setTrips] = React.useState<TripRecord[]>([]);
  const [selected, setSelected] = React.useState<TripRecord | null>(null);

  const [name, setName] = React.useState("");
  const [dest, setDest] = React.useState("");
  const [start, setStart] = React.useState("");
  const [end, setEnd] = React.useState("");
  const [budget, setBudget] = React.useState("");

  const [itinTitle, setItinTitle] = React.useState("");
  const [itinDay, setItinDay] = React.useState("1");
  const [packName, setPackName] = React.useState("");
  const [bookingTitle, setBookingTitle] = React.useState("");
  const [bookingType, setBookingType] = React.useState("TRANSPORT");
  const [bookingRef, setBookingRef] = React.useState("");

  const load = React.useCallback(async () => {
    const res = await fetch("/api/travel");
    if (res.ok) {
      const json = await res.json();
      const list = (json.trips ?? []) as TripRecord[];
      setTrips(list);
      if (selected) {
        const found = list.find((t) => t.id === selected.id);
        if (found) setSelected(found);
      } else if (list.length > 0) {
        setSelected(list[0]);
      }
    }
  }, [selected]);

  React.useEffect(() => {
    void Promise.resolve().then(() => load());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function createTrip(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/travel", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "trip",
        name,
        destination: dest,
        startDate: new Date(start).toISOString(),
        endDate: new Date(end).toISOString(),
        budget: budget ? Number(budget) : undefined,
      }),
    });
    if (res.ok) {
      const json = await res.json();
      setName("");
      setDest("");
      setBudget("");
      setSelected(json.trip);
      await load();
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold tracking-tight flex items-center gap-2">
          <Plane className="h-5 w-5 text-[var(--accent)]" />
          Travel Planner
        </h1>
        <p className="text-xs text-[var(--text-muted)]">
          Trip itineraries, booking references, packing checklists, and travel budgets.
        </p>
      </div>

      <Card>
        <CardContent className="p-3">
          <form onSubmit={createTrip} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Trip name..."
              className="sm:col-span-3"
              required
            />
            <Input
              value={dest}
              onChange={(e) => setDest(e.target.value)}
              placeholder="Destination"
              className="sm:col-span-3"
              required
            />
            <Input
              type="date"
              value={start}
              onChange={(e) => setStart(e.target.value)}
              className="sm:col-span-2"
              required
            />
            <Input
              type="date"
              value={end}
              onChange={(e) => setEnd(e.target.value)}
              className="sm:col-span-2"
              required
            />
            <Input
              type="number"
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
              placeholder="Budget"
              className="sm:col-span-1"
            />
            <Button type="submit" className="sm:col-span-1">
              <Plus className="h-4 w-4" />
            </Button>
          </form>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-4 space-y-2">
          {trips.map((t) => (
            <Card
              key={t.id}
              onClick={() => setSelected(t)}
              className={`cursor-pointer ${
                selected?.id === t.id ? "border-[var(--accent)]" : ""
              }`}
            >
              <CardContent className="p-3.5 space-y-1">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold">{t.name}</p>
                  {t.budget && (
                    <Badge>{formatMoney(t.budget, t.currency)}</Badge>
                  )}
                </div>
                <p className="text-[11px] text-[var(--text-muted)] flex items-center gap-1">
                  <MapPin className="h-3 w-3" />
                  {t.destination}
                </p>
                <p className="text-[11px] text-[var(--text-muted)] flex items-center gap-1">
                  <Calendar className="h-3 w-3" />
                  {new Date(t.startDate).toLocaleDateString("en-GB")} –{" "}
                  {new Date(t.endDate).toLocaleDateString("en-GB")}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>

        <div className="lg:col-span-8 space-y-4">
          {selected ? (
            <>
              <Card>
                <CardHeader>
                  <CardTitle>{selected.name} — Itinerary</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex gap-2">
                    <Input
                      type="number"
                      min={1}
                      value={itinDay}
                      onChange={(e) => setItinDay(e.target.value)}
                      className="w-20"
                      placeholder="Day"
                    />
                    <Input
                      value={itinTitle}
                      onChange={(e) => setItinTitle(e.target.value)}
                      placeholder="Itinerary activity..."
                    />
                    <Button
                      size="sm"
                      onClick={async () => {
                        if (!itinTitle.trim()) return;
                        await fetch("/api/travel", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({
                            kind: "itinerary",
                            tripId: selected.id,
                            dayNumber: Number(itinDay) || 1,
                            date: selected.startDate,
                            title: itinTitle.trim(),
                          }),
                        });
                        setItinTitle("");
                        await load();
                      }}
                    >
                      Add
                    </Button>
                  </div>
                  {selected.itineraryItems.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-xs"
                    >
                      <span>
                        <strong>Day {item.dayNumber}:</strong> {item.title}
                      </span>
                    </div>
                  ))}
                </CardContent>
              </Card>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Ticket className="h-4 w-4 text-[var(--accent)]" />
                      Bookings
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2.5">
                    <div className="grid grid-cols-2 gap-1.5">
                      <Select
                        value={bookingType}
                        onChange={(e) => setBookingType(e.target.value)}
                      >
                        <option value="TRANSPORT">Transport</option>
                        <option value="ACCOMMODATION">Accommodation</option>
                        <option value="ACTIVITY">Activity</option>
                      </Select>
                      <Input
                        value={bookingRef}
                        onChange={(e) => setBookingRef(e.target.value)}
                        placeholder="Ref code"
                      />
                      <Input
                        value={bookingTitle}
                        onChange={(e) => setBookingTitle(e.target.value)}
                        placeholder="Flight / Hotel..."
                        className="col-span-2"
                      />
                      <Button
                        size="sm"
                        className="col-span-2"
                        onClick={async () => {
                          if (!bookingTitle.trim()) return;
                          await fetch("/api/travel", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              kind: "booking",
                              tripId: selected.id,
                              type: bookingType,
                              title: bookingTitle.trim(),
                              referenceCode: bookingRef || undefined,
                            }),
                          });
                          setBookingTitle("");
                          setBookingRef("");
                          await load();
                        }}
                      >
                        Save Booking
                      </Button>
                    </div>
                    {selected.bookings.map((b) => (
                      <div
                        key={b.id}
                        className="flex items-center justify-between rounded bg-[var(--bg-subtle)] px-2.5 py-1.5 text-xs"
                      >
                        <span>{b.title}</span>
                        <Badge>{b.referenceCode || b.type}</Badge>
                      </div>
                    ))}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Packing Checklist</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2.5">
                    <div className="flex gap-2">
                      <Input
                        value={packName}
                        onChange={(e) => setPackName(e.target.value)}
                        placeholder="Add item to pack..."
                      />
                      <Button
                        size="sm"
                        onClick={async () => {
                          if (!packName.trim()) return;
                          await fetch("/api/travel", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              kind: "packing",
                              tripId: selected.id,
                              name: packName.trim(),
                            }),
                          });
                          setPackName("");
                          await load();
                        }}
                      >
                        Add
                      </Button>
                    </div>
                    {selected.packingItems.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={async () => {
                          await fetch("/api/travel", {
                            method: "PATCH",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              kind: "toggle_packing",
                              packingItemId: p.id,
                            }),
                          });
                          await load();
                        }}
                        className="w-full flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-xs text-left cursor-pointer"
                      >
                        {p.isPacked ? (
                          <CheckSquare className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <Square className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                        )}
                        <span className={p.isPacked ? "line-through opacity-60" : ""}>
                          {p.name}
                        </span>
                      </button>
                    ))}
                  </CardContent>
                </Card>
              </div>
            </>
          ) : (
            <Card>
              <CardContent className="py-16 text-center text-xs text-[var(--text-muted)]">
                Create or select a trip to build your itinerary and packing list.
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
