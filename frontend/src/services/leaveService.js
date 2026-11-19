import {
  collection,
  collectionGroup,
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
 * LeaveService - Leave Applications and Approvals
 * Pure Firestore Client SDK Implementation
 * Parity with Android App (leaves/{uid}/requests/{requestId})
 */
export const leaveService = {
  /**
   * Get all leave requests (Admin sees all via collectionGroup; employee sees own)
   */
  async getLeaves() {
    if (!db) return [];
    try {
      const snap = await getDocs(collectionGroup(db, 'requests'));
      const leaves = [];

      snap.forEach((d) => {
        const data = d.data();
        const parentDoc = d.ref.parent ? d.ref.parent.parent : null;
        const uid = parentDoc ? parentDoc.id : (data.employeeId || '');

        leaves.push({
          id: d.id,
          employeeUid: uid,
          employeeId: data.employeeId || uid,
          employeeName: data.employeeName || data.name || data.email || 'Employee',
          email: data.email || '',
          leaveType: data.leaveType || data.type || 'Casual Leave',
          durationType: data.durationType || 'Full-Day Leave',
          startDate: data.startDate || data.fromDate || '',
          endDate: data.endDate || data.toDate || data.startDate || data.fromDate || '',
          fromDate: data.fromDate || data.startDate || '',
          toDate: data.toDate || data.endDate || data.fromDate || data.startDate || '',
          daysCount: data.daysCount || 1,
          reason: data.reason || '',
          status: data.status || 'Pending',
          appliedAt: data.appliedAt || null,
          rejectionRemarks: data.rejectionRemarks || '',
          ...data,
        });
      });

      leaves.sort((a, b) => {
        const da = a.startDate || a.fromDate || '';
        const db_ = b.startDate || b.fromDate || '';
        return db_.localeCompare(da);
      });

      return leaves;
    } catch (err) {
      console.error('[LeaveService] getLeaves error:', err);
      return [];
    }
  },

  /**
   * Get authenticated employee's leaves
   */
  async getMyLeaves() {
    const user = auth.currentUser;
    if (!user || !db) return [];

    try {
      const colRef = collection(db, 'leaves', user.uid, 'requests');
      const snap = await getDocs(colRef);
      const list = [];

      snap.forEach((d) => {
        const data = d.data();
        list.push({
          id: d.id,
          employeeId: user.uid,
          leaveType: data.leaveType || 'Casual Leave',
          durationType: data.durationType || 'Full-Day Leave',
          startDate: data.startDate || data.fromDate || '',
          endDate: data.endDate || data.toDate || '',
          fromDate: data.fromDate || data.startDate || '',
          toDate: data.toDate || data.endDate || '',
          daysCount: data.daysCount || 1,
          reason: data.reason || '',
          status: data.status || 'Pending',
          appliedAt: data.appliedAt || null,
          rejectionRemarks: data.rejectionRemarks || '',
          ...data,
        });
      });

      list.sort((a, b) => {
        const da = a.startDate || a.fromDate || '';
        const db_ = b.startDate || b.fromDate || '';
        return db_.localeCompare(da);
      });

      return list;
    } catch (err) {
      console.error('[LeaveService] getMyLeaves error:', err);
      return [];
    }
  },

  /**
   * Get authenticated employee's live leave balances
   */
  async getLeaveBalances() {
    const myLeaves = await this.getMyLeaves();
    const approved = myLeaves.filter((l) => (l.status || '').toLowerCase() === 'approved');

    // Default company balance quotas: Casual (12), Sick (10), Earned (15)
    let casualUsed = 0;
    let sickUsed = 0;
    let earnedUsed = 0;

    approved.forEach((l) => {
      const days = Number(l.daysCount) || 1;
      const t = (l.leaveType || '').toLowerCase();
      if (t.includes('sick')) sickUsed += days;
      else if (t.includes('earned') || t.includes('annual')) earnedUsed += days;
      else casualUsed += days;
    });

    return {
      casual: { total: 12, used: casualUsed, remaining: Math.max(0, 12 - casualUsed) },
      sick: { total: 10, used: sickUsed, remaining: Math.max(0, 10 - sickUsed) },
      earned: { total: 15, used: earnedUsed, remaining: Math.max(0, 15 - earnedUsed) },
      totalRemaining: Math.max(0, 37 - (casualUsed + sickUsed + earnedUsed)),
    };
  },

  /**
   * Submit new leave application
   */
  async applyLeave(leavePayload) {
    const user = auth.currentUser;
    if (!user) throw new Error('Please log in to apply for leave.');

    const colRef = collection(db, 'leaves', user.uid, 'requests');
    const newDoc = doc(colRef);

    const data = {
      id: newDoc.id,
      employeeId: user.uid,
      email: user.email || '',
      employeeName: leavePayload.employeeName || user.displayName || user.email || 'Employee',
      leaveType: leavePayload.leaveType || 'Casual Leave',
      durationType: leavePayload.durationType || 'Full-Day Leave',
      startDate: leavePayload.startDate || leavePayload.leaveDate || '',
      endDate: leavePayload.endDate || leavePayload.leaveDate || leavePayload.startDate || '',
      fromDate: leavePayload.startDate || leavePayload.leaveDate || '',
      toDate: leavePayload.endDate || leavePayload.leaveDate || leavePayload.startDate || '',
      daysCount: leavePayload.daysCount || 1,
      reason: leavePayload.reason || '',
      status: 'Pending',
      appliedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
    };

    await setDoc(newDoc, data);
    return { success: true, id: newDoc.id, ...data };
  },

  /**
   * Approve or decline a leave request (Admin only)
   */
  async updateLeaveStatus(leaveId, status, rejectionRemarks = null) {
    if (!db) throw new Error('Firestore not initialized');

    // Find the document across all requests
    const snap = await getDocs(collectionGroup(db, 'requests'));
    let targetDoc = null;
    snap.forEach((d) => {
      if (d.id === leaveId) {
        targetDoc = d;
      }
    });

    if (!targetDoc) {
      throw new Error(`Leave request #${leaveId} not found.`);
    }

    const updatePayload = {
      status,
      rejectionRemarks: rejectionRemarks || '',
      reviewedAt: serverTimestamp(),
      reviewedBy: auth.currentUser?.uid || 'Admin',
    };

    await updateDoc(targetDoc.ref, updatePayload);
    return { success: true, id: leaveId, status };
  },
};

export default leaveService;
