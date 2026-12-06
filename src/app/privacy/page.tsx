import { APP_NAME } from "@/lib/config";

export const metadata = { title: "Privacy" };

// Public page (no sign-in needed). Google requires a privacy policy link for apps that use Gmail / Calendar.
export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-12 text-sm leading-relaxed">
      <h1 className="mb-6 text-2xl font-semibold">{APP_NAME} privacy policy</h1>
      <p className="mb-4">
        {APP_NAME} is a private tool used only by the two owners of our business to manage customers, orders and
        tasks. It is not offered to the public and has no other users.
      </p>
      <h2 className="mt-6 mb-2 font-semibold">Google account data</h2>
      <p className="mb-4">
        Each owner may connect their own Google account. The app then uses Google data only to show and record that
        owner&apos;s work in the app:
      </p>
      <ul className="mb-4 list-disc space-y-1 pl-6">
        <li>Gmail (read): shows recent emails between the owner and a customer on that customer&apos;s page. An email is
          saved in the app only when the owner chooses to log it (subject and a short preview).</li>
        <li>Gmail (send): sends emails the owner writes in the app, from their own Gmail.</li>
        <li>Google Calendar: copies events the owner creates in the app to their calendar, and shows their calendar
          events in the app.</li>
      </ul>
      <p className="mb-4">
        Google data is never sold, shared with anyone else, used for advertising, or used to train AI models. The
        app&apos;s use of information received from Google APIs adheres to the Google API Services User Data Policy,
        including the Limited Use requirements.
      </p>
      <h2 className="mt-6 mb-2 font-semibold">Storage and removal</h2>
      <p className="mb-4">
        The key Google issues for each connected account is stored encrypted and is readable only by the app&apos;s
        server. Disconnecting in the app&apos;s Settings deletes it and revokes access at Google. Access can also be
        removed at any time from the Google account&apos;s security settings (Third-party connections).
      </p>
      <p className="text-muted-foreground">Last updated December 2026.</p>
    </main>
  );
}
