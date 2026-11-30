import React, { useEffect, useRef, useState } from "react";
import { AlertCircle, ArrowLeft, CheckCircle, Lock, Mail } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import { useAuth } from "../../hooks/useAuth";
import { getPasswordValidationError, passwordRequirements } from "../../utils/passwordValidation";
import Img from "../../assets/Backgrounds/loginscreen2.png";

const verificationCodeLength = 8;

// Guides users through email verification and password recovery.
const ForgotPwdPage: React.FC = () => {
  const [step, setStep] = useState<"email" | "code" | "password">("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState(Array(verificationCodeLength).fill(""));
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [preparing, setPreparing] = useState(true);
  const [canStartReset, setCanStartReset] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const codeInputs = useRef<Array<HTMLInputElement | null>>([]);
  const recoveryFlowActive = useRef(false);
  const navigate = useNavigate();
  const { beginPasswordRecovery, cancelPasswordRecovery } = useAuth();

  useEffect(() => {
    let cancelled = false;

    const prepareForPasswordReset = async () => {
      try {
        const { data, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) throw sessionError;

        if (data.session) {
          const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
          if (signOutError) throw signOutError;
        }

        if (!cancelled) setCanStartReset(true);
      } catch (err: unknown) {
        console.error("Could not clear the existing session before password reset:", err);
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not prepare password reset. Please try again.");
        }
      } finally {
        if (!cancelled) setPreparing(false);
      }
    };

    void prepareForPasswordReset();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => () => {
    if (recoveryFlowActive.current) {
      void cancelPasswordRecovery().catch((err: unknown) => {
        console.error("Could not end the password recovery session:", err);
      });
    }
  }, [cancelPasswordRecovery]);

  const handleSendCode = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    setNotice("");

    const normalizedEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setError("Please enter a valid email address.");
      return;
    }

    setLoading(true);
    try {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(normalizedEmail);
      if (resetError) throw resetError;
      setEmail(normalizedEmail);
      setCode(Array(verificationCodeLength).fill(""));
      setStep("code");
    } catch (err: unknown) {
      console.error("Could not send password verification code:", err);
      setError(err instanceof Error ? err.message : "Could not send the verification code. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleCodeChange = (index: number, value: string) => {
    const digits = value.replace(/\D/g, "");
    if (digits.length > 1) {
      const nextCode = [...code];
      digits.slice(0, verificationCodeLength - index).split("").forEach((digit, offset) => {
        nextCode[index + offset] = digit;
      });
      setCode(nextCode);
      codeInputs.current[Math.min(index + digits.length, verificationCodeLength - 1)]?.focus();
      return;
    }

    const nextCode = [...code];
    nextCode[index] = digits;
    setCode(nextCode);
    if (digits && index < verificationCodeLength - 1) {
      codeInputs.current[index + 1]?.focus();
    }
  };

  const handleVerifyCode = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    setNotice("");
    const token = code.join("");
    if (token.length !== verificationCodeLength) {
      setError("Enter the complete verification code.");
      return;
    }

    setLoading(true);
    recoveryFlowActive.current = true;
    beginPasswordRecovery();
    try {
      const { error: verifyError } = await supabase.auth.verifyOtp({
        email,
        token,
        type: "recovery",
      });
      if (verifyError) throw verifyError;
      setStep("password");
    } catch (err: unknown) {
      console.error("Could not verify password recovery code:", err);
      const message = err instanceof Error ? err.message : "";
      try {
        await cancelPasswordRecovery();
        recoveryFlowActive.current = false;
      } catch (signOutError: unknown) {
        console.error("Could not clear the session after recovery verification failed:", signOutError);
        setError("Could not securely clear the recovery session. Please refresh the page and try again.");
        return;
      }
      setError(
        /expired|invalid token/i.test(message)
          ? "This code has expired or is no longer valid. Resend a code and enter the newest one from your email."
          : message || "The code could not be verified. Check it and try again."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleResendCode = async () => {
    setError("");
    setNotice("");
    setLoading(true);
    try {
      const { error: resendError } = await supabase.auth.resetPasswordForEmail(email);
      if (resendError) throw resendError;
      setCode(Array(verificationCodeLength).fill(""));
      setNotice("A new code was sent. Use this newest code; previously sent codes may no longer work.");
      codeInputs.current[0]?.focus();
    } catch (err: unknown) {
      console.error("Could not resend password verification code:", err);
      setError(err instanceof Error ? err.message : "Could not resend the code. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleChangePassword = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    const passwordError = getPasswordValidationError(password);
    if (passwordError) {
      setError(`Password must have ${passwordError.toLowerCase()}.`);
      return;
    }
    if (password !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) throw updateError;

      const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
      if (signOutError) throw signOutError;
      recoveryFlowActive.current = false;
      navigate("/welcomeback", { replace: true });
    } catch (err: unknown) {
      console.error("Could not change password:", err);
      setError(err instanceof Error ? err.message : "Could not change your password. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const goBack = () => {
    setError("");
    setStep(step === "password" ? "code" : "email");
  };

  const handleBackToLogin = async () => {
    setError("");
    setLoading(true);
    try {
      await cancelPasswordRecovery();
      recoveryFlowActive.current = false;
      navigate("/welcomeback");
    } catch (err: unknown) {
      console.error("Could not end password recovery before returning to login:", err);
      setError(err instanceof Error ? err.message : "Could not safely return to login. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const title = step === "email" ? "Forgot" : step === "code" ? "Verify" : "New";
  const titleAccent = step === "email" ? "Password ?" : step === "code" ? "Your Email" : "Password";
  const subtitle = step === "email"
    ? "Reset your password in a few steps"
    : step === "code"
      ? `Enter the code we sent to ${email}`
      : "Choose a new password for your account";

  return (
    <div className="relative min-h-screen overflow-hidden">
      <div className="p-6 md:p-12 lg:p-30 flex flex-col lg:flex-row gap-10 lg:gap-20 relative z-10">
        <div className="flex-1 max-w-lg text-center lg:text-left">
          <div className="animate-fadeInUp">
            <h1 className="font-rostex text-[32px] sm:text-[48px] md:text-[60px] lg:text-[60px] text-[#0072D1] leading-[1.1] mb-2">
              {title} <br />
              <span className="text-[#FF5A00] relative">{titleAccent}</span>
            </h1>
            <p className="font-poppins font-bold text-base sm:text-lg md:text-xl text-[#000000] mb-4 opacity-80">
              {subtitle}
            </p>
          </div>
        </div>

        <div className="bg-white/90 backdrop-blur-xl rounded-3xl shadow-2xl p-8 sm:p-12 w-full lg:w-[600px] relative z-20 border border-white/30 animate-slideInRight">
          <div className="absolute inset-0 bg-gradient-to-br from-white/20 to-transparent rounded-3xl"></div>
          <div className="mt-8 sm:mt-12 mb-8 relative z-10">
            <button
              type="button"
              onClick={step === "email" ? handleBackToLogin : goBack}
              className="flex items-center gap-2 text-[#0072D1] font-semibold mb-6 hover:text-[#005bb5] transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
              {step === "email" ? "Back to Login" : "Back"}
            </button>

            {error && (
              <div role="alert" className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg">
                <div className="flex items-start gap-3">
                  <AlertCircle className="w-6 h-6 text-red-600 flex-shrink-0 mt-0.5" />
                  <p className="text-red-800 font-semibold">{error}</p>
                </div>
              </div>
            )}

            {notice && (
              <p role="status" className="mb-6 p-4 bg-green-50 border border-green-200 rounded-lg text-green-800 font-semibold">
                {notice}
              </p>
            )}

            {step === "email" && (
              <form onSubmit={handleSendCode}>
                <label htmlFor="reset-email" className="flex items-center gap-2 text-[#000000] text-sm font-bold mb-2">
                  Email Address
                </label>
                <div className="relative group mb-8">
                  <Mail className="absolute left-4 sm:left-6 top-1/2 -translate-y-1/2 text-gray-400 w-5 h-5 z-10" />
                  <input
                    id="reset-email"
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className="w-full pl-12 sm:pl-14 pr-4 sm:pr-6 py-3 sm:py-4 rounded-2xl bg-gray-50/80 border-2 border-[#0072D1]/30 focus:border-[#3ABBD0] focus:outline-none focus:ring-4 focus:ring-[#3ABBD0]/20"
                    placeholder="Enter your email address"
                    autoComplete="email"
                    required
                    disabled={loading || preparing || !canStartReset}
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading || preparing || !canStartReset}
                  className="w-full bg-[#0072D1] hover:bg-[#000000] text-white py-3 sm:py-4 rounded-2xl font-semibold text-lg transition-colors disabled:opacity-50"
                >
                  {preparing ? "Preparing..." : loading ? "Sending code..." : "Send Verification Code"}
                </button>
              </form>
            )}

            {step === "code" && (
              <form onSubmit={handleVerifyCode}>
                <div className="mb-6">
                  <p className="text-sm text-gray-600 mb-4">
                    Enter the {verificationCodeLength}-digit code sent to <strong>{email}</strong>.
                  </p>
                  <div className="grid grid-cols-8 gap-1 sm:gap-2" role="group" aria-label="Verification code">
                    {code.map((digit, index) => (
                      <input
                        key={index}
                        ref={(element) => { codeInputs.current[index] = element; }}
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        maxLength={verificationCodeLength}
                        value={digit}
                        onChange={(event) => handleCodeChange(index, event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === "Backspace" && !digit && index > 0) {
                            codeInputs.current[index - 1]?.focus();
                          }
                        }}
                        autoComplete={index === 0 ? "one-time-code" : "off"}
                        aria-label={`Verification code digit ${index + 1}`}
                        className="min-w-0 w-full h-12 sm:h-14 text-center text-lg sm:text-xl font-bold rounded-xl border-2 border-[#0072D1]/30 focus:border-[#3ABBD0] focus:outline-none focus:ring-4 focus:ring-[#3ABBD0]/20"
                        disabled={loading}
                      />
                    ))}
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={loading || code.join("").length !== verificationCodeLength}
                  className="w-full bg-[#0072D1] hover:bg-[#000000] text-white py-3 sm:py-4 rounded-2xl font-semibold text-lg transition-colors disabled:opacity-50"
                >
                  {loading ? "Verifying..." : "Verify Code"}
                </button>
                <button
                  type="button"
                  onClick={handleResendCode}
                  disabled={loading}
                  className="w-full mt-4 text-[#0072D1] font-semibold hover:underline disabled:opacity-50"
                >
                  Resend code
                </button>
              </form>
            )}

            {step === "password" && (
              <form onSubmit={handleChangePassword}>
                <div className="mb-5">
                  <label htmlFor="new-password" className="flex items-center gap-2 text-[#000000] text-sm font-bold mb-2">
                    New Password
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 w-5 h-5" />
                    <input
                      id="new-password"
                      type="password"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      className="w-full pl-12 pr-4 py-3 sm:py-4 rounded-2xl bg-gray-50/80 border-2 border-[#0072D1]/30 focus:border-[#3ABBD0] focus:outline-none focus:ring-4 focus:ring-[#3ABBD0]/20"
                      placeholder="At least 8 characters"
                      autoComplete="new-password"
                      minLength={8}
                      required
                      disabled={loading}
                    />
                  </div>
                  <ul className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-1 text-xs" aria-label="Password requirements">
                    {passwordRequirements.map(({ label, test }) => {
                      const met = test(password);
                      return (
                        <li key={label} className={met ? "text-green-700" : "text-gray-500"}>
                          {met ? "✓" : "○"} {label}
                        </li>
                      );
                    })}
                  </ul>
                </div>
                <div className="mb-8">
                  <label htmlFor="confirm-password" className="flex items-center gap-2 text-[#000000] text-sm font-bold mb-2">
                    Re-enter New Password
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 w-5 h-5" />
                    <input
                      id="confirm-password"
                      type="password"
                      value={confirmPassword}
                      onChange={(event) => setConfirmPassword(event.target.value)}
                      className="w-full pl-12 pr-4 py-3 sm:py-4 rounded-2xl bg-gray-50/80 border-2 border-[#0072D1]/30 focus:border-[#3ABBD0] focus:outline-none focus:ring-4 focus:ring-[#3ABBD0]/20"
                      placeholder="Re-enter your new password"
                      autoComplete="new-password"
                      minLength={8}
                      required
                      disabled={loading}
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-[#0072D1] hover:bg-[#000000] text-white py-3 sm:py-4 rounded-2xl font-semibold text-lg transition-colors disabled:opacity-50"
                >
                  {loading ? "Changing password..." : "Confirm and Change Password"}
                </button>
              </form>
            )}

            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mt-8">
              <div className="flex items-center gap-2 font-semibold text-blue-900 mb-2">
                <CheckCircle className="w-5 h-5" />
                Secure password recovery
              </div>
              <p className="text-blue-800 text-sm">
                {step === "email"
                  ? "We’ll send a one-time verification code to your email."
                  : step === "code"
                    ? "The code verifies that you have access to this email address."
                    : "After changing your password, you’ll return to the login page."}
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="absolute inset-0 z-0">
        <img src={Img} alt="" className="object-cover w-full h-full opacity-100" />
        <div className="absolute inset-0 bg-gradient-to-br from-cyan-50 via-blue-50 to-purple-50 opacity-60"></div>
      </div>

      <style>{`
        @keyframes fadeInUp {
          from { opacity: 0; transform: translateY(30px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes slideInRight {
          from { opacity: 0; transform: translateX(30px); }
          to { opacity: 1; transform: translateX(0); }
        }
        .animate-fadeInUp { animation: fadeInUp 0.8s ease-out; }
        .animate-slideInRight { animation: slideInRight 0.8s ease-out; }
      `}</style>
    </div>
  );
};

export default ForgotPwdPage;
