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
 * AnnouncementService - Broadcast Notices
 * Pure Firestore Client SDK Implementation
 * Parity with Android App (announcements collection)
 */
export const announcementService = {
  /**
   * Fetch company announcements
   */
  async getAnnouncements() {
    if (!db) return [];
    try {
      const snap = await getDocs(collection(db, 'announcements'));
      const list = [];
      snap.forEach((d) => {
        const data = d.data();
        list.push({
          id: d.id,
          title: data.title || '',
          message: data.message || '',
          author: data.author || 'Admin Office',
          priority: data.priority || 'Normal',
          announcementType: data.announcementType || 'General',
          recipientType: data.recipientType || 'All Employees',
          recipients: data.recipients || [],
          createdAt: data.createdAt || null,
          ...data,
        });
      });
      list.sort((a, b) => {
        const ta = a.createdAt?.seconds || 0;
        const tb = b.createdAt?.seconds || 0;
        return tb - ta;
      });
      return list;
    } catch (err) {
      console.error('[AnnouncementService] getAnnouncements error:', err);
      return [];
    }
  },

  /**
   * Publish new announcement (Admin only)
   */
  async createAnnouncement(payload) {
    if (!db) throw new Error('Firestore not initialized');
    const colRef = collection(db, 'announcements');
    const newDoc = doc(colRef);

    const data = {
      id: newDoc.id,
      title: payload.title,
      message: payload.message,
      author: payload.author || 'Admin Office',
      priority: payload.priority || 'Normal',
      announcementType: payload.announcementType || 'General',
      recipientType: payload.recipientType || 'All Employees',
      recipients: payload.recipients || [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(newDoc, data);
    return data;
  },

  /**
   * Update announcement (Admin only)
   */
  async updateAnnouncement(announcementId, payload) {
    if (!db) throw new Error('Firestore not initialized');
    const docRef = doc(db, 'announcements', announcementId);
    const updateData = {
      ...payload,
      updatedAt: serverTimestamp(),
    };
    await updateDoc(docRef, updateData);
    return { success: true, id: announcementId, ...updateData };
  },

  /**
   * Delete announcement (Admin only)
   */
  async deleteAnnouncement(announcementId) {
    if (!db) throw new Error('Firestore not initialized');
    await deleteDoc(doc(db, 'announcements', announcementId));
    return { success: true, id: announcementId };
  },
};

export default announcementService;
