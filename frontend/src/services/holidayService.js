import {
  collection,
  doc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '../firebase/firebaseConfig';

/**
 * HolidayService - Company Holidays Management
 * Pure Firestore Client SDK Implementation
 * Parity with Android App (holidays collection)
 */
export const holidayService = {
  /**
   * Fetch company holidays
   */
  async getHolidays() {
    if (!db) return [];
    try {
      const snap = await getDocs(collection(db, 'holidays'));
      const list = [];
      snap.forEach((d) => {
        const data = d.data();
        list.push({
          id: d.id,
          name: data.name || data.holidayName || '',
          holidayName: data.name || data.holidayName || '',
          date: data.date || '',
          description: data.description || '',
          type: data.type || 'Company Holiday',
          ...data,
        });
      });
      list.sort((a, b) => (a.date || '').localeCompare(b.date || ''));
      return list;
    } catch (err) {
      console.error('[HolidayService] getHolidays error:', err);
      return [];
    }
  },

  /**
   * Add a new holiday (Admin only)
   */
  async addHoliday(payload) {
    if (!db) throw new Error('Firestore not initialized');
    const colRef = collection(db, 'holidays');
    const docId = payload.date || String(Date.now());
    const docRef = doc(colRef, docId);

    const data = {
      id: docId,
      name: payload.name,
      holidayName: payload.name,
      date: payload.date,
      description: payload.description || 'Company observed holiday.',
      type: payload.type || 'National Holiday',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(docRef, data);
    return data;
  },

  /**
   * Update holiday (Admin only)
   */
  async updateHoliday(holidayId, payload) {
    if (!db) throw new Error('Firestore not initialized');
    const docRef = doc(db, 'holidays', holidayId);
    const updateData = {
      ...payload,
      updatedAt: serverTimestamp(),
    };
    await updateDoc(docRef, updateData);
    return { success: true, id: holidayId, ...updateData };
  },

  /**
   * Delete holiday (Admin only)
   */
  async deleteHoliday(holidayId) {
    if (!db) throw new Error('Firestore not initialized');
    await deleteDoc(doc(db, 'holidays', holidayId));
    return { success: true, id: holidayId };
  },
};

export default holidayService;
