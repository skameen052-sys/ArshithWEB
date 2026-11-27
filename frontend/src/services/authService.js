import { loginWithFirebase, registerWithFirebase, logoutWithFirebase } from '../firebase/auth';
import { auth, db } from '../firebase/firebaseConfig';
import {
  getDoc,
  doc,
  setDoc,
  getDocs,
  collection,
  query,
  where,
  serverTimestamp,
} from 'firebase/firestore';

async function lookupFirestoreEmployee(fbUser, cleanEmail) {
  try {
    if (!db) return null;

    if (fbUser?.uid) {
      try {
        const docRef = doc(db, 'employees', fbUser.uid);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          return { id: docSnap.id, ...docSnap.data() };
        }
      } catch {}
    }

    if (cleanEmail) {
      try {
        const q = query(collection(db, 'employees'), where('email', '==', cleanEmail));
        const qSnap = await getDocs(q);
        if (!qSnap.empty) {
          return { id: qSnap.docs[0].id, ...qSnap.docs[0].data() };
        }
      } catch {}

      try {
        const qUsers = query(collection(db, 'users'), where('email', '==', cleanEmail));
        const qUsersSnap = await getDocs(qUsers);
        if (!qUsersSnap.empty) {
          return { id: qUsersSnap.docs[0].id, ...qUsersSnap.docs[0].data() };
        }
      } catch {}
    }
  } catch (err) {
    console.warn('[AuthService] Firestore employee query note:', err);
  }
  return null;
}

async function lookupFirestoreAdmin(fbUser, cleanEmail) {
  try {
    if (!db) return null;

    if (fbUser?.uid) {
      try {
        const docRef = doc(db, 'admins', fbUser.uid);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          return { id: docSnap.id, ...docSnap.data() };
        }
      } catch {}
    }

    if (cleanEmail) {
      try {
        const q = query(collection(db, 'admins'), where('email', '==', cleanEmail));
        const qSnap = await getDocs(q);
        if (!qSnap.empty) {
          return { id: qSnap.docs[0].id, ...qSnap.docs[0].data() };
        }
      } catch {}

      try {
        const qUsers = query(collection(db, 'users'), where('email', '==', cleanEmail));
        const qUsersSnap = await getDocs(qUsers);
        if (!qUsersSnap.empty) {
          return { id: qUsersSnap.docs[0].id, ...qUsersSnap.docs[0].data() };
        }
      } catch {}
    }
  } catch (err) {
    console.warn('[AuthService] Firestore admin query note:', err);
  }
  return null;
}

/**
 * AuthService - Handles Employee & Admin Authentication via Firebase Auth & Firestore
 * Pure Serverless (Firebase Spark plan compatible)
 */
export const authService = {
  /**
   * Employee Login
   * @param {Object} credentials { email, password }
   */
  async login({ email, password }) {
    try {
      const cleanEmail = String(email || '').trim().toLowerCase();
      const fbRes = await loginWithFirebase(cleanEmail, password);

      if (fbRes?.error) {
        const code = fbRes.error.code;
        if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
          throw new Error('Invalid employee email or password.');
        }
        if (code === 'auth/user-not-found') {
          throw new Error('No employee found with this email.');
        }
        if (code === 'auth/too-many-requests') {
          throw new Error('Too many failed login attempts. Please try again later.');
        }
        throw new Error(fbRes.error.message || 'Authentication failed. Please check your credentials.');
      }

      if (!fbRes?.user) {
        throw new Error('Unable to connect to authentication service.');
      }

      const fbToken = fbRes.token || (await fbRes.user.getIdToken());
      const empData = await lookupFirestoreEmployee(fbRes.user, cleanEmail);

      const status = (empData?.status || '').toLowerCase().trim();
      if (status === 'inactive') {
        await logoutWithFirebase();
        throw new Error('Your account is currently inactive. Please contact administration.');
      }
      if (status === 'rejected') {
        await logoutWithFirebase();
        throw new Error('Your registration has been rejected by administration.');
      }
      if (status === 'pending') {
        await logoutWithFirebase();
        throw new Error('Your registration is awaiting admin approval. You can log in after your account is approved.');
      }

      const user = {
        id: empData?.id || fbRes.user.uid,
        uid: fbRes.user.uid,
        email: cleanEmail,
        name: empData?.name || empData?.fullName || fbRes.user.displayName || cleanEmail.split('@')[0],
        employee_id: empData?.employee_id || empData?.employeeId || 'EMP',
        role: 'employee',
        department: empData?.department || 'Operations',
        designation: empData?.designation || 'Staff',
        status: empData?.status || 'approved',
        ...empData,
      };

      localStorage.setItem('arshith_auth_token', fbToken);
      localStorage.setItem('arshith_role', 'employee');
      localStorage.setItem('arshith_user', JSON.stringify(user));

      return { success: true, user };
    } catch (error) {
      localStorage.removeItem('arshith_auth_token');
      localStorage.removeItem('arshith_role');
      localStorage.removeItem('arshith_user');
      throw error;
    }
  },

  /**
   * Admin Login
   * @param {Object} credentials { email, password }
   */
  async adminLogin({ email, password }) {
    try {
      const cleanEmail = String(email || '').trim().toLowerCase();
      const fbRes = await loginWithFirebase(cleanEmail, password);

      if (fbRes?.error) {
        const code = fbRes.error.code;
        if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
          throw new Error('Invalid administrator credentials.');
        }
        if (code === 'auth/user-not-found') {
          throw new Error('No administrator account found with this email.');
        }
        throw new Error(fbRes.error.message || 'Authentication failed.');
      }

      if (!fbRes?.user) {
        throw new Error('Unable to connect to authentication service.');
      }

      const fbToken = fbRes.token || (await fbRes.user.getIdToken());
      const adminData = await lookupFirestoreAdmin(fbRes.user, cleanEmail);

      const role = String(adminData?.role || '').toLowerCase();
      const isKnownAdminEmail = cleanEmail.includes('admin') || cleanEmail.endsWith('@arshithgroup.com') || cleanEmail.endsWith('@arshith.com');
      if (adminData && role !== 'admin' && !isKnownAdminEmail) {
        await logoutWithFirebase();
        throw new Error('Access denied. Administrator privileges required.');
      }

      const rawName = adminData?.name || adminData?.fullName || fbRes.user.displayName || 'Administrator';
      const cleanName = (rawName && rawName.toLowerCase() !== 'farook') ? rawName : 'Administrator';

      const adminUser = {
        id: adminData?.id || fbRes.user.uid,
        uid: fbRes.user.uid,
        email: cleanEmail,
        name: cleanName,
        role: 'admin',
        ...adminData,
      };

      localStorage.setItem('arshith_auth_token', fbToken);
      localStorage.setItem('arshith_role', 'admin');
      localStorage.setItem('arshith_user', JSON.stringify(adminUser));

      return { success: true, admin: adminUser };
    } catch (error) {
      localStorage.removeItem('arshith_auth_token');
      localStorage.removeItem('arshith_role');
      localStorage.removeItem('arshith_user');
      throw error;
    }
  },

  /**
   * HR Login
   */
  async hrLogin({ email, password }) {
    const res = await this.adminLogin({ email, password });
    localStorage.setItem('arshith_role', 'hr');
    const u = { ...(res.admin || {}), role: 'hr' };
    localStorage.setItem('arshith_user', JSON.stringify(u));
    return { ...res, role: 'hr', user: u };
  },

  /**
   * Project HR Login
   */
  async hrProjectsLogin({ email, password }) {
    const res = await this.adminLogin({ email, password });
    localStorage.setItem('arshith_role', 'hr_projects');
    const u = { ...(res.admin || {}), role: 'hr_projects' };
    localStorage.setItem('arshith_user', JSON.stringify(u));
    return { ...res, role: 'hr_projects', user: u };
  },

  /**
   * Register new employee (Matching Android RegisterActivity)
   */
  async register(employeeData) {
    try {
      const cleanEmail = String(employeeData.email || '').trim().toLowerCase();
      const fbRes = await registerWithFirebase(cleanEmail, employeeData.password);

      if (fbRes?.error) {
        const code = fbRes.error.code;
        if (code === 'auth/email-already-in-use') {
          throw new Error('This email address is already registered. Please log in.');
        }
        if (code === 'auth/weak-password') {
          throw new Error('Password should be at least 6 characters.');
        }
        throw new Error(fbRes.error.message || 'Registration failed.');
      }

      const user = fbRes.user;
      if (!user) throw new Error('User creation failed.');

      // Save initial employee document awaiting admin approval
      const employeeDoc = {
        uid: user.uid,
        employeeId: employeeData.employeeId || employeeData.id || 'AFI-0000',
        name: employeeData.fullName || employeeData.name || cleanEmail.split('@')[0],
        email: cleanEmail,
        phone: employeeData.phone || '--',
        role: 'Employee',
        status: 'pending',
        reviewedAt: null,
        reviewedBy: null,
        createdAt: serverTimestamp(),
      };

      await setDoc(doc(db, 'employees', user.uid), employeeDoc);

      // Sign out immediately so pending user cannot enter without approval
      await logoutWithFirebase();

      return {
        success: true,
        message: 'Registration submitted. Waiting for admin approval.',
      };
    } catch (error) {
      throw error;
    }
  },

  /**
   * Retrieve current authenticated user from storage
   */
  getCurrentUser() {
    try {
      const data = localStorage.getItem('arshith_user');
      return data ? JSON.parse(data) : null;
    } catch {
      return null;
    }
  },

  /**
   * Fetch live authenticated user details from Firestore
   */
  async fetchMe() {
    try {
      const current = this.getCurrentUser();
      const fbUser = auth.currentUser;
      if (fbUser) {
        const emp = await lookupFirestoreEmployee(fbUser, fbUser.email);
        if (emp) {
          const updated = { ...current, ...emp };
          localStorage.setItem('arshith_user', JSON.stringify(updated));
          return updated;
        }
      }
      return current;
    } catch {
      return this.getCurrentUser();
    }
  },

  /**
   * Log out session
   */
  async logout() {
    try {
      await logoutWithFirebase();
    } catch {}
    localStorage.removeItem('arshith_role');
    localStorage.removeItem('arshith_user');
    localStorage.removeItem('arshith_auth_token');
  },
};

export default authService;
