import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../lib/supabase";
import logo from "../assets/logo.png";

// Lets users sign in as a seeker or continue provider registration.
const RoleSelect: React.FC = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Signs in a service seeker with Google.
  const handleSeekerSignIn = async () => {
    try {
      setLoading(true);
      setError(null);
      
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin,
          queryParams: { prompt: 'select_account' },
        },
      });
      if (oauthError) throw oauthError;
    } catch (err: unknown) {
      console.error("Error signing in with Google:", err);
      setError(err instanceof Error ? err.message : "Failed to sign in with Google");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-white px-4">
      <div className="flex flex-col items-center space-y-2 text-center w-full max-w-lg">
        <div className="relative w-40 md:w-64 flex items-center justify-center mb-2">
          <img
            src={logo}
            alt="FixItNow Logo"
            className="w-full h-auto object-contain"
          />
        </div>

        <h1 className="font-rostex text-3xl md:text-4xl  uppercase tracking-wide leading-[1.1]">
          <span className="text-[#FF5A00]">ARE YOU A</span>
          <br />
          <span className="text-[#0072D1]">SERVICE PROVIDER OR</span>
          <br />
          <span className="text-[#0072D1]">SEEKER</span>
        </h1>

        <div className="h-8" />

        <div className="flex flex-col w-full max-w-sm gap-3">
          <button
            onClick={() => navigate("/haveaccount")}
            className="relative overflow-hidden w-full bg-[#FF5A00] text-white font-bold text-xl py-4 rounded-full
              transition-all duration-300 hover:bg-black hover:scale-[1.02] group shadow-lg"
          >
            <span className="relative z-10">Service Provider</span>
            <div
              className="absolute inset-0 bg-white/20 transform -skew-x-12 -translate-x-full
              group-hover:translate-x-full transition-transform duration-700 rounded-full"
            />
          </button>

          <button
            onClick={handleSeekerSignIn}
            disabled={loading}
            className="relative overflow-hidden w-full bg-[#0072D1] text-white font-bold text-xl py-4 rounded-full
              transition-all duration-300 hover:bg-black hover:scale-[1.02] group shadow-lg disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <span className="relative z-10">
              {loading ? (
                <div className="flex items-center justify-center space-x-2">
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                  <span>Signing in...</span>
                </div>
              ) : (
                "Service Seeker"
              )}
            </span>
            <div
              className="absolute inset-0 bg-white/20 transform -skew-x-12 -translate-x-full
              group-hover:translate-x-full transition-transform duration-700 rounded-full"
            />
          </button>

          {error && (
            <div className="text-red-500 text-sm text-center mt-2">
              {error}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default RoleSelect;
