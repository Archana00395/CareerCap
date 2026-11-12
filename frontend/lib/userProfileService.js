// User Profile Service for storing and syncing user registration data across all portals
import { calculateAssessmentResults } from './careerAssessmentEngine';

const STORAGE_KEY = 'pathfinders_user_profile_v3';
const DEMO_PROFILE_KEY = 'pathfinders_local_demo_profile_v1';
const SYNTHETIC_PROFILES_KEY = 'pathfinders_synthetic_profiles_v1';
const DEMO_ROLE_COOKIE = 'pathfinders_demo_role';

const DEFAULT_PROFILE = {
  id: 'guest_user',
  fullName: '',
  firstName: '',
  middleName: '',
  lastName: '',
  email: '',
  phone: '',
  role: 'student', // 'student' | 'parent' | 'switch'
  currentJobRole: 'Software Engineering',
  currentIndustry: 'IT / Software',
  expYears: '5 Years',
  targetPivot: 'AI & Data Science Specialist',
  switchReason: 'Higher Salary & Industry Growth',
  educationLevel: '',
  age: '',
  academicStream: '',
  currentSemester: '',
  semesterClass: '',
  classYear: '',
  academicAchievements: '',
  favoriteSubjects: [],
  schoolName: '',
  collegeName: '',
  degree: '',
  branchMajor: '',
  targetGoal: '',
  avatarUrl: null,
  preferredLanguage: 'en',
  academicCompleted: false,
  rapidFireCompleted: false,
  rapidFireResult: null,
  adaptiveFollowupQuestions: [],
  assessmentCompleted: false,
  assessmentAnswers: {}, // Clean: never prefill answers for fresh accounts
  chatbotCompleted: false,
  chatbotResult: null,
  chatbotKeywords: [],
  matchScore: 0,
  skillsList: [],
  assessmentResults: null,
};

function ensureProfileHydrated(profile) {
  const merged = { ...DEFAULT_PROFILE, ...profile };
  
  // Migration: If legacy mock data had 'Undergraduate' without degree, normalize default to 'Class 8–10'
  if (merged.educationLevel === 'Undergraduate' && (!merged.degree || merged.degree === '') && (!merged.branchMajor || merged.branchMajor === '')) {
    merged.educationLevel = 'Class 8–10';
  }

  // Only calculate assessment results if the user has actually answered assessment questions
  const hasAnswers = Boolean(
    merged.assessmentAnswers &&
    typeof merged.assessmentAnswers === 'object' &&
    Object.keys(merged.assessmentAnswers).length > 0
  );

  let assessmentResults = null;
  let matchScore = 0;
  let skillsList = [];

  if (hasAnswers) {
    assessmentResults = calculateAssessmentResults(merged.assessmentAnswers, merged.targetPivot);
    matchScore = assessmentResults?.matchScore || 0;
    skillsList = assessmentResults?.skillsList || [];
  }

  const targetPivot = merged.targetPivot || (assessmentResults ? assessmentResults.pivotTarget : '');

  return {
    ...merged,
    targetPivot,
    matchScore,
    skillsList,
    assessmentResults
  };
}

function normalizeEmail(email) {
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

function readSyntheticProfiles() {
  if (typeof window === 'undefined' || process.env.NODE_ENV === 'production') return [];
  try {
    const stored = JSON.parse(localStorage.getItem(SYNTHETIC_PROFILES_KEY) || '[]');
    const profiles = Array.isArray(stored)
      ? stored.filter((profile) => profile?.isSynthetic === true
        && profile.authMode === 'demo'
        && profile.id
        && ['parent', 'student'].includes(profile.role)
        && normalizeEmail(profile.email))
      : [];
    const byId = new Map(profiles.map((profile) => [profile.id, profile]));
    const legacyKeys = [STORAGE_KEY, DEMO_PROFILE_KEY];
    for (let index = 0; index < localStorage.length; index += 1) {
      const key = localStorage.key(index);
      if (key?.startsWith('pathfinders_user_profile_')) legacyKeys.push(key);
    }
    legacyKeys.forEach((key) => {
      try {
        const profile = JSON.parse(localStorage.getItem(key) || 'null');
        if (profile?.isSynthetic === true && profile.authMode === 'demo' && profile.id
          && ['parent', 'student'].includes(profile.role) && normalizeEmail(profile.email)) {
          byId.set(profile.id, profile);
        }
      } catch {}
    });
    const migrated = [...byId.values()];
    if (migrated.length !== profiles.length) {
      localStorage.setItem(SYNTHETIC_PROFILES_KEY, JSON.stringify(migrated));
    }
    return migrated;
  } catch (error) {
    console.warn('Could not read synthetic demo profiles:', error);
    try { localStorage.removeItem(SYNTHETIC_PROFILES_KEY); } catch {}
    return [];
  }
}

function storeSyntheticProfile(profile) {
  if (typeof window === 'undefined' || process.env.NODE_ENV === 'production'
    || profile?.isSynthetic !== true || profile.authMode !== 'demo'
    || !['parent', 'student'].includes(profile.role) || !profile.id || !normalizeEmail(profile.email)) return;
  try {
    const profiles = readSyntheticProfiles();
    const snapshot = ensureProfileHydrated(profile);
    const next = profiles.filter((item) => item.id !== snapshot.id);
    next.push(snapshot);
    localStorage.setItem(SYNTHETIC_PROFILES_KEY, JSON.stringify(next));
  } catch (error) {
    console.warn('Could not save synthetic demo profile:', error);
  }
}

export const userProfileService = {
  getActiveUserId() {
    if (typeof window === 'undefined') return 'default_guest';
    let uid = localStorage.getItem('pathfinders_active_user_id');
    if (!uid) {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const p = JSON.parse(raw);
          if (p.id) uid = p.id;
          else if (p.email) uid = `usr_${p.email.replace(/[^a-zA-Z0-9]/g, '_')}`;
        }
      } catch (e) {}
      if (!uid) uid = 'default_user';
      localStorage.setItem('pathfinders_active_user_id', uid);
    }
    return uid;
  },

  setActiveUserId(uid) {
    if (typeof window === 'undefined') return;
    localStorage.setItem('pathfinders_active_user_id', uid);
  },

  clearTransientState() {
    if (typeof window === 'undefined') return;
    try {
      [
        'pathfinders_student_assessment',
        'pathfinders_chatbot_completed',
        'pathfinders_saved_careers',
        'pathfinders_selected_roadmap_career',
        'pathfinders_selected_roadmap_slug',
        'pathfinders_rapid_fire_active_session_v1',
        'pathfinders_rapid_fire_session_v1',
      ].forEach((key) => localStorage.removeItem(key));
      sessionStorage.clear();
    } catch (e) {}
  },

  clearAuthenticatedProfile() {
    if (typeof window === 'undefined') return;
    try {
      const activeId = localStorage.getItem('pathfinders_active_user_id');
      if (activeId && activeId !== 'default_user' && activeId !== 'default_guest') {
        localStorage.removeItem(this.getUserStorageKey(activeId));
      }
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(DEMO_PROFILE_KEY);
      document.cookie = `${DEMO_ROLE_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
      localStorage.setItem('pathfinders_active_user_id', 'default_user');
      this.clearTransientState();
      window.dispatchEvent(new CustomEvent('pathfinders_profile_updated', {
        detail: ensureProfileHydrated({ ...DEFAULT_PROFILE, id: 'default_user' }),
      }));
    } catch (error) {
      console.warn('Failed to clear signed-in profile:', error);
    }
  },

  hydrateProfile(profile) {
    if (typeof window === 'undefined' || !profile?.id) return;
    const hydrated = ensureProfileHydrated(profile);
    try {
      this.setActiveUserId(hydrated.id);
      localStorage.setItem(this.getUserStorageKey(hydrated.id), JSON.stringify(hydrated));
      localStorage.setItem(STORAGE_KEY, JSON.stringify(hydrated));
      window.dispatchEvent(new CustomEvent('pathfinders_profile_updated', { detail: hydrated }));
    } catch (e) {
      console.warn('Failed to hydrate user profile:', e);
    }
  },

  getUserStorageKey(uid = null) {
    const activeId = uid || this.getActiveUserId();
    return `pathfinders_user_profile_${activeId}`;
  },

  getProfile(targetUserId = null) {
    let loaded = { ...DEFAULT_PROFILE };
    if (typeof window !== 'undefined') {
      try {
        const userKey = this.getUserStorageKey(targetUserId);
        let raw = localStorage.getItem(userKey);
        if (!raw && !targetUserId) {
          // Fallback to legacy shared key if user-scoped key doesn't exist yet
          raw = localStorage.getItem(STORAGE_KEY);
        }
        if (raw) {
          loaded = JSON.parse(raw);
        }
      } catch (e) {
        console.warn('Failed to load user profile from localStorage:', e);
      }
    }
    
    return ensureProfileHydrated(loaded);
  },

  getDemoProfile() {
    if (process.env.NODE_ENV === 'production' || typeof window === 'undefined') return null;
    try {
      const profile = JSON.parse(localStorage.getItem(DEMO_PROFILE_KEY) || 'null');
      if (profile?.authMode === 'demo' && profile.id && ['student', 'parent', 'switch'].includes(profile.role)) {
        return ensureProfileHydrated(profile);
      }
    } catch (error) {
      console.warn('Failed to load local demo profile:', error);
    }
    return null;
  },

  getSyntheticStudentByEmail(email) {
    if (process.env.NODE_ENV === 'production' || typeof window === 'undefined') return null;
    const match = normalizeEmail(email);
    if (!match) return null;
    return readSyntheticProfiles().find((profile) => profile.role === 'student' && normalizeEmail(profile.email) === match) || null;
  },

  startDemoSession(accountData = {}) {
    if (process.env.NODE_ENV === 'production' || typeof window === 'undefined') return null;
    const email = normalizeEmail(accountData.email);
    const role = ['parent', 'student'].includes(accountData.role) ? accountData.role : 'student';
    const existing = email
      ? readSyntheticProfiles().find((profile) => profile.role === role && normalizeEmail(profile.email) === email)
      : null;
    let profile;
    if (existing) {
      profile = ensureProfileHydrated(existing);
      this.setActiveUserId(profile.id);
      try {
        localStorage.setItem(this.getUserStorageKey(profile.id), JSON.stringify(profile));
        localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
      } catch (error) {
        console.warn('Could not restore synthetic demo profile:', error);
      }
    } else {
      profile = this.createNewUser({ ...accountData, authMode: 'demo', isSynthetic: true });
    }
    try {
      localStorage.setItem(DEMO_PROFILE_KEY, JSON.stringify(profile));
      document.cookie = `${DEMO_ROLE_COOKIE}=${profile.role}; Path=/; Max-Age=43200; SameSite=Lax`;
      storeSyntheticProfile(profile);
    } catch (error) {
      console.warn('Failed to start local demo session:', error);
    }
    return profile;
  },

  clearDemoSession() {
    if (typeof window === 'undefined') return;
    try {
      localStorage.removeItem(DEMO_PROFILE_KEY);
      document.cookie = `${DEMO_ROLE_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
    } catch (error) {
      console.warn('Failed to clear local demo session:', error);
    }
  },

  saveProfile(profileData, targetUserId = null) {
    const current = this.getProfile(targetUserId);
    const updatedRaw = { ...current, ...profileData };

    const targetPivotRole = profileData.targetPivot || updatedRaw.targetPivot;
    const hasAnswers = Boolean(
      updatedRaw.assessmentAnswers &&
      typeof updatedRaw.assessmentAnswers === 'object' &&
      Object.keys(updatedRaw.assessmentAnswers).length > 0
    );

    const newResults = hasAnswers
      ? calculateAssessmentResults(updatedRaw.assessmentAnswers, targetPivotRole)
      : null;
    
    updatedRaw.assessmentResults = newResults;
    updatedRaw.targetPivot = targetPivotRole || (newResults ? newResults.pivotTarget : '');
    updatedRaw.matchScore = newResults ? newResults.matchScore : 0;
    updatedRaw.skillsList = newResults ? newResults.skillsList : [];

    const hydrated = ensureProfileHydrated(updatedRaw);

    if (typeof window !== 'undefined') {
      try {
        const userKey = this.getUserStorageKey(targetUserId || hydrated.id);
        localStorage.setItem(userKey, JSON.stringify(hydrated));
        localStorage.setItem(STORAGE_KEY, JSON.stringify(hydrated));
        if (hydrated.authMode === 'demo') {
          localStorage.setItem(DEMO_PROFILE_KEY, JSON.stringify(hydrated));
        storeSyntheticProfile(hydrated);
        }
        window.dispatchEvent(new CustomEvent('pathfinders_profile_updated', { detail: hydrated }));
        // Keep the local cache responsive while persisting signed-in profiles server-side.
        if (hydrated.id && hydrated.id !== 'guest_user' && hydrated.id !== 'default_guest' && hydrated.authMode !== 'demo') {
          fetch('/api/profile', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ profile: hydrated }),
          }).catch(() => {});
        }
      } catch (e) {
        console.warn('Failed to save user profile to localStorage:', e);
      }
    }
    return hydrated;
  },

  // Start fresh registration for a new user, clearing all previous answers, scores, and history
  createNewUser(accountData = {}) {
    const cleanEmail = (accountData.email || '').trim().toLowerCase();
    const newId = `usr_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    
    // Clear all prior shared assessment and chat sessions from storage
    if (typeof window !== 'undefined') {
      try {
        localStorage.removeItem('pathfinders_student_assessment');
        localStorage.removeItem('pathfinders_chatbot_completed');
        localStorage.removeItem('pathfinders_saved_careers');
        localStorage.removeItem('pathfinders_selected_roadmap_career');
        localStorage.removeItem('pathfinders_selected_roadmap_slug');
        localStorage.removeItem('pathfinders_rapid_fire_active_session_v1');
        localStorage.removeItem('pathfinders_rapid_fire_session_v1');
        localStorage.removeItem(`pathfinders_student_assessment_${newId}`);
        localStorage.removeItem(`pathfinders_chatbot_completed_${newId}`);
        localStorage.removeItem(`pathfinders_saved_careers_${newId}`);
        sessionStorage.clear();
      } catch (e) {}
    }

    this.setActiveUserId(newId);

    const freshProfile = {
      ...DEFAULT_PROFILE,
      ...accountData,
      id: newId,
      authMode: accountData.authMode || 'local',
      isSynthetic: accountData.isSynthetic === true,
      fullName: (accountData.fullName || '').trim(),
      firstName: (accountData.firstName || '').trim(),
      middleName: (accountData.middleName || '').trim(),
      lastName: (accountData.lastName || '').trim(),
      email: cleanEmail,
      phone: (accountData.phone || '').trim(),
      role: accountData.role || 'student',
      avatarUrl: accountData.avatarUrl || null,
      educationLevel: accountData.educationLevel || '',
      academicStream: accountData.academicStream || '',
      schoolName: accountData.schoolName || '',
      collegeName: accountData.collegeName || '',
      degree: accountData.degree || '',
      branchMajor: accountData.branchMajor || '',
      favoriteSubjects: accountData.favoriteSubjects || [],
      academicCompleted: false,
      rapidFireCompleted: false,
      rapidFireResult: null,
      adaptiveFollowupQuestions: [],
      assessmentCompleted: false,
      assessmentAnswers: {}, // 100% clean, no prefilled answers
      chatbotCompleted: false,
      chatbotResult: null,
      chatbotKeywords: [],
      matchScore: 0,
      skillsList: [],
      assessmentResults: null,
      createdAt: new Date().toISOString()
    };

    if (typeof window !== 'undefined') {
      try {
        const userKey = this.getUserStorageKey(newId);
        localStorage.setItem(userKey, JSON.stringify(freshProfile));
        localStorage.setItem(STORAGE_KEY, JSON.stringify(freshProfile));
        storeSyntheticProfile(freshProfile);
        window.dispatchEvent(new CustomEvent('pathfinders_profile_updated', { detail: freshProfile }));
      } catch (e) {}
    }

    return freshProfile;
  },

  saveRapidFireResult(analysis, followups = []) {
    return this.saveProfile({
      rapidFireCompleted: true,
      rapidFireResult: analysis,
      adaptiveFollowupQuestions: followups,
    });
  },

  clearRapidFireResult() {
  const current = this.getProfile();
  const updated = {
    ...current,
    rapidFireCompleted: false,
    rapidFireResult: null,
    adaptiveFollowupQuestions: [],
    adaptiveFollowupAnswers: {}
  };
    if (typeof window !== 'undefined') {
      try {
        localStorage.removeItem('pathfinders_rapid_fire_active_session_v1');
        sessionStorage.removeItem('pathfinders_rapid_fire_active_session_v1');
      } catch (e) {}
    }
    return this.saveProfile(updated);
  },

  saveChatbotResult(chatData = {}) {
    return this.saveProfile({
      chatbotCompleted: true,
      chatbotResult: chatData,
      chatbotKeywords: chatData.keywords || [],
    });
  },

  getLanguageForRole(role = 'student') {
    if (typeof window === 'undefined') return 'en';
    try {
      const roleSpecificKey = `pathfinders_language_role_${role}`;
      const saved = localStorage.getItem(roleSpecificKey);
      if (saved) return saved;

      const profile = this.getProfile();
      return profile.preferredLanguage || 'en';
    } catch {
      return 'en';
    }
  },

  setLanguageForRole(role = 'student', langCode = 'en') {
    if (typeof window === 'undefined') return;
    try {
      const roleSpecificKey = `pathfinders_language_role_${role}`;
      localStorage.setItem(roleSpecificKey, langCode);
      const current = this.getProfile();
      this.saveProfile({ ...current, preferredLanguage: langCode });
    } catch (e) {
      console.warn('Failed to persist language for role:', e);
    }
  },
};
