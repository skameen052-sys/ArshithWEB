import attendanceService from './attendanceService';
import leaveService from './leaveService';
import holidayService from './holidayService';
import announcementService from './announcementService';

/**
 * DashboardService - Operational metrics, attendance counters, and notices
 * Pure Firestore Client SDK Implementation
 */
export const dashboardService = {
  /**
   * Fetch live Admin / HR Dashboard metrics directly from Firestore
   */
  async getAdminDashboard() {
    try {
      const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
      const [summary, leaves, holidays, announcements, recentAtt] = await Promise.allSettled([
        attendanceService.getSummary({ date: today }),
        leaveService.getLeaves(),
        holidayService.getHolidays(),
        announcementService.getAnnouncements(),
        attendanceService.getRecords({ date: today }),
      ]);

      const attSummary = summary.status === 'fulfilled' ? summary.value : {};
      const allLeaves = leaves.status === 'fulfilled' ? leaves.value : [];
      const allHols = holidays.status === 'fulfilled' ? holidays.value : [];
      const allAnnouncements = announcements.status === 'fulfilled' ? announcements.value : [];
      const recs = recentAtt.status === 'fulfilled' ? recentAtt.value : [];

      const currentMonthPrefix = new Date().toISOString().slice(0, 7);
      const pendingLeaves = allLeaves.filter(
        (l) => (l.status || '').toLowerCase() === 'pending'
      ).length;
      const thisMonthHolidays = allHols.filter(
        (h) => (h.date || '').startsWith(currentMonthPrefix)
      ).length;

      return {
        stats: {
          totalPresent: attSummary.totalPresent ?? attSummary.present ?? 0,
          wfo: attSummary.wfo ?? 0,
          wfh: attSummary.wfh ?? 0,
          late: attSummary.late ?? 0,
          pendingLeaves,
          thisMonthHolidays,
        },
        announcements: allAnnouncements.slice(0, 5),
        recentAttendance: recs.slice(0, 10),
      };
    } catch (err) {
      console.error('[DashboardService] getAdminDashboard error:', err);
      return {
        stats: {
          totalPresent: 0,
          wfo: 0,
          wfh: 0,
          late: 0,
          pendingLeaves: 0,
          thisMonthHolidays: 0,
        },
        announcements: [],
        recentAttendance: [],
      };
    }
  },

  /**
   * Fetch live Employee Dashboard metrics
   */
  async getEmployeeDashboard() {
    try {
      const todayStatus = await attendanceService.getTodayStatus();
      const myLeaves = await leaveService.getMyLeaves();
      const announcements = await announcementService.getAnnouncements();

      return {
        todayStatus,
        leaves: myLeaves,
        announcements: announcements.slice(0, 5),
      };
    } catch (err) {
      console.error('[DashboardService] getEmployeeDashboard error:', err);
      return null;
    }
  },
};

export default dashboardService;
