import { motion } from 'framer-motion';
import { useTeam } from '@/hooks/useTeam';
import { LoadingSpinner } from '@/components/ui/LoadingSpinner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Mail, Check, X, Users } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function InvitationsPage() {
  const { invitations, isLoading, error, respondToInvite } = useTeam();

  const handleRespondToInvite = async (invitationId: string, status: 'accepted' | 'rejected') => {
    await respondToInvite(invitationId, status);
  };

  if (isLoading) {
    return <LoadingSpinner message="Loading invitations..." />;
  }

  return (
    <div className="overhaul dark min-h-screen bg-background text-on-surface relative">

      <div className="relative z-10 max-w-4xl mx-auto px-4 py-8 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
        >
          <div className="mb-8">
            <div className="flex items-center gap-3 mb-2">
              <Mail className="h-8 w-8 text-primary" />
              <h1 className="text-3xl font-bold text-on-surface font-headline font-black uppercase tracking-tight">
                Team Invitations
              </h1>
            </div>
            <p className="text-on-surface-variant font-body">
              Manage your pending team invitations.
            </p>
          </div>

          {error && (
            <div className="rounded-md bg-error/10 p-4 text-error mb-6">
              {error}
            </div>
          )}

          {invitations.length === 0 ? (
            <Card>
              <CardContent className="text-center py-12">
                <Mail className="h-16 w-16 text-on-surface-variant mx-auto mb-4" />
                <h3 className="text-lg font-medium text-on-surface mb-2">
                  No pending invitations
                </h3>
                <p className="text-on-surface-variant mb-6">
                  You don't have any pending team invitations at the moment.
                </p>
                <Link to="/teams">
                  <Button>
                    <Users className="mr-2 h-4 w-4" />
                    View Teams
                  </Button>
                </Link>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-4">
              {invitations.map((invitation) => (
                <Card key={invitation.id}>
                  <CardHeader>
                    <div className="flex items-start justify-between">
                      <div>
                        <CardTitle className="flex items-center gap-2">
                          <Users className="h-5 w-5" />
                          Invitation to {invitation.teamName}
                        </CardTitle>
                        <CardDescription>
                          You've been invited to join this team
                        </CardDescription>
                      </div>
                      <Badge variant="secondary">
                        Pending
                      </Badge>
                    </div>
                  </CardHeader>
                  
                  <CardContent>
                    <div className="space-y-4">
                      <div className="text-sm text-on-surface-variant">
                        <p>Invited by: {invitation.invitedByUserId}</p>
                        <p>Invited on: {invitation.createdAt.toLocaleDateString()}</p>
                        <p>Expires: {invitation.expiresAt.toLocaleDateString()}</p>
                      </div>
                      
                      <div className="flex gap-3">
                        <Button
                          onClick={() => handleRespondToInvite(invitation.id, 'accepted')}
                          className="flex-1"
                        >
                          <Check className="mr-2 h-4 w-4" />
                          Accept
                        </Button>
                        <Button
                          variant="outline"
                          onClick={() => handleRespondToInvite(invitation.id, 'rejected')}
                          className="flex-1"
                        >
                          <X className="mr-2 h-4 w-4" />
                          Decline
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </motion.div>
      </div>
    </div>
  );
}
