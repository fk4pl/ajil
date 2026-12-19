import { api } from '../../api/client';
import { Role } from '../../auth/types';

export interface UserSummary {
  id: string;
  email: string;
  name: string;
  role: Role;
  workshopId: string | null;
  workshopName: string | null;
  createdAt: string;
}

export interface NewWorkshopInput {
  workshopName: string;
  taxNumber: string;
  phone: string;
  address: string;
  creditLimit: number; // kuruş
  email: string;
  userName: string;
  password: string;
}

export interface CreatedWorkshop {
  workshopId: string;
  workshopName: string;
  creditLimit: number;
  paymentTermDays: number;
  policyVersion: number;
  user: UserSummary;
}

export interface NewStaffInput {
  email: string;
  name: string;
  password: string;
}

/** Admin only. */
export const usersApi = {
  list: () => api.get<UserSummary[]>('/users'),
  createStaff: (input: NewStaffInput) => api.post<UserSummary>('/users/staff', input),
  /** Workshop, credit account and first login in one step; the term comes from the policy. */
  createWorkshop: (input: NewWorkshopInput) => api.post<CreatedWorkshop>('/users/workshops', input),
};
