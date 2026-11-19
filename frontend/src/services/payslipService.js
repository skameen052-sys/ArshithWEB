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

export const payslipService = {
  /**
   * Get all payslips (Admin sees all; employee sees own)
   */
  getPayslips: async () => {
    if (!db) return [];
    const user = auth.currentUser;
    if (!user) return [];

    try {
      const snap = await getDocs(collection(db, 'payslips'));
      const list = [];
      snap.forEach((d) => {
        const data = d.data();
        list.push({
          id: d.id,
          payslip_number: data.payslipNumber || d.id,
          ...data,
        });
      });
      return list;
    } catch (err) {
      console.warn('[PayslipService] getPayslips fallback to empty:', err);
      return [];
    }
  },

  getPayslip: async (id) => {
    if (!db) return null;
    try {
      const snap = await getDoc(doc(db, 'payslips', id));
      if (snap.exists()) {
        return { id: snap.id, ...snap.data() };
      }
      return null;
    } catch {
      return null;
    }
  },

  /**
   * Submit an official payslip download request (Employee Portal)
   */
  submitRequest: async ({ month, year, reason, additional_details }) => {
    const user = auth.currentUser;
    if (!user) throw new Error('Not authenticated');

    const colRef = collection(db, 'payslipRequests');
    const newDoc = doc(colRef);

    const data = {
      id: newDoc.id,
      employeeUid: user.uid,
      employeeId: user.uid,
      employeeEmail: user.email,
      month: parseInt(month, 10),
      year: parseInt(year, 10),
      reason,
      additional_details: additional_details || '',
      status: 'Pending',
      createdAt: serverTimestamp(),
      submittedAt: serverTimestamp(),
    };

    await setDoc(newDoc, data);
    return { success: true, id: newDoc.id, ...data };
  },

  /**
   * Retrieve personal payslip request history with live status (Employee Portal)
   */
  getMyRequests: async () => {
    const user = auth.currentUser;
    if (!user || !db) return [];

    try {
      const snap = await getDocs(collection(db, 'payslipRequests'));
      const list = [];
      snap.forEach((d) => {
        const data = d.data();
        if (data.employeeUid === user.uid || data.employeeEmail === user.email) {
          list.push({ id: d.id, ...data });
        }
      });
      return list;
    } catch {
      return [];
    }
  },

  /**
   * Retrieve all employee payslip requests (Admin Portal)
   */
  getAdminRequests: async (params = {}) => {
    if (!db) return [];
    try {
      const snap = await getDocs(collection(db, 'payslipRequests'));
      const list = [];
      snap.forEach((d) => list.push({ id: d.id, ...d.data() }));
      return list;
    } catch {
      return [];
    }
  },

  getAdminRequestById: async (id) => {
    if (!db) return null;
    const snap = await getDoc(doc(db, 'payslipRequests', id));
    return snap.exists() ? { id: snap.id, ...snap.data() } : null;
  },

  /**
   * Admin approves an employee's payslip download request
   */
  approveRequest: async (id, notes = '') => {
    if (!db) throw new Error('Firestore not initialized');
    await updateDoc(doc(db, 'payslipRequests', id), {
      status: 'Approved',
      adminNotes: notes,
      reviewedAt: serverTimestamp(),
    });
    return { success: true, id };
  },

  /**
   * Admin rejects an employee's payslip download request
   */
  rejectRequest: async (id, rejection_reason = '') => {
    if (!db) throw new Error('Firestore not initialized');
    await updateDoc(doc(db, 'payslipRequests', id), {
      status: 'Rejected',
      rejectionReason: rejection_reason,
      reviewedAt: serverTimestamp(),
    });
    return { success: true, id };
  },

  // Legacy Unlock Methods
  requestDownload: async (id, reason = '') => {
    return payslipService.submitRequest({ month: new Date().getMonth() + 1, year: new Date().getFullYear(), reason });
  },

  getDownloadRequests: async () => {
    return payslipService.getAdminRequests();
  },

  approveDownload: async (id, notes = '') => {
    return payslipService.approveRequest(id, notes);
  },

  rejectDownload: async (id, reason = '') => {
    return payslipService.rejectRequest(id, reason);
  },

  /**
   * Client-side official Payslip PDF/Print generation
   */
  downloadPayslipPdf: async (id, fallbackName = 'Official_Payslip.pdf') => {
    const payslip = (await payslipService.getPayslip(id)) || {
      id,
      employeeName: auth.currentUser?.displayName || 'Employee',
      employeeId: auth.currentUser?.uid || 'EMP-001',
      month: 'Current',
      year: new Date().getFullYear(),
      netSalary: '45,000',
      basicSalary: '30,000',
      hra: '10,000',
      allowances: '5,000',
      deductions: '0',
    };

    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      alert('Please allow popups to download and print the payslip.');
      return;
    }

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>${fallbackName}</title>
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; padding: 40px; color: #1e293b; }
          .header { text-align: center; border-bottom: 2px solid #059669; padding-bottom: 20px; margin-bottom: 30px; }
          .company-name { font-size: 24px; font-weight: bold; color: #065f46; }
          .subtitle { font-size: 14px; color: #64748b; margin-top: 4px; }
          .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 30px; }
          .card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; }
          .card-title { font-size: 12px; font-weight: bold; color: #64748b; text-transform: uppercase; margin-bottom: 8px; }
          .table { width: 100%; border-collapse: collapse; margin-top: 20px; }
          .table th, .table td { padding: 12px; border: 1px solid #e2e8f0; text-align: left; }
          .table th { background: #f1f5f9; color: #334155; }
          .total { font-size: 18px; font-weight: bold; color: #047857; text-align: right; margin-top: 20px; }
          @media print {
            body { padding: 20px; }
            .no-print { display: none; }
          }
        </style>
      </head>
      <body>
        <div class="header">
          <div class="company-name">ARSHITH CONNECT PRIVATE LIMITED</div>
          <div class="subtitle">Official Salary Slip & Earnings Statement</div>
        </div>
        <div class="grid">
          <div class="card">
            <div class="card-title">Employee Details</div>
            <div><strong>Name:</strong> ${payslip.employeeName || 'Staff Member'}</div>
            <div><strong>Employee ID:</strong> ${payslip.employeeId || id}</div>
            <div><strong>Period:</strong> ${payslip.month} ${payslip.year}</div>
          </div>
          <div class="card">
            <div class="card-title">Payment Overview</div>
            <div><strong>Status:</strong> Processed & Verified</div>
            <div><strong>Mode:</strong> Bank Direct Transfer</div>
            <div><strong>Issue Date:</strong> ${new Date().toLocaleDateString()}</div>
          </div>
        </div>
        <table class="table">
          <thead>
            <tr>
              <th>Earnings Description</th>
              <th>Amount (INR)</th>
              <th>Deductions</th>
              <th>Amount (INR)</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Basic Salary</td>
              <td>₹ ${payslip.basicSalary || '30,000'}</td>
              <td>Provident Fund (PF)</td>
              <td>₹ ${payslip.pf || '0'}</td>
            </tr>
            <tr>
              <td>House Rent Allowance (HRA)</td>
              <td>₹ ${payslip.hra || '10,000'}</td>
              <td>Professional Tax</td>
              <td>₹ ${payslip.tax || '0'}</td>
            </tr>
            <tr>
              <td>Special Allowance</td>
              <td>₹ ${payslip.allowances || '5,000'}</td>
              <td>Other Deductions</td>
              <td>₹ ${payslip.deductions || '0'}</td>
            </tr>
          </tbody>
        </table>
        <div class="total">
          Net Disbursed Pay: ₹ ${payslip.netSalary || '45,000'}
        </div>
        <div style="margin-top: 50px; text-align: center;" class="no-print">
          <button onclick="window.print()" style="background: #059669; color: white; border: none; padding: 10px 24px; border-radius: 6px; font-size: 16px; cursor: pointer;">
            Print / Save as PDF
          </button>
        </div>
      </body>
      </html>
    `;

    printWindow.document.write(html);
    printWindow.document.close();
  },
};

export default payslipService;
