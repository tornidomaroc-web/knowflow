/**
 * THE CONFIRMATION MAIL THIS SIGN-UP PAGE HAS JUST SENT, so that a second press
 * does not ask for it again. The auth server mails one address once a minute
 * and answers 429 in between, which the page used to show as "Could not send
 * the email" to a student whose mail had arrived.
 *
 * In memory only: after a reload the server's own answer says it
 * (signup-outcome.ts, `mailedSecondsLeft`), and no address is kept on the device.
 */
/** The project's "Minimum interval per user", counted from an answer that came after the mail left. */
const GAP_S = 60;

const same = (email: string) => email.trim().toLowerCase();

export function sentMail() {
  let to = '';
  let from = 0;
  let ms = 0;
  return {
    /** A sign-up request is on its way. */
    busy: false,
    /** A mail left for this address; `seconds` when the server said how long it will send no other. */
    remember(email: string, seconds: number | null) {
      to = same(email);
      from = Date.now();
      ms = (seconds ?? GAP_S) * 1000;
    },
    /** Would another request for this address send nothing? */
    waitingFor(email: string) {
      const gone = Date.now() - from;
      // A clock set back is no reason to keep a student waiting.
      return to === same(email) && gone >= 0 && gone < ms;
    },
  };
}
