import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { db, auth } from '../firebase/firebaseConfig';

/**
 * OfficeTimingService - Corporate Working Hours and Special Schedules
 * Pure Firestore Client SDK Implementation
 * Parity with AdminOfficeTimingsActivity.java in Android App
 */
export const officeTimingService = {
  /**
   * Get regular and special office timings
   */
  async getOfficeTimings() {
    let regular = {
      startTime: '09:30',
      endTime: '18:30',
      graceMinutes: 15,
    };

    if (db) {
      try {
        const regSnap = await getDoc(doc(db, 'settings', 'officeTimings'));
        if (regSnap.exists()) {
          const data = regSnap.data();
          regular = {
            startTime: data.officeStartTime || '09:30',
            endTime: data.officeEndTime || '18:30',
            graceMinutes: data.gracePeriodMinutes !== undefined ? Number(data.gracePeriodMinutes) : 15,
          };
        }
      } catch (err) {
        console.warn('[OfficeTimingService] Error reading officeTimings:', err);
      }
    }

    const specialDays = [];
    if (db) {
      try {
        const spSnap = await getDocs(collection(db, 'specialOfficeTimings'));
        spSnap.forEach((d) => {
          const s = d.data();
          specialDays.push({
            id: d.id,
            date: s.specialDate || d.id,
            specialDate: s.specialDate || d.id,
            occasion: s.specialOccasion || s.occasion || '',
            specialOccasion: s.specialOccasion || s.occasion || '',
            startTime: s.officeStartTime || s.startTime || '09:30',
            endTime: s.officeEndTime || s.endTime || '18:30',
            graceMinutes: s.gracePeriodMinutes !== undefined ? Number(s.gracePeriodMinutes) : 15,
          });
        });
      } catch (err) {
        console.warn('[OfficeTimingService] Error reading specialOfficeTimings:', err);
      }
    }

    return {
      regular,
      specialDays,
    };
  },

  /**
   * Save regular or special-day office timings
   */
  async saveOfficeTimings(data) {
    if (!db) throw new Error('Firestore not initialized');
    const user = auth.currentUser;
    const uid = user ? user.uid : 'admin';

    const isSpecial = data.timingType === 'SPECIAL';

    if (isSpecial) {
      const targetDate = data.specialDate;
      if (!targetDate) throw new Error('Date is required for special office timings.');
      const docRef = doc(db, 'specialOfficeTimings', targetDate);

      const payload = {
        officeStartTime: data.startTime || '09:30',
        officeEndTime: data.endTime || '18:30',
        gracePeriodMinutes: Number(data.graceMinutes ?? 15),
        specialDate: targetDate,
        specialOccasion: data.specialOccasion || '',
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      };

      await setDoc(docRef, payload, { merge: true });
      return { success: true, ...payload };
    } else {
      const docRef = doc(db, 'settings', 'officeTimings');
      const payload = {
        officeStartTime: data.startTime || '09:30',
        officeEndTime: data.endTime || '18:30',
        gracePeriodMinutes: Number(data.graceMinutes ?? 15),
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      };

      await setDoc(docRef, payload, { merge: true });
      return { success: true, ...payload };
    }
  },

  /**
   * Delete a special timing document
   */
  async deleteSpecialTiming(timingId) {
    if (!db) throw new Error('Firestore not initialized');
    await deleteDoc(doc(db, 'specialOfficeTimings', timingId));
    return { success: true, id: timingId };
  },
};

export default officeTimingService;
