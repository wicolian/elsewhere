import { SAMPLES } from "day-rules";
import { Strip } from "../land";
import { Link } from "wouter";
import { useTitle } from "../site/title";
import { Footer } from "../ui/Footer";
import { Header } from "../ui/Header";

export function Privacy() {
  useTitle("Privacy");
  return (
    <div className="privacy">
      <Header />
      <main>
        <div className="privacy-title">
          <h1>Your privacy</h1>
          <p>What we keep, who sees it and when it’s gone.</p>
          <Strip day={SAMPLES[0]!.day} className="privacy-strip" />
        </div>
        <div className="questions">
          <details open>
            <summary>Your day</summary>
            <p>
              We keep events, names and messages, including drafts in plans you didn’t keep. Guest days expire
              two days after you last open them. Saved days stay until you delete them. Delete any day from
              its page.
            </p>
          </details>
          <details>
            <summary>Who can see it</summary>
            <p>
              You, and whoever you give a link to. A person you send a message to sees that message, the name
              you signed it with, and the things it is about. They don't see the rest of your day.
            </p>
          </details>
          <details>
            <summary>The planners</summary>
            <p>
              When an AI model works on your day, it gets the day and the first names in it. It never gets a
              phone number, an email address, or anything from another day.
            </p>
            <p>
              On a sample day, two of the eight planners may think with a model at Hedra, a company that makes
              talking video. They see that made-up day and what you type into it. They never get a day of your
              own.
            </p>
          </details>
          <details>
            <summary>Talking to Dad</summary>
            <p>
              Dad is made up. An AI model gets what you say to him and his side of the weekend, and ElevenLabs
              gets his answer to say it out loud. We keep the last eight lines with the weekend. Both are gone
              two days after you last played.
            </p>
          </details>
          <details>
            <summary>A toy that asks for you</summary>
            <p>
              Only when you press the button. Hedra then gets the words of that one message, reads them out
              loud and makes the video. The video is kept with your day and deleted with it.
            </p>
            <p>
              On the front page ElevenLabs gets the words too, for the toy’s voice. Voice and video go with
              the weekend, two days after you last played.
            </p>
            <p>
              Unless you make a link for somebody real. Then we keep the toy and their answer for seven days,
              and whoever has the link can see both. We ask for no name, and we send nothing to anybody
              ourselves.
            </p>
          </details>
          <details>
            <summary>Speaking and listening</summary>
            <p>
              The sound goes from your browser straight to AssemblyAI, a speech service, which sends words
              back. It does not pass through us, and we don't keep it.
            </p>
            <p>
              When a planner speaks, ElevenLabs, a voice company, gets the sentence it says and sends back the
              sound. That can have first names in it. It only happens when you talk to a planner out loud or
              press "Hear".
            </p>
          </details>
          <details>
            <summary>Your calendar</summary>
            <p>
              Only if you connect it. We read the one day you ask for and keep the things in it as part of
              that day. Where you see the switch "Keep today and tomorrow in sync", we also read those two
              days every few minutes while you are here and for three days after, until you turn it off. A day
              made that way, and never used by you, is deleted two days later. We write to it only when you
              press the button, and only to things of your own. What we changed, one button puts back. We
              never delete anything there. Google's keys stay with Composio, the service that connects us. We
              never see them.
            </p>
          </details>
          <details>
            <summary>Your mail</summary>
            <p>
              Only if you connect it. We send the messages of a day you made yours, to the addresses you keep.
              We don't read your mailbox.
            </p>
          </details>
          <details>
            <summary>Your phone</summary>
            <p>
              Only if you link it. We keep its number, to know which texts are yours, and what was said in
              that chat. The number never goes to a model. What you text is read the way we read what you type
              here. Whoever has the link we text you can look at your day. Unlink the phone, text "stop",
              delete the day, or text nothing for a day, and the number, the chat and that link are gone.
              Photon, the service that carries the texts, sees the number and the texts too.
            </p>
          </details>
          <details>
            <summary>This browser</summary>
            <p>
              We store one random token here, so that your own days open for you and for nobody else, and the
              name you last signed a message with. A sample day is made up, and opens for anybody who has its
              address. There are no adverts and nothing follows you to other sites.
            </p>
          </details>
          <details>
            <summary>Counting</summary>
            <p>
              We count how far people get: a day broke, eight plans came, one was kept. That goes to PostHog,
              a service that counts, under a number made up when you open the page and forgotten when you
              close it. It never says who you are or what is in your day. Ask your browser not to track you,
              and we don't count you.
            </p>
          </details>
          <details>
            <summary>Your address on the internet</summary>
            <p>
              We don't write it down. So that one person cannot use up the site for all the others, we count
              new days, asks and readings in 4,096 drawers, and your address only decides which drawer is
              yours. The pages come to you through Amazon's CloudFront. It passes them on, and we have it keep
              no log.
            </p>
          </details>
          <details>
            <summary>Deleting</summary>
            <p>
              With an account, <Link href="/days">your days page</Link> deletes all of it in two taps, and
              disconnects your calendar and your mail. Without one, delete the day, or wait two days.
            </p>
          </details>
        </div>
      </main>
      <Footer />
    </div>
  );
}
