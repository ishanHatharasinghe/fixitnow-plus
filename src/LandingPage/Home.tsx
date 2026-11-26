import { useEffect, useRef, useState } from "react";
import type { ReactNode, RefObject } from "react";
import { useNavigate } from "react-router-dom";
import About from "./About";
import {
  Search,
  SlidersHorizontal,
  ChevronDown,
  X,
  ArrowUpRight,
  Wrench,
  Zap,
  Hammer,
  Snowflake,
  Layers,
  PaintRoller,
  Home,
  Flame,
  Plug,
  SprayCan,
  TreePine,
  Square,
  Droplets,
  Camera,
  Truck,
  Armchair,
  Waves,
  Frame,
  LayoutGrid,
  Siren,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

// Make sure these paths match your actual project structure
import Img from "../assets/Backgrounds/Landingpage.webp";
import man from "../assets/LandingPage/man.png";
import Logo from "../assets/logo2.png";

/* -------------------------------------------------------------------------- */
/*  DATA                                                                      */
/* -------------------------------------------------------------------------- */

const servicesList = [
  "Plumbing",
  "Electrical Repairs & Wiring",
  "Carpentry & Woodwork",
  "Air Conditioning",
  "Masonry & Tile Laying",
  "House Painting",
  "Roofing & Ceiling Repairs",
  "Welding & Ironworks",
  "Appliance Repair",
  "Cleaning & Pest Control",
  "Garden Maintenance & Tree Cutting",
  "Aluminum Fabrication & Fitting",
  "Waterproofing Services",
  "CCTV & Security Installation",
  "Moving & Transport (Movers)",
  "Sofa Repair & Upholstery (Cushion Works)",
  "Septic Tank & Gully Service",
  "Glass & Mirror Works",
  "Interlock & Driveway Paving",
];

const serviceIcons: Record<string, LucideIcon> = {
  Plumbing: Wrench,
  "Electrical Repairs & Wiring": Zap,
  "Carpentry & Woodwork": Hammer,
  "Air Conditioning": Snowflake,
  "Masonry & Tile Laying": Layers,
  "House Painting": PaintRoller,
  "Roofing & Ceiling Repairs": Home,
  "Welding & Ironworks": Flame,
  "Appliance Repair": Plug,
  "Cleaning & Pest Control": SprayCan,
  "Garden Maintenance & Tree Cutting": TreePine,
  "Aluminum Fabrication & Fitting": Square,
  "Waterproofing Services": Droplets,
  "CCTV & Security Installation": Camera,
  "Moving & Transport (Movers)": Truck,
  "Sofa Repair & Upholstery (Cushion Works)": Armchair,
  "Septic Tank & Gully Service": Waves,
  "Glass & Mirror Works": Frame,
  "Interlock & Driveway Paving": LayoutGrid,
};

const locationData = [
  {
    province: "Western Province",
    cities: [
      "Colombo",
      "Sri Jayawardenepura Kotte",
      "Negombo",
      "Dehiwala-Mount Lavinia",
      "Moratuwa",
      "Wattala",
      "Gampaha",
    ],
  },
  { province: "Central Province", cities: ["Kandy", "Nuwara Eliya", "Matale"] },
  { province: "Southern Province", cities: ["Galle", "Matara", "Hambantota"] },
  {
    province: "Eastern Province",
    cities: ["Trincomalee", "Batticaloa", "Ampara", "Kalmunai"],
  },
  { province: "North Western Province", cities: ["Kurunegala", "Puttalam"] },
  {
    province: "North Central Province",
    cities: ["Anuradhapura", "Polonnaruwa"],
  },
  { province: "Uva Province", cities: ["Badulla", "Monaragala"] },
  { province: "Sabaragamuwa Province", cities: ["Rathnapura", "Kegalle"] },
  {
    province: "Northern Province",
    cities: ["Jaffna", "Kilinochchi", "Mannar", "Vavuniya", "Mullaitivu"],
  },
];

const totalCities = locationData.reduce((sum, l) => sum + l.cities.length, 0);
const maxCities = Math.max(...locationData.map((l) => l.cities.length));

const steps = [
  {
    title: "Say where you are",
    text: "Type your city or neighborhood, or tick provinces and cities in the filters.",
  },
  {
    title: "Narrow it down",
    text: "Pick the trade, set a price range, and mark whether it's an emergency.",
  },
  {
    title: "Choose a provider",
    text: "Browse the matching service providers and pick the one that suits your job.",
  },
];

/* -------------------------------------------------------------------------- */
/*  HELPERS                                                                   */
/* -------------------------------------------------------------------------- */

const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Fires once when the element first scrolls into view
function useInView<T extends HTMLElement>(
  threshold = 0.2
): [RefObject<T>, boolean] {
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true);
          observer.disconnect();
        }
      },
      { threshold }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [threshold]);

  return [ref as RefObject<T>, inView];
}

const Reveal = ({
  children,
  delay = 0,
  className = "",
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) => {
  const [ref, inView] = useInView<HTMLDivElement>(0.15);
  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delay}ms` }}
      className={`transition-all duration-700 ease-out motion-reduce:transition-none motion-reduce:opacity-100 motion-reduce:translate-y-0 ${
        inView ? "opacity-100 translate-y-0" : "opacity-0 translate-y-6"
      } ${className}`}
    >
      {children}
    </div>
  );
};

const CountUp = ({ to, run }: { to: number; run: boolean }) => {
  const [value, setValue] = useState(0);

  useEffect(() => {
    if (!run) return;
    if (prefersReducedMotion()) {
      setValue(to);
      return;
    }
    const duration = 1500;
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(Math.round(to * eased));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [run, to]);

  return <>{value}</>;
};

// Shared checkbox list used in the desktop dropdown and the filter drawer
const ServiceCheckboxes = ({
  selected,
  onToggle,
}: {
  selected: string[];
  onToggle: (service: string) => void;
}) => (
  <div className="flex flex-col gap-3">
    {servicesList.map((service) => (
      <label
        key={service}
        className="flex items-start gap-3 cursor-pointer group"
      >
        <input
          type="checkbox"
          checked={selected.includes(service)}
          onChange={() => onToggle(service)}
          className="mt-1 w-4 h-4 rounded border-gray-300 accent-[#FF5A00] cursor-pointer"
        />
        <span className="text-sm text-[#2C3E50] font-medium group-hover:text-[#FF5A00] transition-colors">
          {service}
        </span>
      </label>
    ))}
  </div>
);

/* -------------------------------------------------------------------------- */
/*  PAGE                                                                      */
/* -------------------------------------------------------------------------- */

const HomePage = () => {
  // Main UI states
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [citySearch, setCitySearch] = useState("");

  // Filter data states
  const [selectedServices, setSelectedServices] = useState<string[]>([
    "Plumbing",
  ]);
  const [priceMin, setPriceMin] = useState("1500");
  const [priceMax, setPriceMax] = useState("100000");
  const [emergencyService, setEmergencyService] = useState<string | null>(null);
  const [selectedProvinces, setSelectedProvinces] = useState<string[]>([]);
  const [selectedDistricts, setSelectedDistricts] = useState<string[]>([]);

  const navigate = useNavigate();
  const dropdownRef = useRef<HTMLDivElement>(null);
  const manRef = useRef<HTMLDivElement>(null);

  const [coverageRef, coverageInView] = useInView<HTMLDivElement>(0.25);
  const [stepsRef, stepsInView] = useInView<HTMLDivElement>(0.3);

  /* ---- search / navigation ---- */

  const navigateToBrowsePlace = () => {
    const params = new URLSearchParams();

    if (citySearch.trim()) params.set("q", citySearch.trim());
    if (selectedServices.length > 0)
      params.set("services", selectedServices.join(","));
    if (priceMin !== "1500") params.set("priceMin", priceMin);
    if (priceMax !== "100000") params.set("priceMax", priceMax);
    if (emergencyService) params.set("emergency", emergencyService);
    if (selectedProvinces.length > 0)
      params.set("provinces", selectedProvinces.join(","));
    if (selectedDistricts.length > 0)
      params.set("cities", selectedDistricts.join(","));

    navigate(`/browseplace?${params.toString()}`);
  };

  // Jump straight to BrowsePlace with one specific filter (used by the sections below the hero)
  const go = (params: Record<string, string>) => {
    navigate(`/browseplace?${new URLSearchParams(params).toString()}`);
  };

  /* ---- toggles ---- */

  const toggleIn = (list: string[], item: string) =>
    list.includes(item) ? list.filter((i) => i !== item) : [...list, item];

  const toggleService = (s: string) =>
    setSelectedServices((prev) => toggleIn(prev, s));
  const toggleProvince = (p: string) =>
    setSelectedProvinces((prev) => toggleIn(prev, p));
  const toggleDistrict = (d: string) =>
    setSelectedDistricts((prev) => toggleIn(prev, d));

  const resetFilters = () => {
    setSelectedServices([]);
    setPriceMin("1500");
    setPriceMax("100000");
    setEmergencyService(null);
    setSelectedProvinces([]);
    setSelectedDistricts([]);
    setCitySearch("");
  };

  /* ---- effects ---- */

  // Close the service dropdown when clicking outside of it
  useEffect(() => {
    if (!isDropdownOpen) return;
    const onDown = (e: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(e.target as Node)
      ) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [isDropdownOpen]);

  // Lock page scroll and allow Escape while the drawer is open
  useEffect(() => {
    if (!isFilterOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsFilterOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [isFilterOpen]);

  // Gentle mouse parallax on the hero character (desktop only)
  const handleHeroMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    if (!manRef.current || prefersReducedMotion()) return;
    const x = e.clientX / window.innerWidth - 0.5;
    const y = e.clientY / window.innerHeight - 0.5;
    manRef.current.style.transform = `translate3d(${x * -18}px, ${
      y * -10
    }px, 0)`;
  };

  const handleHeroMouseLeave = () => {
    if (manRef.current) manRef.current.style.transform = "translate3d(0,0,0)";
  };

  /* ---- hero wordmark ---- */

  const wordmark: { char: string; accent: boolean }[] = [
    ..."FixIT".split("").map((char) => ({ char, accent: false })),
    ..."Now".split("").map((char) => ({ char, accent: true })),
  ];

  return (
    <div className="w-full font-sans text-[#2C3E50]">
      {/* Keyframes only. All styling below is Tailwind. */}
      <style>{`
        @keyframes letterDrop {
          from { opacity: 0; transform: translateY(16px) rotate(-5deg); filter: blur(8px); }
          to   { opacity: 1; transform: translateY(0) rotate(0); filter: blur(0); }
        }
        @keyframes manRise {
          from { opacity: 0; transform: translateY(14%) scale(0.96); }
          to   { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes uiRise {
          from { opacity: 0; transform: translateY(32px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes slowZoom {
          from { transform: scale(1.1); }
          to   { transform: scale(1); }
        }
        @keyframes fadeIn {
          from { opacity: 0; }
          to   { opacity: 1; }
        }
        @keyframes drawerIn {
          from { transform: translateX(100%); }
          to   { transform: translateX(0); }
        }
        @keyframes popIn {
          from { opacity: 0; transform: translateY(8px) scale(0.98); }
          to   { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes pulseRing {
          0%   { transform: scale(0.9); opacity: 0.6; }
          100% { transform: scale(1.8); opacity: 0; }
        }
      `}</style>

      {/* ====================================================================
          HERO
      ==================================================================== */}
      <section
        onMouseMove={handleHeroMouseMove}
        onMouseLeave={handleHeroMouseLeave}
        className="relative overflow-hidden flex flex-col items-center"
      >
        {/* Background */}
        <div className="absolute inset-0 z-0 overflow-hidden">
          <img
            src={Img}
            alt=""
            className="object-cover w-full h-full origin-center animate-[slowZoom_2.4s_cubic-bezier(0.2,0.8,0.2,1)_both] motion-reduce:animate-none"
          />
        </div>

        {/* Character */}
        <div className="absolute bottom-0 left-1/2 -translate-x-1/2 z-10 w-full flex justify-center pointer-events-none">
          <div
            ref={manRef}
            className="transition-transform duration-300 ease-out will-change-transform"
          >
            <img
              src={man}
              alt="Service professional"
              decoding="async"
              style={{ animationDelay: "0.55s" }}
              className="object-contain h-[70vh] md:h-[75vh] max-w-none origin-bottom animate-[manRise_1.1s_cubic-bezier(0.2,0.8,0.2,1)_both] motion-reduce:animate-none"
            />
          </div>
        </div>

        {/* Content */}
        <div className="relative z-20 flex flex-col items-center w-full lg:h-screen min-h-[640px] pt-16 md:pt-10 pb-8 px-4 sm:px-6 justify-between">
          {/* Wordmark */}
          <div className="flex flex-col items-center text-center">
            <h1
              aria-label="FixITNow"
              className="text-[#0072D1] font-rostex text-5xl sm:text-7xl md:text-[112px] leading-[1.1] tracking-wide uppercase"
            >
              {wordmark.map((l, i) => (
                <span
                  key={i}
                  aria-hidden="true"
                  style={{ animationDelay: `${0.1 + i * 0.07}s` }}
                  className={`inline-block animate-[letterDrop_0.9s_cubic-bezier(0.2,0.8,0.2,1)_both] motion-reduce:animate-none ${
                    l.accent ? "text-[#FF5A00]" : ""
                  }`}
                >
                  {l.char}
                </span>
              ))}
            </h1>
            <p
              style={{ animationDelay: "0.9s" }}
              className=" text-[#0072D1] text-[10px] sm:text-sm font-bold tracking-widest uppercase animate-[fadeIn_0.8s_ease-out_both] motion-reduce:animate-none"
            >
              Your Local service finder
            </p>
          </div>

          {/* Bottom UI */}
          <div className="w-full flex flex-col items-center mt-auto mb-4 md:mb-8 z-30">
            {/* Search bar */}
            <div
              style={{ animationDelay: "1.15s" }}
              className="w-full max-w-4xl flex items-center justify-between gap-2 p-2 rounded-xl md:rounded-full bg-white/80 md:bg-white shadow-xl backdrop-blur-sm transition-shadow duration-300 focus-within:shadow-[0_20px_60px_-12px_rgba(0,114,209,0.45)] animate-[uiRise_0.9s_cubic-bezier(0.2,0.8,0.2,1)_both] motion-reduce:animate-none"
            >
              <div className="flex-1 flex items-center gap-2 bg-white rounded-lg md:rounded-full px-4 py-3 h-12 md:h-14">
                <Search className="w-5 h-5 text-gray-400 hidden md:block" />
                <input
                  type="text"
                  placeholder="Enter city, neighborhood"
                  value={citySearch}
                  onChange={(e) => setCitySearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") navigateToBrowsePlace();
                  }}
                  className="w-full bg-transparent border-none outline-none text-gray-700 text-sm md:text-base placeholder-gray-400"
                />
              </div>

              {/* Service type dropdown */}
              <div
                ref={dropdownRef}
                className="relative hidden md:flex items-center border-l border-gray-200"
              >
                <button
                  type="button"
                  aria-expanded={isDropdownOpen}
                  className="flex items-center gap-2 px-4 py-3 h-14 cursor-pointer text-gray-500 hover:text-[#0072D1] transition-colors"
                  onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                >
                  <span className="text-sm font-medium whitespace-nowrap max-w-[160px] truncate">
                    {selectedServices.length === 0
                      ? "Service Type"
                      : selectedServices.length === 1
                      ? selectedServices[0]
                      : `${selectedServices.length} Selected`}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 transition-transform duration-300 ${
                      isDropdownOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>

                {isDropdownOpen && (
                  <div className="absolute bottom-full left-0 mb-4 w-72 bg-white rounded-xl shadow-2xl border border-gray-100 p-4 z-50 max-h-[400px] overflow-y-auto origin-bottom animate-[popIn_0.25s_ease-out_both] motion-reduce:animate-none">
                    <h3 className="text-xs font-bold text-gray-500 tracking-wider mb-4 uppercase">
                      Service Type
                    </h3>
                    <ServiceCheckboxes
                      selected={selectedServices}
                      onToggle={toggleService}
                    />
                  </div>
                )}
              </div>

              {/* Filters button */}
              <button
                onClick={() => setIsFilterOpen(true)}
                className="flex items-center justify-center gap-2 bg-white text-gray-500 rounded-lg md:rounded-full px-3 py-3 h-12 md:h-14 md:px-6 md:border-l md:border-gray-200 hover:text-[#0072D1] transition-colors"
              >
                <SlidersHorizontal className="w-5 h-5" />
                <span className="hidden md:block text-sm">Filters</span>
              </button>

              {/* Find button */}
              <button
                onClick={navigateToBrowsePlace}
                className="relative overflow-hidden flex items-center justify-center gap-2 px-8 md:px-10 h-14 md:h-16 rounded-lg md:rounded-full bg-[#FF5A00] text-white font-bold text-sm md:text-lg shadow-lg transition-all duration-300 hover:bg-black hover:scale-105 active:scale-95 group flex-shrink-0"
              >
                <Search
                  className="w-5 h-5 md:w-6 md:h-6 relative z-10"
                  strokeWidth={2.5}
                />
                <span className="relative z-10">Find</span>
                <div className="absolute inset-0 bg-white/20 transform -skew-x-12 -translate-x-full group-hover:translate-x-full transition-transform duration-700" />
              </button>
            </div>

            {/* Blue info box */}
            <div
              style={{ animationDelay: "1.35s" }}
              className="hidden md:flex w-full max-w-3xl bg-[#0072D1] rounded-full p-2 items-center shadow-2xl relative mt-4 animate-[uiRise_0.9s_cubic-bezier(0.2,0.8,0.2,1)_both] motion-reduce:animate-none"
            >
              <div className="w-20 h-20 flex-shrink-0 bg-white rounded-full flex items-center justify-center overflow-hidden shadow-inner ml-1">
                <img
                  src={Logo}
                  alt="FixItNow Logo"
                  loading="lazy"
                  decoding="async"
                  className="w-[70%] h-[70%] object-contain"
                />
              </div>
              <div className="px-6 py-2">
                <p className="text-white text-sm leading-snug text-left font-medium">
                  Skip the endless searching. FixItNow provides a centralized
                  directory where you can instantly filter skilled service
                  providers.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ====================================================================
          SERVICES  (left column sticks while the list scrolls)
      ==================================================================== */}
      <section className="bg-white px-4 sm:px-6 py-20 md:py-28">
        <div className="max-w-6xl mx-auto grid gap-12 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] lg:gap-20">
          <div className="lg:sticky lg:top-24 lg:self-start">
            <Reveal>
              <h2 className="font-rostex text-[#0072D1] text-4xl md:text-5xl leading-[1.1] tracking-wide">
                Whatever needs fixing, someone nearby does it.
              </h2>
              <p className="mt-5 text-base text-gray-600 leading-relaxed max-w-md">
                {servicesList.length} trades in one directory. Pick one to see
                the providers who handle it.
              </p>
            </Reveal>
          </div>

          <ul className="border-t border-gray-200">
            {servicesList.map((service, i) => {
              const Icon = serviceIcons[service] ?? Wrench;
              return (
                <li key={service}>
                  <Reveal delay={(i % 4) * 60}>
                    <button
                      onClick={() => go({ services: service })}
                      className="group w-full flex items-center gap-4 py-4 border-b border-gray-200 text-left transition-all duration-300 hover:pl-4 hover:bg-[#F3F8FD] focus-visible:pl-4 focus-visible:bg-[#F3F8FD] outline-none"
                    >
                      <span className="w-10 h-10 rounded-full bg-[#F3F8FD] text-[#0072D1] flex items-center justify-center flex-shrink-0 transition-colors duration-300 group-hover:bg-[#FF5A00] group-hover:text-white group-focus-visible:bg-[#FF5A00] group-focus-visible:text-white">
                        <Icon className="w-5 h-5" />
                      </span>
                      <span className="flex-1 text-base md:text-lg font-semibold text-[#2C3E50] group-hover:text-[#0072D1] transition-colors">
                        {service}
                      </span>
                      <ArrowUpRight className="w-5 h-5 mr-2 text-[#FF5A00] opacity-0 -translate-x-2 translate-y-1 transition-all duration-300 group-hover:opacity-100 group-hover:translate-x-0 group-hover:translate-y-0 group-focus-visible:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:translate-y-0" />
                    </button>
                  </Reveal>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* ====================================================================
          HOW IT WORKS  (a real sequence, so the numbers stay)
      ==================================================================== */}
      <section className="bg-[#F3F8FD] px-4 sm:px-6 py-20 md:py-28">
        <div className="max-w-6xl mx-auto">
          <Reveal>
            <h2 className="font-rostex text-[#0072D1] text-4xl md:text-5xl leading-[1.1] tracking-wide max-w-xl">
              Three steps from problem to provider.
            </h2>
          </Reveal>

          <div ref={stepsRef} className="relative mt-14">
            {/* Connector line that draws itself (desktop) */}
            <div className="hidden md:block absolute top-7 left-7 right-7 h-0.5 bg-[#0072D1]/15">
              <div
                className={`h-full bg-[#FF5A00] origin-left transition-transform duration-[1600ms] ease-out motion-reduce:transition-none motion-reduce:scale-x-100 ${
                  stepsInView ? "scale-x-100" : "scale-x-0"
                }`}
              />
            </div>

            <ol className="grid gap-10 md:grid-cols-3 md:gap-8">
              {steps.map((step, i) => (
                <li key={step.title} className="relative">
                  <span
                    style={{ transitionDelay: `${i * 450}ms` }}
                    className={`relative z-10 flex w-14 h-14 rounded-full items-center justify-center font-rostex text-2xl border-2 transition-all duration-500 motion-reduce:transition-none ${
                      stepsInView
                        ? "bg-[#0072D1] border-[#0072D1] text-white scale-100"
                        : "bg-white border-[#0072D1]/20 text-[#0072D1] scale-90"
                    }`}
                  >
                    {i + 1}
                  </span>
                  <h3 className="mt-5 text-xl font-bold text-[#2C3E50]">
                    {step.title}
                  </h3>
                  <p className="mt-2 text-gray-600 leading-relaxed max-w-xs">
                    {step.text}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>
      <div id="about">
        <About />
      </div>

      {/* ====================================================================
          COVERAGE  (built from the real province / city data above)
      ==================================================================== */}
      <section className="bg-[#00294D] text-white px-4 sm:px-6 py-20 md:py-28 overflow-hidden">
        <div
          ref={coverageRef}
          className="max-w-6xl mx-auto grid gap-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] lg:gap-20"
        >
          <div>
            <h2 className="font-rostex text-4xl md:text-5xl leading-[1.1] tracking-wide">
              Listed in every province.
            </h2>
            <p className="mt-5 text-white/70 leading-relaxed max-w-md">
              Choose your province or city and see only the providers who work
              there.
            </p>

            <dl className="mt-10 grid grid-cols-3 gap-6">
              {[
                { value: servicesList.length, label: "trades" },
                { value: locationData.length, label: "provinces" },
                { value: totalCities, label: "cities" },
              ].map((s) => (
                <div key={s.label}>
                  <dd className="font-rostex text-5xl md:text-6xl text-[#FF5A00] leading-none tabular-nums">
                    <CountUp to={s.value} run={coverageInView} />
                  </dd>
                  <dt className="mt-2 text-sm text-white/70">{s.label}</dt>
                </div>
              ))}
            </dl>
          </div>

          <ul className="flex flex-col gap-1">
            {locationData.map((loc, i) => (
              <li key={loc.province}>
                <button
                  onClick={() => go({ provinces: loc.province })}
                  className="group w-full flex items-center gap-4 py-2.5 text-left rounded-lg px-3 -mx-3 hover:bg-white/5 focus-visible:bg-white/5 outline-none transition-colors"
                >
                  <span className="w-44 sm:w-56 text-sm sm:text-base font-medium text-white/90 group-hover:text-white truncate">
                    {loc.province}
                  </span>
                  <span className="flex-1 h-2 rounded-full bg-white/10 overflow-hidden">
                    <span
                      style={{
                        width: coverageInView
                          ? `${(loc.cities.length / maxCities) * 100}%`
                          : "0%",
                        transitionDelay: `${i * 90}ms`,
                      }}
                      className="block h-full rounded-full bg-[#FF5A00] transition-[width] duration-1000 ease-out motion-reduce:transition-none"
                    />
                  </span>
                  <span className="w-16 text-right text-xs text-white/60 tabular-nums">
                    {loc.cities.length}{" "}
                    {loc.cities.length === 1 ? "city" : "cities"}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ====================================================================
          EMERGENCY
      ==================================================================== */}
      <section className="relative bg-[#FF5A00] text-white px-4 sm:px-6 py-20 md:py-24 overflow-hidden">
        {/* Pulsing rings: the one ambient loop on the page */}
        <div
          aria-hidden="true"
          className="absolute -right-24 top-1/2 -translate-y-1/2 w-72 h-72 pointer-events-none"
        >
          {[0, 1, 2].map((n) => (
            <span
              key={n}
              style={{ animationDelay: `${n * 1.2}s` }}
              className="absolute inset-0 rounded-full border-2 border-white/40 animate-[pulseRing_3.6s_ease-out_infinite] motion-reduce:animate-none"
            />
          ))}
        </div>

        <div className="relative max-w-6xl mx-auto flex flex-col md:flex-row md:items-center md:justify-between gap-8">
          <Reveal className="max-w-2xl">
            <h2 className="font-rostex text-4xl md:text-6xl leading-[1.05] tracking-wide">
              Burst pipe at midnight? Power gone?
            </h2>
            <p className="mt-4 text-lg text-white/90 leading-relaxed">
              Filter for providers who take emergency calls and skip the ones
              who can't come today.
            </p>
          </Reveal>

          <Reveal delay={150}>
            <button
              onClick={() => go({ emergency: "Yes" })}
              className="group relative overflow-hidden inline-flex items-center gap-3 bg-white text-[#FF5A00] font-bold text-lg px-8 h-16 rounded-full shadow-xl transition-all duration-300 hover:bg-[#00294D] hover:text-white hover:scale-105 active:scale-95"
            >
              <Siren className="w-6 h-6" />
              Find emergency help
              <div className="absolute inset-0 bg-white/20 transform -skew-x-12 -translate-x-full group-hover:translate-x-full transition-transform duration-700 rounded-full" />
            </button>
          </Reveal>
        </div>
      </section>

      

      {/* ====================================================================
          FILTER DRAWER
      ==================================================================== */}
      {isFilterOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Filters"
          className="fixed inset-0 z-50 flex justify-end"
        >
          <div
            className="absolute inset-0 bg-black/40 backdrop-blur-[2px] animate-[fadeIn_0.3s_ease-out_both] motion-reduce:animate-none"
            onClick={() => setIsFilterOpen(false)}
          />

          <div className="relative w-full md:w-[450px] bg-white h-full flex flex-col shadow-2xl overflow-hidden animate-[drawerIn_0.35s_cubic-bezier(0.2,0.8,0.2,1)_both] motion-reduce:animate-none">
            {/* Header */}
            <div className="flex justify-between items-center p-5 border-b border-gray-100">
              <div className="flex items-center gap-2 text-gray-800">
                <SlidersHorizontal className="w-5 h-5 text-[#FF5A00]" />
                <h2 className="font-bold text-lg">Filters</h2>
              </div>
              <button
                onClick={() => setIsFilterOpen(false)}
                aria-label="Close filters"
                className="p-1 rounded-full text-blue-400 hover:bg-blue-50 hover:rotate-90 transition-all duration-300"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            {/* Scrollable content */}
            <div className="flex-1 overflow-y-auto p-6 space-y-8 custom-scrollbar">
              {/* Price range */}
              <div>
                <h3 className="text-xs font-bold text-gray-500 tracking-wider mb-3 uppercase">
                  Price Range
                </h3>
                <div className="flex items-center gap-4">
                  {[
                    { value: priceMin, set: setPriceMin, label: "Minimum price" },
                    { value: priceMax, set: setPriceMax, label: "Maximum price" },
                  ].map((field) => (
                    <div
                      key={field.label}
                      className="flex items-center bg-[#FFF5F0] rounded border border-[#FFE0D0] px-3 py-2 flex-1 focus-within:border-[#FF5A00] transition-colors"
                    >
                      <span className="text-[#FF5A00] text-xs font-bold mr-1">
                        Rs.
                      </span>
                      <input
                        type="number"
                        aria-label={field.label}
                        value={field.value}
                        onChange={(e) => field.set(e.target.value)}
                        className="w-full bg-transparent outline-none text-[#FF5A00] text-sm font-semibold"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Emergency */}
              <div>
                <h3 className="text-xs font-bold text-gray-500 tracking-wider mb-3 uppercase">
                  Emergency Service Needed
                </h3>
                <div className="flex items-center gap-6">
                  {["Yes", "No"].map((option) => (
                    <label
                      key={option}
                      className="flex items-center gap-2 cursor-pointer bg-[#FFF5F0] px-4 py-1.5 rounded border border-[#FFE0D0] hover:border-[#FF5A00] transition-colors"
                    >
                      <input
                        type="checkbox"
                        checked={emergencyService === option}
                        onChange={() =>
                          setEmergencyService(
                            emergencyService === option ? null : option
                          )
                        }
                        className="w-3.5 h-3.5 rounded border-gray-300 accent-[#FF5A00] cursor-pointer"
                      />
                      <span className="text-sm font-semibold text-[#FF5A00]">
                        {option}
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Service type */}
              <div>
                <h3 className="text-xs font-bold text-gray-500 tracking-wider mb-4 uppercase">
                  Service Type
                </h3>
                <ServiceCheckboxes
                  selected={selectedServices}
                  onToggle={toggleService}
                />
              </div>

              {/* Location */}
              <div>
                <h3 className="text-xs font-bold text-gray-500 tracking-wider mb-4 uppercase">
                  Location
                </h3>
                <div className="flex flex-col gap-5">
                  {locationData.map((loc) => (
                    <div key={loc.province} className="flex flex-col">
                      <label className="flex items-start gap-3 cursor-pointer group">
                        <input
                          type="checkbox"
                          checked={selectedProvinces.includes(loc.province)}
                          onChange={() => toggleProvince(loc.province)}
                          className="mt-0.5 w-4 h-4 rounded border-gray-300 accent-[#FF5A00] cursor-pointer"
                        />
                        <span className="text-sm text-[#2C3E50] font-bold group-hover:text-[#FF5A00] transition-colors">
                          {loc.province}
                        </span>
                      </label>

                      <div className="pl-7 mt-2 flex flex-col gap-2">
                        {loc.cities.map((city) => (
                          <label
                            key={city}
                            className="flex items-center gap-2.5 cursor-pointer group"
                          >
                            <input
                              type="checkbox"
                              checked={selectedDistricts.includes(city)}
                              onChange={() => toggleDistrict(city)}
                              className="w-3.5 h-3.5 rounded border-gray-300 accent-[#FF5A00] cursor-pointer"
                            />
                            <span className="text-xs text-gray-600 font-medium group-hover:text-[#FF5A00] transition-colors">
                              {city}
                            </span>
                          </label>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Footer buttons */}
            <div className="p-5 border-t border-gray-100 flex flex-col gap-3 bg-white">
              <button
                onClick={() => setIsFilterOpen(false)}
                className="w-full bg-[#FF5A00] text-white font-bold py-3 rounded-lg hover:bg-[#E04F00] active:scale-[0.98] transition-all shadow-md"
              >
                Apply Changes
              </button>
              <button
                onClick={resetFilters}
                className="w-full text-[#FF5A00] font-bold text-sm py-2 hover:underline transition-all"
              >
                Reset All Filters
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default HomePage;