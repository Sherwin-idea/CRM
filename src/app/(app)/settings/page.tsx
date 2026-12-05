import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getCurrentProfile, getProfiles } from "@/lib/auth";
import { listChannels } from "@/lib/data/catalog";
import { ChannelsEditor } from "./channels-editor";
import { ChangePasscodeForm, ProfileForm, ResetPartnerForm } from "./settings-forms";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const [me, people, channels] = await Promise.all([getCurrentProfile(), getProfiles(), listChannels()]);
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
        <p className="text-xs text-muted-foreground">
          More settings (GST, budget categories, Gmail, store connection) arrive in later phases.
        </p>
      </div>
    </>
  );
}
