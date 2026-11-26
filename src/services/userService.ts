import { collection, doc, getDoc, setDoc, updateDoc, onSnapshot, deleteDoc, query, where, getDocs, type Unsubscribe } from 'firebase/firestore';
import { db } from '../firebase';

export interface EducationEntry {
  id?: string;
  degree: string;
  institution: string;
  fieldOfStudy: string;
  startYear: string;
  endYear: string;
  description?: string;
  attachmentUrl?: string;
  attachmentName?: string;
}

export interface CertificationEntry {
  id?: string;
  title: string;
  issuedBy: string;
  issueDate: string;
  expiryDate?: string;
  description?: string;
  attachmentUrl?: string;
  attachmentName?: string;
}

export interface ExperienceEntry {
  id?: string;
  company: string;
  role: string;
  duration: string;
  description?: string;
  currentRole?: boolean;
}

export interface ProjectEntry {
  id?: string;
  title: string;
  description: string;
  client: string;
  projectDate: string;
  technologies: string;
  coverImage?: string;
  projectUrl?: string;
  status: 'completed' | 'in_progress' | 'showcase';
}

export interface SocialLinks {
  linkedIn?: string;
  facebook?: string;
  instagram?: string;
  whatsapp?: string;
  website?: string;
  portfolio?: string;
  behance?: string;
  dribbble?: string;
  youtube?: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  role: 'seeker' | 'service_provider' | 'admin';
  // Name — Account Setup writes firstName/lastName; Edit Profile writes displayName/lastName.
  // Both are kept in sync by the save methods below.
  displayName?: string;
  firstName?: string;
  lastName?: string;
  phoneNumber?: string;
  address?: string | Record<string, string>;
  street?: string;
  state?: string;
  country?: string;
  city?: string;
  division?: string;
  postalCode?: string;
  // NIC — Account Setup writes idNumber/idType; Edit Profile writes nic.
  // Both are kept in sync by the save methods below.
  nic?: string;
  idNumber?: string;
  idType?: string;
  bio?: string;
  // Services — Account Setup writes services[]; Edit Profile writes availableServices[].
  // Both are kept in sync by the save methods below.
  availableServices?: string[];
  services?: string[];
  profilePicture?: string;
  photoURL?: string;
  coverImage?: string;
  idFrontImage?: string;
  idBackImage?: string;
  education?: EducationEntry[];
  certifications?: CertificationEntry[];
  experience?: ExperienceEntry[];
  projects?: ProjectEntry[];
  socialLinks?: SocialLinks;
  // Extra fields written by Account Setup
  userType?: string;
  verification_status?: 'pending' | 'approved' | 'rejected';
  isVerified?: boolean;
  isActive?: boolean;
  availability?: Record<string, boolean>;
  workingHours?: { start: string; end: string };
  businessName?: string | null;
  businessRegistrationNumber?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface PersonalInfo {
  displayName?: string;
  firstName?: string;   // kept in sync with displayName on save
  lastName?: string;
  phoneNumber?: string;
  address?: string | Record<string, string>;
  street?: string;
  state?: string;
  country?: string;
  city?: string;
  division?: string;
  postalCode?: string;
  nic?: string;
  idNumber?: string;    // kept in sync with nic on save
  bio?: string;
  profilePicture?: string;
  idFrontImage?: string;
  idBackImage?: string;
}

export interface ServiceInfo {
  availableServices?: string[];
}

const normalizeArray = <T,>(value: unknown): T[] => {
  if (!Array.isArray(value)) return [];
  return value.filter((item) => item && typeof item === 'object') as T[];
};

const normalizeSocialLinks = (value: unknown): SocialLinks => {
  if (!value || typeof value !== 'object') return {};
  return value as SocialLinks;
};

const usersCollection = collection(db, 'users');

const getStringAddress = (data: any): string => {
  if (typeof data?.address === 'string' && data.address.trim()) return data.address.trim();

  const addressObj = data?.address && typeof data.address === 'object' ? data.address : {};
  const parts = [
    data?.postalCode || addressObj.postalCode,
    data?.street || addressObj.street,
    data?.city || addressObj.city,
    data?.state || addressObj.state || data?.division || addressObj.division,
    data?.country || addressObj.country,
  ].filter(Boolean);

  return parts.join(', ');
};

const getServiceList = (data: any): string[] => {
  const list = data?.availableServices ?? data?.services ?? [];
  if (Array.isArray(list)) return list;
  return [];
};

export const userService = {
  // Create a new user
  async createUser(userData: Omit<UserProfile, 'createdAt' | 'updatedAt'>): Promise<void> {
    const userRef = doc(usersCollection, userData.uid);
    const now = new Date();
    
    await setDoc(userRef, {
      ...userData,
      createdAt: now,
      updatedAt: now
    });
  },

  // Get user by ID
  async getUser(uid: string): Promise<UserProfile | null> {
    const userRef = doc(usersCollection, uid);
    const userSnap = await getDoc(userRef);
    
    if (userSnap.exists()) {
      const data = userSnap.data();
      console.log('[userService.getUser] raw Firestore data:', data);
      return {
        ...data,
        uid: userSnap.id,
        createdAt: data.createdAt?.toDate?.() ?? new Date(),
        updatedAt: data.updatedAt?.toDate?.() ?? new Date(),
        nic: data.nic || data.idNumber || '',
        availableServices: getServiceList(data),
        services: getServiceList(data),
        education: normalizeArray<EducationEntry>(data.education),
        certifications: normalizeArray<CertificationEntry>(data.certifications),
        experience: normalizeArray<ExperienceEntry>(data.experience),
        projects: normalizeArray<ProjectEntry>(data.projects),
        socialLinks: normalizeSocialLinks(data.socialLinks),
        displayName: data.displayName || [data.firstName, data.lastName].filter(Boolean).join(' ') || '',
        address: getStringAddress(data),
        country: data.country || (data.address && typeof data.address === 'object' ? data.address.country : '') || '',
        city: data.city || (data.address && typeof data.address === 'object' ? data.address.city : '') || '',
        division: data.division || data.state || (data.address && typeof data.address === 'object' ? data.address.state : '') || '',
        postalCode: data.postalCode || (data.address && typeof data.address === 'object' ? data.address.postalCode : '') || '',
        street: data.street || (data.address && typeof data.address === 'object' ? data.address.street : '') || '',
        state: data.state || data.division || (data.address && typeof data.address === 'object' ? data.address.state : '') || '',
      } as UserProfile;
    }
    return null;
  },

  // Real-time listener — use on Profile and PublicProfile pages so edits from
  // EditProfile are reflected instantly without a manual refresh.
  // Returns the Firestore unsubscribe function; call it inside useEffect cleanup.
  //
  // Usage:
  //   useEffect(() => {
  //     if (!uid) return;
  //     const unsub = userService.getUserStream(uid, setUserData);
  //     return unsub;
  //   }, [uid]);
  getUserStream(
    uid: string,
    onData: (profile: UserProfile | null) => void,
    onError?: (err: Error) => void
  ): Unsubscribe {
    const userRef = doc(usersCollection, uid);
    return onSnapshot(
      userRef,
      (snap) => {
        if (!snap.exists()) { onData(null); return; }
        const data = snap.data();
        onData({
          ...data,
          uid: snap.id,
          createdAt:         data.createdAt?.toDate?.()  ?? new Date(),
          updatedAt:         data.updatedAt?.toDate?.()  ?? new Date(),
          displayName:       data.displayName || [data.firstName, data.lastName].filter(Boolean).join(' ') || '',
          firstName:         data.firstName || data.displayName?.split(' ')[0] || '',
          lastName:          data.lastName || data.displayName?.split(' ').slice(1).join(' ') || '',
          nic:               data.nic          || data.idNumber   || '',
          idNumber:          data.idNumber     || data.nic        || '',
          availableServices: getServiceList(data),
          services:          getServiceList(data),
          education:         normalizeArray<EducationEntry>(data.education),
          certifications:    normalizeArray<CertificationEntry>(data.certifications),
          experience:        normalizeArray<ExperienceEntry>(data.experience),
          projects:          normalizeArray<ProjectEntry>(data.projects),
          socialLinks:       normalizeSocialLinks(data.socialLinks),
          country:           data.country || (data.address && typeof data.address === 'object' ? data.address.country : '') || '',
          city:              data.city || (data.address && typeof data.address === 'object' ? data.address.city : '') || '',
          division:          data.division || data.state || (data.address && typeof data.address === 'object' ? data.address.state : '') || '',
          postalCode:        data.postalCode || (data.address && typeof data.address === 'object' ? data.address.postalCode : '') || '',
          street:            data.street || (data.address && typeof data.address === 'object' ? data.address.street : '') || '',
          state:            data.state || data.division || (data.address && typeof data.address === 'object' ? data.address.state : '') || '',
          bio:               data.bio          || '',
          phoneNumber:       data.phoneNumber  || '',
          address:           getStringAddress(data),
        } as UserProfile);
      },
      (err) => {
        console.error('[userService.getUserStream] error:', err);
        onError?.(err);
      }
    );
  },

  // Update user profile with validation
  async updateUser(
    uid: string,
    updates: Partial<UserProfile>
  ): Promise<void> {
    const userRef = doc(usersCollection, uid);
    
    // Validate that we're not updating critical fields
    const { email, role, uid: _, createdAt, ...safeUpdates } = updates;
    
    await updateDoc(userRef, {
      ...safeUpdates,
      updatedAt: new Date()
    });
  },

  // Update personal information with validation
  async updatePersonalInfo(
    uid: string,
    personalInfo: PersonalInfo
  ): Promise<void> {
    const userRef = doc(usersCollection, uid);
    
    // Basic validation
    if (personalInfo.phoneNumber && !/^\d{9}$/.test(personalInfo.phoneNumber.replace(/\s/g, ''))) {
      throw new Error('Phone number must be 9 digits');
    }
    
    if (personalInfo.nic && personalInfo.nic.length < 10) {
      throw new Error('NIC must be at least 10 characters');
    }

    // Build the payload, writing BOTH schema variants so Account Setup fields
    // (firstName, idNumber) and Edit Profile fields (displayName, nic) stay in sync.
    const addressPayload = {
      street: personalInfo.street || "",
      city: personalInfo.city || "",
      state: personalInfo.state || personalInfo.division || "",
      postalCode: personalInfo.postalCode || "",
      country: personalInfo.country || "Sri Lanka"
    };

    const payload: Record<string, unknown> = {
      ...personalInfo,
      street: personalInfo.street || "",
      state: personalInfo.state || personalInfo.division || "",
      address: {
        ...addressPayload,
        ...(typeof personalInfo.address === 'object' && personalInfo.address !== null ? personalInfo.address as Record<string, string> : {})
      },
      country: personalInfo.country || "Sri Lanka",
      city: personalInfo.city || "",
      division: personalInfo.division || personalInfo.state || "",
      postalCode: personalInfo.postalCode || "",
    };

    if (personalInfo.firstName !== undefined) {
      payload.firstName = personalInfo.firstName;      // keep Account Setup field current
    } else if (personalInfo.displayName !== undefined) {
      payload.firstName = personalInfo.displayName;    // fallback if only displayName is available
    }
    if (personalInfo.nic !== undefined) {
      payload.idNumber = personalInfo.nic;             // keep Account Setup field current
    }
    payload.updatedAt = new Date();

    // setDoc with merge:true is non-destructive — fields absent from payload are preserved.
    // This is safe even if the document doesn't exist yet (unlike updateDoc which would throw).
    await setDoc(userRef, payload, { merge: true });
  },

  // Update service information
  async updateServiceInfo(
    uid: string,
    serviceInfo: ServiceInfo
  ): Promise<void> {
    const userRef = doc(usersCollection, uid);
    
    // Validate services array
    if (serviceInfo.availableServices && !Array.isArray(serviceInfo.availableServices)) {
      throw new Error('Available services must be an array');
    }

    // Write to both field names so Account Setup ("services") and Edit Profile
    // ("availableServices") always reflect the same value.
    await setDoc(userRef, {
      ...serviceInfo,
      services: serviceInfo.availableServices ?? [],   // keep Account Setup field current
      updatedAt: new Date()
    }, { merge: true });
  },

  async updateProfileSections(
    uid: string,
    sections: Partial<Pick<UserProfile, 'education' | 'certifications' | 'experience' | 'projects' | 'socialLinks'>>
  ): Promise<void> {
    const userRef = doc(usersCollection, uid);
    await setDoc(userRef, {
      ...sections,
      updatedAt: new Date(),
    }, { merge: true });
  },

  // Update password (handled separately through Firebase Auth)
  async updatePassword(newPassword: string): Promise<void> {
    // This would be handled through Firebase Auth, not Firestore
    // Placeholder for future implementation
    throw new Error('Password update should be handled through Firebase Auth');
  },

  // Delete user
  async deleteUser(uid: string): Promise<void> {
    const userRef = doc(usersCollection, uid);
    await deleteDoc(userRef);
  },

  // Get users by role
  async getUsersByRole(role: UserProfile['role']): Promise<UserProfile[]> {
    const q = query(usersCollection, where('role', '==', role));
    const querySnapshot = await getDocs(q);
    
    return querySnapshot.docs.map(doc => {
      const data = doc.data();
      return {
        ...data,
        createdAt: data.createdAt?.toDate?.() ?? new Date(),
        updatedAt: data.updatedAt?.toDate?.() ?? new Date(),
        uid: doc.id
      } as UserProfile;
    });
  },

  async searchServiceProviders(queryText: string, maxResults = 6): Promise<UserProfile[]> {
    const normalizedQuery = String(queryText).toLowerCase().trim();
    if (!normalizedQuery) return [];

    const q = query(usersCollection, where('role', '==', 'service_provider'));
    const querySnapshot = await getDocs(q);

    const providers = querySnapshot.docs.map(doc => {
      const data = doc.data();
      return {
        ...data,
        uid: doc.id,
        createdAt: data.createdAt?.toDate?.() ?? new Date(),
        updatedAt: data.updatedAt?.toDate?.() ?? new Date(),
        displayName: data.displayName || data.firstName || '',
        firstName: data.firstName || data.displayName || '',
        lastName: data.lastName || '',
        availableServices: data.availableServices ?? data.services ?? [],
        services: data.services ?? data.availableServices ?? [],
      } as UserProfile;
    });

    const scored = providers
      .map((provider) => {
        const searchable = [
          provider.displayName,
          provider.firstName,
          provider.lastName,
          provider.businessName,
          provider.bio,
          provider.city,
          provider.country,
          ...(provider.availableServices ?? []),
          ...(provider.services ?? []),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();

        const score = searchable.includes(normalizedQuery) ?
          (searchable.startsWith(normalizedQuery) ? 3 : 1) : 0;

        return { provider, score };
      })
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, maxResults)
      .map((item) => item.provider);

    return scored;
  },

  // Check if user exists
  async userExists(uid: string): Promise<boolean> {
    const userRef = doc(usersCollection, uid);
    const userSnap = await getDoc(userRef);
    return userSnap.exists();
  },

  // Get user's service information only
  async getUserServices(uid: string): Promise<string[] | undefined> {
    const userRef = doc(usersCollection, uid);
    const userSnap = await getDoc(userRef);
    
    if (userSnap.exists()) {
      return userSnap.data().availableServices;
    }
    return undefined;
  },

  // Get user's personal information only
  async getUserPersonalInfo(uid: string): Promise<PersonalInfo | null> {
    const userRef = doc(usersCollection, uid);
    const userSnap = await getDoc(userRef);
    
    if (userSnap.exists()) {
      const data = userSnap.data();
      return {
        displayName:  data.displayName  || data.firstName || '',
        firstName:    data.firstName    || data.displayName || '',
        lastName:     data.lastName     || '',
        phoneNumber:  data.phoneNumber  || '',
        address:      typeof data.address === 'string' ? data.address : '',
        country:      data.country      || '',
        city:         data.city         || '',
        division:     data.division     || '',
        postalCode:   data.postalCode   || '',
        nic:          data.nic          || data.idNumber || '',
        idNumber:     data.idNumber     || data.nic      || '',
        bio:          data.bio          || '',
        profilePicture: data.profilePicture || '',
        idFrontImage:   data.idFrontImage   || '',
        idBackImage:    data.idBackImage    || '',
      };
    }
    return null;
  },
};