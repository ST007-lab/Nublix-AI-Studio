import { useState } from 'react';
import { CheckCircle2, Info, Shield, Trash2 } from 'lucide-react';
import type { ProviderStatus, UserProfile } from '../../types/studio';
import { SUBSCRIPTION_TIERS } from '../../data/demoProjects';
import { Modal } from '../common/Modal';
import { SafeImage } from '../common/SafeImage';
import { formatBytes } from '../../utils/id';

interface SettingsPageProps {
  profile: UserProfile;
  providers: ProviderStatus[];
  storageInfo: { usedBytes: number; quotaBytes: number; blobCount: number };
  onUpdateProfile: (profile: UserProfile) => Promise<void>;
  onResetAllData: () => Promise<void>;
}

export function SettingsPage({
  profile,
  providers,
  storageInfo,
  onUpdateProfile,
  onResetAllData,
}: SettingsPageProps) {
  const [name, setName] = useState(profile.displayName);
  const [email, setEmail] = useState(profile.email);
  const [role, setRole] = useState(profile.role);
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <div className="h-full overflow-y-auto bg-[#060A12]">
      <div className="max-w-[1160px] mx-auto px-5 lg:px-8 py-7 space-y-8">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#F8FAFC] tracking-tight">Settings & Integrations</h1>
          <p className="text-sm text-[#9FB0C9] mt-1">
            Workspace profile, AI provider readiness, local storage management, and platform tier architecture.
          </p>
        </div>

        {/* Account Profile (Clearly Labelled Local Prototype Mode) */}
        <section className="rounded-xl border border-[#1C2A45] bg-[#0C1220] p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#1C2A45]">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-full overflow-hidden border border-[#273A5E]">
                <SafeImage src={profile.avatarUrl} alt={profile.displayName} className="w-full h-full object-cover" />
              </div>
              <div>
                <h2 className="font-display text-sm font-semibold text-[#F8FAFC]">Workspace Account</h2>
                <p className="text-[11px] text-amber-300">
                  Local Prototype Mode — not production cloud authentication
                </p>
              </div>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              onUpdateProfile({ ...profile, displayName: name.trim() || 'Studio Director', email: email.trim(), role: role.trim() });
            }}
            className="grid grid-cols-1 md:grid-cols-3 gap-4"
          >
            <label className="block space-y-1 text-xs">
              <span className="text-[#9FB0C9]">Display Name</span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#060A12] border border-[#1C2A45] text-white"
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="text-[#9FB0C9]">Email Address</span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#060A12] border border-[#1C2A45] text-white"
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="text-[#9FB0C9]">Role</span>
              <input
                type="text"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#060A12] border border-[#1C2A45] text-white"
              />
            </label>
            <div className="md:col-span-3 flex justify-end">
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer"
              >
                Save Local Profile
              </button>
            </div>
          </form>
        </section>

        {/* AI & Rendering Provider Matrix */}
        <section className="space-y-3">
          <div>
            <h2 className="font-display text-base font-semibold text-[#F8FAFC]">AI Engines & Provider Adapters</h2>
            <p className="text-xs text-[#9FB0C9] mt-0.5">
              Server-side credentials stay strictly on the backend and are never sent to the browser.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {providers.map((prov) => (
              <div key={prov.id} className="rounded-xl border border-[#1C2A45] bg-[#0C1220] p-4 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-[#F8FAFC]">{prov.name}</h3>
                    <p className="font-mono-tabular text-[11px] text-[#7F92B0]">{prov.model}</p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-medium shrink-0 ${
                      prov.configured ? 'text-emerald-400' : 'text-amber-300'
                    }`}
                  >
                    {prov.configured ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Info className="w-3.5 h-3.5" />}
                    {prov.configured ? 'Active' : 'Setup required'}
                  </span>
                </div>
                <p className="text-xs text-[#9FB0C9] leading-relaxed">{prov.setupNote}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Future SaaS Subscription Tiers */}
        <section className="space-y-3">
          <div>
            <h2 className="font-display text-base font-semibold text-[#F8FAFC]">Subscription Architecture (Future SaaS)</h2>
            <p className="text-xs text-[#9FB0C9] mt-0.5">
              Billing is intentionally inactive. External AI providers carry usage limits and are never misrepresented as unlimited.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {SUBSCRIPTION_TIERS.map((tier) => (
              <div
                key={tier.id}
                className={`rounded-xl border p-4 space-y-3 ${
                  tier.active ? 'border-[#3B82F6] bg-[#0D172B]' : 'border-[#1C2A45] bg-[#0C1220]'
                }`}
              >
                <div>
                  <h3 className="font-display text-sm font-bold text-[#F8FAFC]">{tier.name}</h3>
                  <p className="text-[11px] text-[#7F92B0]">{tier.audience}</p>
                </div>
                <p className="font-mono-tabular text-lg font-bold text-[#F8FAFC]">
                  {tier.price} <span className="text-[11px] font-normal text-[#7F92B0]">· {tier.cadence}</span>
                </p>
                <ul className="space-y-1.5 text-[11px] text-[#CBD5E1]">
                  {tier.limits.map((lim, i) => (
                    <li key={i}>• {lim}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>

        {/* Storage & Privacy */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl border border-[#1C2A45] bg-[#0C1220] p-5 space-y-3">
            <h2 className="font-display text-sm font-semibold text-[#F8FAFC]">IndexedDB Storage & Cleanup</h2>
            <p className="text-xs text-[#9FB0C9] font-mono-tabular">
              Used: {formatBytes(storageInfo.usedBytes)} / {formatBytes(storageInfo.quotaBytes)} · {storageInfo.blobCount} stored media blob{storageInfo.blobCount === 1 ? '' : 's'}
            </p>
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-200 text-xs font-medium cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" /> Reset Workspace & Clear Local Data
            </button>
          </div>

          <div className="rounded-xl border border-[#1C2A45] bg-[#0C1220] p-5 space-y-2">
            <h2 className="font-display text-sm font-semibold text-[#F8FAFC] flex items-center gap-1.5">
              <Shield className="w-4 h-4 text-[#3B82F6]" /> Security & Privacy
            </h2>
            <p className="text-xs text-[#9FB0C9] leading-relaxed">
              Uploaded files remain private in your browser IndexedDB storage. Compact previews are sent to the server solely when you explicitly trigger an AI prompt or media analysis. No customer media is published publicly or used to train models.
            </p>
          </div>
        </section>
      </div>

      <Modal
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        title="Reset All Local Data?"
        subtitle="Deletes locally saved projects, uploaded media blobs, and export history."
      >
        <div className="space-y-4">
          <p className="text-xs text-[#CBD5E1]">
            Your workspace will be restored to the 5 clearly labelled demonstration projects.
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="px-4 py-2 rounded-lg bg-[#111A2D] text-xs font-medium text-[#CBD5E1] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={async () => {
                await onResetAllData();
                setConfirmReset(false);
              }}
              className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white cursor-pointer"
            >
              Clear & Reset
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
