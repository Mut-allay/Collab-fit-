import { useState } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { useTeam } from '@/hooks/useTeam';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ArrowLeft, Users } from 'lucide-react';
import { Link } from 'react-router-dom';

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
    <div className="overhaul dark min-h-screen bg-background text-on-surface relative">

      <div className="relative z-10 max-w-2xl mx-auto px-4 py-8 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <div className="mb-8">
            <Link 
              to="/teams" 
              className="inline-flex items-center gap-2 text-sm text-on-surface-variant hover:text-on-surface mb-4"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Teams
            </Link>
            
            <div className="flex items-center gap-3 mb-2">
              <Users className="h-8 w-8 text-primary" />
              <h1 className="text-3xl font-bold text-on-surface font-headline font-black uppercase tracking-tight">
                Create New Team
              </h1>
            </div>
            <p className="text-on-surface-variant font-body">
              Start your own team and invite friends to compete in monthly challenges.
            </p>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Team Details</CardTitle>
              <CardDescription>
                Choose a name and description for your team. You can always edit these later.
              </CardDescription>
            </CardHeader>
            
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-6">
                <div>
                  <Label htmlFor="name">Team Name *</Label>
                  <Input
                    id="name"
                    type="text"
                    value={formData.name}
                    onChange={(e) => handleInputChange('name', e.target.value)}
                    placeholder="Enter team name"
                    maxLength={100}
                    disabled={isLoading}
                    className="mt-1"
                  />
                  <p className="text-sm text-on-surface-variant mt-1">
                    {formData.name.length}/100 characters
                  </p>
                </div>

                <div>
                  <Label htmlFor="description">Description (Optional)</Label>
                  <Textarea
                    id="description"
                    value={formData.description}
                    onChange={(e) => handleInputChange('description', e.target.value)}
                    placeholder="Describe your team's goals or motivation..."
                    maxLength={500}
                    disabled={isLoading}
                    className="mt-1"
                    rows={3}
                  />
                  <p className="text-sm text-on-surface-variant mt-1">
                    {formData.description.length}/500 characters
                  </p>
                </div>

                {(error || formError) && (
                  <div className="rounded-md bg-error/10 p-3 text-sm text-error">
                    {error || formError}
                  </div>
                )}

                <div className="flex gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => navigate('/teams')}
                    disabled={isLoading}
                    className="flex-1"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={isLoading || !formData.name.trim()}
                    className="flex-1"
                  >
                    {isLoading ? 'Creating...' : 'Create Team'}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </motion.div>
      </div>
    </div>
  );
}
