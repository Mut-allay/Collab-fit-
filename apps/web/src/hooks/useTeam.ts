import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import {
  createTeam,
  updateTeam,
  removeTeamMember,
  leaveTeam,
  sendTeamInvitation,
  respondToInvitation,
  onTeamInvitationsUpdate,
} from '@/lib/firestoreService';
import { updateDoc, doc, onSnapshot, runTransaction } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import type { Team, TeamInvitation, CreateTeam } from '@fitspark/shared';

interface TeamState {
  team: Team | null;
  invitations: TeamInvitation[];
  isLoading: boolean;
  error: string | null;
}

interface TeamActions {
  createNewTeam: (teamData: CreateTeam) => Promise<string | null>;
  updateTeamInfo: (updates: Partial<Team>) => Promise<void>;
  inviteUser: (userId: string) => Promise<void>;
  removeMember: (userId: string) => Promise<void>;
  leaveCurrentTeam: () => Promise<void>;
  respondToInvite: (invitationId: string, status: 'accepted' | 'rejected') => Promise<void>;
  clearError: () => void;
}

/** Forgets a team the user is no longer in, unless they joined another meanwhile. */
async function clearStaleTeam(uid: string, teamId: string): Promise<void> {
  const userRef = doc(db, 'users', uid);
  await runTransaction(db, async (tx) => {
    const profile = await tx.get(userRef);
    if (profile.data()?.teamId === teamId) tx.update(userRef, { teamId: null });
  });
}

export function useTeam(): TeamState & TeamActions {
  const { currentUser } = useAuth();
  const [state, setState] = useState<TeamState>({
    team: null,
    invitations: [],
    isLoading: true,
    error: null,
  });

  // Follow the user's team live, so members who join, leave or are removed show
  // up straight away.
  useEffect(() => {
    if (!currentUser) {
      setState(prev => ({ ...prev, team: null, isLoading: false }));
      return;
    }
    const uid = currentUser.uid;
    let teamId: string | null = null;
    let stopTeam: (() => void) | undefined;

    const show = (team: Team | null, error: string | null = null) =>
      setState(prev => ({ ...prev, team, error, isLoading: false }));

    setState(prev => ({ ...prev, isLoading: true, error: null }));
    const stopProfile = onSnapshot(
      doc(db, 'users', uid),
      (profile) => {
        const next: string | null = profile.data()?.teamId || null;
        if (next && next === teamId) return;
        teamId = next;
        stopTeam?.();
        stopTeam = undefined;
        if (!next) return show(null);

        stopTeam = onSnapshot(
          doc(db, 'teams', next),
          (snap) => show(snap.exists() ? ({ ...snap.data(), id: snap.id } as Team) : null),
          (error) => {
            if (error.code !== 'permission-denied') {
              console.error('Error loading team:', error);
              return show(null, 'Failed to load team');
            }
            // Only members can read a team: the leader removed this user, or the
            // team is gone. Nobody else may edit their profile, so tidy it here.
            show(null);
            clearStaleTeam(uid, next).catch((err) =>
              console.error('Could not clear the old team:', err));
          }
        );
      },
      (error) => {
        console.error('Error loading team:', error);
        show(null, 'Failed to load team');
      }
    );

    return () => {
      stopTeam?.();
      stopProfile();
    };
  }, [currentUser]);

  // Load team invitations
  useEffect(() => {
    if (!currentUser) return;

    const unsubscribe = onTeamInvitationsUpdate(currentUser.uid, (invitations) => {
      setState(prev => ({ ...prev, invitations }));
    });

    return unsubscribe;
  }, [currentUser]);

  const createNewTeam = useCallback(async (teamData: CreateTeam): Promise<string | null> => {
    if (!currentUser) {
      setState(prev => ({ ...prev, error: 'User not authenticated' }));
      return null;
    }

    try {
      setState(prev => ({ ...prev, isLoading: true, error: null }));
      
      const teamId = await createTeam(currentUser.uid, teamData);
      
      // Update user's team ID
      const userRef = doc(db, 'users', currentUser.uid);
      await updateDoc(userRef, {
        teamId,
      });

      setState(prev => ({ ...prev, isLoading: false }));
      return teamId;
    } catch (error) {
      console.error('Error creating team:', error);
      setState(prev => ({
        ...prev,
        isLoading: false,
        error: error instanceof Error ? error.message : 'Failed to create team',
      }));
      return null;
    }
  }, [currentUser]);

  const updateTeamInfo = useCallback(async (updates: Partial<Team>): Promise<void> => {
    if (!state.team) {
      setState(prev => ({ ...prev, error: 'No team selected' }));
      return;
    }

    try {
      setState(prev => ({ ...prev, isLoading: true, error: null }));
      await updateTeam(state.team.id, updates);
      setState(prev => ({ ...prev, isLoading: false }));
    } catch (error) {
      console.error('Error updating team:', error);
      setState(prev => ({
        ...prev,
        isLoading: false,
        error: error instanceof Error ? error.message : 'Failed to update team',
      }));
    }
  }, [state.team]);

  const inviteUser = useCallback(async (userId: string): Promise<void> => {
    if (!currentUser || !state.team) {
      setState(prev => ({ ...prev, error: 'No team selected' }));
      return;
    }

    try {
      setState(prev => ({ ...prev, isLoading: true, error: null }));
      await sendTeamInvitation(state.team.id, userId, currentUser.uid);
      setState(prev => ({ ...prev, isLoading: false }));
    } catch (error) {
      console.error('Error inviting user:', error);
      setState(prev => ({
        ...prev,
        isLoading: false,
        error: error instanceof Error ? error.message : 'Failed to invite user',
      }));
    }
  }, [currentUser, state.team]);

  const removeMember = useCallback(async (userId: string): Promise<void> => {
    if (!state.team) {
      setState(prev => ({ ...prev, error: 'No team selected' }));
      return;
    }

    try {
      setState(prev => ({ ...prev, isLoading: true, error: null }));
      // Their own profile is cleared by their app (see clearStaleTeam).
      await removeTeamMember(state.team.id, userId);
      setState(prev => ({ ...prev, isLoading: false }));
    } catch (error) {
      console.error('Error removing member:', error);
      setState(prev => ({
        ...prev,
        isLoading: false,
        error: error instanceof Error ? error.message : 'Failed to remove member',
      }));
    }
  }, [state.team]);

  const leaveCurrentTeam = useCallback(async (): Promise<void> => {
    if (!currentUser || !state.team) {
      setState(prev => ({ ...prev, error: 'No team selected' }));
      return;
    }

    try {
      setState(prev => ({ ...prev, isLoading: true, error: null }));
      await leaveTeam(state.team.id, currentUser.uid);
      
      // Update user's team ID
      const userRef = doc(db, 'users', currentUser.uid);
      await updateDoc(userRef, {
        teamId: null,
      });
      
      setState(prev => ({ ...prev, team: null, isLoading: false }));
    } catch (error) {
      console.error('Error leaving team:', error);
      setState(prev => ({
        ...prev,
        isLoading: false,
        error: error instanceof Error ? error.message : 'Failed to leave team',
      }));
    }
  }, [currentUser, state.team]);

  const respondToInvite = useCallback(async (
    invitationId: string, 
    status: 'accepted' | 'rejected'
  ): Promise<void> => {
    if (!currentUser) {
      setState(prev => ({ ...prev, error: 'User not authenticated' }));
      return;
    }

    try {
      setState(prev => ({ ...prev, isLoading: true, error: null }));
      await respondToInvitation(invitationId, status);
      
      if (status === 'accepted') {
        // Update user's team ID - this will be handled by the invitation response
        // The team ID will be updated when the user is added to the team
      }
      
      setState(prev => ({ ...prev, isLoading: false }));
    } catch (error) {
      console.error('Error responding to invitation:', error);
      setState(prev => ({
        ...prev,
        isLoading: false,
        error: error instanceof Error ? error.message : 'Failed to respond to invitation',
      }));
    }
  }, [currentUser]);

  const clearError = useCallback(() => {
    setState(prev => ({ ...prev, error: null }));
  }, []);

  return {
    ...state,
    createNewTeam,
    updateTeamInfo,
    inviteUser,
    removeMember,
    leaveCurrentTeam,
    respondToInvite,
    clearError,
  };
}
