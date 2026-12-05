import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getCurrentProfile, getProfiles } from "@/lib/auth";
import { ChangePasscodeForm, ProfileForm, ResetPartnerForm } from "./settings-forms";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const [me, people] = await Promise.all([getCurrentProfile(), getProfiles()]);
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
        <p className="text-xs text-muted-foreground">
          More settings (GST, categories, Gmail, store connection) arrive in later phases.
        </p>
      </div>
    </>
  );
}
