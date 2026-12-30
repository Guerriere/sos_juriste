"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { Button, Card, SelectField, TextField } from "@/components/ui";
import { FR_MESSAGES, PROFESSION_LABELS_FR } from "@/messages/fr";
import type { ProfessionType } from "@sos/shared";

const PROFESSION_OPTIONS = (
  Object.keys(PROFESSION_LABELS_FR) as ProfessionType[]
).map((key) => ({
  value: key,
  label: PROFESSION_LABELS_FR[key],
}));

export function QuickSearchForm() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [profession, setProfession] = useState("");
  const messages = FR_MESSAGES.home.search;

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const params = new URLSearchParams();
    const trimmed = q.trim();
    if (trimmed) params.set("q", trimmed);
    if (profession) params.set("profession", profession);
    const qs = params.toString();
    router.push(`/annuaire${qs ? `?${qs}` : ""}`);
  };

  return (
    <Card as="section" className="h-full w-full p-4 sm:p-6 lg:p-8">
      <form onSubmit={handleSubmit} className="flex h-full flex-col justify-center gap-4">
        <div className="space-y-1">
          <h2 className="type-card-title">{messages.title}</h2>
          <p className="m-0 text-sm leading-5 text-muted">
            {messages.description}
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:items-end lg:grid-cols-[minmax(0,1fr)_16rem_auto]">
          <TextField
            label={messages.fieldLabel}
            placeholder={messages.placeholder}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            optional
          />

          <SelectField
            label={messages.professionLabel}
            placeholderOption={messages.allProfessions}
            options={PROFESSION_OPTIONS}
            value={profession}
            onChange={(e) => setProfession(e.target.value)}
            optional
          />

          <Button
            type="submit"
            variant="secondary"
            icon={Search}
            className="w-full sm:col-span-2 lg:col-span-1 lg:w-auto"
          >
            {messages.submit}
          </Button>
        </div>
      </form>
    </Card>
  );
}
