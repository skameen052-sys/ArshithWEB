import {
  collection,
  doc,
  getDocs,
  setDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '../firebase/firebaseConfig';

const DEFAULT_DEPARTMENTS = [
  { id: 'dept-1', name: 'Engineering', code: 'ENG' },
  { id: 'dept-2', name: 'Operations', code: 'OPS' },
  { id: 'dept-3', name: 'Human Resources', code: 'HR' },
  { id: 'dept-4', name: 'Marketing & Sales', code: 'MKT' },
  { id: 'dept-5', name: 'Finance', code: 'FIN' },
];

const DEFAULT_DESIGNATIONS = [
  { id: 'desig-1', title: 'Software Engineer', department: 'Engineering' },
  { id: 'desig-2', title: 'Operations Specialist', department: 'Operations' },
  { id: 'desig-3', title: 'HR Generalist', department: 'Human Resources' },
  { id: 'desig-4', title: 'Marketing Associate', department: 'Marketing & Sales' },
];

export const departmentService = {
  getDepartments: async () => {
    if (!db) return DEFAULT_DEPARTMENTS;
    try {
      const snap = await getDocs(collection(db, 'departments'));
      if (snap.empty) return DEFAULT_DEPARTMENTS;
      const list = [];
      snap.forEach((d) => list.push({ id: d.id, ...d.data() }));
      return list;
    } catch {
      return DEFAULT_DEPARTMENTS;
    }
  },

  createDepartment: async (payload) => {
    if (!db) return { id: `dept-${Date.now()}`, ...payload };
    const colRef = collection(db, 'departments');
    const newDoc = doc(colRef);
    const data = {
      id: newDoc.id,
      ...payload,
      createdAt: serverTimestamp(),
    };
    await setDoc(newDoc, data);
    return data;
  },

  getDesignations: async (department = null) => {
    if (!db) {
      if (department) return DEFAULT_DESIGNATIONS.filter((d) => d.department === department);
      return DEFAULT_DESIGNATIONS;
    }
    try {
      const snap = await getDocs(collection(db, 'designations'));
      if (snap.empty) {
        if (department) return DEFAULT_DESIGNATIONS.filter((d) => d.department === department);
        return DEFAULT_DESIGNATIONS;
      }
      const list = [];
      snap.forEach((d) => list.push({ id: d.id, ...d.data() }));
      if (department) return list.filter((d) => d.department === department);
      return list;
    } catch {
      return DEFAULT_DESIGNATIONS;
    }
  },

  createDesignation: async (payload) => {
    if (!db) return { id: `desig-${Date.now()}`, ...payload };
    const colRef = collection(db, 'designations');
    const newDoc = doc(colRef);
    const data = {
      id: newDoc.id,
      ...payload,
      createdAt: serverTimestamp(),
    };
    await setDoc(newDoc, data);
    return data;
  },
};

export default departmentService;
