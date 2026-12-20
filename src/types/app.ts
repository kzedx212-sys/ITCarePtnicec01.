import type { TicketStatus, TicketUrgency, UserRole } from '../utils/itCareRules';

export type AppView =
  | 'home'
  | 'report'
  | 'track'
  | 'auth'
  | 'admin-login'
  | 'admin';

export interface Profile {
  id: number;
  uid: string | null;
  email: string;
  fullName: string;
  department: string;
  phone: string;
  role: UserRole;
  authProvider: string;
  createdAt: string;
}

export interface SummaryStats {
  total: number;
  pending: number;
  accepted: number;
  inProgress: number;
  waitingParts: number;
  completed: number;
  unrepairable: number;
  active: number;
  activeTechnicians: number;
}

export interface Announcement {
  id: number;
  title: string;
  content: string;
  category: 'general' | 'maintenance' | 'urgent' | string;
  imageUrl?: string | null;
  isPublished: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface Technician {
  id: number;
  name: string;
  specialty: string;
  email?: string | null;
  phone?: string | null;
  avatarUrl?: string | null;
  isActive: boolean;
  createdAt?: string;
}

export interface RepairUpdate {
  id: number;
  status: TicketStatus | string;
  note: string;
  updatedByName: string;
  createdAt: string;
}

export interface TicketImageMeta {
  id: number;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
}

export interface PublicTicketDetail {
  id: number;
  ticketCode: string;
  category: string;
  reporterDisplay: string;
  isAnonymous: boolean;
  location: string;
  assetNumber: string;
  description: string;
  urgency: TicketUrgency | string;
  status: TicketStatus | string;
  createdAt: string;
  updatedAt: string;
  technician: {
    name: string;
    specialty: string;
    avatarUrl: string;
  } | null;
  updates: RepairUpdate[];
  images: TicketImageMeta[];
}

export interface TicketListItem {
  id: number;
  ticketCode: string;
  category: string;
  reporterDisplay?: string;
  isAnonymous: boolean;
  location: string;
  assetNumber?: string | null;
  description: string;
  urgency: string;
  status: string;
  assignedTechnicianId?: number | null;
  technicianName?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminDashboardResponse {
  summary: Omit<SummaryStats, 'activeTechnicians'>;
  categoryStats: Array<{ name: string; value: number }>;
  dailyTrend: Array<{ date: string; total: number }>;
  tickets: TicketListItem[];
  technicians: Technician[];
}
