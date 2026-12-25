import { Link } from "wouter";
import { useTitle } from "../site/title";
import { Footer } from "../ui/Footer";
import { Header } from "../ui/Header";

export function Privacy() {
  useTitle("Privacy");
  return (
    <div className="page">
      <Header />
      <main className="plain long">
        <h1>What we keep, and for how long.</h1>
        <h2>Your day</h2>
        <p>
          We keep what you typed: the things in your day, the names in it, and the messages written from it,
          also those in plans you did not keep. Without an account it is deleted two days after you last open
          it. With an account it stays until you delete it. You can delete a day yourself at any moment, from
          the day itself.
        </p>
        <h2>Who can see it</h2>
        <p>
          You, and whoever you give a link to. A person you send a message to sees that message, the name you
          signed it with, and the things it is about. They don't see the rest of your day.
        </p>
        <h2>The planners</h2>
        <p>
          When an AI model works on your day, it gets the day and the first names in it. It never gets a phone
          number, an email address, or anything from another day.
        </p>
        <h2>Speaking your day</h2>
        <p>
          The sound goes from your browser straight to AssemblyAI, a speech service, which sends words back.
          It does not pass through us, and we don't keep it.
        </p>
        <h2>Your calendar</h2>
        <p>
          Only if you connect it. We read the one day you ask for and keep the things in it as part of that
          day. We write to it only when you press the button, and only to things of your own. What we changed,
          one button puts back. Google's keys stay with Composio, the service that connects us. We never see
          them.
        </p>
        <h2>Your mail</h2>
        <p>
          Only if you connect it. We send the messages of a day you made yours, to the addresses you keep. We
          don't read your mailbox.
        </p>
        <h2>Your phone</h2>
        <p>
          Only if you link it. We keep its number, to know which texts are yours, and what was said in that
          chat. The number never goes to a model. What you text is read the way we read what you type here.
          Whoever has the link we text you can look at your day. Unlink the phone, text "stop", delete the
          day, or text nothing for a day, and the number, the chat and that link are gone. Photon, the service
          that carries the texts, sees the number and the texts too.
        </p>
        <h2>This browser</h2>
        <p>
          We store one random token here, so that your own days open for you and for nobody else, and the name
          you last signed a message with. A sample day is made up, and opens for anybody who has its address.
          There are no adverts and nothing follows you to other sites.
        </p>
        <h2>Counting</h2>
        <p>
          We count how far people get: a day broke, eight plans came, one was kept. That goes to PostHog, a
          service that counts, under a number made up when you open the page and forgotten when you close it.
          It never says who you are or what is in your day. Ask your browser not to track you, and we don't
          count you.
        </p>
        <h2>Your address on the internet</h2>
        <p>
          We don't write it down. So that one person cannot use up the site for all the others, we count new
          days, asks and readings in 4,096 drawers, and your address only decides which drawer is yours. The
          pages come to you through Amazon's CloudFront. It passes them on, and we have it keep no log.
        </p>
        <h2>Deleting</h2>
        <p>
          With an account, <Link href="/days">your days page</Link> deletes all of it in two taps, and
          disconnects your calendar and your mail. Without one, delete the day, or wait two days.
        </p>
      </main>
      <Footer />
    </div>
  );
}
