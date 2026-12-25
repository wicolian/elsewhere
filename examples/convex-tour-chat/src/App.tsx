import { useQuery, useMutation } from "convex-elsewhere/react";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { useEffect, useState } from "react";
import { faker } from "@faker-js/faker";

// For demo purposes. In a real app, you'd have real user data.
const NAME = faker.person.firstName();

export default function App() {
  const messages = useQuery(api.messages.list);
  const sendMessage = useMutation(api.messages.send);
  const likeMessage = useMutation(api.messages.like);
  const editMessage = useMutation(api.messages.edit);

  const [newMessageText, setNewMessageText] = useState("");
  const [editing, setEditing] = useState<Id<"messages"> | null>(null);

  useEffect(() => {
    // Make sure scrollTo works on button click in Chrome
    setTimeout(() => {
      window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" });
    }, 0);
  }, [messages]);

  return (
    <main className="chat">
      <header>
        <h1>Convex Chat</h1>
        <p>
          Connected as <strong>{NAME}</strong>
        </p>
      </header>
      {messages?.map((message) => (
        <article
          key={message._id}
          className={message.author === NAME ? "message-mine" : ""}
        >
          <div>{message.author}</div>

          <p>
            {message.body}
            {
              <button
                onClick={async () => {
                  await likeMessage({ liker: NAME, messageId: message._id });
                }}
              >
                {message.likes ? <span>{message.likes}</span> : null} 🤍
              </button>
            }
            {message.author === NAME && (
              <button
                className="edit"
                onClick={() => {
                  setEditing(message._id);
                  setNewMessageText(message.body);
                }}
              >
                Edit
              </button>
            )}
          </p>
        </article>
      ))}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (editing) {
            await editMessage({ messageId: editing, body: newMessageText });
            setEditing(null);
          } else {
            await sendMessage({ body: newMessageText, author: NAME });
          }
          setNewMessageText("");
        }}
      >
        <input
          value={newMessageText}
          onChange={async (e) => {
            const text = e.target.value;
            setNewMessageText(text);
          }}
          placeholder="Write a message…"
        />
        <button type="submit" disabled={!newMessageText}>
          Send
        </button>
      </form>
    </main>
  );
}
