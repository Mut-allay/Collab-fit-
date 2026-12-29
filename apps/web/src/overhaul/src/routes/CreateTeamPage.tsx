import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTeam } from '@/hooks/useTeam';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { fieldCls, fieldLabelCls } from "@/overhaul/src/components/AuthSheet";
import Photo from "@/overhaul/src/components/Photo";
import TopBar from "@/overhaul/src/components/TopBar";

export default function CreateTeamPage() {
  const navigate = useNavigate();
  const { createNewTeam, isLoading, error, clearError } = useTeam();
  const [formData, setFormData] = useState({
    name: '',
    description: '',
  });
  const [formError, setFormError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    clearError();

    if (!formData.name.trim()) {
      setFormError('Team name is required');
      return;
    }

    if (formData.name.length > 100) {
      setFormError('Team name must be less than 100 characters');
      return;
    }

    if (formData.description && formData.description.length > 500) {
      setFormError('Description must be less than 500 characters');
      return;
    }

    try {
      const teamId = await createNewTeam({
        name: formData.name.trim(),
        description: formData.description.trim() || undefined,
      });

      if (teamId) {
        navigate('/teams');
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to create team');
    }
  };

  const handleInputChange = (field: string, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    if (formError) setFormError('');
  };

  if (isLoading) {
    return <LoadingSpinner message="Creating your team..." />;
  }

  return (
    <div className="relative min-h-screen bg-surface-container-low pb-32 text-on-surface">
      <div className="absolute inset-x-0 top-0 h-[420px]">
        <Photo name="team" at="50% 30%" move="in" className="shade-top" />
      </div>
      <TopBar title="New team" back="/teams" overPhoto />
      <main className="sheet mx-auto mt-[270px] max-w-xl">
        <h1 className="font-headline text-[42px]">Bring your people</h1>
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <label className={fieldLabelCls}>
            Team name
            <input
              value={formData.name}
              onChange={(e) => handleInputChange("name", e.target.value)}
              placeholder="Sunday Striders"
              maxLength={100}
              required
              className={fieldCls}
            />
          </label>
          <label className={fieldLabelCls}>
            What are you about? (optional)
            <textarea
              value={formData.description}
              onChange={(e) => handleInputChange("description", e.target.value)}
              placeholder="Easy runs, loud laughs"
              maxLength={500}
              rows={2}
              className={`${fieldCls} resize-none`}
            />
          </label>
          {error || formError ? <p className="text-sm font-bold text-error">{error || formError}</p> : null}
          <button type="submit" disabled={!formData.name.trim()} className="btn w-full">
            Create team
          </button>
          <p className="text-center text-sm text-on-surface-variant">You'll get a code to share with friends.</p>
        </form>
      </main>
    </div>
  );
}
