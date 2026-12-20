import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatMoney, parseLiraToKurus } from '../../api/money';
import { usersApi } from './usersApi';
import { formatDate } from '../../format/date';

const ROLE_LABEL = {
  SUPPLIER_ADMIN: 'Supplier admin',
  SUPPLIER_STAFF: 'Supplier staff',
  WORKSHOP: 'Workshop',
} as const;

const inputClass = 'rounded border border-slate-300 px-2 py-1';

/**
 * Admin screen: every user, a form to open a new workshop (workshop, credit
 * account and first login together) and a form to add a staff user.
 */
export function UsersPage() {
  const users = useQuery({ queryKey: ['users'], queryFn: usersApi.list });

  return (
    <section className="max-w-5xl space-y-6">
      <h1 className="text-2xl font-semibold">Users</h1>
      <div className="grid gap-6 lg:grid-cols-2">
        <NewWorkshopForm />
        <NewStaffForm />
      </div>
      {users.isError && <p className="text-red-600">{users.error.message}</p>}
      {users.data && (
        <table className="w-full bg-white text-sm">
          <thead className="border-b text-left text-slate-500">
            <tr>
              <th className="p-2">Name</th>
              <th className="p-2">Email</th>
              <th className="p-2">Role</th>
              <th className="p-2">Workshop</th>
              <th className="p-2">Created</th>
            </tr>
          </thead>
          <tbody>
            {users.data.map((u) => (
              <tr key={u.id} className="border-b">
                <td className="p-2">{u.name}</td>
                <td className="p-2">{u.email}</td>
                <td className="p-2">{ROLE_LABEL[u.role]}</td>
                <td className="p-2">{u.workshopName ?? '–'}</td>
                <td className="p-2">{formatDate(u.createdAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

const EMPTY_WORKSHOP = {
  workshopName: '',
  taxNumber: '',
  phone: '',
  address: '',
  creditLimit: '',
  userName: '',
  email: '',
  password: '',
};

function NewWorkshopForm() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState(EMPTY_WORKSHOP);
  const limit = form.creditLimit.trim() === '0' ? 0 : parseLiraToKurus(form.creditLimit);
  const create = useMutation({
    mutationFn: () => usersApi.createWorkshop({ ...form, creditLimit: limit! }),
    onSuccess: () => {
      setForm(EMPTY_WORKSHOP);
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: ['reports'] });
    },
  });
  const field = (key: keyof typeof EMPTY_WORKSHOP, label: string, type = 'text') => (
    <label className="flex flex-col">
      <span className="text-xs text-slate-500">{label}</span>
      <input
        type={type}
        value={form[key]}
        onChange={(e) => setForm({ ...form, [key]: e.target.value })}
        className={inputClass}
        required
      />
    </label>
  );

  return (
    <form
      className="space-y-2 rounded border border-slate-200 bg-white p-4 text-sm"
      onSubmit={(e) => {
        e.preventDefault();
        if (limit !== null) create.mutate();
      }}
    >
      <h2 className="text-lg font-semibold">New workshop</h2>
      <div className="grid grid-cols-2 gap-2">
        {field('workshopName', 'Workshop name')}
        {field('taxNumber', 'Tax number (10 or 11 digits)')}
        {field('phone', 'Phone')}
        {field('creditLimit', 'Credit limit (TRY)')}
      </div>
      {field('address', 'Address')}
      <p className="pt-2 text-xs font-medium text-slate-600">First login user</p>
      <div className="grid grid-cols-2 gap-2">
        {field('userName', 'Name')}
        {field('email', 'Email', 'email')}
        {field('password', 'Password (at least 8 characters)', 'password')}
      </div>
      <p className="text-xs text-slate-500">
        The payment term is the policy&apos;s default term for new accounts; it can be changed later
        on Workshops &amp; credit.
      </p>
      {form.creditLimit !== '' && limit === null && (
        <p className="text-red-600">Enter a credit limit such as 20.000 or 0.</p>
      )}
      {create.isError && <p className="text-red-600">{create.error.message}</p>}
      {create.isSuccess && (
        <p className="text-green-700">
          {create.data.workshopName} opened with a limit of {formatMoney(create.data.creditLimit)}{' '}
          and a {create.data.paymentTermDays}-day term (policy v{create.data.policyVersion}).
        </p>
      )}
      <button
        type="submit"
        disabled={limit === null || create.isPending}
        className="rounded bg-green-700 px-3 py-1.5 text-white hover:bg-green-600 disabled:opacity-50"
      >
        Create workshop
      </button>
    </form>
  );
}

const EMPTY_STAFF = { name: '', email: '', password: '' };

function NewStaffForm() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState(EMPTY_STAFF);
  const create = useMutation({
    mutationFn: () => usersApi.createStaff(form),
    onSuccess: () => {
      setForm(EMPTY_STAFF);
      queryClient.invalidateQueries({ queryKey: ['users'] });
    },
  });

  return (
    <form
      className="space-y-2 rounded border border-slate-200 bg-white p-4 text-sm"
      onSubmit={(e) => {
        e.preventDefault();
        create.mutate();
      }}
    >
      <h2 className="text-lg font-semibold">New staff user</h2>
      {(['name', 'email', 'password'] as const).map((key) => (
        <label key={key} className="flex flex-col">
          <span className="text-xs text-slate-500">
            {key === 'password'
              ? 'Password (at least 8 characters)'
              : key[0].toUpperCase() + key.slice(1)}
          </span>
          <input
            type={key === 'name' ? 'text' : key}
            value={form[key]}
            onChange={(e) => setForm({ ...form, [key]: e.target.value })}
            className={inputClass}
            required
          />
        </label>
      ))}
      {create.isError && <p className="text-red-600">{create.error.message}</p>}
      {create.isSuccess && <p className="text-green-700">{create.data.name} can now log in.</p>}
      <button
        type="submit"
        disabled={create.isPending}
        className="rounded bg-slate-900 px-3 py-1.5 text-white hover:bg-slate-700 disabled:opacity-50"
      >
        Add staff user
      </button>
    </form>
  );
}
