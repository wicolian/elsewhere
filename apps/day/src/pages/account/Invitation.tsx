import { SAMPLES, type Day } from "day-rules";
import type { ReactNode } from "react";
import { Strip } from "../../land";
import { Footer } from "../../ui/Footer";
import { Header } from "../../ui/Header";

type Props = { title: string; children: ReactNode; day?: Day; minute?: number };

/** A single choice before the visitor can return to their day. */
export function Invitation({ title, day = SAMPLES[0]!.day, minute, children }: Props) {
  return (
    <div className="single-choice">
      <Header />
      <main>
        <h1>{title}</h1>
        <Strip day={day} minute={minute} className="choice-strip" />
        <div className="choice-copy">{children}</div>
      </main>
      <Footer />
    </div>
  );
}

export function Moment({ says }: { says: string }) {
  return (
    <div className="single-choice">
      <Header />
      <main>
        <p className="opening" role="status">
          {says}
        </p>
      </main>
    </div>
  );
}
