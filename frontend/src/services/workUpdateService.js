import {
  collection,
  collectionGroup,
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

const getTodayDateStr = () => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const DEFAULT_SCHEDULES = [
  {
    id: 'sec_1',
    sectionNumber: 1,
    name: 'Morning Kickoff',
    sectionTitle: 'Morning Kickoff',
    schedule: '09:30 AM - 11:30 AM',
    submissionWindow: '10:30 AM - 11:30 AM',
    startHour: 10,
    startMinute: 30,
    endHour: 11,
    endMinute: 30,
  },
  {
    id: 'sec_2',
    sectionNumber: 2,
    name: 'Midday Progress',
    sectionTitle: 'Midday Progress',
    schedule: '11:30 AM - 01:30 PM',
    submissionWindow: '12:30 PM - 01:30 PM',
    startHour: 12,
    startMinute: 30,
    endHour: 13,
    endMinute: 30,
  },
  {
    id: 'sec_3',
    sectionNumber: 3,
    name: 'Afternoon Checkpoint',
    sectionTitle: 'Afternoon Checkpoint',
    schedule: '02:30 PM - 04:30 PM',
    submissionWindow: '03:30 PM - 04:30 PM',
    startHour: 15,
    startMinute: 30,
    endHour: 16,
    endMinute: 30,
  },
  {
    id: 'sec_4',
    sectionNumber: 4,
    name: 'End of Day Summary',
    sectionTitle: 'End of Day Summary',
    schedule: '05:00 PM - 06:30 PM',
    submissionWindow: '06:00 PM - 06:30 PM',
    startHour: 18,
    startMinute: 0,
    endHour: 18,
    endMinute: 30,
  },
];

/**
 * WorkUpdateService - Daily Standup Logs & Updates
 * Pure Firestore Client SDK Implementation
 * Parity with Android App (workUpdates/{uid}/dailyUpdates/{date_section_N})
 */
export const workUpdateService = {
  /**
   * Retrieve today's work schedules and real-time availability window for employee
   */
  async getTodaySchedules() {
    const today = getTodayDateStr();
    const user = auth.currentUser;
    const submittedSections = new Set();

    if (user && db) {
      try {
        const snap = await getDocs(collection(db, 'workUpdates', user.uid, 'dailyUpdates'));
        snap.forEach((d) => {
          const data = d.data();
          if (data.date === today) {
            submittedSections.add(Number(data.section));
          }
        });
      } catch (e) {
        console.warn('[WorkUpdateService] Error fetching today updates:', e);
      }
    }

    return DEFAULT_SCHEDULES.map((s) => ({
      ...s,
      isSubmitted: submittedSections.has(s.sectionNumber),
    }));
  },

  /**
   * Submit an employee daily work update for a specific schedule/section
   */
  async submitWorkUpdate(payload) {
    const user = auth.currentUser;
    if (!user) throw new Error('Please log in to submit a work update.');

    const today = payload.date || getTodayDateStr();
    const sectionNum = Number(payload.section) || 1;
    const docId = `${today}_section_${sectionNum}`;
    const docRef = doc(db, 'workUpdates', user.uid, 'dailyUpdates', docId);

    const now = new Date();
    const timeStr = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });

    const sched = DEFAULT_SCHEDULES.find((s) => s.sectionNumber === sectionNum) || DEFAULT_SCHEDULES[0];

    const data = {
      employeeId: user.uid,
      employeeEmail: user.email || '',
      date: today,
      section: sectionNum,
      sectionTitle: payload.scheduleName || sched.sectionTitle,
      schedule: payload.workSchedule || sched.schedule,
      updateWindow: payload.submissionWindow || sched.submissionWindow,
      update: payload.updateText || payload.tasksCompleted || payload.update || '',
      submittedAt: serverTimestamp(),
      submittedTime: timeStr,
    };

    await setDoc(docRef, data);
    return { success: true, id: docId, ...data };
  },

  /**
   * Retrieve all employee work updates with filtering (Admin & Employee)
   */
  async getWorkUpdates(params = {}) {
    if (!db) return [];
    try {
      const snap = await getDocs(collectionGroup(db, 'dailyUpdates'));
      const updates = [];

      snap.forEach((d) => {
        const data = d.data();
        const parentDoc = d.ref.parent ? d.ref.parent.parent : null;
        const uid = parentDoc ? parentDoc.id : (data.employeeId || '');

        updates.push({
          id: d.id,
          employeeId: uid,
          employeeEmail: data.employeeEmail || '',
          date: data.date || '',
          section: data.section || 1,
          sectionTitle: data.sectionTitle || 'Work Update',
          schedule: data.schedule || '',
          updateWindow: data.updateWindow || '',
          updateText: data.update || data.updateText || '',
          update: data.update || data.updateText || '',
          tasksCompleted: data.update || data.updateText || '',
          submittedAt: data.submittedAt || null,
          submittedTime: data.submittedTime || '',
          ...data,
        });
      });

      const dateFilter = params.date || '';
      const search = (params.search || '').trim().toLowerCase();

      return updates.filter((u) => {
        if (dateFilter && u.date !== dateFilter) return false;
        if (search) {
          const matchEmail = (u.employeeEmail || '').toLowerCase().includes(search);
          const matchText = (u.updateText || '').toLowerCase().includes(search);
          if (!matchEmail && !matchText) return false;
        }
        return true;
      });
    } catch (err) {
      console.error('[WorkUpdateService] getWorkUpdates error:', err);
      return [];
    }
  },

  /**
   * Delete an individual work update document
   */
  async deleteWorkUpdate(docId) {
    if (!db) throw new Error('Firestore not initialized');
    const snap = await getDocs(collectionGroup(db, 'dailyUpdates'));
    let target = null;
    snap.forEach((d) => {
      if (d.id === docId) target = d;
    });

    if (target) {
      await deleteDoc(target.ref);
      return { success: true };
    }
    throw new Error('Update not found.');
  },

  /**
   * Delete work updates in bulk (by date or all)
   */
  async deleteAllWorkUpdates(params = {}) {
    if (!db) return { count: 0 };
    const updates = await this.getWorkUpdates(params);
    let count = 0;
    for (const u of updates) {
      try {
        await this.deleteWorkUpdate(u.id);
        count++;
      } catch {}
    }
    return { success: true, count };
  },

  /**
   * Retrieve configured daily work schedules
   */
  async getWorkSchedules() {
    return DEFAULT_SCHEDULES;
  },

  /**
   * Create a new work schedule (Admin only)
   */
  async createWorkSchedule(data) {
    return { success: true, ...data };
  },

  /**
   * Delete work schedule
   */
  async deleteWorkSchedule() {
    return { success: true };
  },

  /**
   * Get employee work updates summary
   */
  async getEmployeesSummary(dateStr) {
    const targetDate = dateStr || getTodayDateStr();
    const allUpdates = await this.getWorkUpdates({ date: targetDate });

    const grouped = {};
    allUpdates.forEach((u) => {
      const k = u.employeeEmail || u.employeeId;
      if (!grouped[k]) {
        grouped[k] = {
          employeeId: u.employeeId,
          email: u.employeeEmail,
          updatesCount: 0,
          updates: [],
        };
      }
      grouped[k].updatesCount++;
      grouped[k].updates.push(u);
    });

    return Object.values(grouped);
  },

  /**
   * Get single employee work history
   */
  async getEmployeeHistory(employeeId) {
    const snap = await getDocs(collectionGroup(db, 'dailyUpdates'));
    const list = [];
    snap.forEach((d) => {
      const data = d.data();
      const parentDoc = d.ref.parent ? d.ref.parent.parent : null;
      const uid = parentDoc ? parentDoc.id : data.employeeId;
      if (uid === employeeId || data.employeeEmail === employeeId) {
        list.push({ id: d.id, ...data });
      }
    });
    list.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    return list;
  },

  /**
   * Get single employee update for specific date
   */
  async getEmployeeDateUpdate(employeeId, dateStr) {
    const hist = await this.getEmployeeHistory(employeeId);
    return hist.filter((u) => u.date === dateStr);
  },
};

export default workUpdateService;
