import {
  collection,
  doc,
  getDocs,
  setDoc,
  deleteDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { db, auth } from '../firebase/firebaseConfig';

/**
 * TeamService - Department Teams and Member Rosters
 * Pure Firestore Client SDK Implementation
 * Parity with Android App (teams collection)
 */
export const teamService = {
  async getTeams() {
    if (!db) return [];
    try {
      const snap = await getDocs(collection(db, 'teams'));
      const list = [];
      snap.forEach((d) => {
        const data = d.data();
        list.push({
          id: d.id,
          name: data.name || data.teamName || 'Team',
          teamName: data.name || data.teamName || 'Team',
          department: data.department || 'Operations',
          description: data.description || '',
          leader: data.leader || null,
          leaderName: data.leaderName || data.leader || '',
          members: data.members || [],
          memberIds: data.memberIds || [],
          createdAt: data.createdAt || null,
          ...data,
        });
      });
      return list;
    } catch (err) {
      console.error('[TeamService] getTeams error:', err);
      return [];
    }
  },

  async createTeam({ teamName, department = 'Operations', description = '', leader = null, members = [], memberIds = [] }) {
    if (!db) throw new Error('Firestore not initialized');
    const user = auth.currentUser;
    const colRef = collection(db, 'teams');
    const newDoc = doc(colRef);

    const data = {
      id: newDoc.id,
      name: teamName,
      teamName: teamName,
      department,
      description,
      leader,
      members,
      memberIds: memberIds.length > 0 ? memberIds : (user ? [user.uid] : []),
      createdBy: user?.uid || 'admin',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(newDoc, data);
    return data;
  },

  async deleteTeam(teamId) {
    if (!db) throw new Error('Firestore not initialized');
    await deleteDoc(doc(db, 'teams', teamId));
    return { success: true, id: teamId };
  },
};

export default teamService;
