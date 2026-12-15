import ProfileSettingsForm from "@/components/settings/profile-settings-form"
import { SettingsPageHeader } from "@/components/settings/page-header"
import { getCurrentUser } from "@/lib/auth"
import { getSettings } from "@/models/settings"

export default async function ProfileSettingsPage() {
  const user = await getCurrentUser()
  const settings = await getSettings(user.id)

  return (
    <div className="space-y-6">
      <SettingsPageHeader title="Profil" description="Gère ton compte et les coordonnées utilisées sur les factures." />
      <div className="w-full max-w-2xl">
        <ProfileSettingsForm user={user} contact={settings.business_contact || ""} />
      </div>
    </div>
  )
}
