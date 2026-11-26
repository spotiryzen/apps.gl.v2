import React, { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Lock, Mail, LogIn, AlertTriangle } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { isSupabaseConfigured } from '../lib/supabase';

export function LoginPage() {
  const { session, signIn } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (session) {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!email.trim() || !password) {
      setErrorMsg('Email dan password wajib diisi.');
      return;
    }

    setSubmitting(true);
    const { error } = await signIn(email.trim(), password);
    setSubmitting(false);

    if (error) {
      setErrorMsg(error === 'Invalid login credentials' ? 'Email atau password salah.' : error);
      return;
    }

    showToast('Selamat datang di Gleh Laundry POS!', 'success');
    navigate('/', { replace: true });
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="flex justify-center mb-6">
          <img src="/logo.svg" alt="Gleh Laundry" className="h-14 w-auto" />
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-slate-200/80 p-6 sm:p-8">
          <div className="mb-6">
            <h1 className="text-xl font-bold text-slate-900">Masuk ke Kasir POS</h1>
            <p className="text-sm text-slate-500 mt-1">
              Gunakan akun admin atau kasir yang terdaftar di Supabase Auth.
            </p>
          </div>

          {!isSupabaseConfigured && (
            <div className="mb-5 rounded-xl bg-amber-50 border border-amber-200 p-3.5 flex items-start gap-2.5 text-amber-800 text-xs">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <div>
                <p className="font-semibold">Environment Supabase belum dikonfigurasi</p>
                <p className="mt-0.5 text-amber-700">
                  Salin <code className="font-mono">.env.example</code> menjadi{' '}
                  <code className="font-mono">.env</code> dan isi kredensial Supabase Anda.
                </p>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="mb-4 rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700 font-medium">
              {errorMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">Email</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="kasir@glehlaundry.id"
                  autoComplete="email"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-[#0284C7] transition"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-700 mb-1.5">Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50/50 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-[#0284C7] transition"
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full flex items-center justify-center gap-2 bg-[#0284C7] hover:bg-[#0369A1] disabled:opacity-60 text-white font-semibold py-2.5 px-4 rounded-xl shadow-sm transition cursor-pointer"
            >
              {submitting ? (
                <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
              ) : (
                <LogIn className="w-4 h-4" />
              )}
              <span>{submitting ? 'Memproses...' : 'Masuk'}</span>
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-slate-100">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
              Demo Credentials Helper
            </p>
            <div className="rounded-xl bg-sky-50/70 border border-sky-100 p-3 text-xs text-slate-600 space-y-1">
              <p>
                <span className="font-semibold text-slate-800">Admin:</span>{' '}
                <code className="font-mono text-[#0284C7]">admin@glehlaundry.id</code> /{' '}
                <code className="font-mono">admin12345</code>
              </p>
              <p>
                <span className="font-semibold text-slate-800">Kasir:</span>{' '}
                <code className="font-mono text-[#0284C7]">kasir@glehlaundry.id</code> /{' '}
                <code className="font-mono">kasir12345</code>
              </p>
              <p className="text-[11px] text-slate-500 pt-1">
                *Buat user di Supabase Auth Dashboard dengan metadata{' '}
                <code className="font-mono">{'{"role":"admin"}'}</code> untuk akses admin.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
