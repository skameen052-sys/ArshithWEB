import {
  collection,
  doc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { db, auth } from '../firebase/firebaseConfig';

/**
 * MeetingService - Video & Team Meetings
 * Pure Firestore Client SDK Implementation
 * Parity with Android App (meetings collection)
 */
export const meetingService = {
  /**
   * Fetch meetings with optional search and status filter
   */
  async getMeetings(params = {}) {
    if (!db) return [];
    try {
      const snap = await getDocs(collection(db, 'meetings'));
      const list = [];
      snap.forEach((d) => {
        const data = d.data();
        list.push({
          id: d.id,
          title: data.title || 'Team Meeting',
          date: data.date || '',
          time: data.time || '10:00 AM',
          startTime: data.startTime || '',
          endTime: data.endTime || '',
          duration: data.duration || '30 mins',
          organizer: data.organizer || 'Host',
          organizerId: data.organizerId || '',
          platform: data.platform || 'Google Meet',
          link: data.link || 'https://meet.google.com/new',
          attendees: data.attendees || 0,
          description: data.description || '',
          recipientType: data.recipientType || 'All Employees',
          recipients: data.recipients || [],
          status: data.status || 'Scheduled',
          createdAt: data.createdAt || null,
          ...data,
        });
      });
      list.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      return list;
    } catch (err) {
      console.error('[MeetingService] getMeetings error:', err);
      return [];
    }
  },

  /**
   * Schedule new meeting
   */
  async createMeeting(payload) {
    if (!db) throw new Error('Firestore not initialized');
    const user = auth.currentUser;
    const colRef = collection(db, 'meetings');
    const newDoc = doc(colRef);

    const data = {
      id: newDoc.id,
      title: payload.title,
      date: payload.date || new Date().toISOString().split('T')[0],
      time: payload.time || '10:00 AM - 11:00 AM',
      startTime: payload.startTime || '',
      endTime: payload.endTime || '',
      duration: payload.duration || '30 mins',
      organizer: payload.organizer || user?.displayName || 'Host',
      organizerId: payload.organizerId || user?.uid || '',
      platform: payload.platform || 'Google Meet',
      link: payload.link || 'https://meet.google.com/new',
      attendees: payload.attendees || 0,
      description: payload.description || 'General discussion.',
      recipientType: payload.recipientType || 'All Employees',
      recipients: payload.recipients || [],
      status: 'Scheduled',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(newDoc, data);
    return data;
  },

  /**
   * Update existing meeting
   */
  async updateMeeting(meetingId, payload) {
    if (!db) throw new Error('Firestore not initialized');
    const docRef = doc(db, 'meetings', meetingId);
    const updateData = {
      ...payload,
      updatedAt: serverTimestamp(),
    };
    await updateDoc(docRef, updateData);
    return { success: true, id: meetingId, ...updateData };
  },

  /**
   * Cancel and delete meeting
   */
  async deleteMeeting(meetingId) {
    if (!db) throw new Error('Firestore not initialized');
    await deleteDoc(doc(db, 'meetings', meetingId));
    return { success: true, id: meetingId };
  },
};

export default meetingService;
