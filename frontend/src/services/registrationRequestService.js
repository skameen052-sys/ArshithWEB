import {
  collection,
  doc,
  getDocs,
  updateDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '../firebase/firebaseConfig';

/**
 * RegistrationRequestService - Staff Onboarding Applications & Admin Approvals
 * Pure Firestore Client SDK Implementation
 * Parity with AdminRegistrationRequestsActivity.java in Android App
 */
export const registrationRequestService = {
  /**
   * Fetch employee registration requests (Admin only)
   */
  async getRegistrationRequests(params = {}) {
    if (!db) return [];
    try {
      const snap = await getDocs(collection(db, 'employees'));
      const list = [];

      snap.forEach((d) => {
        const data = d.data();
        const stat = (data.status || 'Active').toLowerCase();
        // Check if registration is pending
        const isPending = stat === 'pending' || stat === 'in_review' || data.isApproved === false || data.verified === false;

        list.push({
          id: d.id,
          employeeId: data.employeeId || data.employee_id || d.id,
          name: data.name || data.fullName || 'New Employee',
          fullName: data.name || data.fullName || 'New Employee',
          email: data.email || '',
          department: data.department || 'Operations',
          designation: data.designation || 'Staff',
          phone: data.phone || data.mobile || '',
          status: isPending ? 'PENDING' : 'APPROVED',
          submittedAt: data.createdAt || null,
          isPending,
          ...data,
        });
      });

      const filterStatus = (params.status || 'ALL').toUpperCase();
      if (filterStatus === 'PENDING') {
        return list.filter((r) => r.isPending || r.status === 'PENDING');
      } else if (filterStatus === 'PROCESSED' || filterStatus === 'APPROVED') {
        return list.filter((r) => !r.isPending && r.status === 'APPROVED');
      }

      return list;
    } catch (err) {
      console.error('[RegistrationRequestService] getRegistrationRequests error:', err);
      return [];
    }
  },

  /**
   * Approve pending employee registration (Activates user & employee account)
   */
  async approveRequest(requestId) {
    if (!db) throw new Error('Firestore not initialized');
    const docRef = doc(db, 'employees', requestId);
    await updateDoc(docRef, {
      status: 'approved',
      isApproved: true,
      verified: true,
      approvedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { success: true, id: requestId, status: 'APPROVED' };
  },

  /**
   * Reject pending employee registration
   */
  async rejectRequest(requestId, reason = '') {
    if (!db) throw new Error('Firestore not initialized');
    const docRef = doc(db, 'employees', requestId);
    await updateDoc(docRef, {
      status: 'rejected',
      isApproved: false,
      rejectionReason: reason || '',
      rejectedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { success: true, id: requestId, status: 'REJECTED' };
  },

  /**
   * Backward-compatible general update
   */
  async updateStatus(requestId, status, reason = '') {
    if (status === 'Approved' || status === 'approved') {
      return this.approveRequest(requestId);
    }
    return this.rejectRequest(requestId, reason);
  },
};

export default registrationRequestService;
