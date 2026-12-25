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
  if (!people) return null;
  return (
    <section className="people" aria-labelledby="people">
      <h2 id="people">Your people</h2>
      <p>
        Write a name in your day and we know who it is. An AI only ever sees the name, never the number or the
        address.
      </p>
      <ul>
        {people.map((person) => (
          <li key={person.id} className={open === person.id ? "open" : undefined}>
            {open === person.id ? (
              <PersonForm person={person} close={close} tell={setProblem} />
            ) : (
              <>
                <b>{person.name}</b>
                <span>{list([person.phone, person.email].flatMap((one) => one ?? []))}</span>
                {person.saidNo.length > 0 && (
                  <span className="no">Said no: {person.saidNo.slice(0, 3).join(", ")}</span>
                )}
                <div className="acts">
                  <button type="button" className="quiet" onClick={() => setOpen(person.id)}>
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
            <button type="button" className="quiet" onClick={() => setOpen("new")}>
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
  const submit = async (form: FormData) => {
    const [name, role, phone, email] = ["name", "role", "phone", "email"].map((key) =>
      String(form.get(key) ?? ""),
    );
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
      tell(sentence(error));
    }
  };
  return (
    <form action={submit}>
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
      <div className="acts">
        <button type="submit" className="go">
          Save
        </button>
        <button type="button" className="quiet" onClick={close}>
          Leave it
        </button>
      </div>
    </form>
  );
}
