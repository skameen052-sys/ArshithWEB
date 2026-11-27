import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '../firebase/firebaseConfig';
import employeeService from './employeeService';

/**
 * ProjectService - Project Lifecycle, Team Allocation, & Progress Monitoring
 * Pure Firestore Client SDK Implementation
 */
export const projectService = {
  // 5. View Projects
  async getProjects() {
    if (!db) return [];
    try {
      const snap = await getDocs(collection(db, 'projects'));
      const list = [];
      snap.forEach((d) => {
        const data = d.data();
        list.push({
          id: d.id,
          name: data.name || data.title || 'Project',
          title: data.title || data.name || 'Project',
          description: data.description || '',
          status: data.status || 'Active',
          priority: data.priority || 'Medium',
          progress: Number(data.progress || 0),
          startDate: data.startDate || '',
          endDate: data.endDate || data.deadline || '',
          teamLeader: data.teamLeader || data.leader || null,
          teamLeaderId: data.teamLeaderId || null,
          teamMembers: data.teamMembers || [],
          ...data,
        });
      });
      return list;
    } catch (err) {
      console.error('[ProjectService] getProjects error:', err);
      return [];
    }
  },

  async getProject(id) {
    if (!db) return null;
    try {
      const snap = await getDoc(doc(db, 'projects', id));
      return snap.exists() ? { id: snap.id, ...snap.data() } : null;
    } catch {
      return null;
    }
  },

  // 4. Add Project
  async createProject(projectData) {
    if (!db) throw new Error('Firestore not initialized');
    const colRef = collection(db, 'projects');
    const newDoc = doc(colRef);

    const payload = {
      id: newDoc.id,
      name: projectData.name || projectData.title,
      title: projectData.title || projectData.name,
      description: projectData.description || '',
      status: projectData.status || 'Active',
      priority: projectData.priority || 'Medium',
      progress: Number(projectData.progress || 0),
      startDate: projectData.startDate || '',
      endDate: projectData.endDate || projectData.deadline || '',
      teamLeader: projectData.teamLeader || null,
      teamLeaderId: projectData.teamLeaderId || null,
      teamMembers: projectData.teamMembers || [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(newDoc, payload);
    return payload;
  },

  // 6. Edit Project
  async updateProject(id, projectData) {
    if (!db) throw new Error('Firestore not initialized');
    const docRef = doc(db, 'projects', id);
    const updateData = {
      ...projectData,
      updatedAt: serverTimestamp(),
    };
    await updateDoc(docRef, updateData);
    return { success: true, id, ...updateData };
  },

  // 6. Delete Project
  async deleteProject(id) {
    if (!db) throw new Error('Firestore not initialized');
    await deleteDoc(doc(db, 'projects', id));
    return { success: true, id };
  },

  // Approved Team Leaders & Employees for strict assignment gating
  async getApprovedLeaders() {
    if (!db) return [];
    try {
      const snap = await getDocs(collection(db, 'team_leaders'));
      const list = [];
      snap.forEach((d) => {
        const data = d.data();
        list.push({
          id: d.id,
          uid: d.id,
          name: data.fullName || data.name || data.email,
          email: data.email,
          department: data.department || 'Operations',
          ...data,
        });
      });
      if (list.length > 0) return list;

      // Fallback: employees with role team_leader
      const emps = await employeeService.getEmployees();
      return emps.filter(
        (e) => (e.role || '').toLowerCase() === 'team_leader' || (e.designation || '').toLowerCase().includes('lead')
      );
    } catch {
      return [];
    }
  },

  async getApprovedEmployees() {
    return employeeService.getEmployees();
  },

  // 2. Approve / Reject Team Leader
  async getTeamLeaderApprovals() {
    if (!db) return [];
    try {
      const snap = await getDocs(collection(db, 'team_leaders'));
      const list = [];
      snap.forEach((d) => list.push({ id: d.id, ...d.data() }));
      return list;
    } catch {
      return [];
    }
  },

  async updateTeamLeaderApproval(id, { approval_status, remarks = '' }) {
    if (!db) throw new Error('Firestore not initialized');
    const docRef = doc(db, 'team_leaders', id);
    await updateDoc(docRef, {
      approval_status,
      remarks,
      updatedAt: serverTimestamp(),
    });
    return { success: true, id };
  },
};

export default projectService;
