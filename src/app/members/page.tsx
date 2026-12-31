"use client";
import MemberCard from "@/components/MemberCard";
import { useApp } from "@/components/AppProvider";
import { MEMBERS } from "@/lib/members";

export default function MembersPage() {
  const { tr } = useApp();
  return (
    <div className="members-page">
      <header className="page-header mb-8 text-center">
        <p className="kicker">THE EIGHT LEGENDS</p>
        <h1 className="title chrome-text">{tr("الأساطير الثمانية", "The Eight Legends")}</h1>
        <p className="muted">{tr("أشخاص اختاروا أن يكونوا عظماء", "People who chose to be great")}</p>
      </header>
      <div className="cards">
        {MEMBERS.map((m) => <MemberCard key={m.id} member={m} />)}
      </div>
    </div>
  );
}
