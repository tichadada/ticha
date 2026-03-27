/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from 'recharts';
import { 
  Monitor, 
  Users, 
  BookOpen, 
  ShieldCheck, 
  LogOut, 
  Search, 
  LayoutGrid, 
  X, 
  CheckCircle, 
  Clock, 
  ClipboardCheck, 
  Settings, 
  ArrowLeft, 
  Save, 
  Sliders,
  CalendarDays,
  GraduationCap,
  Wrench,
  User as UserIcon,
  LogIn,
  BarChart3,
  TrendingUp,
  PieChart as PieChartIcon
} from 'lucide-react';
import { SeatStatus, Booking, Period, View } from './types';
import { 
  auth, 
  db, 
  googleProvider, 
  signInWithPopup, 
  signOut, 
  onAuthStateChanged, 
  collection, 
  doc, 
  setDoc, 
  onSnapshot, 
  query, 
  where,
  User
} from './firebase';
import { updateDoc, deleteDoc } from 'firebase/firestore';

const PERIODS: Period[] = [
  { id: 1, label: 'คาบ 1', time: '08:30–09:20', status: 'open' },
  { id: 2, label: 'คาบ 2', time: '09:20–10:10', status: 'open' },
  { id: 3, label: 'คาบ 3', time: '10:10–11:00', status: 'closed' },
  { id: 4, label: 'คาบ 4', time: '11:00–11:50', status: 'teach' },
  { id: 5, label: 'คาบ 5', time: '12:50–13:40', status: 'open' },
  { id: 6, label: 'คาบ 6', time: '13:40–14:30', status: 'open' },
  { id: 7, label: 'คาบ 7', time: '14:30–15:20', status: 'open' },
  { id: 8, label: 'คาบ 8', time: '15:20–16:10', status: 'closed' },
];

const TOTAL_SEATS = 35;
const SCHOOL_LOGO_URL = "https://img2.imgbiz.com/imgbiz/logo-design.png";

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [currentView, setCurrentView] = useState<View>('login');
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
  const [selectedPeriod, setSelectedPeriod] = useState<number>(1);
  const [selectedSeat, setSelectedSeat] = useState<number | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isTeacherModalOpen, setIsTeacherModalOpen] = useState(false);
  const [adminTab, setAdminTab] = useState<'dashboard' | 'periods' | 'approvals' | 'classes' | 'settings'>('dashboard');
  const [dashboardView, setDashboardView] = useState<'daily' | 'monthly' | 'yearly'>('daily');
  const [toast, setToast] = useState<string | null>(null);
  const [periodStatuses, setPeriodStatuses] = useState<Record<string, Record<string, string>>>({});
  const [studentClasses, setStudentClasses] = useState<string[]>(['ม.1/1', 'ม.1/2', 'ม.2/1', 'ม.2/2', 'ม.3/1', 'ม.3/2', 'ม.4/1', 'ม.4/2', 'ม.5/1', 'ม.5/2', 'ม.6/1', 'ม.6/2']);
  const [newClassName, setNewClassName] = useState('');

  // Auth Listener (Mocked)
  useEffect(() => {
    setIsAuthReady(true);
  }, []);

  // Real-time Bookings Listener
  useEffect(() => {
    if (!isAuthReady) return;
    const year = selectedDate.split('-')[0];
    const q = query(
      collection(db, 'bookings'), 
      where('date', '>=', `${year}-01-01`),
      where('date', '<=', `${year}-12-31`)
    );
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Booking));
      setBookings(docs);
    }, (error) => {
      console.error("Firestore Error (Bookings):", error);
    });
    return () => unsubscribe();
  }, [selectedDate.split('-')[0], isAuthReady]);

  // Real-time Period Statuses Listener
  useEffect(() => {
    if (!isAuthReady) return;
    const unsubscribe = onSnapshot(collection(db, 'periodStatuses'), (snapshot) => {
      const statuses: Record<string, Record<string, string>> = {};
      snapshot.docs.forEach(doc => {
        statuses[doc.id] = doc.data() as Record<string, string>;
      });
      setPeriodStatuses(statuses);
    }, (error) => {
      console.error("Firestore Error (PeriodStatuses):", error);
    });
    return () => unsubscribe();
  }, [isAuthReady]);

  // Real-time Student Classes Listener
  useEffect(() => {
    if (!isAuthReady) return;
    const unsubscribe = onSnapshot(doc(db, 'settings', 'studentClasses'), (docSnap) => {
      if (docSnap.exists() && docSnap.data().list) {
        const list = docSnap.data().list as string[];
        setStudentClasses(list.sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })));
      }
    }, (error) => {
      console.error("Firestore Error (StudentClasses):", error);
    });
    return () => unsubscribe();
  }, [isAuthReady]);

  // Initialize period statuses for the current date if not exists locally
  useEffect(() => {
    if (isAuthReady && !periodStatuses[selectedDate]) {
      const initial: Record<string, string> = {};
      PERIODS.forEach(p => {
        initial[String(p.id)] = p.status;
      });
      // We don't auto-save to Firestore here to avoid infinite loops, 
      // just set local state if Firestore doesn't have it yet
      setPeriodStatuses(prev => ({ ...prev, [selectedDate]: initial }));
    }
  }, [selectedDate, periodStatuses, isAuthReady]);

  const getPeriodStatus = (date: string, periodId: number) => {
    return (periodStatuses[date]?.[String(periodId)] as 'open' | 'closed' | 'teach') || PERIODS.find(p => p.id === periodId)?.status || 'open';
  };

  const getPeriodTeacher = (date: string, periodId: number) => {
    return periodStatuses[date]?.[`${periodId}_teacher`] || '';
  };

  const updatePeriodStatus = async (date: string, periodId: number, status: 'open' | 'closed' | 'teach', teacherName?: string) => {
    try {
      const dateRef = doc(db, 'periodStatuses', date);
      const currentData = periodStatuses[date] || {};
      const newData = { ...currentData, [String(periodId)]: status };
      if (teacherName) {
        newData[`${periodId}_teacher`] = teacherName;
      } else if (status !== 'teach') {
        delete newData[`${periodId}_teacher`];
      }
      await setDoc(dateRef, newData);
      showToast(`📋 อัปเดตสถานะคาบเรียนสำหรับวันที่ ${date} เรียบร้อยแล้ว`);
    } catch (error) {
      console.error("Update Period Status Error:", error);
      showToast('❌ เกิดข้อผิดพลาดในการอัปเดต');
    }
  };

  const handleLogin = (view: View) => {
    setCurrentView(view);
    if (view === 'student') setUser({ uid: 'student_mock_id', displayName: 'Student User' } as any);
    if (view === 'teacher') setUser({ uid: 'teacher_mock_id', displayName: 'Teacher User' } as any);
    if (view === 'admin') setUser({ uid: 'admin_mock_id', displayName: 'Admin User' } as any);
  };

  const handleLogout = () => {
    setCurrentView('login');
    setUser(null);
    showToast('👋 ออกจากระบบเรียบร้อยแล้ว');
  };

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  const currentPeriodBookings = useMemo(() => {
    return bookings.filter(b => b.date === selectedDate && b.periodId === selectedPeriod);
  }, [bookings, selectedDate, selectedPeriod]);

  useEffect(() => {
    setSelectedSeat(null);
  }, [selectedDate, selectedPeriod]);

  const getSeatStatus = (seatId: number): SeatStatus => {
    const periodStatus = getPeriodStatus(selectedDate, selectedPeriod);
    if (periodStatus !== 'open') return 'occupied';

    if (selectedSeat === seatId) return 'selected';
    const booking = currentPeriodBookings.find(b => b.seatId === seatId);
    if (!booking) return 'available';
    return booking.status === 'approved' ? 'occupied' : 'pending';
  };

  const handleBookingSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const bookingId = Math.random().toString(36).substr(2, 9);
    const newBooking: Omit<Booking, 'id'> = {
      seatId: selectedSeat!,
      periodId: selectedPeriod,
      date: selectedDate,
      studentName: formData.get('name') as string,
      studentClass: formData.get('class') as string,
      studentPhone: formData.get('phone') as string,
      purpose: formData.get('purpose') as string,
      status: 'pending',
      timestamp: new Date().toISOString(),
      uid: user?.uid || 'guest'
    };
    
    try {
      await setDoc(doc(db, 'bookings', bookingId), newBooking);
      setIsModalOpen(false);
      setSelectedSeat(null);
      showToast('✅ จองสำเร็จ! รอการอนุมัติจากครู');
    } catch (error) {
      console.error("Booking Error:", error);
      showToast('❌ เกิดข้อผิดพลาดในการจอง');
    }
  };

  const handleApprove = async (id: string) => {
    try {
      await updateDoc(doc(db, 'bookings', id), { status: 'approved' });
      showToast('✅ อนุมัติการจองเรียบร้อยแล้ว');
    } catch (error) {
      console.error("Approve Error:", error);
      showToast('❌ เกิดข้อผิดพลาด');
    }
  };

  const handleReject = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'bookings', id));
      showToast('🚫 ปฏิเสธการจองแล้ว');
    } catch (error) {
      console.error("Reject Error:", error);
      showToast('❌ เกิดข้อผิดพลาด');
    }
  };

  const handleAddClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClassName.trim()) return;
    if (studentClasses.includes(newClassName.trim())) {
      showToast('❌ มีชั้นเรียนนี้อยู่แล้ว');
      return;
    }
    try {
      const updatedClasses = [...studentClasses, newClassName.trim()].sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
      await setDoc(doc(db, 'settings', 'studentClasses'), { list: updatedClasses });
      setNewClassName('');
      showToast('✅ เพิ่มชั้นเรียนเรียบร้อยแล้ว');
    } catch (error) {
      console.error("Add Class Error:", error);
      showToast('❌ เกิดข้อผิดพลาด');
    }
  };

  const handleRemoveClass = async (classNameToRemove: string) => {
    try {
      const updatedClasses = studentClasses.filter(c => c !== classNameToRemove);
      await setDoc(doc(db, 'settings', 'studentClasses'), { list: updatedClasses });
      showToast('🗑️ ลบชั้นเรียนเรียบร้อยแล้ว');
    } catch (error) {
      console.error("Remove Class Error:", error);
      showToast('❌ เกิดข้อผิดพลาด');
    }
  };

  const renderLogin = () => (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-slate-100 p-4"
    >
      <div className="w-full max-w-sm bg-white rounded-3xl shadow-xl p-8 border border-slate-100">
        <div className="text-center mb-8">
          <div className="w-24 h-24 bg-white rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-sm border border-slate-50 p-2">
            <img 
              src={SCHOOL_LOGO_URL} 
              alt="School Logo" 
              className="w-full h-full object-contain"
              referrerPolicy="no-referrer"
            />
          </div>
          <h1 className="text-slate-800 font-bold text-2xl mb-2">ระบบจองห้องคอมพิวเตอร์</h1>
          <p className="text-slate-500 text-sm">โรงเรียนเฉลิมพระเกียรติสมเด็จพระศรีนครินทร์ ยะลา</p>
        </div>
        <div className="space-y-3">
          <button onClick={() => handleLogin('student')} className="w-full bg-gradient-to-r from-emerald-500 to-emerald-600 hover:from-emerald-600 hover:to-emerald-700 text-white font-semibold py-3.5 rounded-xl transition flex items-center justify-center gap-2 shadow-md hover:shadow-lg">
            <Users size={18} /> เข้าระบบนักเรียน
          </button>
          <button onClick={() => handleLogin('teacher')} className="w-full bg-gradient-to-r from-purple-500 to-purple-600 hover:from-purple-600 hover:to-purple-700 text-white font-semibold py-3.5 rounded-xl transition flex items-center justify-center gap-2 shadow-md hover:shadow-lg">
            <BookOpen size={18} /> เข้าระบบครู
          </button>
          <button onClick={() => handleLogin('admin')} className="w-full bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 text-white font-semibold py-3.5 rounded-xl transition flex items-center justify-center gap-2 shadow-md hover:shadow-lg">
            <ShieldCheck size={18} /> เข้าระบบผู้ดูแล
          </button>
        </div>
      </div>
    </motion.div>
  );

  const renderHeader = (title: string, subtitle: string, color: string, icon: React.ReactNode) => (
    <header className={`${color} w-full sticky top-0 z-40 shadow-lg`}>
      <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-white rounded-lg flex items-center justify-center p-1 shadow-inner">
            <img 
              src={SCHOOL_LOGO_URL} 
              alt="Logo" 
              className="w-full h-full object-contain"
              referrerPolicy="no-referrer"
            />
          </div>
          <div>
            <h1 className="text-white font-bold text-sm sm:text-base leading-tight">{title}</h1>
            <p className="text-white/70 text-[10px] sm:text-xs">{subtitle}</p>
          </div>
        </div>
        <button onClick={handleLogout} className="bg-white/15 hover:bg-white/25 text-white text-xs font-medium px-3 py-1.5 rounded-lg border border-white/30 transition flex items-center gap-1">
          <LogOut size={12} /> ออกจากระบบ
        </button>
      </div>
    </header>
  );

  const renderStudentView = () => (
    <div className="min-h-screen bg-slate-50">
      {renderHeader('ระบบจองห้องคอมพิวเตอร์', 'โรงเรียนเฉลิมพระเกียรติสมเด็จพระศรีนครินทร์ ยะลา', 'bg-blue-600', <Monitor size={18} />)}
      <main className="max-w-4xl mx-auto px-4 py-6">
        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5 mb-6">
          <h2 className="text-slate-700 font-semibold text-sm mb-4 flex items-center gap-2">
            <Search size={16} className="text-blue-500" /> ค้นหาคอมพิวเตอร์ที่ว่าง
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs text-slate-500 mb-1.5 block font-medium">เลือกวันที่</label>
              <input 
                type="date" 
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm focus:ring-2 focus:ring-blue-400 outline-none bg-slate-50"
              />
            </div>
            <div>
              <label className="text-xs text-slate-500 mb-1.5 block font-medium">คาบเรียน</label>
              <select 
                value={selectedPeriod}
                onChange={(e) => setSelectedPeriod(Number(e.target.value))}
                className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm focus:ring-2 focus:ring-blue-400 outline-none bg-slate-50"
              >
                {PERIODS.map(p => {
                  const status = getPeriodStatus(selectedDate, p.id);
                  const teacherName = getPeriodTeacher(selectedDate, p.id);
                  const isAvailable = status === 'open';
                  return (
                    <option key={p.id} value={p.id} disabled={!isAvailable}>
                      {p.label} ({p.time}) {!isAvailable ? `— ${status === 'closed' ? 'ไม่ว่าง' : `ครูจองสอน ${teacherName ? `(${teacherName})` : ''}`}` : ''}
                    </option>
                  );
                })}
              </select>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 mb-4 px-1">
          <div className="flex items-center gap-1.5 text-xs text-slate-600"><span className="w-3 h-3 rounded bg-emerald-500"></span>ว่าง</div>
          <div className="flex items-center gap-1.5 text-xs text-slate-600"><span className="w-3 h-3 rounded bg-rose-500"></span>ไม่ว่าง</div>
          <div className="flex items-center gap-1.5 text-xs text-slate-600"><span className="w-3 h-3 rounded bg-amber-500"></span>รออนุมัติ</div>
          <div className="flex items-center gap-1.5 text-xs text-slate-600"><span className="w-3 h-3 rounded bg-blue-500"></span>เลือกอยู่</div>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6">
          <h2 className="text-slate-700 font-semibold text-sm mb-6 flex items-center gap-2">
            <LayoutGrid size={16} className="text-blue-500" /> แผนผังเครื่องคอมพิวเตอร์
          </h2>
          <div className="flex justify-center mb-8">
            <div className="bg-slate-700 text-white text-xs font-medium px-8 py-2.5 rounded-xl flex items-center gap-2">
              <Monitor size={14} /> โต๊ะครู / หน้าจอหลัก
            </div>
          </div>
          <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-7 gap-3">
            {Array.from({ length: TOTAL_SEATS }).map((_, i) => {
              const seatId = i + 1;
              const status = getSeatStatus(seatId);
              return (
                <button 
                  key={seatId}
                  onClick={() => status === 'available' && setSelectedSeat(seatId)}
                  className={`seat-btn aspect-square rounded-xl text-xs font-bold flex flex-col items-center justify-center gap-1 seat-${status}`}
                >
                  <Monitor size={14} className="opacity-80" />
                  COM{String(seatId).padStart(2, '0')}
                </button>
              );
            })}
          </div>
          {selectedSeat && (
            <motion.div 
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-8 flex justify-center"
            >
              <button 
                onClick={() => setIsModalOpen(true)}
                className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 px-8 rounded-xl shadow-lg transition flex items-center gap-2"
              >
                <CheckCircle size={18} /> ยืนยันการเลือกเครื่อง COM{String(selectedSeat).padStart(2, '0')}
              </button>
            </motion.div>
          )}
        </div>
      </main>
    </div>
  );

  const renderTeacherView = () => (
    <div className="min-h-screen bg-slate-50">
      {renderHeader('ระบบจองห้องคอมพิวเตอร์', 'โรงเรียนเฉลิมพระเกียรติสมเด็จพระศรีนครินทร์ ยะลา', 'bg-purple-600', <BookOpen size={18} />)}
      <main className="max-w-4xl mx-auto px-4 py-6">
        <div className="bg-gradient-to-br from-purple-50 to-purple-100 rounded-2xl shadow-sm border border-purple-200 p-6 mb-6">
          <h2 className="text-purple-900 font-bold text-base mb-4 flex items-center gap-2">
            <CalendarDays size={20} className="text-purple-600" /> จองห้องคอมพิวเตอร์สำหรับสอนทั้งห้อง
          </h2>
          <div className="bg-white rounded-2xl p-5 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs text-slate-500 mb-1.5 block font-medium">เลือกวันที่</label>
                <input type="date" value={selectedDate} onChange={(e) => setSelectedDate(e.target.value)} className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm focus:ring-2 focus:ring-purple-400 outline-none bg-slate-50" />
              </div>
              <div>
                <label className="text-xs text-slate-500 mb-1.5 block font-medium">คาบเรียน</label>
                <select 
                  value={selectedPeriod}
                  onChange={(e) => setSelectedPeriod(Number(e.target.value))}
                  className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm focus:ring-2 focus:ring-purple-400 outline-none bg-slate-50"
                >
                  {PERIODS.map(p => {
                    const status = getPeriodStatus(selectedDate, p.id);
                    const teacherName = getPeriodTeacher(selectedDate, p.id);
                    const isAvailable = status === 'open';
                    return (
                      <option key={p.id} value={p.id} disabled={!isAvailable}>
                        {p.label} ({p.time}) {!isAvailable ? `— ${status === 'closed' ? 'ไม่ว่าง' : `ครูจองสอน ${teacherName ? `(${teacherName})` : ''}`}` : ''}
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>
            <button onClick={() => setIsTeacherModalOpen(true)} className="w-full bg-gradient-to-r from-purple-500 to-purple-600 hover:from-purple-600 hover:to-purple-700 text-white font-bold py-3.5 rounded-xl transition flex items-center justify-center gap-2 shadow-md">
              <CheckCircle size={18} /> ยืนยันการจองห้องสอน
            </button>
          </div>
        </div>
      </main>
    </div>
  );

  const renderAdminView = () => (
    <div className="min-h-screen bg-slate-50">
      {renderHeader('Admin Dashboard', 'ระบบจัดการห้องคอมพิวเตอร์', 'bg-slate-900', <ShieldCheck size={18} />)}
      <div className="bg-white border-b border-slate-200 sticky top-[56px] z-30 overflow-x-auto">
        <div className="max-w-4xl mx-auto px-4 flex gap-1 min-w-max">
          <button onClick={() => setAdminTab('dashboard')} className={`text-sm px-5 py-3 border-b-2 transition flex items-center gap-2 ${adminTab === 'dashboard' ? 'border-blue-600 text-blue-600 font-bold' : 'border-transparent text-slate-500 hover:text-slate-700'}`}>
            <BarChart3 size={14} /> ภาพรวม
          </button>
          <button onClick={() => setAdminTab('periods')} className={`text-sm px-5 py-3 border-b-2 transition flex items-center gap-2 ${adminTab === 'periods' ? 'border-blue-600 text-blue-600 font-bold' : 'border-transparent text-slate-500 hover:text-slate-700'}`}>
            <Clock size={14} /> จัดการคาบ
          </button>
          <button onClick={() => setAdminTab('approvals')} className={`text-sm px-5 py-3 border-b-2 transition flex items-center gap-2 ${adminTab === 'approvals' ? 'border-blue-600 text-blue-600 font-bold' : 'border-transparent text-slate-500 hover:text-slate-700'}`}>
            <ClipboardCheck size={14} /> อนุมัติการจอง
            {bookings.filter(b => b.status === 'pending').length > 0 && (
              <span className="bg-amber-500 text-white text-[10px] px-1.5 py-0.5 rounded-full">
                {bookings.filter(b => b.status === 'pending').length}
              </span>
            )}
          </button>
          <button onClick={() => setAdminTab('classes')} className={`text-sm px-5 py-3 border-b-2 transition flex items-center gap-2 ${adminTab === 'classes' ? 'border-blue-600 text-blue-600 font-bold' : 'border-transparent text-slate-500 hover:text-slate-700'}`}>
            <Users size={14} /> จัดการชั้นเรียน
          </button>
          <button onClick={() => setAdminTab('settings')} className={`text-sm px-5 py-3 border-b-2 transition flex items-center gap-2 ${adminTab === 'settings' ? 'border-blue-600 text-blue-600 font-bold' : 'border-transparent text-slate-500 hover:text-slate-700'}`}>
            <Settings size={14} /> ตั้งค่า
          </button>
        </div>
      </div>
      <main className="max-w-4xl mx-auto px-4 py-6">
        {adminTab === 'dashboard' && (() => {
          const selectedMonth = selectedDate.substring(0, 7);
          const selectedYear = selectedDate.substring(0, 4);

          const targetBookings = dashboardView === 'daily' 
            ? bookings.filter(b => b.date === selectedDate)
            : dashboardView === 'monthly'
            ? bookings.filter(b => b.date.startsWith(selectedMonth))
            : bookings.filter(b => b.date.startsWith(selectedYear));

          const pendingCount = targetBookings.filter(b => b.status === 'pending').length;
          const approvedCount = targetBookings.filter(b => b.status === 'approved').length;

          let teacherClassesCount = 0;
          Object.entries(periodStatuses).forEach(([date, statuses]) => {
            if (
              (dashboardView === 'daily' && date === selectedDate) ||
              (dashboardView === 'monthly' && date.startsWith(selectedMonth)) ||
              (dashboardView === 'yearly' && date.startsWith(selectedYear))
            ) {
              teacherClassesCount += Object.values(statuses).filter(s => s === 'teach').length;
            }
          });

          let peakLabel = '-';
          let peakSubLabel = '';
          const approvedTargetBookings = targetBookings.filter(b => b.status === 'approved');

          if (approvedTargetBookings.length > 0) {
            const counts: Record<string, number> = {};
            approvedTargetBookings.forEach(b => {
              let key = '';
              if (dashboardView === 'daily') key = String(b.periodId);
              else if (dashboardView === 'monthly') key = b.date;
              else if (dashboardView === 'yearly') key = b.date.substring(0, 7);
              counts[key] = (counts[key] || 0) + 1;
            });

            let maxKey = '';
            let maxCount = 0;
            Object.entries(counts).forEach(([key, count]) => {
              if (count > maxCount) {
                maxCount = count;
                maxKey = key;
              }
            });

            if (dashboardView === 'daily') {
              peakLabel = `คาบ ${maxKey}`;
              peakSubLabel = 'ที่มีการจองมากที่สุด';
            } else if (dashboardView === 'monthly') {
              const d = new Date(maxKey);
              peakLabel = `${d.getDate()} ${d.toLocaleString('th-TH', { month: 'short' })}`;
              peakSubLabel = 'วันที่ใช้งานมากที่สุด';
            } else if (dashboardView === 'yearly') {
              const d = new Date(`${maxKey}-01`);
              peakLabel = `${d.toLocaleString('th-TH', { month: 'long' })}`;
              peakSubLabel = 'เดือนที่ใช้งานมากที่สุด';
            }
          }

          const purposeCounts: Record<string, number> = {};
          const classCounts: Record<string, number> = {};

          approvedTargetBookings.forEach(b => {
            const purpose = b.purpose || 'ไม่ระบุ';
            purposeCounts[purpose] = (purposeCounts[purpose] || 0) + 1;

            const studentClass = b.studentClass || 'ไม่ระบุ';
            classCounts[studentClass] = (classCounts[studentClass] || 0) + 1;
          });

          const purposeData = Object.entries(purposeCounts)
            .map(([name, value]) => ({ name, value }))
            .sort((a, b) => b.value - a.value);

          const classData = Object.entries(classCounts)
            .map(([name, value]) => ({ name, value }))
            .sort((a, b) => b.value - a.value);

          const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4'];

          return (
            <div className="space-y-6">
              <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                  <h2 className="text-slate-700 font-semibold text-sm flex items-center gap-2">
                    <BarChart3 size={16} className="text-blue-500" /> สถิติการใช้งาน
                  </h2>
                  <div className="flex bg-slate-100 p-1 rounded-lg w-fit">
                    <button onClick={() => setDashboardView('daily')} className={`px-4 py-1.5 text-xs font-bold rounded-md transition ${dashboardView === 'daily' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-500 hover:text-slate-700'}`}>รายวัน</button>
                    <button onClick={() => setDashboardView('monthly')} className={`px-4 py-1.5 text-xs font-bold rounded-md transition ${dashboardView === 'monthly' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-500 hover:text-slate-700'}`}>รายเดือน</button>
                    <button onClick={() => setDashboardView('yearly')} className={`px-4 py-1.5 text-xs font-bold rounded-md transition ${dashboardView === 'yearly' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-500 hover:text-slate-700'}`}>รายปี</button>
                  </div>
                </div>
                
                <div className="flex items-center gap-2">
                  <CalendarDays size={16} className="text-slate-400" />
                  {dashboardView === 'daily' && (
                    <input 
                      type="date" 
                      value={selectedDate}
                      onChange={(e) => setSelectedDate(e.target.value)}
                      className="border border-slate-200 rounded-xl px-3 py-1.5 text-sm focus:ring-2 focus:ring-blue-400 outline-none bg-slate-50"
                    />
                  )}
                  {dashboardView === 'monthly' && (
                    <input 
                      type="month" 
                      value={selectedMonth}
                      onChange={(e) => {
                        if(e.target.value) setSelectedDate(`${e.target.value}-01`);
                      }}
                      className="border border-slate-200 rounded-xl px-3 py-1.5 text-sm focus:ring-2 focus:ring-blue-400 outline-none bg-slate-50"
                    />
                  )}
                  {dashboardView === 'yearly' && (
                    <select 
                      value={selectedYear}
                      onChange={(e) => {
                        setSelectedDate(`${e.target.value}-01-01`);
                      }}
                      className="border border-slate-200 rounded-xl px-3 py-1.5 text-sm focus:ring-2 focus:ring-blue-400 outline-none bg-slate-50"
                    >
                      {Array.from({length: 5}).map((_, i) => {
                        const y = new Date().getFullYear() - 2 + i;
                        return <option key={y} value={y}>{y}</option>
                      })}
                    </select>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {/* Card 1: Pending */}
                <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5 flex flex-col">
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-10 h-10 rounded-xl bg-amber-50 flex items-center justify-center text-amber-500">
                      <Clock size={20} />
                    </div>
                    <p className="text-sm font-bold text-slate-600">รอการอนุมัติ</p>
                  </div>
                  <div className="mt-auto">
                    <h3 className="text-3xl font-black text-slate-800">
                      {pendingCount}
                    </h3>
                    <p className="text-xs text-slate-400 mt-1">รายการที่ต้องตรวจสอบ</p>
                  </div>
                </div>

                {/* Card 2: Approved */}
                <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5 flex flex-col">
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-50 flex items-center justify-center text-emerald-500">
                      <Users size={20} />
                    </div>
                    <p className="text-sm font-bold text-slate-600">ผู้ใช้งาน{dashboardView === 'daily' ? 'วันนี้' : dashboardView === 'monthly' ? 'เดือนนี้' : 'ปีนี้'}</p>
                  </div>
                  <div className="mt-auto">
                    <h3 className="text-3xl font-black text-slate-800">
                      {approvedCount}
                    </h3>
                    <p className="text-xs text-slate-400 mt-1">นักเรียนที่เข้าใช้งาน</p>
                  </div>
                </div>

                {/* Card 3: Teacher Classes */}
                <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5 flex flex-col">
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-10 h-10 rounded-xl bg-purple-50 flex items-center justify-center text-purple-500">
                      <BookOpen size={20} />
                    </div>
                    <p className="text-sm font-bold text-slate-600">คาบที่มีการสอน</p>
                  </div>
                  <div className="mt-auto">
                    <h3 className="text-3xl font-black text-slate-800">
                      {teacherClassesCount}
                    </h3>
                    <p className="text-xs text-slate-400 mt-1">จำนวนคาบที่ครูจองสอน</p>
                  </div>
                </div>

                {/* Card 4: Peak Period */}
                <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5 flex flex-col">
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center text-blue-500">
                      <TrendingUp size={20} />
                    </div>
                    <p className="text-sm font-bold text-slate-600">ยอดฮิตสุด</p>
                  </div>
                  <div className="mt-auto">
                    <h3 className="text-2xl font-black text-slate-800">
                      {peakLabel}
                    </h3>
                    <p className="text-xs text-slate-400 mt-1">{peakSubLabel || 'ไม่มีข้อมูล'}</p>
                  </div>
                </div>
              </div>

              {/* Assessment Charts Section */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-6">
                {/* Purpose Donut Chart */}
                <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5">
                  <h3 className="text-slate-700 font-semibold text-sm mb-6 flex items-center gap-2">
                    <PieChartIcon size={16} className="text-emerald-500" />
                    สัดส่วนวัตถุประสงค์การใช้งาน
                  </h3>
                  <div className="h-72 w-full">
                    {purposeData.length > 0 ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={purposeData}
                            cx="50%"
                            cy="50%"
                            innerRadius={60}
                            outerRadius={90}
                            paddingAngle={5}
                            dataKey="value"
                          >
                            {purposeData.map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                            ))}
                          </Pie>
                          <Tooltip 
                            contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)' }}
                            itemStyle={{ fontWeight: 'bold', color: '#334155' }}
                          />
                          <Legend verticalAlign="bottom" height={36} iconType="circle" />
                        </PieChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-slate-400 text-sm">ไม่มีข้อมูล</div>
                    )}
                  </div>
                </div>

                {/* Class Horizontal Bar Chart */}
                <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5">
                  <h3 className="text-slate-700 font-semibold text-sm mb-6 flex items-center gap-2">
                    <Users size={16} className="text-amber-500" />
                    สถิติการเข้าใช้งานแยกตามระดับชั้น
                  </h3>
                  <div className="h-72 w-full">
                    {classData.length > 0 ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={classData} layout="vertical" margin={{ top: 10, right: 30, left: 20, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
                          <XAxis type="number" allowDecimals={false} axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} />
                          <YAxis dataKey="name" type="category" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b', fontWeight: 'bold' }} width={60} />
                          <Tooltip 
                            cursor={{ fill: '#f1f5f9' }}
                            contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)' }}
                            labelStyle={{ fontWeight: 'bold', color: '#334155', marginBottom: '4px' }}
                          />
                          <Bar dataKey="value" name="จำนวนการจอง (ครั้ง)" fill="#f59e0b" radius={[0, 4, 4, 0]} barSize={24} />
                        </BarChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-slate-400 text-sm">ไม่มีข้อมูล</div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

        {adminTab === 'periods' && (
          <div className="space-y-6">
            <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-5 mb-6">
              <h2 className="text-slate-700 font-semibold text-sm mb-4 flex items-center gap-2">
                <CalendarDays size={16} className="text-blue-500" /> เลือกวันที่เพื่อจัดการคาบเรียน
              </h2>
              <div className="max-w-xs">
                <input 
                  type="date" 
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="w-full border border-slate-200 rounded-xl px-4 py-2.5 text-sm focus:ring-2 focus:ring-blue-400 outline-none bg-slate-50"
                />
              </div>
            </div>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {PERIODS.map(p => {
                const status = getPeriodStatus(selectedDate, p.id);
                const teacherName = getPeriodTeacher(selectedDate, p.id);
                return (
                  <div key={p.id} className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5">
                    <div className="flex items-center justify-between mb-4">
                      <div>
                        <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">คาบที่ {p.id}</span>
                        <h4 className="font-bold text-slate-800">{p.label} ({p.time})</h4>
                        {status === 'teach' && teacherName && (
                          <p className="text-xs text-blue-600 font-medium mt-1">ผู้จอง: {teacherName}</p>
                        )}
                      </div>
                      <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full uppercase ${
                        status === 'open' ? 'bg-emerald-100 text-emerald-700' : 
                        status === 'closed' ? 'bg-rose-100 text-rose-700' : 'bg-blue-100 text-blue-700'
                      }`}>
                        {status === 'open' ? 'เปิดให้จอง' : status === 'closed' ? 'ไม่ว่าง' : 'ครูจองสอน'}
                      </span>
                    </div>
                    <div className="flex gap-2">
                      <button 
                        onClick={() => updatePeriodStatus(selectedDate, p.id, 'open')}
                        className={`flex-1 text-[10px] font-bold py-2 rounded-lg border transition ${status === 'open' ? 'bg-emerald-500 text-white border-emerald-500' : 'border-slate-200 hover:bg-slate-50'}`}
                      >
                        เปิด
                      </button>
                      <button 
                        onClick={() => updatePeriodStatus(selectedDate, p.id, 'closed')}
                        className={`flex-1 text-[10px] font-bold py-2 rounded-lg border transition ${status === 'closed' ? 'bg-rose-500 text-white border-rose-500' : 'border-slate-200 hover:bg-slate-50'}`}
                      >
                        ไม่ว่าง
                      </button>
                      <button 
                        onClick={() => updatePeriodStatus(selectedDate, p.id, 'teach')}
                        className={`flex-1 text-[10px] font-bold py-2 rounded-lg border transition ${status === 'teach' ? 'bg-blue-500 text-white border-blue-500' : 'border-slate-200 hover:bg-slate-50'}`}
                      >
                        ครูสอน
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {adminTab === 'approvals' && (
          <div className="space-y-4">
            {bookings.filter(b => b.status === 'pending').length === 0 ? (
              <div className="text-center py-20 text-slate-400">
                <ClipboardCheck size={48} className="mx-auto mb-4 opacity-20" />
                <p>ไม่มีรายการรอการอนุมัติ</p>
              </div>
            ) : (
              bookings.filter(b => b.status === 'pending').map(b => (
                <div key={b.id} className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5">
                  <div className="flex items-start gap-4 mb-4">
                    <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center text-blue-600">
                      <UserIcon size={20} />
                    </div>
                    <div className="flex-1">
                      <p className="font-bold text-slate-800">{b.studentName}</p>
                      <p className="text-xs text-slate-500">{b.studentClass} • {b.studentPhone || 'ไม่มีเบอร์โทร'}</p>
                    </div>
                    <span className="bg-amber-100 text-amber-700 text-[10px] font-bold px-3 py-1 rounded-full uppercase">รออนุมัติ</span>
                  </div>
                  <div className="bg-slate-50 rounded-xl p-4 mb-4 grid grid-cols-3 gap-4 text-center">
                    <div>
                      <p className="text-[10px] text-slate-400 font-bold uppercase mb-1">เครื่อง</p>
                      <p className="text-sm font-bold text-slate-700">COM{String(b.seatId).padStart(2, '0')}</p>
                    </div>
                    <div className="border-x border-slate-200">
                      <p className="text-[10px] text-slate-400 font-bold uppercase mb-1">คาบเรียน</p>
                      <p className="text-sm font-bold text-slate-700">คาบ {b.periodId}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-400 font-bold uppercase mb-1">วันที่</p>
                      <p className="text-sm font-bold text-slate-700">{b.date}</p>
                    </div>
                  </div>
                  <div className="flex gap-3">
                    <button onClick={() => handleApprove(b.id)} className="flex-1 bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-bold py-2.5 rounded-xl transition flex items-center justify-center gap-2">
                      <CheckCircle size={16} /> อนุมัติ
                    </button>
                    <button onClick={() => handleReject(b.id)} className="flex-1 bg-rose-500 hover:bg-rose-600 text-white text-sm font-bold py-2.5 rounded-xl transition flex items-center justify-center gap-2">
                      <X size={16} /> ปฏิเสธ
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {adminTab === 'classes' && (
          <div className="space-y-6">
            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
              <h3 className="font-bold text-slate-800 mb-6 flex items-center gap-2">
                <Users size={18} className="text-blue-500" /> จัดการชั้นเรียน
              </h3>
              
              <form onSubmit={handleAddClass} className="flex gap-3 mb-8">
                <input 
                  type="text" 
                  value={newClassName}
                  onChange={(e) => setNewClassName(e.target.value)}
                  placeholder="เพิ่มชั้นเรียนใหม่ เช่น ม.1/3" 
                  className="flex-1 border border-slate-200 rounded-xl px-4 py-3 text-sm focus:ring-2 focus:ring-blue-400 outline-none bg-slate-50"
                />
                <button type="submit" className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 px-6 rounded-xl transition flex items-center gap-2">
                  <CheckCircle size={18} /> เพิ่ม
                </button>
              </form>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {studentClasses.map((className) => (
                  <div key={className} className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex items-center justify-between group">
                    <span className="font-medium text-slate-700 text-sm">{className}</span>
                    <button 
                      onClick={() => handleRemoveClass(className)}
                      className="text-slate-400 hover:text-rose-500 transition opacity-0 group-hover:opacity-100"
                      title="ลบชั้นเรียน"
                    >
                      <X size={16} />
                    </button>
                  </div>
                ))}
              </div>
              {studentClasses.length === 0 && (
                <div className="text-center py-8 text-slate-500 text-sm">
                  ยังไม่มีข้อมูลชั้นเรียน
                </div>
              )}
            </div>
          </div>
        )}

        {adminTab === 'settings' && (
          <div className="space-y-6">
            <div className="bg-white rounded-2xl border border-slate-100 shadow-sm p-6">
              <h3 className="font-bold text-slate-800 mb-6 flex items-center gap-2">
                <Sliders size={18} className="text-blue-500" /> การตั้งค่าระบบ
              </h3>
              <div className="space-y-4">
                <div className="flex items-center justify-between py-3 border-b border-slate-50">
                  <div>
                    <p className="text-sm font-bold text-slate-700">อนุมัติการจองอัตโนมัติ</p>
                    <p className="text-xs text-slate-400">อนุมัติทันทีเมื่อนักเรียนจอง</p>
                  </div>
                  <div className="w-12 h-6 bg-slate-200 rounded-full relative cursor-pointer">
                    <div className="absolute left-1 top-1 w-4 h-4 bg-white rounded-full shadow-sm"></div>
                  </div>
                </div>
                <div className="flex items-center justify-between py-3 border-b border-slate-50">
                  <div>
                    <p className="text-sm font-bold text-slate-700">แจ้งเตือนผ่าน LINE</p>
                    <p className="text-xs text-slate-400">ส่งข้อความเมื่อมีการจองใหม่</p>
                  </div>
                  <div className="w-12 h-6 bg-emerald-500 rounded-full relative cursor-pointer">
                    <div className="absolute right-1 top-1 w-4 h-4 bg-white rounded-full shadow-sm"></div>
                  </div>
                </div>
              </div>
              <button className="w-full mt-8 bg-slate-900 hover:bg-slate-800 text-white font-bold py-3.5 rounded-xl transition flex items-center justify-center gap-2">
                <Save size={18} /> บันทึกการตั้งค่า
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );

  return (
    <div className="font-sans">
      <AnimatePresence mode="wait">
        {currentView === 'login' && renderLogin()}
        {currentView === 'student' && renderStudentView()}
        {currentView === 'teacher' && renderTeacherView()}
        {currentView === 'admin' && renderAdminView()}
      </AnimatePresence>

      {/* Booking Modal */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsModalOpen(false)}
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden"
            >
              <div className="p-6 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-slate-800 text-lg">ยืนยันการจอง</h3>
                  <p className="text-sm text-blue-600 font-bold mt-0.5">
                    COM{String(selectedSeat).padStart(2, '0')} — {PERIODS.find(p => p.id === selectedPeriod)?.label}
                  </p>
                </div>
                <button onClick={() => setIsModalOpen(false)} className="w-10 h-10 flex items-center justify-center rounded-xl bg-slate-100 hover:bg-slate-200 transition text-slate-500">
                  <X size={18} />
                </button>
              </div>
              <form onSubmit={handleBookingSubmit} className="p-6 space-y-4">
                <div>
                  <label className="text-xs text-slate-500 font-bold uppercase tracking-wider block mb-2">ชื่อ-นามสกุล <span className="text-rose-500">*</span></label>
                  <input name="name" type="text" required placeholder="เช่น สมชาย ใจดี" className="w-full border border-slate-200 rounded-xl px-4 py-3 text-sm focus:ring-2 focus:ring-blue-400 outline-none bg-slate-50" />
                </div>
                <div>
                  <label className="text-xs text-slate-500 font-bold uppercase tracking-wider block mb-2">ชั้น/ห้อง <span className="text-rose-500">*</span></label>
                  <select name="class" required className="w-full border border-slate-200 rounded-xl px-4 py-3 text-sm focus:ring-2 focus:ring-blue-400 outline-none bg-slate-50">
                    <option value="">-- เลือกชั้น/ห้อง --</option>
                    {studentClasses.map(c => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs text-slate-500 font-bold uppercase tracking-wider block mb-2">เบอร์โทรศัพท์</label>
                    <input name="phone" type="tel" placeholder="08x-xxx-xxxx" className="w-full border border-slate-200 rounded-xl px-4 py-3 text-sm focus:ring-2 focus:ring-blue-400 outline-none bg-slate-50" />
                  </div>
                  <div>
                    <label className="text-xs text-slate-500 font-bold uppercase tracking-wider block mb-2">วัตถุประสงค์ <span className="text-rose-500">*</span></label>
                    <select name="purpose" required className="w-full border border-slate-200 rounded-xl px-4 py-3 text-sm focus:ring-2 focus:ring-blue-400 outline-none bg-slate-50">
                      <option value="">-- เลือกวัตถุประสงค์ --</option>
                      <option value="ทำการบ้าน/แบบฝึกหัด">ทำการบ้าน/แบบฝึกหัด</option>
                      <option value="ค้นคว้าข้อมูล/ทำโครงงาน">ค้นคว้าข้อมูล/ทำโครงงาน</option>
                      <option value="พิมพ์รายงาน/เอกสาร">พิมพ์รายงาน/เอกสาร</option>
                      <option value="เรียนออนไลน์/ทบทวนบทเรียน">เรียนออนไลน์/ทบทวนบทเรียน</option>
                      <option value="ฝึกเขียนโปรแกรม/ออกแบบ">ฝึกเขียนโปรแกรม/ออกแบบ</option>
                      <option value="อื่นๆ">อื่นๆ</option>
                    </select>
                  </div>
                </div>
                <button type="submit" className="w-full py-4 mt-4 rounded-2xl text-white font-bold text-base transition shadow-lg shadow-blue-200 flex items-center justify-center gap-2 bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800">
                  <CheckCircle size={20} /> ยืนยันการจอง
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Teacher Booking Modal */}
      <AnimatePresence>
        {isTeacherModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsTeacherModalOpen(false)}
              className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden"
            >
              <div className="p-6 border-b border-slate-100 flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-slate-800 text-lg">ยืนยันการจองห้องสอน</h3>
                  <p className="text-sm text-purple-600 font-bold mt-0.5">
                    วันที่ {selectedDate} — {PERIODS.find(p => p.id === selectedPeriod)?.label}
                  </p>
                </div>
                <button onClick={() => setIsTeacherModalOpen(false)} className="w-10 h-10 flex items-center justify-center rounded-xl bg-slate-100 hover:bg-slate-200 transition text-slate-500">
                  <X size={18} />
                </button>
              </div>
              <form onSubmit={async (e) => {
                e.preventDefault();
                const formData = new FormData(e.currentTarget);
                const teacherName = formData.get('teacherName') as string;
                await updatePeriodStatus(selectedDate, selectedPeriod, 'teach', teacherName);
                setIsTeacherModalOpen(false);
                showToast('✅ จองห้องสอนเรียบร้อยแล้ว');
              }} className="p-6 space-y-4">
                <div>
                  <label className="text-xs text-slate-500 font-bold uppercase tracking-wider block mb-2">ชื่อครูผู้สอน <span className="text-rose-500">*</span></label>
                  <input name="teacherName" type="text" required placeholder="เช่น ครูสมชาย ใจดี" className="w-full border border-slate-200 rounded-xl px-4 py-3 text-sm focus:ring-2 focus:ring-purple-400 outline-none bg-slate-50" />
                </div>
                <button type="submit" className="w-full py-4 mt-4 rounded-2xl text-white font-bold text-base transition shadow-lg shadow-purple-200 flex items-center justify-center gap-2 bg-gradient-to-r from-purple-600 to-purple-700 hover:from-purple-700 hover:to-purple-800">
                  <CheckCircle size={20} /> ยืนยันการจอง
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Toast Notification */}
      <AnimatePresence>
        {toast && (
          <motion.div 
            initial={{ opacity: 0, y: 50 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 50 }}
            className="fixed bottom-8 left-1/2 -translate-x-1/2 z-[100] bg-slate-900 text-white px-6 py-3 rounded-full shadow-2xl text-sm font-bold flex items-center gap-2"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
