export type SeatStatus = 'available' | 'occupied' | 'pending' | 'selected';

export interface Booking {
  id: string;
  seatId: number;
  periodId: number;
  date: string;
  studentName: string;
  studentClass: string;
  studentPhone?: string;
  purpose?: string;
  status: 'pending' | 'approved' | 'rejected';
  timestamp: string;
  uid?: string;
}

export interface Period {
  id: number;
  label: string;
  time: string;
  status: 'open' | 'closed' | 'teach';
}

export type View = 'login' | 'student' | 'teacher' | 'admin';
