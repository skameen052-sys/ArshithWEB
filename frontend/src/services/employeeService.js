import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  serverTimestamp,
} from 'firebase/firestore';
import { db, auth } from '../firebase/firebaseConfig';

/**
 * EmployeeService - Directory & Profile
 * Pure Firestore Client SDK Implementation
 */
export const employeeService = {
  /**
   * Fetch registered employees from Firestore
   */
  async getEmployees(params = {}) {
    if (!db) return [];
    try {
      const colRef = collection(db, 'employees');
      const snapshot = await getDocs(colRef);
      const employees = [];

      snapshot.forEach((d) => {
        const data = d.data();
        employees.push({
          id: d.id,
          employeeId: data.employeeId || data.employee_id || d.id,
          name: data.name || data.fullName || data.full_name || 'Employee',
          fullName: data.name || data.fullName || data.full_name || 'Employee',
          email: data.email || '',
          department: data.department || 'Operations',
          designation: data.designation || data.role || 'Staff',
          role: data.role || 'employee',
          status: data.status || 'Active',
          workMode: data.workMode || data.work_mode || 'WFO',
          joiningDate: data.joiningDate || data.joining_date || '',
          phone: data.phone || data.mobile || '',
          ...data,
        });
      });

      // Filter by search / department / status if supplied
      const search = (params.search || '').trim().toLowerCase();
      const dept = (params.department || '').trim().toLowerCase();
      const status = (params.status || '').trim().toLowerCase();

      return employees.filter((emp) => {
        if (search) {
          const matchName = String(emp.name).toLowerCase().includes(search);
          const matchEmail = String(emp.email).toLowerCase().includes(search);
          const matchId = String(emp.employeeId).toLowerCase().includes(search);
          if (!matchName && !matchEmail && !matchId) return false;
        }
        if (dept && dept !== 'all' && String(emp.department).toLowerCase() !== dept) {
          return false;
        }
        if (status && status !== 'all' && String(emp.status).toLowerCase() !== status) {
          return false;
        }
        return true;
      });
    } catch (err) {
      console.error('[EmployeeService] getEmployees error:', err);
      return [];
    }
  },

  /**
   * Add new employee record (Admin only)
   */
  async addEmployee(employeeData) {
    if (!db) throw new Error('Firestore not initialized');
    const docId = employeeData.uid || employeeData.employeeId || employeeData.id || String(Date.now());
    const docRef = doc(db, 'employees', docId);

    const payload = {
      ...employeeData,
      employeeId: employeeData.employeeId || docId,
      status: employeeData.status || 'Active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(docRef, payload, { merge: true });
    return { id: docId, ...payload };
  },

  /**
   * Update employee record
   */
  async updateEmployee(employeeId, data) {
    if (!db) throw new Error('Firestore not initialized');
    // First try finding doc by ID
    let docRef = doc(db, 'employees', employeeId);
    let snap = await getDoc(docRef);

    if (!snap.exists()) {
      // Find by employeeId field
      const q = query(collection(db, 'employees'), where('employeeId', '==', employeeId));
      const res = await getDocs(q);
      if (!res.empty) {
        docRef = res.docs[0].ref;
      }
    }

    const payload = {
      ...data,
      updatedAt: serverTimestamp(),
    };

    await updateDoc(docRef, payload);
    return { id: docRef.id, ...payload };
  },

  /**
   * Delete an employee (Admin only)
   */
  async deleteEmployee(employeeId) {
    if (!db) throw new Error('Firestore not initialized');
    const docRef = doc(db, 'employees', employeeId);
    await deleteDoc(docRef);
    return { success: true };
  },

  /**
   * Fetch employee profile by ID or current logged-in employee profile
   */
  async getProfile(employeeId) {
    const user = auth.currentUser;
    const targetUid = (!employeeId || employeeId === 'me') ? user?.uid : employeeId;
    if (!targetUid || !db) return null;

    // Check employees collection
    const empDoc = await getDoc(doc(db, 'employees', targetUid));
    if (empDoc.exists()) {
      return { id: empDoc.id, ...empDoc.data() };
    }

    // Check users collection
    const userDoc = await getDoc(doc(db, 'users', targetUid));
    if (userDoc.exists()) {
      return { id: userDoc.id, ...userDoc.data() };
    }

    // Check admins collection
    const adminDoc = await getDoc(doc(db, 'admins', targetUid));
    if (adminDoc.exists()) {
      return { id: adminDoc.id, ...adminDoc.data() };
    }

    return null;
  },

  /**
   * Update current employee profile
   */
  async updateMyProfile(data) {
    const user = auth.currentUser;
    if (!user) throw new Error('Not authenticated');
    return this.updateEmployee(user.uid, data);
  },
};

export const getStoredEmployees = async () => {
  try {
    return await employeeService.getEmployees();
  } catch {
    return [];
  }
};

export const saveStoredEmployee = async (employee) => {
  return await employeeService.addEmployee(employee);
};

export default employeeService;
