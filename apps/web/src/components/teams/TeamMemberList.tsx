import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { useTeam } from '@/hooks/useTeam';
import { useAuth } from '@/contexts/AuthContext';
import { Crown, UserMinus, Footprints, Flame } from 'lucide-react';
import { useTeamMonthStats } from '@/hooks/useTeamMonthStats';
import { initialsOf } from '@/lib/leaderboardUi';
import type { Team } from '@fitspark/shared';

interface TeamMemberListProps {
  team: Team;
  showActions?: boolean;
}

export function TeamMemberList({ team, showActions = true }: TeamMemberListProps) {
  const { currentUser, userProfile } = useAuth();
  const { removeMember, isLoading, error } = useTeam();
  const stats = useTeamMonthStats(team.id);
  const isLeader = currentUser?.uid === team.leaderId;

  const members = team.memberIds.map((uid) => {
    const entry = stats?.members.find((s) => s.userId === uid);
    const ownName = uid === currentUser?.uid ? userProfile?.displayName : undefined;
    return {
      uid,
      name: ownName || entry?.displayName || 'New teammate',
      steps: entry?.steps ?? 0,
      calories: entry?.calories ?? 0,
    };
  });

  const handleRemoveMember = async (memberId: string) => {
    if (confirm('Are you sure you want to remove this member?')) {
      await removeMember(memberId);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Team Members</CardTitle>
        <CardDescription>
          {members.length} member{members.length !== 1 ? 's' : ''}
        </CardDescription>
      </CardHeader>
      
      <CardContent>
        {error && <p role="alert" className="mb-3 text-sm text-error">{error}</p>}
        <div className="space-y-3">
          {members.map((member) => (
            <div
              key={member.uid}
              className="flex items-center justify-between p-3 rounded-lg border"
            >
              <div className="flex items-center gap-3">
                <Avatar>
                  <AvatarFallback>
                    {initialsOf(member.name)}
                  </AvatarFallback>
                </Avatar>
                
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-medium">
                      {member.name}
                    </span>
                    {member.uid === team.leaderId && (
                      <Crown className="h-4 w-4 text-tertiary-container" />
                    )}
                    {member.uid === currentUser?.uid && (
                      <Badge variant="secondary" className="text-xs">
                        You
                      </Badge>
                    )}
                  </div>
                  
                  <div className="flex items-center gap-4 text-sm text-muted-foreground">
                    <div className="flex items-center gap-1">
                      <Footprints className="h-3 w-3" />
                      {member.steps.toLocaleString()} steps
                    </div>
                    <div className="flex items-center gap-1">
                      <Flame className="h-3 w-3" />
                      {Math.round(member.calories).toLocaleString()} cal
                    </div>
                  </div>
                </div>
              </div>

              {showActions && isLeader && member.uid !== team.leaderId && (
                <Button
                  variant="outline"
                  size="sm"
                  aria-label={`Remove ${member.name}`}
                  onClick={() => handleRemoveMember(member.uid)}
                  disabled={isLoading}
                >
                  <UserMinus className="h-4 w-4" />
                </Button>
              )}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
