import { supabase } from '../lib/supabase';

type Unsubscribe = () => void;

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
  coverImage?: string;
  idFrontImage?: string;
  idBackImage?: string;
}

interface PrivateVerificationUpdates {
  idNumber?: string;
  idType?: string;
  frontFile?: File;
  backFile?: File;
}

export interface ServiceInfo {
  availableServices?: string[];
}

// Keeps only object entries from an array value.
const normalizeArray = <T,>(value: unknown): T[] => {
  if (!Array.isArray(value)) return [];
  return value.filter((item) => item && typeof item === 'object') as T[];
};

// Returns social links when the stored value is an object.
const normalizeSocialLinks = (value: unknown): SocialLinks => {
  if (!value || typeof value !== 'object') return {};
  return value as SocialLinks;
};

// Builds a readable address from the profile's address fields.
const getStringAddress = (data: Record<string, unknown>): string => {
  if (typeof data.address === 'string' && data.address.trim()) return data.address.trim();

  const addressObj = data.address && typeof data.address === 'object'
    ? data.address as Record<string, unknown>
    : {};
  const parts = [
    data.postalCode ?? addressObj.postalCode,
    data.street ?? addressObj.street,
    data.city ?? addressObj.city,
    data.state ?? addressObj.state ?? data.division ?? addressObj.division,
    data.country ?? addressObj.country,
  ].filter((part): part is string => typeof part === 'string' && Boolean(part.trim()));

  return parts.map((part) => part.trim()).join(', ');
};

// Reads available services from either supported profile field.
const getServiceList = (data: Record<string, unknown>): string[] => {
  const list = data.availableServices ?? data.services ?? [];
  if (Array.isArray(list)) return list.filter((item): item is string => typeof item === 'string');
  return [];
};

// Returns a value only when it is a string.
const getString = (value: unknown): string => typeof value === 'string' ? value : '';

// Reads a profile field from either the top level or the address object.
const getAddressField = (data: Record<string, unknown>, field: string): string => {
  const address = data.address && typeof data.address === 'object'
    ? data.address as Record<string, unknown>
    : {};
  return getString(data[field]) || getString(address[field]);
};

// Converts a stored value into a valid Date.
const toDate = (value: unknown): Date => {
  const date = value instanceof Date
    ? value
    : new Date(typeof value === 'string' || typeof value === 'number' ? value : Date.now());
  return Number.isNaN(date.getTime()) ? new Date() : date;
};

// Confirms the signed-in user owns the requested account.
async function requireCurrentUser(uid: string): Promise<{ id: string; email?: string }> {
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error) throw error;
  if (!user || user.id !== uid) throw new Error('Sign in to your own account before uploading files.');
  return user;
}

// Makes a filename safe to use in a storage path.
function safeFileName(file: File): string {
  return (file.name || 'upload').replace(/[^a-zA-Z0-9._-]/g, '-').toLowerCase();
}

// Validates and uploads an identity document to private storage.
async function uploadPrivateVerificationFile(
  uid: string,
  side: 'front' | 'back',
  file: File
): Promise<string> {
  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
  if (!allowedTypes.includes(file.type)) {
    throw new Error('ID images must be JPEG, PNG, WebP, or GIF files.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Each ID image must be 10 MB or smaller.');
  }

  const path = `${uid}/verification/${side}-${Date.now()}-${crypto.randomUUID()}-${safeFileName(file)}`;
  const { error } = await supabase.storage.from('private-verification').upload(path, file, {
    cacheControl: '3600',
    upsert: false,
  });
  if (error) throw error;
  return path;
}

// Creates a temporary access URL for a private identity document.
async function getPrivateFileUrl(path?: string | null): Promise<string> {
  if (!path) return '';
  if (/^https?:\/\//i.test(path)) return path;
  const { data, error } = await supabase.storage
    .from('private-verification')
    .createSignedUrl(path, 60 * 60);
  if (error) throw error;
  return data.signedUrl;
}

export const userService = {
  // Uploads an image or document to public storage.
  async uploadPublicMedia(uid: string, file: File, folder: string): Promise<string> {
    await requireCurrentUser(uid);
    if (file.size > 10 * 1024 * 1024) throw new Error('Files must be 10 MB or smaller.');
    const safeFolder = folder.replace(/[^a-zA-Z0-9_-]/g, '-');
    const path = `${uid}/${safeFolder}/${Date.now()}-${crypto.randomUUID()}-${safeFileName(file)}`;
    const { error } = await supabase.storage.from('public-media').upload(path, file, {
      cacheControl: '3600',
      upsert: false,
    });
    if (error) throw error;
    return supabase.storage.from('public-media').getPublicUrl(path).data.publicUrl;
  },

  // Uploads a user's identity document to private storage.
  async uploadPrivateVerificationImage(uid: string, side: 'front' | 'back', file: File): Promise<string> {
    await requireCurrentUser(uid);
    return uploadPrivateVerificationFile(uid, side, file);
  },

  // Saves identity details and any newly uploaded documents.
  async savePrivateVerificationInfo(uid: string, updates: PrivateVerificationUpdates): Promise<void> {
    const user = await requireCurrentUser(uid);
    const { data: existing, error: existingError } = await supabase.from('profile_private')
      .select('nic,idNumber,idType,idFrontImage,idBackImage')
      .eq('id', uid)
      .maybeSingle();
    if (existingError) throw existingError;

    const uploadedPaths: string[] = [];
    try {
      const idFrontImage = updates.frontFile
        ? await uploadPrivateVerificationFile(uid, 'front', updates.frontFile)
        : existing?.idFrontImage || '';
      if (updates.frontFile) uploadedPaths.push(idFrontImage);

      const idBackImage = updates.backFile
        ? await uploadPrivateVerificationFile(uid, 'back', updates.backFile)
        : existing?.idBackImage || '';
      if (updates.backFile) uploadedPaths.push(idBackImage);

      const { error } = await supabase.from('profile_private').upsert({
        id: uid,
        email: user.email || '',
        nic: updates.idNumber ?? existing?.nic ?? '',
        idNumber: updates.idNumber ?? existing?.idNumber ?? '',
        idType: updates.idType ?? existing?.idType ?? '',
        idFrontImage,
        idBackImage,
        updatedAt: new Date().toISOString(),
      }, { onConflict: 'id' });
      if (error) throw error;
    } catch (error: unknown) {
      if (uploadedPaths.length) {
        try {
          const { error: cleanupError } = await supabase.storage
            .from('private-verification')
            .remove(uploadedPaths);
          if (cleanupError) console.error('Could not clean up failed verification uploads:', cleanupError);
        } catch (cleanupError: unknown) {
          console.error('Could not clean up failed verification uploads:', cleanupError);
        }
      }
      throw error;
    }
  },

  // Creates a profile and its private identity record.
  async createUser(userData: Omit<UserProfile, 'createdAt' | 'updatedAt'>): Promise<void> {
    const {
      uid, email, idNumber, idType, nic, idFrontImage, idBackImage, ...profile
    } = userData;
    const { error: profileError } = await supabase.from('profiles').upsert({
      ...profile,
      id: uid,
      updatedAt: new Date().toISOString(),
    });
    if (profileError) throw profileError;
    const { error: privateError } = await supabase.from('profile_private').upsert({
      id: uid,
      email,
      idNumber: idNumber || nic || '',
      nic: nic || idNumber || '',
      idType: idType || '',
      idFrontImage: idFrontImage || '',
      idBackImage: idBackImage || '',
      updatedAt: new Date().toISOString(),
    });
    if (privateError) throw privateError;
  },

  // Loads and normalizes a user's public profile.
  async getPublicUser(uid: string): Promise<UserProfile | null> {
    const { data, error } = await supabase.from('profiles').select('*').eq('id', uid).maybeSingle();
    if (error) throw error;
    if (!data) return null;
    return this.normalizeUser({ ...data, uid });
  },

  // Loads a profile and includes private data only for its signed-in owner.
  async getUser(uid: string): Promise<UserProfile | null> {
    const profile = await this.getPublicUser(uid);
    if (!profile) return null;
    const { data: { session }, error: authError } = await supabase.auth.getSession();
    if (authError) throw authError;
    let signedPrivateData: Record<string, unknown> | null = null;
    if (session?.user.id === uid) {
      const { data: privateData, error: privateError } = await supabase
        .from('profile_private')
        .select('email,nic,idNumber,idType,idFrontImage,idBackImage')
        .eq('id', uid)
        .maybeSingle();
      if (privateError) throw privateError;
      signedPrivateData = privateData ? {
        ...privateData,
        idFrontImage: await getPrivateFileUrl(privateData.idFrontImage),
        idBackImage: await getPrivateFileUrl(privateData.idBackImage),
      } : null;
    }
    return this.normalizeUser({ ...profile, ...signedPrivateData, uid });
  },

  // Streams profile updates and returns a function to stop listening.
  getUserStream(
    uid: string,
    onData: (profile: UserProfile | null) => void,
    onError?: (err: Error) => void
  ): Unsubscribe {
    let active = true;
    const loadPublicUser = () => {
      void this.getPublicUser(uid).then((profile) => {
        if (active) onData(profile);
      }).catch((err: Error) => {
        if (active) onError?.(err);
      });
    };
    const channel = supabase.channel(`profile:${uid}:${crypto.randomUUID()}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'profiles',
        filter: `id=eq.${uid}`,
      }, loadPublicUser)
      .subscribe((status, err) => {
        if (status === 'CHANNEL_ERROR' && err) onError?.(err);
      });

    loadPublicUser();

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  },

  // Normalizes profile fields from the database into the app's user shape.
  normalizeUser(data: Record<string, unknown>): UserProfile {
    return {
      ...data,
      uid: getString(data.uid) || getString(data.id),
      createdAt: toDate(data.createdAt),
      updatedAt: toDate(data.updatedAt),
      nic: getString(data.nic) || getString(data.idNumber),
      availableServices: getServiceList(data),
      services: getServiceList(data),
      education: normalizeArray<EducationEntry>(data.education),
      certifications: normalizeArray<CertificationEntry>(data.certifications),
      experience: normalizeArray<ExperienceEntry>(data.experience),
      projects: normalizeArray<ProjectEntry>(data.projects),
      socialLinks: normalizeSocialLinks(data.socialLinks),
      displayName: getString(data.displayName)
        || [getString(data.firstName), getString(data.lastName)].filter(Boolean).join(' '),
      address: getStringAddress(data),
      country: getString(data.country) || getAddressField(data, 'country'),
      city: getString(data.city) || getAddressField(data, 'city'),
      division: getString(data.division) || getString(data.state) || getAddressField(data, 'state'),
      postalCode: getString(data.postalCode) || getAddressField(data, 'postalCode'),
      street: getString(data.street) || getAddressField(data, 'street'),
      state: getString(data.state) || getString(data.division) || getAddressField(data, 'state'),
    } as UserProfile;
  },

  // Updates public profile fields and any provided private identity fields.
  async updateUser(
    uid: string,
    updates: Partial<UserProfile>
  ): Promise<void> {
    const safeUpdates = { ...updates };
    delete safeUpdates.email;
    delete safeUpdates.role;
    delete safeUpdates.uid;
    delete safeUpdates.createdAt;
    const { idNumber, idType, nic, idFrontImage, idBackImage } = safeUpdates;
    delete safeUpdates.idNumber;
    delete safeUpdates.idType;
    delete safeUpdates.nic;
    delete safeUpdates.idFrontImage;
    delete safeUpdates.idBackImage;
    const { error } = await supabase.from('profiles').update({
      ...safeUpdates,
      updatedAt: new Date().toISOString(),
    }).eq('id', uid);
    if (error) throw error;

    if ([idNumber, idType, nic, idFrontImage, idBackImage].some((value) => value !== undefined)) {
      const { error: privateError } = await supabase.from('profile_private').update({
        ...(idNumber !== undefined || nic !== undefined ? { idNumber: idNumber ?? nic, nic: nic ?? idNumber } : {}),
        ...(idType !== undefined ? { idType } : {}),
        ...(idFrontImage !== undefined ? { idFrontImage } : {}),
        ...(idBackImage !== undefined ? { idBackImage } : {}),
        updatedAt: new Date().toISOString(),
      }).eq('id', uid);
      if (privateError) throw privateError;
    }
  },

  // Validates and saves a user's personal and address information.
  async updatePersonalInfo(
    uid: string,
    personalInfo: PersonalInfo
  ): Promise<void> {
    if (personalInfo.phoneNumber && !/^\d{9}$/.test(personalInfo.phoneNumber.replace(/\s/g, ''))) {
      throw new Error('Phone number must be 9 digits');
    }
    
    if (personalInfo.nic && personalInfo.nic.length < 10) {
      throw new Error('NIC must be at least 10 characters');
    }

    const { nic, idNumber, idFrontImage, idBackImage, ...publicInfo } = personalInfo;
    const addressPayload = {
      street: personalInfo.street || "",
      city: personalInfo.city || "",
      state: personalInfo.state || personalInfo.division || "",
      postalCode: personalInfo.postalCode || "",
      country: personalInfo.country || "Sri Lanka"
    };

    const payload: Record<string, unknown> = {
      ...publicInfo,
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
    payload.updatedAt = new Date().toISOString();
    const { error } = await supabase.from('profiles').update(payload).eq('id', uid);
    if (error) throw error;

    if ([nic, idNumber, idFrontImage, idBackImage].some((value) => value !== undefined)) {
      const { error: privateError } = await supabase.from('profile_private').update({
        ...(nic !== undefined || idNumber !== undefined ? {
          nic: nic ?? idNumber ?? '',
          idNumber: idNumber ?? nic ?? '',
        } : {}),
        ...(idFrontImage !== undefined ? { idFrontImage } : {}),
        ...(idBackImage !== undefined ? { idBackImage } : {}),
        updatedAt: new Date().toISOString(),
      }).eq('id', uid);
      if (privateError) throw privateError;
    }
  },

  // Saves a provider's services under both supported field names.
  async updateServiceInfo(
    uid: string,
    serviceInfo: ServiceInfo
  ): Promise<void> {
    if (serviceInfo.availableServices && !Array.isArray(serviceInfo.availableServices)) {
      throw new Error('Available services must be an array');
    }

    // Write to both field names so Account Setup ("services") and Edit Profile
    // ("availableServices") always reflect the same value.
    const { error } = await supabase.from('profiles').update({
      ...serviceInfo,
      services: serviceInfo.availableServices ?? [],   // keep Account Setup field current
      updatedAt: new Date().toISOString()
    }).eq('id', uid);
    if (error) throw error;
  },

  // Updates education, certification, experience, project, or social details.
  async updateProfileSections(
    uid: string,
    sections: Partial<Pick<UserProfile, 'education' | 'certifications' | 'experience' | 'projects' | 'socialLinks'>>
  ): Promise<void> {
    const { error } = await supabase.from('profiles').update({
      ...sections,
      updatedAt: new Date().toISOString(),
    }).eq('id', uid);
    if (error) throw error;
  },

  // Changes the signed-in user's password.
  async updatePassword(newPassword: string): Promise<void> {
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw error;
  },

  // Prevents client-side account deletion without a trusted server function.
  async deleteUser(uid: string): Promise<void> {
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError) throw authError;
    if (!user || user.id !== uid) throw new Error('You can only delete your own account.');
    throw new Error('Account deletion must be handled by a trusted server-side function.');
  },

  // Lists profiles with the requested role.
  async getUsersByRole(role: UserProfile['role']): Promise<UserProfile[]> {
    const { data, error } = await supabase.from('profiles').select('*').eq('role', role);
    if (error) throw error;
    return (data ?? []).map((profile) => this.normalizeUser({ ...profile, uid: profile.id }));
  },

  // Finds service providers whose profile matches the query.
  async searchServiceProviders(queryText: string, maxResults = 6): Promise<UserProfile[]> {
    const normalizedQuery = String(queryText).toLowerCase().trim();
    if (!normalizedQuery) return [];

    const { data, error } = await supabase.from('profiles').select('*').eq('role', 'service_provider');
    if (error) throw error;
    const providers = (data ?? []).map((profile) => this.normalizeUser({ ...profile, uid: profile.id }));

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

  // Checks whether a profile exists.
  async userExists(uid: string): Promise<boolean> {
    const { data, error } = await supabase.from('profiles').select('id').eq('id', uid).maybeSingle();
    if (error) throw error;
    return Boolean(data);
  },

  // Loads a user's available services.
  async getUserServices(uid: string): Promise<string[] | undefined> {
    const { data, error } = await supabase.from('profiles').select('availableServices,services').eq('id', uid).maybeSingle();
    if (error) throw error;
    return data ? getServiceList(data) : undefined;
  },

  // Returns the personal information fields used by profile forms.
  async getUserPersonalInfo(uid: string): Promise<PersonalInfo | null> {
    const profile = await this.getUser(uid);
    return profile ? {
      displayName: profile.displayName || '',
      firstName: profile.firstName || profile.displayName || '',
      lastName: profile.lastName || '',
      phoneNumber: profile.phoneNumber || '',
      address: typeof profile.address === 'string' ? profile.address : '',
      country: profile.country || '',
      city: profile.city || '',
      division: profile.division || '',
      postalCode: profile.postalCode || '',
      nic: profile.nic || profile.idNumber || '',
      idNumber: profile.idNumber || profile.nic || '',
      bio: profile.bio || '',
      profilePicture: profile.profilePicture || '',
      idFrontImage: profile.idFrontImage || '',
      idBackImage: profile.idBackImage || '',
    } : null;
  },
};