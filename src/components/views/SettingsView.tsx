import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Download,
  LogOut,
  RotateCcw,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import { useVocab } from '../../context/VocabContext';
import { ConfirmDialog } from '../modals/ConfirmDialog';
import { PWAInstallButton } from '../pwa/PWAInstallButton';

export const SettingsView: React.FC = () => {
  const {
    storageMode,
    isSupabaseReady,
    isSupabaseAuthenticated,
    authError,
    clearAuthError,
    profile,
    localProfiles,
    updateProfile,
    switchLocalProfile,
    createAndSwitchLocalProfile,
    exportWorkspaceJson,
    importWorkspaceJson,
    resetDemoData,
    signInSupabase,
    signUpSupabase,
    signOutSupabase,
    setActiveView,
  } = useVocab();

  const [nameInput, setNameInput] = useState(profile.name);
  const [goalInput, setGoalInput] = useState<string>(String(profile.dailyGoal));
  const [savedNotice, setSavedNotice] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  useEffect(() => {
    setNameInput(profile.name);
    setGoalInput(String(profile.dailyGoal));
  }, [profile.id, profile.name, profile.dailyGoal]);

  // Local multi-profile creation
  const [newProfileName, setNewProfileName] = useState('');

  // Supabase email/password auth form (shown when Supabase env vars are configured)
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authName, setAuthName] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  // Import/Reset feedback
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [backupMessage, setBackupMessage] = useState<string | null>(null);
  const [showResetDialog, setShowResetDialog] = useState(false);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = nameInput.trim();
    const parsedGoal = Number(goalInput);
    if (!cleanName) {
      setProfileError('Lütfen profil adını boş bırakma.');
      return;
    }
    if (!Number.isFinite(parsedGoal) || parsedGoal < 1 || parsedGoal > 200) {
      setProfileError('Günlük hedef 1 ile 200 arasında olmalıdır.');
      return;
    }
    setProfileError(null);
    try {
      await updateProfile({ name: cleanName, dailyGoal: Math.round(parsedGoal) });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } catch (err) {
      setProfileError(
        err instanceof Error ? err.message : 'Ayarlar kaydedilemedi.'
      );
    }
  };

  const handleCreateLocalUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProfileName.trim()) return;
    createAndSwitchLocalProfile(newProfileName.trim());
    setNewProfileName('');
  };

  const handleExport = () => {
    const json = exportWorkspaceJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `wordly-yedek-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setBackupMessage('Kelime verilerin JSON dosyası olarak indirildi.');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const ok = await importWorkspaceJson(text);
      setBackupMessage(
        ok
          ? 'Yedek başarıyla geri yüklendi.'
          : 'Geçersiz yedek dosyası. Lütfen geçerli bir Wordly JSON dosyası seç.'
      );
    } catch {
      setBackupMessage('Dosya okunamadı.');
    } finally {
      e.target.value = '';
    }
  };

  const handleSupabaseAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthNotice(null);
    try {
      if (authMode === 'login') {
        await signInSupabase(authEmail, authPassword);
      } else {
        const result = await signUpSupabase(authEmail, authPassword, authName);
        if (result === 'needs_confirmation') {
          setAuthNotice(
            'Hesabınız oluşturuldu! E-postanıza gelen onay bağlantısına tıkladıktan sonra giriş yapabilirsiniz.'
          );
        }
      }
    } catch {
      // authError is handled in VocabContext
    } finally {
      setAuthBusy(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      {/* Mobile Sub-nav between Profile & Stats */}
      <div className="md:hidden flex items-center gap-1 p-1 bg-white border border-[#E3ECF8] rounded-xl w-fit">
        <button
          type="button"
          onClick={() => setActiveView('settings')}
          className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#1D5CE5] text-white min-h-[36px]"
        >
          Profil ve Ayarlar
        </button>
        <button
          type="button"
          onClick={() => setActiveView('stats')}
          className="px-3.5 py-1.5 text-xs font-medium rounded-lg text-[#475569] hover:text-[#0F172A] min-h-[36px]"
        >
          İstatistikler
        </button>
      </div>

      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A]">
          Profil ve Ayarlar
        </h1>
        <p className="text-sm text-[#475569] mt-1">
          Günlük çalışma hedefini belirle, kullanıcı profilini yönet ve verilerini yedekle.
        </p>
      </div>

      {/* Profile & Daily Goal */}
      <section className="rounded-2xl bg-white border border-[#E3ECF8] p-5 sm:p-6">
        <h2 className="text-base font-semibold text-[#0F172A]">Kişisel Öğrenme Hedefi</h2>
        <form onSubmit={handleSaveProfile} noValidate className="mt-4 space-y-4">
          {profileError && (
            <p role="alert" className="text-xs font-medium text-[#BE123C]">
              {profileError}
            </p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="profile-name" className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                Adın / Profil Adı
              </label>
              <input
                id="profile-name"
                type="text"
                maxLength={60}
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                className="w-full rounded-xl border border-[#E3ECF8] bg-[#F5F8FD] px-3.5 py-2.5 text-sm text-[#0F172A] focus:outline-none focus:border-[#1D5CE5] focus:bg-white min-h-[44px]"
              />
            </div>

            <div>
              <label htmlFor="daily-goal" className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                Günlük Kelime Hedefi
              </label>
              <input
                id="daily-goal"
                type="number"
                min={1}
                max={200}
                value={goalInput}
                onChange={(e) => setGoalInput(e.target.value)}
                className="w-full rounded-xl border border-[#E3ECF8] bg-[#F5F8FD] px-3.5 py-2.5 text-sm font-mono text-[#0F172A] focus:outline-none focus:border-[#1D5CE5] focus:bg-white min-h-[44px]"
              />
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="submit"
              className="rounded-xl bg-[#1D5CE5] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1446B8] transition-colors min-h-[44px]"
            >
              Ayarları Kaydet
            </button>
            {savedNotice && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#16A34A]">
                <Check className="w-4 h-4" />
                Kaydedildi
              </span>
            )}
          </div>
        </form>
      </section>

      {/* Multi-User Profile Management / Supabase Auth */}
      <section className="rounded-2xl bg-white border border-[#E3ECF8] p-5 sm:p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A] flex items-center gap-2">
              <Users className="w-4 h-4 text-[#1D5CE5]" />
              <span>Kullanıcı Hesapları ve Veri Ayrımı</span>
            </h2>
            <p className="text-xs text-[#475569] mt-1">
              {storageMode === 'supabase'
                ? 'Bulut veritabanı aktif. Kelimelerin kullanıcı kimliğinle izole şekilde saklanıyor.'
                : 'Her kullanıcı profilinin kelimeleri, kategorileri ve çalışma geçmişi ayrı tutulur.'}
            </p>
          </div>
        </div>

        {/* If Supabase is configured via env vars, offer Sign-In / Sign-Out */}
        {isSupabaseReady && (
          <div className="rounded-xl bg-[#F5F8FD] border border-[#E3ECF8] p-4">
            {isSupabaseAuthenticated ? (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-[#0F172A]">
                    Oturum Açık: {profile.email}
                  </p>
                  <p className="text-xs text-[#475569] mt-0.5">
                    Verilerin bulut hesabınla otomatik eşitleniyor.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={signOutSupabase}
                  className="inline-flex items-center gap-2 rounded-xl border border-[#E3ECF8] bg-white px-4 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#EEF3FB] min-h-[40px]"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Çıkış Yap</span>
                </button>
              </div>
            ) : (
              <form onSubmit={handleSupabaseAuth} className="space-y-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('login');
                      clearAuthError();
                      setAuthNotice(null);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                      authMode === 'login'
                        ? 'bg-[#1D5CE5] text-white'
                        : 'text-[#475569] hover:text-[#0F172A]'
                    }`}
                  >
                    Giriş Yap
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('signup');
                      clearAuthError();
                      setAuthNotice(null);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                      authMode === 'signup'
                        ? 'bg-[#1D5CE5] text-white'
                        : 'text-[#475569] hover:text-[#0F172A]'
                    }`}
                  >
                    Yeni Hesap Oluştur
                  </button>
                </div>

                {authError && (
                  <p className="text-xs text-[#E11D48]">{authError}</p>
                )}
                {authNotice && (
                  <p className="text-xs text-[#1446B8] font-medium">{authNotice}</p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {authMode === 'signup' && (
                    <input
                      type="text"
                      required
                      placeholder="Adın"
                      value={authName}
                      onChange={(e) => setAuthName(e.target.value)}
                      className="rounded-xl border border-[#E3ECF8] bg-white px-3 py-2 text-sm min-h-[42px]"
                    />
                  )}
                  <input
                    type="email"
                    required
                    placeholder="E-posta adresin"
                    value={authEmail}
                    onChange={(e) => setAuthEmail(e.target.value)}
                    className="rounded-xl border border-[#E3ECF8] bg-white px-3 py-2 text-sm min-h-[42px]"
                  />
                  <input
                    type="password"
                    required
                    minLength={6}
                    placeholder="Şifre (en az 6 karakter)"
                    value={authPassword}
                    onChange={(e) => setAuthPassword(e.target.value)}
                    className="rounded-xl border border-[#E3ECF8] bg-white px-3 py-2 text-sm min-h-[42px]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={authBusy}
                  className="rounded-xl bg-[#1D5CE5] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1446B8] min-h-[40px]"
                >
                  {authBusy
                    ? 'İşleniyor...'
                    : authMode === 'login'
                      ? 'Bulut Hesabına Giriş Yap'
                      : 'Kayıt Ol ve Eşitle'}
                </button>
              </form>
            )}
          </div>
        )}

        {/* Local Multi-Profile Switcher when in local mode */}
        {storageMode === 'local' && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {localProfiles.map((p) => {
                const isCurrent = p.id === profile.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      switchLocalProfile(p.id);
                      setNameInput(p.name);
                      setGoalInput(String(p.dailyGoal));
                    }}
                    className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold border transition-colors min-h-[40px] ${
                      isCurrent
                        ? 'bg-[#EAF1FF] border-[#1D5CE5] text-[#1446B8]'
                        : 'bg-[#F5F8FD] border-[#E3ECF8] text-[#475569] hover:text-[#0F172A]'
                    }`}
                  >
                    <span>{p.name}</span>
                    {isCurrent && <Check className="w-3.5 h-3.5" />}
                  </button>
                );
              })}
            </div>

            <form onSubmit={handleCreateLocalUser} className="flex items-center gap-2 pt-1">
              <input
                type="text"
                value={newProfileName}
                onChange={(e) => setNewProfileName(e.target.value)}
                placeholder="Yeni kullanıcı profili adı (Örn: Sınav Çalışması)"
                className="flex-1 rounded-xl border border-[#E3ECF8] bg-[#F5F8FD] px-3.5 py-2 text-sm text-[#0F172A] focus:outline-none focus:border-[#1D5CE5] focus:bg-white min-h-[42px]"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#E3ECF8] bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F5F8FD] min-h-[42px] whitespace-nowrap"
              >
                <UserPlus className="w-4 h-4 text-[#1D5CE5]" />
                <span>Profil Ekle</span>
              </button>
            </form>
          </div>
        )}
      </section>

      {/* PWA Install Section */}
      <section className="rounded-2xl bg-white border border-[#E3ECF8] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-[#0F172A]">
            Telefon ve Masaüstü Uygulaması (PWA)
          </h2>
          <p className="text-xs text-[#475569] mt-1">
            Wordly&apos;yi telefonunun ana ekranına kurarak çevrimdışı da kullanabilirsin.
          </p>
        </div>
        <PWAInstallButton variant="card" />
      </section>

      {/* Backup & Reset */}
      <section className="rounded-2xl bg-white border border-[#E3ECF8] p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-[#0F172A]">Veri Yedekleme ve Sıfırlama</h2>
          <p className="text-xs text-[#475569] mt-1">
            Tüm kelimelerini, kategorilerini ve çalışma geçmişini JSON olarak dışa aktarabilir veya geri yükleyebilirsin.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-2 rounded-xl border border-[#E3ECF8] bg-white px-4 py-2.5 text-xs font-semibold text-[#0F172A] hover:bg-[#F5F8FD] min-h-[44px]"
          >
            <Download className="w-4 h-4 text-[#1D5CE5]" />
            <span>Yedeği İndir (.json)</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-xl border border-[#E3ECF8] bg-white px-4 py-2.5 text-xs font-semibold text-[#0F172A] hover:bg-[#F5F8FD] min-h-[44px]"
          >
            <Upload className="w-4 h-4 text-[#1D5CE5]" />
            <span>Yedekten Geri Yükle</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={handleImportFile}
            className="hidden"
          />

          {storageMode === 'local' && (
            <button
              type="button"
              onClick={() => setShowResetDialog(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-[#FECDD3] bg-[#FFF1F2] px-4 py-2.5 text-xs font-semibold text-[#BE123C] hover:bg-[#FFE4E6] min-h-[44px]"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Örnek Verilere Sıfırla</span>
            </button>
          )}
        </div>

        {backupMessage && (
          <p className="text-xs font-medium text-[#1446B8]">{backupMessage}</p>
        )}
      </section>

      <ConfirmDialog
        open={showResetDialog}
        title="Verileri Sıfırla"
        description="Mevcut profilindeki tüm kelimeler ve çalışma geçmişi başlangıçtaki örnek verilere sıfırlanacak. Devam etmek istiyor musun?"
        confirmLabel="Evet, Sıfırla"
        onConfirm={() => {
          resetDemoData();
          setShowResetDialog(false);
          setBackupMessage('Örnek veriler yeniden yüklendi.');
        }}
        onCancel={() => setShowResetDialog(false)}
      />
    </div>
  );
};
