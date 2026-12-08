import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getCurrentProfile, getProfiles } from "@/lib/auth";
import { listChannels } from "@/lib/data/catalog";
import { getSettings, listLedgerCategories } from "@/lib/data/money";
import { googleConfigured } from "@/lib/google/config";
import { can, getConnection } from "@/lib/google/connection";
import { ChannelsEditor } from "./channels-editor";
import { ThemeChoice } from "@/components/theme-choice";
import { GoogleAccount } from "./google-account";
import { CategoriesEditor, GstForm } from "./money-settings";
import { ChangePasscodeForm, ProfileForm, ResetPartnerForm } from "./settings-forms";

export const metadata = { title: "Settings" };

export default async function SettingsPage({ searchParams }: PageProps<"/settings">) {
  const sp = await searchParams;
  const me = await getCurrentProfile();
  const [people, channels, settings, categories, google] = await Promise.all([
    getProfiles(),
    listChannels(),
    getSettings(),
    listLedgerCategories(),
    getConnection(me.id),
  ]);
  const partner = people.find((p) => p.id !== me.id);

  return (
    <>
      <PageHeader title="Settings" />
      <div className="grid max-w-2xl gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Your profile</CardTitle>
            <CardDescription>Shown on the login screen and next to everything you create.</CardDescription>
          </CardHeader>
          <CardContent>
            <ProfileForm me={me} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Appearance</CardTitle>
            <CardDescription>
              Light, dark, or follow your phone or computer&apos;s setting. Saved on this device only.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ThemeChoice />
          </CardContent>
        </Card>
        <Card id="google">
          <CardHeader>
            <CardTitle>Your Google account</CardTitle>
            <CardDescription>Gmail and Google Calendar. Each of you connects your own.</CardDescription>
          </CardHeader>
          <CardContent>
            <GoogleAccount
              configured={googleConfigured()}
              connection={
                google && {
                  email: google.email,
                  lastError: google.lastError,
                  gmailRead: can(google, "gmailRead"),
                  gmailSend: can(google, "gmailSend"),
                  calendar: can(google, "calendar"),
                }
              }
              result={typeof sp.google === "string" ? sp.google : undefined}
              message={typeof sp.message === "string" ? sp.message : undefined}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Your passcode</CardTitle>
          </CardHeader>
          <CardContent>
            <ChangePasscodeForm />
          </CardContent>
        </Card>
        {partner && (
          <Card>
            <CardHeader>
              <CardTitle>Partner forgot their passcode?</CardTitle>
            </CardHeader>
            <CardContent>
              <ResetPartnerForm partner={partner} />
            </CardContent>
          </Card>
        )}
        <Card>
          <CardHeader>
            <CardTitle>Sales channels & fees</CardTitle>
            <CardDescription>
              Fees are estimated as a percentage of the order total plus a fixed amount, and can be changed on each
              order. The default channel is used for product margin estimates. These are starting guesses: check
              them against your actual platform and payment processor rates.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ChannelsEditor channels={channels} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>GST / HST</CardTitle>
            <CardDescription>
              Off until you register. Under $30,000 in sales over four quarters you generally don&apos;t have to, but
              check with an accountant.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <GstForm settings={settings} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Income & expense categories</CardTitle>
            <CardDescription>Used for money entries and monthly budgets.</CardDescription>
          </CardHeader>
          <CardContent>
            <CategoriesEditor categories={categories} />
          </CardContent>
        </Card>
        <p className="text-xs text-muted-foreground">
          A live store connection can be added once you choose a store platform. Until then, use Orders → Import.
        </p>
      </div>
    </>
  );
}
