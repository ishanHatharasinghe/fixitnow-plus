import React, { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import logo from "../../assets/logo.png";

// Confirms signup status and directs verified users to profile setup.
const SignupCompletePage: React.FC = () => {
  const navigate = useNavigate();
  const [needsEmailConfirmation, setNeedsEmailConfirmation] = React.useState(false);
  const [sessionChecked, setSessionChecked] = React.useState(false);
  const [sessionCheckFailed, setSessionCheckFailed] = React.useState(false);

  /**
   * Confirmed accounts can continue directly. Unconfirmed accounts stay here
   * so the user can verify their email before opening the protected profile.
   */
  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    void supabase.auth.getSession().then(({ data, error }) => {
      if (error) throw error;
      if (!active) return;
      const needsConfirmation = !data.session;
      setNeedsEmailConfirmation(needsConfirmation);
      setSessionChecked(true);
      if (!needsConfirmation) {
        timer = setTimeout(() => navigate("/edit-profile"), 1500);
      }
    }).catch((error: unknown) => {
      console.error("Could not check the new account session:", error);
      if (active) {
        setSessionCheckFailed(true);
        setSessionChecked(true);
      }
    });
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, [navigate]);

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-[#FFFFFF] px-4">
      <div className="flex flex-col items-center space-y-2 text-center w-full max-w-md">
        <div className="relative w-40 md:w-64 flex items-center justify-center">
          <img src={logo} alt="Logo" className="w-full h-auto object-contain" />
        </div>

        <h1 className="font-rostex text-3xl md:text-3xl tracking-wide md:tracking-wider text-[#FF5A00] font-poppins">
          Setup
        </h1>
        <h1 className="text-3xl sm:text-4xl md:text-6xl tracking-normal sm:tracking-widest text-[#0072D1] font-rostex break-words">
          Completed
        </h1>
        <p className="font-poppins text-gray-600 text-sm font-medium mt-1 mb-6">
          {!sessionChecked
            ? "Checking your account..."
            : sessionCheckFailed
              ? "Your account was created. Check your email for the confirmation link, then sign in to continue."
              : needsEmailConfirmation
                ? "Your account was created. Confirm your email using the link we sent; it will take you to Edit Profile."
              : "Account created successfully! Redirecting to Edit Profile..."}
        </p>
        {sessionChecked && (needsEmailConfirmation || sessionCheckFailed) && (
          <button
            type="button"
            onClick={() => navigate("/welcomeback")}
            className="rounded-xl bg-[#0072D1] px-5 py-3 font-semibold text-white hover:bg-black"
          >
            Go to Login
          </button>
        )}
      </div>
    </div>
  );
};

export default SignupCompletePage;
