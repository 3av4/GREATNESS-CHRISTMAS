"use client";
import { entries, useValue } from "./hooks";

export type Channel = { id: string; name: string; nameEn?: string; order?: number; locked?: boolean };
export type Presence = { name: string; memberId?: string; online?: boolean; lastSeen?: number };

const GENERAL: Channel = { id: "general", name: "العام", nameEn: "General", order: -1 };

/** The public "general" channel always exists; staff can add more. */
export function useChannels(): Channel[] {
  const { data } = useValue<Record<string, Omit<Channel, "id">>>("channels");
  const list = entries<Omit<Channel, "id">>(data) as Channel[];
  const general = list.find((c) => c.id === "general");
  return [{ ...GENERAL, ...general }, ...list.filter((c) => c.id !== "general").sort((a, b) => (a.order ?? 0) - (b.order ?? 0))];
}
