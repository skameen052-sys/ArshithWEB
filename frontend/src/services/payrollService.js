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

export const payrollService = {
  getRuns: async () => {
    if (!db) return [];
    try {
      const snap = await getDocs(collection(db, 'payrollRuns'));
      const list = [];
      snap.forEach((d) => list.push({ id: d.id, ...d.data() }));
      return list;
    } catch {
      return [];
    }
  },

  getRunDetails: async (runId) => {
    if (!db) return null;
    try {
      const snap = await getDoc(doc(db, 'payrollRuns', runId));
      return snap.exists() ? { id: snap.id, ...snap.data() } : null;
    } catch {
      return null;
    }
  },

  calculate: async (payload) => {
    if (!db) return { success: true, ...payload };
    const colRef = collection(db, 'payrollRuns');
    const newDoc = doc(colRef);
    const data = {
      id: newDoc.id,
      month: payload.month || new Date().toLocaleString('en-US', { month: 'long' }),
      year: payload.year || new Date().getFullYear(),
      status: 'Draft',
      totalGross: payload.totalGross || 0,
      totalNet: payload.totalNet || 0,
      employeeCount: payload.employeeCount || 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(newDoc, data);
    return data;
  },

  reviewRun: async (runId, notes = '') => {
    if (!db) return { success: true };
    await updateDoc(doc(db, 'payrollRuns', runId), {
      status: 'Reviewed',
      reviewNotes: notes,
      reviewedAt: serverTimestamp(),
    });
    return { success: true, id: runId };
  },

  approveRun: async (runId, notes = '') => {
    if (!db) return { success: true };
    await updateDoc(doc(db, 'payrollRuns', runId), {
      status: 'Approved',
      approvalNotes: notes,
      approvedAt: serverTimestamp(),
    });
    return { success: true, id: runId };
  },

  finalizeRun: async (runId, notes = '') => {
    if (!db) return { success: true };
    await updateDoc(doc(db, 'payrollRuns', runId), {
      status: 'Finalized',
      finalizeNotes: notes,
      finalizedAt: serverTimestamp(),
    });
    return { success: true, id: runId };
  },

  getExceptions: async () => {
    return [];
  },

  deleteRun: async (runId) => {
    if (!db) return { success: true };
    await deleteDoc(doc(db, 'payrollRuns', runId));
    return { success: true, id: runId };
  },

  // Salary Structures
  getSalaryStructures: async () => {
    if (!db) return [];
    try {
      const snap = await getDocs(collection(db, 'salaryStructures'));
      const list = [];
      snap.forEach((d) => list.push({ id: d.id, ...d.data() }));
      return list;
    } catch {
      return [];
    }
  },

  getEmployeeSalaryStructure: async (employeeId) => {
    if (!db) return null;
    try {
      const snap = await getDoc(doc(db, 'salaryStructures', employeeId));
      return snap.exists() ? { id: snap.id, ...snap.data() } : null;
    } catch {
      return null;
    }
  },

  saveSalaryStructure: async (payload) => {
    if (!db) return { success: true, ...payload };
    const empId = payload.employeeId || payload.id;
    const docRef = doc(db, 'salaryStructures', empId);
    const data = {
      ...payload,
      updatedAt: serverTimestamp(),
    };
    await setDoc(docRef, data, { merge: true });
    return { success: true, id: empId, ...data };
  },

  getSalaryHistory: async () => {
    return [];
  },
};

export default payrollService;
