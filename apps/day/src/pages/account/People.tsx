import { useMutation, useQuery } from "convex/react";
import { list } from "day-rules";
import { useState } from "react";
import { api } from "../../../convex/_generated/api";
import { sentence } from "../../live/problem";
import { Notice } from "../../ui/Notice";

type Person = (typeof api.account.people._returnType)[number];

const ROLES: [Person["role"], string][] = [
  ["adult", "Somebody I can ask"],
  ["child", "A child"],
  ["desk", "A business"],
];

/** The people you can ask, kept between days. */
export function People() {
  const people = useQuery(api.account.people);
  const forget = useMutation(api.account.forgetPerson);
  const [open, setOpen] = useState<Person["id"] | "new" | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const close = () => setOpen(null);
  if (!people) return <p role="status">Opening your people</p>;
  return (
    <section className="saved-people" aria-labelledby="people">
      <h2 id="people">Your people</h2>
      <p>Use these names in your day. Planners never see phone numbers or email addresses.</p>
      <ul>
        {people.map((person) => (
          <li key={person.id} className={open === person.id ? "open" : undefined}>
            {open === person.id ? (
              <PersonForm person={person} close={close} tell={setProblem} />
            ) : (
              <>
                <b className="contact-name">
                  <span aria-hidden="true">{person.name.slice(0, 1)}</span>
                  {person.name}
                </b>
                <span>
                  {list([person.phone, person.email].flatMap((one) => one ?? [])) ||
                    ROLES.find(([key]) => key === person.role)?.[1]}
                </span>
                {person.saidNo.length > 0 && (
                  <span className="no">Said no: {person.saidNo.slice(0, 3).join(", ")}</span>
                )}
                <div className="choices">
                  <button
                    type="button"
                    aria-label={`Change ${person.name}`}
                    className="quiet"
                    onClick={() => setOpen(person.id)}
                  >
                    Change
                  </button>
                  <button
                    type="button"
                    className="quiet"
                    onClick={() => forget({ id: person.id }).catch((error) => setProblem(sentence(error)))}
                  >
                    Forget {person.name}
                  </button>
                </div>
              </>
            )}
          </li>
        ))}
        <li>
          {open === "new" ? (
            <PersonForm close={close} tell={setProblem} />
          ) : (
            <button type="button" className="secondary" onClick={() => setOpen("new")}>
              Add somebody
            </button>
          )}
        </li>
      </ul>
      <Notice says={problem} close={() => setProblem(null)} />
    </section>
  );
}

type FormProps = { person?: Person; close(): void; tell(problem: string): void };

function PersonForm({ person, close, tell }: FormProps) {
  const save = useMutation(api.account.savePerson);
  const [busy, setBusy] = useState(false);
  const submit = async (form: FormData) => {
    const [name, role, phone, email] = ["name", "role", "phone", "email"].map((key) =>
      String(form.get(key) ?? ""),
    );
    setBusy(true);
    try {
      await save({
        ...(person && { id: person.id }),
        name: name!,
        role: role as Person["role"],
        phone: phone!,
        email: email!,
      });
      close();
    } catch (error) {
      setBusy(false);
      tell(sentence(error));
    }
  };
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (!busy) void submit(new FormData(event.currentTarget));
      }}
      aria-busy={busy}
    >
      <label>
        Name <input name="name" defaultValue={person?.name} required maxLength={80} autoFocus />
      </label>
      <label>
        Who they are{" "}
        <select name="role" defaultValue={person?.role ?? "adult"}>
          {ROLES.map(([role, says]) => (
            <option key={role} value={role}>
              {says}
            </option>
          ))}
        </select>
      </label>
      <label>
        Phone <input name="phone" type="tel" defaultValue={person?.phone ?? ""} maxLength={30} />
      </label>
      <label>
        Email <input name="email" type="email" defaultValue={person?.email ?? ""} maxLength={200} />
      </label>
      <div className="choices">
        <button type="submit" className="go" disabled={busy}>
          {busy ? "Saving" : "Save"}
        </button>
        <button type="button" className="quiet" disabled={busy} onClick={close}>
          Leave it
        </button>
      </div>
    </form>
  );
}
