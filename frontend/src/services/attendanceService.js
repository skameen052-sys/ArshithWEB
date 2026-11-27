import {
  collection,
  collectionGroup,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  query,
  where,
  orderBy,
  serverTimestamp,
  onSnapshot,
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { db, storage, auth } from '../firebase/firebaseConfig';

/**
 * Client-side Canvas Image Compression Helper
 * Compresses photo in browser to < 100 KB (max 640px, JPEG quality 0.6)
 */
export async function compressPhoto(fileOrBlob, maxWidth = 640, maxHeight = 640, quality = 0.6) {
  if (!fileOrBlob) return null;
  return new Promise((resolve) => {
    try {
      const img = new Image();
      const reader = new FileReader();
      reader.onload = (e) => {
        img.onload = () => {
          let width = img.width;
          let height = img.height;
          if (width > height) {
            if (width > maxWidth) {
              height = Math.round((height * maxWidth) / width);
              width = maxWidth;
            }
          } else {
            if (height > maxHeight) {
              width = Math.round((width * maxHeight) / height);
              height = maxHeight;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);
          canvas.toBlob((blob) => {
            resolve(blob || fileOrBlob);
          }, 'image/jpeg', quality);
        };
        img.onerror = () => resolve(fileOrBlob);
        img.src = e.target.result;
      };
      reader.onerror = () => resolve(fileOrBlob);
      reader.readAsDataURL(fileOrBlob);
    } catch {
      resolve(fileOrBlob);
    }
  });
}

/**
 * Convert Blob to Base64 String (Storage fallback)
 */
export function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

const getTodayDateStr = () => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const formatTimeFromTimestamp = (val) => {
  if (!val) return '--';
  if (typeof val === 'string') {
    if (val.includes('T') || val.endsWith('Z')) {
      const d = new Date(val);
      if (!isNaN(d.getTime())) {
        return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
      }
    }
    return val;
  }
  if (val && typeof val.toDate === 'function') {
    return val.toDate().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
  }
  if (val.seconds || val._seconds) {
    const s = val.seconds ?? val._seconds;
    return new Date(s * 1000).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
  }
  if (val instanceof Date) {
    return val.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
  }
  return '--';
};

const calculateDuration = (checkInVal, checkOutVal) => {
  if (!checkInVal || !checkOutVal) return '--';
  const getMs = (v) => {
    if (!v) return null;
    if (typeof v.toDate === 'function') return v.toDate().getTime();
    if (v.seconds || v._seconds) return (v.seconds ?? v._seconds) * 1000;
    if (v instanceof Date) return v.getTime();
    if (typeof v === 'string') {
      const d = new Date(v);
      return !isNaN(d.getTime()) ? d.getTime() : null;
    }
    return null;
  };

  const startMs = getMs(checkInVal);
  const endMs = getMs(checkOutVal);
  if (!startMs || !endMs || endMs < startMs) return '--';
  const diffMinutes = Math.floor((endMs - startMs) / (1000 * 60));
  const hrs = Math.floor(diffMinutes / 60);
  const mins = diffMinutes % 60;
  return `${hrs.toString().padStart(2, '0')} hrs ${mins.toString().padStart(2, '0')} mins`;
};

/**
 * AttendanceService - Check-in, Check-out, and Attendance Reports
 * Pure Firebase JS SDK (Firestore + Storage + Auth)
 * Exact Parity with Android App
 */
export const attendanceService = {
  /**
   * Calculate distance between two coordinates in meters using Haversine formula
   */
  calculateHaversineDistance(lat1, lon1, lat2, lon2) {
    const R = 6371000;
    const toRad = (deg) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  },

  /**
   * Get office location and geofence parameters
   */
  async getOfficeLocation() {
    return {
      latitude: 12.9104417,
      longitude: 77.6442435,
      radiusMeters: 250,
      maxAccuracyMeters: 100,
      timezone: 'Asia/Kolkata',
    };
  },

  /**
   * Pre-validate GPS coordinates and work mode
   */
  async validateLocation({ latitude, longitude, accuracy, workMode }) {
    if ((workMode || '').toUpperCase() === 'WFO') {
      const office = await this.getOfficeLocation();
      if (latitude !== undefined && longitude !== undefined && latitude !== null && longitude !== null) {
        const dist = this.calculateHaversineDistance(
          latitude,
          longitude,
          office.latitude,
          office.longitude
        );
        if (dist > office.radiusMeters) {
          throw new Error(`You are ${Math.round(dist)}m away from office. Work From Office requires being within ${office.radiusMeters}m.`);
        }
      }
    }
    return { valid: true };
  },

  /**
   * Real-time subscription to today's attendance record
   * Keeps Web UI in instant sync with Android App
   */
  subscribeTodayStatus(uid, callback) {
    const today = getTodayDateStr();
    const effectiveUid = uid || auth.currentUser?.uid;
    if (!effectiveUid || !db) return () => {};

    const docRef = doc(db, 'attendance', effectiveUid, 'records', today);
    return onSnapshot(
      docRef,
      (docSnap) => {
        if (!docSnap.exists()) {
          callback({
            isCheckedIn: false,
            isCompleted: false,
            status: 'Not Checked In',
            checkInTime: '--',
            checkOutTime: '--',
            workingDuration: '--',
            workMode: 'WFO',
            isLate: false,
            lateReason: null,
            lateReasonStatus: 'NOT_REQUIRED',
            hasCheckInPhoto: false,
          });
          return;
        }

        const data = docSnap.data();
        const hasCheckOut = Boolean(data.checkOut);
        const inTime = formatTimeFromTimestamp(data.checkIn);
        const outTime = hasCheckOut ? formatTimeFromTimestamp(data.checkOut) : '--';
        const dur = hasCheckOut ? calculateDuration(data.checkIn, data.checkOut) : (data.duration || '--');
        const isLateVal = Boolean(data.lateLogin || data.isLate || (data.lateReason && String(data.lateReason).trim()));

        callback({
          id: docSnap.id,
          date: data.date || today,
          isCheckedIn: true,
          isCompleted: hasCheckOut,
          status: hasCheckOut ? 'Completed' : (isLateVal ? 'Late' : 'Present'),
          checkIn: inTime,
          checkInTime: inTime,
          checkInTimestamp: data.checkIn,
          checkOut: outTime,
          checkOutTime: outTime,
          checkOutTimestamp: data.checkOut,
          workingDuration: dur,
          duration: dur,
          workMode: data.workMode || 'WFO',
          isLate: isLateVal,
          lateReason: data.lateReason || null,
          lateReasonStatus: data.lateReason ? 'SUBMITTED' : (isLateVal ? 'PENDING' : 'NOT_REQUIRED'),
          lateReasonSubmittedAt: data.lateReasonSubmittedAt || null,
          hasCheckInPhoto: Boolean(data.photoCaptured || data.checkInPhotoUrl),
          checkInPhotoUrl: data.checkInPhotoUrl || null,
          checkInLatitude: data.checkInLatitude ?? null,
          checkInLongitude: data.checkInLongitude ?? null,
          checkInLocationAccuracy: data.checkInLocationAccuracy ?? null,
        });
      },
      (error) => {
        console.warn('[AttendanceService] onSnapshot error:', error);
      }
    );
  },

  /**
   * Get today's attendance status for current employee
   */
  async getTodayStatus() {
    const user = auth.currentUser;
    if (!user) {
      throw new Error('User not authenticated');
    }
    const today = getTodayDateStr();
    const docRef = doc(db, 'attendance', user.uid, 'records', today);
    const docSnap = await getDoc(docRef);

    if (!docSnap.exists()) {
      return {
        id: null,
        date: today,
        isCheckedIn: false,
        isCompleted: false,
        status: 'Not Checked In',
        checkInTime: '--',
        checkOutTime: '--',
        workingDuration: '--',
        workMode: 'WFO',
        isLate: false,
        lateReason: null,
        lateReasonStatus: 'NOT_REQUIRED',
        hasCheckInPhoto: false,
      };
    }

    const data = docSnap.data();
    const hasCheckOut = Boolean(data.checkOut);
    const inTime = formatTimeFromTimestamp(data.checkIn);
    const outTime = hasCheckOut ? formatTimeFromTimestamp(data.checkOut) : '--';
    const dur = hasCheckOut ? calculateDuration(data.checkIn, data.checkOut) : (data.duration || '--');
    const isLateVal = Boolean(data.lateLogin || data.isLate || (data.lateReason && String(data.lateReason).trim()));

    return {
      id: docSnap.id,
      date: data.date || today,
      isCheckedIn: true,
      isCompleted: hasCheckOut,
      status: hasCheckOut ? 'Completed' : (isLateVal ? 'Late' : 'Present'),
      checkIn: inTime,
      checkInTime: inTime,
      checkInTimestamp: data.checkIn,
      checkOut: outTime,
      checkOutTime: outTime,
      checkOutTimestamp: data.checkOut,
      workingDuration: dur,
      duration: dur,
      workMode: data.workMode || 'WFO',
      isLate: isLateVal,
      lateReason: data.lateReason || null,
      lateReasonStatus: data.lateReason ? 'SUBMITTED' : (isLateVal ? 'PENDING' : 'NOT_REQUIRED'),
      lateReasonSubmittedAt: data.lateReasonSubmittedAt || null,
      hasCheckInPhoto: Boolean(data.photoCaptured || data.checkInPhotoUrl),
      checkInPhotoUrl: data.checkInPhotoUrl || null,
      checkInLatitude: data.checkInLatitude ?? null,
      checkInLongitude: data.checkInLongitude ?? null,
      checkInLocationAccuracy: data.checkInLocationAccuracy ?? null,
    };
  },

  /**
   * Check in employee with photo compression, Firebase Storage upload, and Firestore record
   */
  async checkIn(payload = {}) {
    const user = auth.currentUser;
    if (!user) {
      throw new Error('Please log in to check in.');
    }

    const today = getTodayDateStr();
    const recordRef = doc(db, 'attendance', user.uid, 'records', today);
    const existingSnap = await getDoc(recordRef);
    if (existingSnap.exists()) {
      throw new Error('You have already checked in today.');
    }

    // Extract photo and metadata from payload or FormData
    let photo = null;
    let latitude = null;
    let longitude = null;
    let accuracy = null;
    let workMode = 'WFO';
    let lateReason = '';

    if (payload instanceof FormData) {
      photo = payload.get('photo');
      latitude = payload.get('latitude');
      longitude = payload.get('longitude');
      accuracy = payload.get('accuracy');
      workMode = payload.get('workMode') || 'WFO';
      lateReason = payload.get('lateReason') || '';
    } else {
      photo = payload.photo || payload.file || payload.photoBlob || payload.capturedBlob;
      latitude = payload.latitude;
      longitude = payload.longitude;
      accuracy = payload.accuracy;
      workMode = payload.workMode || 'WFO';
      lateReason = payload.lateReason || '';
    }

    // Calculate lateLogin based on office timings (default 09:30 + 15 min grace = 09:45)
    let isLate = false;
    try {
      const now = new Date();
      let startH = 9;
      let startM = 30;
      let graceM = 15;

      try {
        const timingsDoc = await getDoc(doc(db, 'settings', 'officeTimings'));
        if (timingsDoc.exists()) {
          const tData = timingsDoc.data();
          if (tData.officeStartTime) {
            const [h, m] = tData.officeStartTime.split(':').map(Number);
            startH = h;
            startM = m;
          }
          if (tData.gracePeriodMinutes !== undefined) {
            graceM = Number(tData.gracePeriodMinutes);
          }
        }
      } catch {}

      const cutoffMinutes = startH * 60 + startM + graceM;
      const currentMinutes = now.getHours() * 60 + now.getMinutes();
      if (currentMinutes > cutoffMinutes) {
        isLate = true;
      }
    } catch {}

    // Process photo: Compress and Upload to Storage
    let checkInPhotoUrl = '';
    let photoCaptured = false;

    if (photo) {
      try {
        // 1. Compress photo in browser to < 100 KB
        const compressedBlob = await compressPhoto(photo, 640, 640, 0.6);

        // 2. Try Firebase Storage upload: attendancePhotos/{uid}/{date}.jpg
        try {
          const storagePath = `attendancePhotos/${user.uid}/${today}.jpg`;
          const storageRef = ref(storage, storagePath);
          await uploadBytes(storageRef, compressedBlob, {
            contentType: 'image/jpeg',
          });
          checkInPhotoUrl = await getDownloadURL(storageRef);
          photoCaptured = true;
        } catch (storageErr) {
          console.warn('[AttendanceService] Storage upload failed, falling back to base64:', storageErr);
          // Fallback: base64 string
          checkInPhotoUrl = await blobToBase64(compressedBlob);
          photoCaptured = true;
        }
      } catch (imgErr) {
        console.warn('[AttendanceService] Photo processing error:', imgErr);
      }
    }

    // Construct Firestore record strictly matching Android App schema
    const recordData = {
      employeeId: user.uid,
      email: user.email || '',
      date: today,
      checkIn: serverTimestamp(),
      status: 'Present',
      workMode: workMode,
      lateLogin: isLate,
      lateReason: isLate ? (lateReason || '').trim() : '',
      checkInPhotoUrl: checkInPhotoUrl,
      photoCaptured: photoCaptured,
      checkInLatitude: latitude ? Number(latitude) : null,
      checkInLongitude: longitude ? Number(longitude) : null,
      checkInLocationAccuracy: accuracy ? Number(accuracy) : null,
    };

    await setDoc(recordRef, recordData);

    return {
      success: true,
      hasCheckInPhoto: photoCaptured,
      recordId: today,
      checkInTime: formatTimeFromTimestamp(new Date()),
      status: isLate ? 'Late' : 'Present',
      isLate,
      workMode,
      message: 'Check-in successful.',
    };
  },

  /**
   * Check out employee and update attendance record with serverTimestamp
   */
  async checkOut() {
    const user = auth.currentUser;
    if (!user) {
      throw new Error('Please log in to check out.');
    }

    const today = getTodayDateStr();
    const recordRef = doc(db, 'attendance', user.uid, 'records', today);
    const docSnap = await getDoc(recordRef);

    if (!docSnap.exists()) {
      throw new Error('Please check in first.');
    }

    const data = docSnap.data();
    if (data.checkOut) {
      throw new Error('You have already checked out today.');
    }

    const now = new Date();
    const durStr = calculateDuration(data.checkIn, now);

    await updateDoc(recordRef, {
      checkOut: serverTimestamp(),
      duration: durStr,
    });

    return {
      success: true,
      id: today,
      checkOut: formatTimeFromTimestamp(now),
      checkOutTime: formatTimeFromTimestamp(now),
      duration: durStr,
      workingDuration: durStr,
      status: 'Completed',
      message: 'Check-out successful.',
    };
  },

  /**
   * Submit mandatory late check-in reason
   */
  async submitLateReason({ date, reason } = {}) {
    const user = auth.currentUser;
    if (!user) {
      throw new Error('Please log in to submit late reason.');
    }

    const targetDate = date || getTodayDateStr();
    const recordRef = doc(db, 'attendance', user.uid, 'records', targetDate);

    await updateDoc(recordRef, {
      lateReason: (reason || '').trim(),
      lateReasonStatus: 'SUBMITTED',
      lateReasonSubmittedAt: serverTimestamp(),
    });

    return {
      success: true,
      message: 'Late reason submitted successfully.',
    };
  },

  /**
   * Get attendance records with search, filter, and pagination (Admin)
   * Queries collectionGroup('records') across all employees
   */
  async getRecords(params = {}) {
    try {
      const empMap = {};
      try {
        const empSnap = await getDocs(collection(db, 'employees'));
        empSnap.forEach((d) => {
          const data = d.data();
          const uid = d.id;
          empMap[uid] = data;
          if (data.employeeId) empMap[data.employeeId] = data;
          if (data.email) empMap[String(data.email).toLowerCase().trim()] = data;
        });
      } catch (e) {
        console.warn('[AttendanceService] Could not pre-fetch employees map:', e);
      }

      const cgSnap = await getDocs(collectionGroup(db, 'records'));
      const rawRecords = [];

      cgSnap.forEach((d) => {
        const cData = d.data();
        const parentDoc = d.ref.parent ? d.ref.parent.parent : null;
        const parentUid = parentDoc ? parentDoc.id : '';
        const eid = cData.employeeId || cData.uid || parentUid;
        const emp = empMap[eid] || empMap[parentUid] || {};
        const dt = String(cData.date || d.id || '').slice(0, 10);

        const lateReasonStr = cData.lateReason || null;
        const isLateFlag = Boolean(
          cData.lateLogin ||
          (cData.status || '').toLowerCase() === 'late' ||
          (lateReasonStr && String(lateReasonStr).trim())
        );

        const inTime = formatTimeFromTimestamp(cData.checkIn);
        const outTime = formatTimeFromTimestamp(cData.checkOut);
        const dur = cData.duration || calculateDuration(cData.checkIn, cData.checkOut);

        rawRecords.push({
          id: d.id,
          employeeUid: parentUid,
          employeeId: emp.employeeId || eid,
          employeeName: emp.name || emp.fullName || cData.employeeName || 'Employee',
          department: emp.department || cData.department || 'Operations',
          email: cData.email || emp.email || '',
          date: dt,
          workMode: cData.workMode || 'WFO',
          status: isLateFlag ? 'Late' : (cData.status || 'Present'),
          checkIn: inTime,
          checkOut: outTime,
          duration: dur,
          isLate: isLateFlag,
          lateReason: lateReasonStr,
          lateReasonStatus: lateReasonStr ? 'SUBMITTED' : (isLateFlag ? 'PENDING' : 'NOT_REQUIRED'),
          checkInLatitude: cData.checkInLatitude ?? null,
          checkInLongitude: cData.checkInLongitude ?? null,
          checkInLocationAccuracy: cData.checkInLocationAccuracy ?? null,
          hasCheckInPhoto: Boolean(cData.photoCaptured || cData.checkInPhotoUrl),
          checkInPhotoUrl: cData.checkInPhotoUrl || null,
        });
      });

      // Apply Filters
      const effectiveStart = (params.start_date || params.from_date || (params.date ? params.date : '') || '').trim();
      const effectiveEnd = (params.end_date || params.to_date || (params.date ? params.date : '') || '').trim();
      const search = (params.search || '').trim().toLowerCase();
      const statusFilter = (params.status || 'ALL').toUpperCase();
      const modeFilter = (params.workMode || 'ALL').toUpperCase();

      const filtered = rawRecords.filter((rec) => {
        if (effectiveStart && rec.date && rec.date < effectiveStart) return false;
        if (effectiveEnd && rec.date && rec.date > effectiveEnd) return false;
        if (search) {
          const matchName = (rec.employeeName || '').toLowerCase().includes(search);
          const matchId = (rec.employeeId || '').toLowerCase().includes(search);
          const matchDept = (rec.department || '').toLowerCase().includes(search);
          const matchEmail = (rec.email || '').toLowerCase().includes(search);
          if (!matchName && !matchId && !matchDept && !matchEmail) return false;
        }
        if (statusFilter !== 'ALL' && statusFilter !== 'ALL STATUSES') {
          if (statusFilter === 'LATE') {
            if (!rec.isLate && (rec.status || '').toUpperCase() !== 'LATE') return false;
          } else if ((rec.status || '').toUpperCase() !== statusFilter) {
            return false;
          }
        }
        if (modeFilter !== 'ALL' && modeFilter !== 'ALL WORK MODES') {
          if ((rec.workMode || '').toUpperCase() !== modeFilter) return false;
        }
        return true;
      });

      filtered.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      return filtered;
    } catch (err) {
      console.error('[AttendanceService] getRecords error:', err);
      return [];
    }
  },

  /**
   * Get personal attendance records for logged-in employee
   */
  async getMyRecords() {
    const user = auth.currentUser;
    if (!user) return [];

    try {
      const recordsCol = collection(db, 'attendance', user.uid, 'records');
      const snap = await getDocs(recordsCol);
      const list = [];

      snap.forEach((d) => {
        const cData = d.data();
        const inTime = formatTimeFromTimestamp(cData.checkIn);
        const outTime = formatTimeFromTimestamp(cData.checkOut);
        const dur = cData.duration || calculateDuration(cData.checkIn, cData.checkOut);
        const isLateFlag = Boolean(cData.lateLogin || cData.lateReason);

        list.push({
          id: d.id,
          date: cData.date || d.id,
          workMode: cData.workMode || 'WFO',
          status: isLateFlag ? 'Late' : (cData.status || 'Present'),
          checkIn: inTime,
          checkOut: outTime,
          duration: dur,
          isLate: isLateFlag,
          lateReason: cData.lateReason || null,
          lateReasonStatus: cData.lateReason ? 'SUBMITTED' : (isLateFlag ? 'PENDING' : 'NOT_REQUIRED'),
          checkInPhotoUrl: cData.checkInPhotoUrl || null,
          hasCheckInPhoto: Boolean(cData.photoCaptured || cData.checkInPhotoUrl),
        });
      });

      list.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      return list;
    } catch (err) {
      console.error('[AttendanceService] getMyRecords error:', err);
      return [];
    }
  },

  /**
   * Monthly Attendance Report with Employee-wise Breakdown
   * Parity with AdminAttendanceReportsActivity.java in Android App
   */
  async getMonthlyReport(params = {}) {
    try {
      const monthStr = params.month || new Date().toISOString().slice(0, 7);
      const [year, month] = monthStr.includes('-')
        ? monthStr.split('-').map(Number)
        : [new Date().getFullYear(), new Date().getMonth() + 1];

      const monthPrefix = `${year}-${String(month).padStart(2, '0')}`;
      const startDate = `${monthPrefix}-01`;
      const endDate = `${monthPrefix}-31`;

      // 1. Fetch holidays
      const holidayDates = new Set();
      try {
        const holSnap = await getDocs(collection(db, 'holidays'));
        holSnap.forEach((d) => {
          const hData = d.data();
          if (hData.date) holidayDates.add(String(hData.date).slice(0, 10));
        });
      } catch (e) {
        console.warn('[AttendanceService] Could not fetch holidays:', e);
      }

      // 2. Fetch approved leaves for the month
      const approvedLeavesMap = {}; // employeeId -> Set(dates)
      try {
        const reqSnap = await getDocs(
          query(collectionGroup(db, 'requests'), where('status', '==', 'Approved'))
        );
        reqSnap.forEach((d) => {
          const rData = d.data();
          const parentDoc = d.ref.parent ? d.ref.parent.parent : null;
          const eid = rData.employeeId || (parentDoc ? parentDoc.id : '');
          if (!eid) return;
          if (!approvedLeavesMap[eid]) approvedLeavesMap[eid] = new Set();

          const fDate = rData.fromDate || rData.startDate;
          const tDate = rData.toDate || rData.endDate || fDate;
          if (fDate && tDate) {
            let cur = new Date(fDate);
            const end = new Date(tDate);
            while (cur <= end) {
              const ds = cur.toISOString().slice(0, 10);
              if (ds.startsWith(monthPrefix)) {
                approvedLeavesMap[eid].add(ds);
              }
              cur.setDate(cur.getDate() + 1);
            }
          }
        });
      } catch (e) {
        console.warn('[AttendanceService] Could not fetch approved leaves:', e);
      }

      // 3. Fetch employee directory
      const empDirectory = {};
      try {
        const empSnap = await getDocs(collection(db, 'employees'));
        empSnap.forEach((d) => {
          const ed = d.data();
          empDirectory[d.id] = ed;
          if (ed.employeeId) empDirectory[ed.employeeId] = ed;
          if (ed.email) empDirectory[String(ed.email).toLowerCase().trim()] = ed;
        });
      } catch (e) {
        console.warn('[AttendanceService] Could not fetch employees:', e);
      }

      // 4. Working days calculation for month
      const today = new Date();
      const isCurrentMonth = today.getFullYear() === year && (today.getMonth() + 1) === month;
      const daysInMonth = new Date(year, month, 0).getDate();
      const cutoffDay = isCurrentMonth ? today.getDate() : daysInMonth;

      let workingDays = 0;
      for (let d = 1; d <= cutoffDay; d++) {
        const dateObj = new Date(year, month - 1, d);
        const dayOfWeek = dateObj.getDay();
        const dateStr = `${monthPrefix}-${String(d).padStart(2, '0')}`;
        // Exclude Sunday (0) and Saturday (6) and observed holidays
        if (dayOfWeek !== 0 && dayOfWeek !== 6 && !holidayDates.has(dateStr)) {
          workingDays++;
        }
      }

      // 5. Fetch records in date range
      const recs = await this.getRecords({ start_date: startDate, end_date: endDate });

      // Group by employee
      const empReportMap = {};
      recs.forEach((r) => {
        const key = r.email || r.employeeId || r.employeeUid || 'Unknown';
        if (!empReportMap[key]) {
          const empMeta = empDirectory[r.employeeUid] || empDirectory[r.employeeId] || empDirectory[r.email] || {};
          empReportMap[key] = {
            employeeUid: r.employeeUid,
            employeeId: empMeta.employeeId || r.employeeId || key,
            employeeName: empMeta.name || empMeta.fullName || r.employeeName || 'Employee',
            email: r.email || empMeta.email || `${key.toLowerCase()}@arshithgroup.com`,
            department: empMeta.department || r.department || 'Operations',
            presentDates: new Set(),
            wfoDays: 0,
            wfhDays: 0,
            lateDays: 0,
            lateReasons: [],
            dailyRecords: [],
          };
        }

        const rep = empReportMap[key];
        const isWfo = (r.workMode || '').toUpperCase() === 'WFO';
        if (isWfo) rep.wfoDays++;
        else rep.wfhDays++;

        if (r.isLate) {
          rep.lateDays++;
          if (r.lateReason && String(r.lateReason).trim()) {
            rep.lateReasons.push({ date: r.date, reason: r.lateReason });
          }
        }
        rep.presentDates.add(r.date);
        rep.dailyRecords.push(r);
      });

      const employees = Object.values(empReportMap).map((emp) => {
        const presentDays = emp.presentDates.size;
        const leaveSet = approvedLeavesMap[emp.employeeUid] || approvedLeavesMap[emp.employeeId] || new Set();
        const approvedLeaveDays = leaveSet.size;
        const eligibleDays = Math.max(0, workingDays - approvedLeaveDays);
        const attendancePercentage = eligibleDays > 0 ? Math.round((presentDays * 1000) / eligibleDays) / 10 : 0;
        const absentDays = Math.max(0, eligibleDays - presentDays);

        return {
          employeeId: emp.employeeId,
          employeeName: emp.employeeName,
          email: emp.email,
          department: emp.department,
          presentDays,
          workingDays,
          approvedLeaveDays,
          absentDays,
          attendancePercentage,
          wfoDays: emp.wfoDays,
          wfhDays: emp.wfhDays,
          lateDays: emp.lateDays,
          lateReasons: emp.lateReasons,
          dailyRecords: emp.dailyRecords,
        };
      });

      employees.sort((a, b) => b.attendancePercentage - a.attendancePercentage);

      const totalWfo = employees.reduce((acc, e) => acc + e.wfoDays, 0);
      const totalWfh = employees.reduce((acc, e) => acc + e.wfhDays, 0);
      const totalLate = employees.reduce((acc, e) => acc + e.lateDays, 0);
      const totalPresent = employees.reduce((acc, e) => acc + e.presentDays, 0);
      const totalAbsent = employees.reduce((acc, e) => acc + e.absentDays, 0);

      const monthName = new Date(year, month - 1, 1).toLocaleString('en-US', { month: 'long', year: 'numeric' });

      return {
        month: monthPrefix,
        monthName,
        totalWorkingDays: workingDays,
        summary: {
          totalRecords: recs.length,
          wfo: totalWfo,
          wfh: totalWfh,
          late: totalLate,
          present: totalPresent,
          absent: totalAbsent,
        },
        analytics: {
          wfo: totalWfo,
          wfh: totalWfh,
          late: totalLate,
          present: totalPresent,
          absent: totalAbsent,
          tiers: {
            excellent: employees.filter((e) => e.attendancePercentage >= 90).length,
            good: employees.filter((e) => e.attendancePercentage >= 75 && e.attendancePercentage < 90).length,
            low: employees.filter((e) => e.attendancePercentage < 75).length,
          },
        },
        employees,
      };
    } catch (err) {
      console.error('[AttendanceService] getMonthlyReport error:', err);
      return null;
    }
  },

  /**
   * Get attendance summary counts (defaults to today's date)
   */
  async getSummary(params = {}) {
    const today = getTodayDateStr();
    const queryParams = { date: today, ...params };
    const recs = await this.getRecords(queryParams);
    const total = recs.length;
    const wfo = recs.filter((r) => (r.workMode || '').toUpperCase() === 'WFO').length;
    const wfh = recs.filter((r) => (r.workMode || '').toUpperCase() === 'WFH').length;
    const late = recs.filter((r) => r.isLate || (r.status || '').toUpperCase() === 'LATE').length;
    const present = recs.filter((r) => ['PRESENT', 'LATE', 'COMPLETED'].includes((r.status || '').toUpperCase())).length;
    const absent = recs.filter((r) => (r.status || '').toUpperCase() === 'ABSENT').length;

    return {
      totalAttendance: total,
      wfo,
      wfh,
      late,
      present,
      absent,
      totalPresent: present,
    };
  },

  /**
   * Update attendance record (Admin only)
   */
  async updateRecord(recordId, updateData) {
    // Search records across collectionGroup to find the exact doc ref
    const snap = await getDocs(collectionGroup(db, 'records'));
    let matchedDoc = null;
    snap.forEach((d) => {
      if (d.id === recordId || (d.data().date === recordId && d.data().employeeId === updateData.employeeId)) {
        matchedDoc = d;
      }
    });

    if (matchedDoc) {
      await updateDoc(matchedDoc.ref, updateData);
      return { success: true };
    }
    throw new Error('Attendance record not found.');
  },
};

export default attendanceService;
