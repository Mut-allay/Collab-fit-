import { useState } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { Pencil, UserRound } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import {
  EXPERIENCE_LABELS,
  GENDER_LABELS,
  NOTIFICATION_LABELS,
  ageFromBirthDate,
  formFromProfile,
  validateProfileForm,
  type ProfileForm,
  type ProfileFormErrors,
} from "@/lib/profileDetails";

const inputCls =
  "w-full bg-surface-container border border-outline-variant/10 rounded-xl px-4 py-3 text-on-surface placeholder-on-surface-variant/40 focus:ring-2 focus:ring-primary-container outline-none transition-all";
const labelCls = "block font-label text-xs font-bold text-on-surface-variant mb-1.5";

function formatDate(dob: string) {
  const d = new Date(`${dob}T00:00:00`);
  return Number.isNaN(d.getTime())
    ? dob
    : d.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
}

/** Shows the onboarding answers saved on the profile, with an edit form. */
export default function ProfileDetailsCard() {
  const { userProfile, updateUserProfile } = useAuth();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<ProfileForm>(() => formFromProfile(userProfile));
  const [errors, setErrors] = useState<ProfileFormErrors>({});
  const [saving, setSaving] = useState(false);

  const saved = formFromProfile(userProfile);
  const set = <K extends keyof ProfileForm>(key: K, value: ProfileForm[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const startEditing = () => {
    setForm(formFromProfile(userProfile));
    setErrors({});
    setEditing(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const { update, errors: found } = validateProfileForm(form);
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    try {
      await updateUserProfile(update);
      toast.success("Details saved.");
      setEditing(false);
    } catch {
      toast.error("Couldn't save your details. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  };

  const age = saved.dateOfBirth ? ageFromBirthDate(saved.dateOfBirth) : null;
  const enabledNotifications = (Object.keys(NOTIFICATION_LABELS) as (keyof typeof NOTIFICATION_LABELS)[])
    .filter((k) => saved.notificationPrefs[k])
    .map((k) => NOTIFICATION_LABELS[k]);

  const rows: [string, string | null][] = [
    ["Gender", saved.gender ? GENDER_LABELS[saved.gender] : null],
    ["Date of birth", saved.dateOfBirth ? `${formatDate(saved.dateOfBirth)}${age !== null ? ` (age ${age})` : ""}` : null],
    ["Height", saved.height ? `${saved.height} cm` : null],
    ["Weight", saved.weight ? `${saved.weight} kg` : null],
    ["Fitness level", saved.fitnessExperience ? EXPERIENCE_LABELS[saved.fitnessExperience] : null],
    ["Weekly running goal", saved.weeklyDistanceGoalKm ? `${saved.weeklyDistanceGoalKm} km` : null],
    ["Notifications", enabledNotifications.length ? enabledNotifications.join(", ") : "None"],
    ["Join code", saved.joinCode || null],
  ];

  const fieldError = (key: keyof ProfileForm) =>
    errors[key] ? (
      <p id={`${key}-error`} className="mt-1 text-xs text-error">
        {errors[key]}
      </p>
    ) : null;

  return (
    <motion.section
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay: 0.05 }}
      className="bg-surface-container-low rounded-3xl p-8 border border-outline-variant/10 shadow-2xl space-y-6"
      aria-labelledby="profile-details-heading"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <span className="font-label text-[10px] uppercase tracking-[0.25em] text-on-surface-variant font-bold">
            About you
          </span>
          <h2 id="profile-details-heading" className="font-headline text-2xl font-black mt-1 text-on-surface">
            Your details
          </h2>
          <p className="text-on-surface-variant font-body text-sm mt-2">
            From your onboarding answers. Only you can see these.
          </p>
        </div>
        <div className="p-3 rounded-2xl bg-primary-container/15 border border-primary-container/30">
          <UserRound className="w-7 h-7 text-primary-container" />
        </div>
      </div>

      {!editing ? (
        <>
          <dl className="divide-y divide-outline-variant/10">
            {rows.map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4 py-3">
                <dt className="font-label text-sm text-on-surface-variant">{label}</dt>
                <dd className={`text-sm text-right ${value ? "text-on-surface font-semibold" : "text-on-surface-variant/50"}`}>
                  {value ?? "Not set"}
                </dd>
              </div>
            ))}
          </dl>
          <button
            type="button"
            onClick={startEditing}
            className="inline-flex items-center gap-2 bg-surface-container-highest text-on-surface font-label font-bold px-5 py-3 rounded-xl text-xs uppercase tracking-widest border border-outline-variant/20 hover:bg-surface-bright transition-colors"
          >
            <Pencil className="w-4 h-4" />
            Edit details
          </button>
        </>
      ) : (
        <form onSubmit={handleSave} className="space-y-5" noValidate>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="pd-gender" className={labelCls}>Gender</label>
              <select
                id="pd-gender"
                value={form.gender}
                onChange={(e) => set("gender", e.target.value as ProfileForm["gender"])}
                className={inputCls}
              >
                <option value="">Not set</option>
                {Object.entries(GENDER_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="pd-dob" className={labelCls}>Date of birth</label>
              <input
                id="pd-dob"
                type="date"
                value={form.dateOfBirth}
                onChange={(e) => set("dateOfBirth", e.target.value)}
                className={inputCls}
                aria-invalid={Boolean(errors.dateOfBirth)}
                aria-describedby={errors.dateOfBirth ? "dateOfBirth-error" : undefined}
              />
              {fieldError("dateOfBirth")}
            </div>
            <div>
              <label htmlFor="pd-height" className={labelCls}>Height (cm)</label>
              <input
                id="pd-height"
                type="number"
                inputMode="decimal"
                value={form.height}
                onChange={(e) => set("height", e.target.value)}
                className={inputCls}
                aria-invalid={Boolean(errors.height)}
                aria-describedby={errors.height ? "height-error" : undefined}
              />
              {fieldError("height")}
            </div>
            <div>
              <label htmlFor="pd-weight" className={labelCls}>Weight (kg)</label>
              <input
                id="pd-weight"
                type="number"
                inputMode="decimal"
                value={form.weight}
                onChange={(e) => set("weight", e.target.value)}
                className={inputCls}
                aria-invalid={Boolean(errors.weight)}
                aria-describedby={errors.weight ? "weight-error" : undefined}
              />
              {fieldError("weight")}
            </div>
            <div>
              <label htmlFor="pd-level" className={labelCls}>Fitness level</label>
              <select
                id="pd-level"
                value={form.fitnessExperience}
                onChange={(e) => set("fitnessExperience", e.target.value as ProfileForm["fitnessExperience"])}
                className={inputCls}
              >
                <option value="">Not set</option>
                {Object.entries(EXPERIENCE_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="pd-goal" className={labelCls}>Weekly goal (km)</label>
              <input
                id="pd-goal"
                type="number"
                inputMode="numeric"
                value={form.weeklyDistanceGoalKm}
                onChange={(e) => set("weeklyDistanceGoalKm", e.target.value)}
                className={inputCls}
                aria-invalid={Boolean(errors.weeklyDistanceGoalKm)}
                aria-describedby={errors.weeklyDistanceGoalKm ? "weeklyDistanceGoalKm-error" : undefined}
              />
              {fieldError("weeklyDistanceGoalKm")}
            </div>
          </div>

          <div>
            <label htmlFor="pd-code" className={labelCls}>Join code</label>
            <input
              id="pd-code"
              type="text"
              value={form.joinCode}
              onChange={(e) => set("joinCode", e.target.value)}
              placeholder="e.g., ACME-2026"
              className={`${inputCls} uppercase placeholder:normal-case`}
              aria-invalid={Boolean(errors.joinCode)}
              aria-describedby={errors.joinCode ? "joinCode-error" : undefined}
            />
            {fieldError("joinCode")}
          </div>

          <fieldset className="space-y-2">
            <legend className={labelCls}>Notifications</legend>
            {(Object.keys(NOTIFICATION_LABELS) as (keyof ProfileForm["notificationPrefs"])[]).map((key) => (
              <label
                key={key}
                className="flex items-center justify-between gap-4 rounded-xl bg-surface-container px-4 py-3 text-sm text-on-surface cursor-pointer"
              >
                {NOTIFICATION_LABELS[key]}
                <input
                  type="checkbox"
                  checked={form.notificationPrefs[key]}
                  onChange={(e) => set("notificationPrefs", { ...form.notificationPrefs, [key]: e.target.checked })}
                  className="h-5 w-5 accent-primary"
                />
              </label>
            ))}
          </fieldset>

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="bg-kinetic-gradient text-on-primary-fixed font-headline font-black px-6 py-3 rounded-xl text-xs uppercase tracking-widest shadow-lg shadow-primary/20 active:scale-95 transition-transform disabled:opacity-60"
            >
              {saving ? "Saving…" : "Save"}
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              disabled={saving}
              className="font-label font-bold px-5 py-3 rounded-xl text-xs uppercase tracking-widest text-on-surface-variant border border-outline-variant/20 hover:bg-surface-container-highest transition-colors"
            >
              Cancel
            </button>
          </div>
        </form>
      )}
    </motion.section>
  );
}
