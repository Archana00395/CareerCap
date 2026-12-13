import { userProfileService } from '@/lib/userProfileService';

const STORAGE_KEY = 'careercap_synthetic_link_requests_v1';
const listeners = new Set();
const EMPTY_CHILD_PROFILE = {
  id: '', firstName: '', lastName: '', fullName: '', grade: '', school: '', stream: '',
  streamCode: '', dominantTrait: '', dominantTraitIcon: '', milestoneProgress: 0,
  interestScores: [], topCareerMatches: [],
};
const INITIAL_STATE = {
  status: 'not_linked', parentName: '', childEmail: '', inviteCode: '', inviteUrl: '',
  inviteExpiresAt: null, sharingLevel: 'summary_only', requestTimestamp: null,
  lastActionMessage: '', childProfile: EMPTY_CHILD_PROFILE, requests: [], children: [],
  lastResentAt: null, resendCount: 0,
  isSynthetic: false, connectionType: 'none',
};

function safeReadRequests() {
  if (typeof window === 'undefined') return [];
  try {
    const value = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || '[]');
    if (!Array.isArray(value)) throw new Error('Stored link requests are not an array.');
    return value.filter((item) => item && typeof item.id === 'string'
      && typeof item.parentEmail === 'string' && typeof item.studentEmail === 'string'
      && ['pending', 'accepted', 'declined', 'cancelled'].includes(item.status));
  } catch (error) {
    console.warn('Could not read synthetic link requests:', error);
    try { window.localStorage.removeItem(STORAGE_KEY); } catch {}
    return [];
  }
}

function writeRequests(requests) {
  if (typeof window === 'undefined') throw new Error('Synthetic linking is only available in a browser.');
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(requests));
  } catch (error) {
    console.warn('Could not save synthetic link requests:', error);
    throw new Error('Unable to save the demo link request in this browser.');
  }
  notify();
  return requests;
}

function normalizedEmail(email) {
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

function activeDemoProfile() {
  if (process.env.NODE_ENV === 'production') return null;
  const profile = userProfileService.getDemoProfile();
  if (!profile?.id || !profile.email || !profile.isSynthetic || profile.authMode !== 'demo') return null;
  return profile;
}

function shortStream(profile) {
  return profile.academicStream || profile.stream || profile.streamCode || '';
}

function studentSnapshot(profile) {
  const fullName = profile.fullName || [profile.firstName, profile.lastName].filter(Boolean).join(' ') || profile.email;
  const stream = shortStream(profile);
  return {
    id: profile.id,
    email: normalizedEmail(profile.email),
    firstName: profile.firstName || fullName.split(/\s+/)[0] || '',
    lastName: profile.lastName || '',
    fullName,
    grade: profile.educationLevel || profile.semesterClass || profile.classYear || '',
    school: profile.schoolName || profile.collegeName || '',
    stream,
    streamCode: stream.split(/[\s(/-]/)[0] || '',
    dominantTrait: profile.assessmentResults?.dominantTrait || '',
    dominantTraitIcon: '',
    milestoneProgress: profile.assessmentCompleted ? 100 : 0,
    interestScores: [],
    topCareerMatches: [],
  };
}

function currentState() {
  const actor = activeDemoProfile();
  if (!actor) return { ...INITIAL_STATE };

  const email = normalizedEmail(actor.email);
  const all = safeReadRequests();
  const requests = actor.role === 'parent'
    ? all.filter((item) => item.parentId === actor.id && item.parentEmail === email)
    : actor.role === 'student'
      ? all.filter((item) => item.studentId === actor.id && item.studentEmail === email)
      : [];
  const sorted = requests.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const focused = sorted.find((item) => item.status === 'accepted')
    || sorted.find((item) => item.status === 'pending')
    || sorted[0];
  const children = actor.role === 'parent'
    ? sorted.filter((item) => item.status === 'accepted').map((item) => ({
      ...item.studentProfile,
      requestId: item.id,
      sharingLevel: item.sharingLevel,
      connectionType: 'synthetic_demo',
    }))
    : [];

  if (!focused) {
    return {
      ...INITIAL_STATE,
      requests: sorted,
      children,
      isSynthetic: true,
      connectionType: 'synthetic_demo',
      activeUser: { id: actor.id, role: actor.role, email },
    };
  }

  const student = focused.studentProfile || EMPTY_CHILD_PROFILE;
  return {
    ...INITIAL_STATE,
    status: focused.status === 'accepted' ? 'linked' : focused.status === 'cancelled' ? 'not_linked' : focused.status,
    parentName: focused.parentName,
    childEmail: focused.studentEmail,
    sharingLevel: focused.sharingLevel,
    requestTimestamp: focused.createdAt,
    lastResentAt: focused.lastResentAt || null,
    resendCount: focused.resendCount || 0,
    childProfile: { ...EMPTY_CHILD_PROFILE, ...student },
    requests: sorted,
    children,
    isSynthetic: true,
    connectionType: 'synthetic_demo',
    activeUser: { id: actor.id, role: actor.role, email },
    focusedRequestId: focused.id,
  };
}

function notify() {
  const state = currentState();
  listeners.forEach((listener) => listener(state));
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('careercap_link_state_change', { detail: state }));
  }
}

function requireDemoRole(role) {
  const actor = activeDemoProfile();
  if (!actor) {
    throw new Error(process.env.NODE_ENV === 'production'
      ? 'Synthetic demo linking is unavailable in production.'
      : 'Sign in with a synthetic demo account to use demo linking.');
  }
  if (actor.role !== role) throw new Error(`Only a synthetic ${role} demo account can do that.`);
  return actor;
}

function updateRequest(requestId, update, expectedRole, allowedStatuses = []) {
  const actor = requireDemoRole(expectedRole);
  const email = normalizedEmail(actor.email);
  const requests = safeReadRequests();
  const index = requests.findIndex((item) => item.id === requestId);
  if (index < 0) throw new Error('This demo link request no longer exists.');
  const request = requests[index];
  if (allowedStatuses.length && !allowedStatuses.includes(request.status)) {
    throw new Error('This demo link request is no longer in an actionable state.');
  }
  const ownsRequest = expectedRole === 'parent'
    ? request.parentId === actor.id && request.parentEmail === email
    : request.studentId === actor.id && request.studentEmail === email;
  if (!ownsRequest) throw new Error('This demo account cannot change that link request.');
  requests[index] = { ...request, ...update, updatedAt: new Date().toISOString() };
  writeRequests(requests);
  return requests[index];
}

export const linkService = {
  getState: currentState,
  subscribe(callback) {
    listeners.add(callback);
    callback(currentState());
    if (typeof window !== 'undefined') {
      const handleStorage = (event) => {
        if (event.key === STORAGE_KEY) callback(currentState());
      };
      window.addEventListener('storage', handleStorage);
      return () => {
        listeners.delete(callback);
        window.removeEventListener('storage', handleStorage);
      };
    }
    return () => listeners.delete(callback);
  },
  async createLinkRequestByEmail(studentEmail) {
    const parent = requireDemoRole('parent');
    const email = normalizedEmail(studentEmail);
    if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error('Enter a valid student email address.');
    const student = userProfileService.getSyntheticStudentByEmail(email);
    if (!student) throw new Error('No registered synthetic student account was found with this email.');
    const requests = safeReadRequests();
    const duplicate = requests.some((item) => item.parentId === parent.id
      && item.studentId === student.id && ['pending', 'accepted'].includes(item.status));
    if (duplicate) throw new Error('A pending or accepted demo link already exists for this student.');
    const parentName = parent.fullName || [parent.firstName, parent.lastName].filter(Boolean).join(' ') || 'Parent';
    const request = {
      id: `demo_link_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      type: 'synthetic_demo',
      parentId: parent.id,
      parentEmail: normalizedEmail(parent.email),
      parentName,
      studentId: student.id,
      studentEmail: email,
      studentProfile: studentSnapshot(student),
      status: 'pending',
      sharingLevel: 'summary_only',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    writeRequests([request, ...requests]);
    return request;
  },
  async approveLinkRequest(sharingLevel = 'summary_only', requestId = null) {
    const state = currentState();
    const targetId = requestId || state.requests.find((item) => item.status === 'pending')?.id;
    if (!targetId) throw new Error('There is no pending demo link request to approve.');
    const request = updateRequest(targetId, {
      status: 'accepted',
      sharingLevel: ['summary_only', 'full_results'].includes(sharingLevel) ? sharingLevel : 'summary_only',
    }, 'student', ['pending']);
    return request;
  },
  async declineLinkRequest(requestId = null) {
    const state = currentState();
    const targetId = requestId || state.requests.find((item) => item.status === 'pending')?.id;
    if (!targetId) throw new Error('There is no pending demo link request to decline.');
    return updateRequest(targetId, { status: 'declined' }, 'student', ['pending']);
  },
  async cancelLinkRequest(requestId = null) {
    const state = currentState();
    const targetId = requestId || state.requests.find((item) => item.status === 'pending')?.id;
    if (!targetId) throw new Error('There is no pending demo link request to cancel.');
    return updateRequest(targetId, { status: 'cancelled' }, 'parent', ['pending']);
  },
  async updateSharingLevel(sharingLevel, requestId = null) {
    const state = currentState();
    const targetId = requestId || state.requests.find((item) => item.status === 'pending')?.id;
    if (!['summary_only', 'full_results'].includes(sharingLevel)) throw new Error('Invalid sharing level.');
    return updateRequest(targetId, { sharingLevel }, 'student', ['pending']);
  },
  async unlinkChild(requestId = null) {
    const state = currentState();
    const targetId = requestId || state.requests.find((item) => item.status === 'accepted')?.id;
    if (!targetId) throw new Error('There is no accepted demo link to unlink.');
    return updateRequest(targetId, { status: 'cancelled' }, 'parent', ['accepted']);
  },
  async resendLinkRequest(requestId = null) {
    const actor = requireDemoRole('parent');
    const state = currentState();

    const targetId = requestId
      || state.requests.find((item) => item.status === 'pending')?.id;

    const requests = safeReadRequests();

    const requestIndex = requests.findIndex(
      (item) => item.id === targetId
    );

    if (requestIndex === -1) {
      throw new Error('This demo link request does not exist.');
    }

    const request = requests[requestIndex];

    // Verify that the current parent owns this request
    if (
      request.parentId !== actor.id ||
      request.parentEmail !== normalizedEmail(actor.email)
    ) {
      throw new Error('You cannot resend another parent\u2019s request.');
    }

    // Only pending requests can be resent
    if (request.status !== 'pending') {
      throw new Error('Only pending demo requests can be resent.');
    }

    const now = new Date().toISOString();

    const updatedRequest = {
      ...request,
      resendCount: (request.resendCount || 0) + 1,
      lastResentAt: now,
      updatedAt: now,
    };

    requests[requestIndex] = updatedRequest;

    // Save updated request and notify subscribers
    writeRequests(requests);

    return updatedRequest;
  },
  resetState() {
    const actor = activeDemoProfile();
    if (!actor || typeof window === 'undefined') return;
    const email = normalizedEmail(actor.email);
    const requests = safeReadRequests().filter((item) => item.parentId !== actor.id || item.parentEmail !== email);
    writeRequests(requests);
  },
};
