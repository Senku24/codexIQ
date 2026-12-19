"use client";

import {
  Accordion,
  AccordionHeader,
  AccordionItem,
  AccordionPanel,
  AccordionTrigger,
} from "@ui-sdk/react/accordion";
import { ChevronIcon } from "./icons";

/** FAQ accordion. The same questions and answers are emitted as FAQPage JSON-LD by the home page. */
export function LandingFaq({ items }: { items: readonly (readonly [string, string])[] }) {
  return (
    <Accordion defaultValue={[items[0][0]]} className="card max-w-none overflow-hidden">
      {items.map(([q, a]) => (
        <AccordionItem key={q} value={q} className="border-b border-[var(--line)] last:border-b-0">
          <AccordionHeader>
            <AccordionTrigger className="group flex w-full items-center justify-between gap-6 px-5 py-4 text-left text-[0.9375rem] font-medium text-ink hover:bg-[var(--surface-2)]">
              {q}
              <ChevronIcon className="shrink-0 text-muted transition-transform group-data-[open]:rotate-180" />
            </AccordionTrigger>
          </AccordionHeader>
          <AccordionPanel>
            <p className="max-w-3xl px-5 pb-5 text-[0.9375rem] leading-relaxed text-muted">{a}</p>
          </AccordionPanel>
        </AccordionItem>
      ))}
    </Accordion>
  );
}
