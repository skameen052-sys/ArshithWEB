import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  serverTimestamp,
} from 'firebase/firestore';
import { db, auth } from '../firebase/firebaseConfig';

/**
 * AssignmentService - Task Delegation & Work Assignments
 * Pure Firestore Client SDK Implementation
 * Parity with Android App (workAssignments collection)
 */
export const assignmentService = {
  async getAssignments() {
    if (!db) return [];
    try {
      const snap = await getDocs(collection(db, 'workAssignments'));
      const list = [];
      snap.forEach((d) => {
        const data = d.data();
        list.push({
          id: d.id,
          title: data.title || 'Assignment',
          description: data.description || '',
          assignee: data.assignee || (data.employeeIds && data.employeeIds.join(', ')) || '',
          assignedTo: data.assignedTo || (data.employeeIds && data.employeeIds[0]) || '',
          employeeIds: data.employeeIds || [],
          assignmentType: data.assignmentType || 'Individual',
          deadline: data.deadline || data.dueDate || '',
          dueDate: data.dueDate || data.deadline || '',
          priority: data.priority || 'Low',
          progress: Number(data.progress || 0),
          status: data.status || 'Pending',
          createdAt: data.createdAt || null,
          ...data,
        });
      });
      return list;
    } catch (err) {
      console.error('[AssignmentService] getAssignments error:', err);
      return [];
    }
  },

  async createAssignment(taskData) {
    if (!db) throw new Error('Firestore not initialized');
    const colRef = collection(db, 'workAssignments');
    const newDoc = doc(colRef);

    let empIds = [];
    if (Array.isArray(taskData.employeeIds)) {
      empIds = taskData.employeeIds;
    } else if (taskData.assignedTo || taskData.assignee || taskData.targetId) {
      empIds = [taskData.assignedTo || taskData.assignee || taskData.targetId];
    }

    const payload = {
      id: newDoc.id,
      title: taskData.title,
      description: taskData.description || '',
      assignee: taskData.assignee || taskData.assignedTo || '',
      assignedTo: taskData.assignedTo || taskData.assignee || '',
      employeeIds: empIds,
      assignmentType: taskData.assignmentType || 'Individual',
      deadline: taskData.deadline || taskData.dueDate || '',
      dueDate: taskData.dueDate || taskData.deadline || '',
      priority: taskData.priority || 'Medium',
      progress: Number(taskData.progress || 0),
      status: taskData.status || 'Pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(newDoc, payload);
    return payload;
  },

  async updateProgress(taskId, progress, status = null) {
    if (!db) throw new Error('Firestore not initialized');
    const docRef = doc(db, 'workAssignments', taskId);
    const updateData = {
      progress: Number(progress),
      updatedAt: serverTimestamp(),
    };
    if (status) {
      updateData.status = status;
      if (status === 'Completed') {
        updateData.completedAt = serverTimestamp();
      }
    }
    await updateDoc(docRef, updateData);
    return { success: true, id: taskId, ...updateData };
  },

  async deleteAssignment(taskId) {
    if (!db) throw new Error('Firestore not initialized');
    await deleteDoc(doc(db, 'workAssignments', taskId));
    return { success: true };
  },
};

export default assignmentService;
