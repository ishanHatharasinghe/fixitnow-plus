import { ArrowRight } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import Human from "../assets/MiniShareAdd/human image.png";

/*
  Animation plan (one orchestrated entrance, then quiet life):
  1. Title letters rise out of a mask, blue first, then orange.
  2. Description fades in.
  3. Human image rises from the bottom, its fade-out gradient already in place.
  4. Button pops in; its existing shine sweeps once on arrival, then on hover.
  5. After the entrance, the image drifts very slowly (idle float).
  All motion is disabled for users who prefer reduced motion.
*/

const styles = `
@keyframes sya-letter {
  from { transform: translateY(110%) rotate(4deg); opacity: 0; }
  to   { transform: translateY(0) rotate(0); opacity: 1; }
}
@keyframes sya-fade {
  from { opacity: 0; transform: translateY(14px); filter: blur(4px); }
  to   { opacity: 1; transform: translateY(0); filter: blur(0); }
}
@keyframes sya-rise {
  from { opacity: 0; transform: translateY(80px) scale(0.96); clip-path: inset(100% 0 0 0); }
  to   { opacity: 1; transform: translateY(0) scale(1); clip-path: inset(0 0 0 0); }
}
@keyframes sya-pop {
  0%   { opacity: 0; transform: scale(0.6); }
  60%  { opacity: 1; transform: scale(1.08); }
  100% { opacity: 1; transform: scale(1); }
}
@keyframes sya-float {
  0%, 100% { transform: translateY(0); }
  50%      { transform: translateY(-10px); }
}
@keyframes sya-shine {
  from { transform: skewX(-12deg) translateX(-120%); }
  to   { transform: skewX(-12deg) translateX(120%); }
}
@keyframes sya-arrow {
  0%, 100% { transform: translateX(0); }
  50%      { transform: translateX(3px); }
}

.sya-mask   { display: inline-block; overflow: hidden; vertical-align: top; padding-bottom: 0.08em; }
.sya-letter { display: inline-block; opacity: 0; animation: sya-letter 0.9s cubic-bezier(.2,.8,.2,1) forwards; }
.sya-fade   { opacity: 0; animation: sya-fade 0.9s ease-out forwards; }
.sya-rise   { opacity: 0; animation: sya-rise 1.3s cubic-bezier(.16,1,.3,1) forwards; }
.sya-float  { animation: sya-float 7s ease-in-out 2.6s infinite; }
.sya-pop    { opacity: 0; animation: sya-pop 0.8s cubic-bezier(.34,1.56,.64,1) forwards; }
.sya-shine-once { animation: sya-shine 1.1s ease-in-out 2.2s 1 both; }
.sya-arrow  { animation: sya-arrow 1.8s ease-in-out 3s infinite; }

.sya-btn:active { transform: scale(0.97); }

@media (prefers-reduced-motion: reduce) {
  .sya-letter, .sya-fade, .sya-rise, .sya-pop {
    animation: none !important; opacity: 1 !important; clip-path: none !important;
  }
  .sya-float, .sya-shine-once, .sya-arrow { animation: none !important; }
}
`;

/* Splits a word into masked, staggered letters */
interface AnimatedWordProps {
  text: string;
  className: string;
  startDelay?: number;
}

const AnimatedWord = ({ text, className, startDelay = 0 }: AnimatedWordProps) => (
  <span className={className} aria-hidden="true">
    {text.split("").map((char: string, i: number) =>
      char === " " ? (
        <span key={i} className="inline-block w-[0.3em]" />
      ) : (
        <span key={i} className="sya-mask">
          <span
            className="sya-letter"
            style={{ animationDelay: `${startDelay + i * 60}ms` }}
          >
            {char}
          </span>
        </span>
      )
    )}
  </span>
);

const ShareYourAdd = () => {
  const navigate = useNavigate();
  const { currentUser, userRole, userProfile, loading } = useAuth();
  const canCreatePost = userRole === "service_provider"
    && userProfile?.verification_status === "approved"
    && userProfile.isVerified === true;

  const handleAddPostClick = () => {
    // If user is not logged in, navigate to select role page
    if (!currentUser) {
      navigate("/selectrole");
      return;
    }

    // If user is logged in, check their role + verification status
    if (userRole === "service_provider") {
      if (currentUser?.email && currentUser?.uid) {
        // We use userProfile from AuthContext which is kept in sync with Supabase
        if (userProfile?.verification_status === "approved" && userProfile?.isVerified === true) {
          navigate("/add-post");
          return;
        }
      }
      alert("Your provider account must be verified by an admin before creating posts.");
    } else {
      // For seekers or unknown roles, show an alert or message
      alert("Only verified service providers can create posts.");
    }
  };

  const description =
    "Discover the smarter way to get hired! Effortlessly post your services from plumbing to home painting on our all-in-one platform. We bridge the gap between skilled experts and local customers searching for reliable help. Create your advertisement today and make connecting simple, fast, and stress-free.";

  interface AddPostButtonProps {
    className: string;
    iconSize: string;
    delay: number;
  }

  const AddPostButton = ({ className, iconSize, delay }: AddPostButtonProps) => (
    <button
      onClick={handleAddPostClick}
      disabled={loading}
      style={{ animationDelay: `${delay}ms` }}
      className={`sya-pop sya-btn relative overflow-hidden flex items-center justify-center gap-3 rounded-full border-2 border-[#0072D1] bg-white text-[#0072D1] font-bold transition-all duration-300 hover:bg-black hover:text-white hover:border-black hover:scale-105 group shadow-lg disabled:opacity-50 disabled:cursor-not-allowed ${className}`}
    >
      <div className="bg-[#0072D1] text-white rounded-full p-1.5 group-hover:bg-white group-hover:text-black transition-colors duration-300 flex-shrink-0">
        <ArrowRight className={`${iconSize} sya-arrow`} strokeWidth={3} />
      </div>
      Add Post
      {/* Shine: sweeps once on arrival, then on hover */}
      <div className="absolute inset-0 bg-white/20 rounded-full sya-shine-once pointer-events-none" />
      <div className="absolute inset-0 bg-white/20 transform -skew-x-12 -translate-x-full group-hover:translate-x-full transition-transform duration-700 rounded-full" />
    </button>
  );

  return (
    <section className="w-full max-w-[1400px] mx-auto px-6 py-12 md:py-20 font-sans overflow-hidden">
      <style>{styles}</style>

      {/* Desktop Layout */}
      <div className="hidden md:flex flex-col items-center text-center relative">
        {/* Title */}
        <h2
          className="font-rostex text-4xl md:text-[70px] uppercase tracking-wide leading-[1.05] mb-6"
          aria-label="SHARE YOUR ADD"
        >
          <AnimatedWord text="SHARE YOUR " className="text-[#0072D1]" startDelay={100} />
          <AnimatedWord text="ADD" className="text-[#FF5A00]" startDelay={800} />
        </h2>

        {/* Description */}
        <p
          className="sya-fade text-gray-600 text-sm md:text-base leading-relaxed max-w-2xl mb-10 font-medium"
          style={{ animationDelay: "1100ms" }}
        >
          {description}
        </p>

        {/* Human image */}
        <div className="relative w-full flex justify-center">
          <div className="relative inline-block">
            <div className="sya-rise" style={{ animationDelay: "1300ms" }}>
              <div className="sya-float">
                <img
                  src={Human}
                  alt="Service Professional"
                  className="h-[480px] lg:h-[560px] w-auto object-contain object-bottom relative z-10"
                />
              </div>
            </div>
            {/* Bottom fade */}
            <div className="absolute bottom-0 left-0 right-0 h-40 bg-gradient-to-t from-white to-transparent z-20 pointer-events-none" />
          </div>
        </div>

        {/* Add Post Button — overlaid above fade */}
        {canCreatePost && (
          <div className="relative z-30 -mt-16">
            <AddPostButton className="px-10 py-4 text-lg" iconSize="w-5 h-5" delay={2100} />
          </div>
        )}
      </div>

      {/* Mobile Layout */}
      <div className="flex md:hidden flex-col items-center text-center px-2">
        {/* Title */}
        <h2
          className="font-rostex text-5xl font-black uppercase tracking-wide leading-[1.1] mb-5"
          aria-label="SHARE YOUR ADD"
        >
          <AnimatedWord text="SHARE YOUR" className="text-[#0072D1]" startDelay={100} />
          <br />
          <AnimatedWord text="ADD" className="text-[#FF5A00]" startDelay={750} />
        </h2>

        {/* Description */}
        <p
          className="sya-fade text-gray-600 text-sm leading-relaxed max-w-sm mb-8 font-medium"
          style={{ animationDelay: "1000ms" }}
        >
          {description}
        </p>

        {/* Add Post Button */}
        {canCreatePost && (
          <div className="mb-8">
            <AddPostButton className="px-8 py-3.5 text-base" iconSize="w-4 h-4" delay={1300} />
          </div>
        )}

        {/* Human image */}
        <div className="relative w-full flex justify-center">
          <div className="sya-rise w-full flex justify-center" style={{ animationDelay: "1500ms" }}>
            <div className="sya-float w-full flex justify-center">
              <img
                src={Human}
                alt="Service Professional"
                className="w-full max-w-xs object-contain object-bottom"
              />
            </div>
          </div>
          <div className="absolute bottom-0 left-0 right-0 h-24 bg-gradient-to-t from-white to-transparent pointer-events-none" />
        </div>
      </div>
    </section>
  );
};

export default ShareYourAdd;