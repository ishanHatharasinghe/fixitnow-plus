import React, { createContext, useContext, useState, useCallback } from 'react';
import type { ReactNode } from 'react';
import { supabase } from '../lib/supabase';
import { userService } from '../services/userService';
import { normalizeEmail, validateEmail } from '../utils/emailValidation';
import { getPasswordValidationError } from '../utils/passwordValidation';

interface ServiceProviderData {
  email: string;
  password: string;
  confirmPassword: string;
  firstName: string;
  lastName: string;
  phoneNumber: string;
  bio?: string;
  userType: 'individual' | 'business' | 'boarding_owner';
  businessName?: string;
  businessRegistrationNumber?: string;
  address: {
    street: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };
  idType: 'national_id' | 'passport' | 'drivers_license';
  idNumber: string;
  services: string[];
  availability: {
    monday: boolean;
    tuesday: boolean;
    wednesday: boolean;
    thursday: boolean;
    friday: boolean;
    saturday: boolean;
    sunday: boolean;
  };
  workingHours: {
    start: string;
    end: string;
  };
  profileImage?: string;
  idFrontImage?: string;
  idBackImage?: string;
  idFrontFile?: File;
  idBackFile?: File;
}

export interface ExistingUserCheckResult {
  exists: boolean;
  checked: boolean;
  role?: 'seeker' | 'service_provider' | 'admin';
  uid?: string;
  error?: string;
}

interface SignupContextType {
  serviceProviderData: Partial<ServiceProviderData>;
  updateServiceProviderData: (data: Partial<ServiceProviderData>) => void;
  resetSignupData: () => void;
  isSubmitting: boolean;
  submitError: string | null;
  completeSignup: () => Promise<void>;
  currentStep: number;
  nextStep: () => void;
  prevStep: () => void;
  formData: Partial<ServiceProviderData>;
  updateFormData: (data: Partial<ServiceProviderData>) => void;
  checkExistingUserByEmail: (email: string) => Promise<ExistingUserCheckResult>;
  upgradeSeekerToProvider: (uid: string, newData: Partial<ServiceProviderData>) => Promise<void>;
}

const SignupContext = createContext<SignupContextType | undefined>(undefined);

interface SignupProviderProps {
  children: ReactNode;
}

// Returns signup state or throws when used outside its provider.
export const useSignup = () => {
  const context = useContext(SignupContext);
  if (context === undefined) {
    throw new Error('useSignup must be used within a SignupProvider');
  }
  return context;
};

// Provides signup form state and account creation actions.
export const SignupProvider: React.FC<SignupProviderProps> = ({ children }) => {
  const [serviceProviderData, setServiceProviderData] = useState<Partial<ServiceProviderData>>({
    userType: 'individual',
    address: {
      street: '',
      city: '',
      state: '',
      postalCode: '',
      country: 'Sri Lanka'
    },
    availability: {
      monday: true,
      tuesday: true,
      wednesday: true,
      thursday: true,
      friday: true,
      saturday: false,
      sunday: false
    },
    workingHours: {
      start: '09:00',
      end: '17:00'
    },
    services: [],
    profileImage: undefined,
    idFrontImage: undefined,
    idBackImage: undefined,
    idFrontFile: undefined,
    idBackFile: undefined
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [currentStep, setCurrentStep] = useState(1);

  // Advances to the next signup step.
  const nextStep = useCallback(() => {
    setCurrentStep(prev => prev + 1);
  }, []);

  // Moves back one step without going below the first step.
  const prevStep = useCallback(() => {
    setCurrentStep(prev => Math.max(1, prev - 1));
  }, []);

  // Merges new values into the provider signup form.
  const updateServiceProviderData = useCallback((data: Partial<ServiceProviderData>) => {
    setServiceProviderData(prev => ({
      ...prev,
      ...data
    }));
  }, []);

  // Restores signup fields to their initial values.
  const resetSignupData = useCallback(() => {
    setServiceProviderData({
      userType: 'individual',
      address: {
        street: '',
        city: '',
        state: '',
        postalCode: '',
        country: 'Sri Lanka'
      },
      availability: {
        monday: true,
        tuesday: true,
        wednesday: true,
        thursday: true,
        friday: true,
        saturday: false,
        sunday: false
      },
      workingHours: {
        start: '09:00',
        end: '17:00'
      },
      services: [],
      profileImage: undefined,
      idFrontImage: undefined,
      idBackImage: undefined,
      idFrontFile: undefined,
      idBackFile: undefined
    });
    setSubmitError(null);
  }, []);

  // Checks whether an email belongs to an existing account.
  const checkExistingUserByEmail = useCallback(async (email: string): Promise<ExistingUserCheckResult> => {
    try {
      const normalizedEmail = normalizeEmail(email);
      const validation = validateEmail(normalizedEmail);
      if (!validation.valid) {
        return { exists: false, checked: false, error: validation.message };
      }

      const { data, error } = await supabase.rpc('check_email_availability', {
        p_email: normalizedEmail,
      });
      if (error) throw error;

      const result = Array.isArray(data) ? data[0] : null;
      if (!result) return { exists: false, checked: true };

      return {
        exists: Boolean(result.account_exists),
        checked: true,
        role: result.account_role as ExistingUserCheckResult['role'] | undefined,
      };
    } catch (error: unknown) {
      console.error('Failed to check the signed-in account during signup:', error);
      return {
        exists: false,
        checked: false,
        error: error instanceof Error ? error.message : 'Could not verify the email.',
      };
    }
  }, []);

  // Upgrades an existing seeker account with provider details.
  const upgradeSeekerToProvider = useCallback(async (uid: string, newData: Partial<ServiceProviderData>) => {
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError) throw authError;
    if (!user || user.id !== uid) throw new Error('Sign in to the account you want to upgrade.');

    const address = newData.address || {};
    const userType = newData.userType || 'individual';
    const { error: profileError } = await supabase.from('profiles').update({
      role: 'service_provider',
      displayName: `${newData.firstName || ''} ${newData.lastName || ''}`.trim(),
      firstName: newData.firstName || '',
      lastName: newData.lastName || '',
      phoneNumber: newData.phoneNumber || '',
      bio: newData.bio || '',
      userType,
      businessName: userType === 'business' ? newData.businessName : null,
      businessRegistrationNumber: userType === 'business' ? newData.businessRegistrationNumber : null,
      address,
      services: newData.services || [],
      availableServices: newData.services || [],
      availability: newData.availability || {},
      workingHours: newData.workingHours || { start: '09:00', end: '17:00' },
      updatedAt: new Date().toISOString(),
    }).eq('id', uid);
    if (profileError) throw profileError;

    await userService.savePrivateVerificationInfo(uid, {
      idType: newData.idType || 'national_id',
      idNumber: newData.idNumber || '',
      frontFile: newData.idFrontFile,
      backFile: newData.idBackFile,
    });
  }, []);

  // Validates signup data and creates or upgrades the account.
  const completeSignup = useCallback(async () => {
    try {
      setIsSubmitting(true);
      setSubmitError(null);

      const {
        email: rawEmail,
        password,
        firstName,
        lastName,
        phoneNumber,
        userType,
        businessName,
        businessRegistrationNumber,
        address,
        idNumber
      } = serviceProviderData;

      // Always store / compare emails in lowercase
      const email = normalizeEmail(rawEmail || '');

      // Validation - only check fields that are actually required
      if (!email || !password || !firstName || !lastName || !phoneNumber) {
        throw new Error('Please fill in all required fields');
      }

      const passwordError = getPasswordValidationError(password);
      if (passwordError) throw new Error(`Password must have ${passwordError.toLowerCase()}.`);

      const emailValidation = validateEmail(email);
      if (!emailValidation.valid) {
        throw new Error(emailValidation.message);
      }

      const availability = await checkExistingUserByEmail(email);
      if (availability.error) throw new Error(availability.error);
      if (availability.checked && availability.exists) {
        if (availability.role === 'service_provider') {
          throw new Error('A provider account already exists with this email.');
        }
        if (availability.role === 'admin') {
          throw new Error('An admin account already exists with this email.');
        }
      }

      if (password !== serviceProviderData.confirmPassword) {
        throw new Error('Passwords do not match');
      }

      if (userType === 'business' && (!businessName || !businessRegistrationNumber)) {
        throw new Error('Business name and registration number are required for business accounts');
      }

      // Address validation - only check if address object exists
      if (!address || !address.city || !address.state || !address.postalCode || !address.country) {
        throw new Error('Please provide a complete address');
      }

      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      const signedInUser = session?.user ?? null;
      if (signedInUser?.email && normalizeEmail(signedInUser.email) === email) {
        const { data: existingProfile, error: profileError } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', signedInUser.id)
          .maybeSingle();
        if (profileError) throw profileError;
        if (existingProfile?.role === 'service_provider') {
          throw new Error('A provider account already exists with this email.');
        }
        if (existingProfile?.role === 'admin') {
          throw new Error('An admin account already exists with this email.');
        }
        if (existingProfile?.role === 'seeker') {
          const { error: passwordError } = await supabase.auth.updateUser({ password });
          if (passwordError) throw passwordError;
          await upgradeSeekerToProvider(signedInUser.id, serviceProviderData);
          resetSignupData();
          return;
        }
      }

      const { error: loginError } = await supabase.auth.signInWithPassword({ email, password });
      if (!loginError) {
        const { data: { user }, error: userError } = await supabase.auth.getUser();
        if (userError) throw userError;
        if (!user) throw new Error('Could not load the signed-in account.');
        const { data: existingProfile, error: profileError } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', user.id)
          .single();
        if (profileError) throw profileError;
        if (existingProfile.role === 'service_provider') {
          throw new Error('A provider account already exists with this email.');
        }
        if (existingProfile.role === 'admin') {
          throw new Error('An admin account already exists with this email.');
        }
        await upgradeSeekerToProvider(user.id, serviceProviderData);
        resetSignupData();
        return;
      }

      const metadata = {
        role: 'service_provider',
        displayName: `${firstName} ${lastName}`.trim(),
        firstName,
        lastName,
        phoneNumber,
        bio: serviceProviderData.bio || '',
        userType: serviceProviderData.userType || 'individual',
        businessName: serviceProviderData.businessName || null,
        businessRegistrationNumber: serviceProviderData.businessRegistrationNumber || null,
        address: {
          street: address?.street || '',
          city: address?.city || '',
          state: address?.state || '',
          postalCode: address?.postalCode || '',
          country: address?.country || 'Sri Lanka',
        },
        idType: serviceProviderData.idType || 'national_id',
        idNumber: idNumber || '',
        services: serviceProviderData.services || [],
        availability: serviceProviderData.availability || {},
        workingHours: serviceProviderData.workingHours || { start: '09:00', end: '17:00' },
      };
      const { data, error: signUpError } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: metadata,
          emailRedirectTo: `${window.location.origin}/edit-profile`,
        },
      });
      if (signUpError) throw signUpError;
      if (data.user?.identities?.length === 0) {
        throw new Error('This email is already registered. Sign in with that account to upgrade it.');
      }
      if (!data.user) throw new Error('Supabase did not return a user after signup.');

      if (data.session && (serviceProviderData.idFrontFile || serviceProviderData.idBackFile)) {
        await userService.savePrivateVerificationInfo(data.user.id, {
          idNumber: idNumber || '',
          idType: serviceProviderData.idType || 'national_id',
          frontFile: serviceProviderData.idFrontFile,
          backFile: serviceProviderData.idBackFile,
        });
      }

      // Reset form data after successful signup
      resetSignupData();

    } catch (error: unknown) {
      console.error('Signup error:', error);
      const message = error instanceof Error ? error.message : 'Failed to create account. Please try again.';
      setSubmitError(message);
      throw error instanceof Error ? error : new Error(message);
    } finally {
      setIsSubmitting(false);
    }
  }, [serviceProviderData, resetSignupData, upgradeSeekerToProvider, checkExistingUserByEmail]);

  const value: SignupContextType = {
    serviceProviderData,
    updateServiceProviderData,
    resetSignupData,
    isSubmitting,
    submitError,
    completeSignup,
    currentStep,
    nextStep,
    prevStep,
    formData: serviceProviderData,
    updateFormData: updateServiceProviderData,
    checkExistingUserByEmail,
    upgradeSeekerToProvider
  };

  return (
    <SignupContext.Provider value={value}>
      {children}
    </SignupContext.Provider>
  );
};